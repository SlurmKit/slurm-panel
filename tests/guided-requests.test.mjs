import assert from 'node:assert/strict';
import test from 'node:test';
import { reviewFields, summarize } from '../packages/ui/components/confirmation.js';
import { listEntries, listPrefix, localDateTime, scaledValue, timestamp } from '../packages/ui/components/field-controls.js';
import { formLabel } from '../packages/ui/components/form.js';
import { batchOptions } from '../packages/ui/slurm/batch-script.js';
import { requestHint } from '../packages/ui/slurm/diagnostics.js';
import { validateRequest } from '../packages/ui/slurm/validation.js';

const op = path => ({method: 'POST', version: 'v0.0.45', path: '/slurm/v0.0.45/' + path});
const submit = body => validateRequest(op('job/submit'), new URLSearchParams(), body);
const job = {environment: ['A=1'], current_working_directory: '/tmp'};
const number = value => ({set: true, number: value});

test('the script helper reads directives before the first command and preserves paths and masks', () => {
  const lines = [
    '#!/bin/bash', '', '# comment', '#SBATCH -J "two words"', '#SBATCH -A project',
    '#SBATCH --partition=short', '#SBATCH --nodes=2-4', '#SBATCH -c4', '#SBATCH --ntasks 8',
    '#SBATCH -t 1-02:03:04 # upper bound', '#SBATCH --mem-per-cpu=2G', '#SBATCH -D /tmp',
    '#SBATCH -a 1-30%4', '#SBATCH --output="logs/%A_%a.log"', '#SBATCH -e err-%j',
    'echo done', '#SBATCH -n 100',
  ];
  const {options, skipped} = batchOptions(lines.join('\r\n'));
  assert.deepEqual(skipped, []);
  assert.deepEqual(Object.fromEntries([...options].map(([key, item]) => [key, item.value])), {
    name: 'two words', account: 'project', partition: 'short', nodes: '2-4', cpus_per_task: '4',
    tasks: '8', time_limit: '1564', memory_per_cpu: '2048', current_working_directory: '/tmp',
    array: '1-30%4', standard_output: 'logs/%A_%a.log', standard_error: 'err-%j',
  });
});

test('SBATCH durations distinguish minutes:seconds from hours:minutes:seconds', () => {
  for (const [value, minutes] of [['30', '30'], ['01:30', '2'], ['01:00:00', '60'], ['2-03', '3060'], ['0', '0']]) {
    assert.equal(batchOptions('#SBATCH --time=' + value).options.get('time_limit').value, minutes);
  }
});

test('ambiguous, unsupported and shell-dependent directives stay for manual review', () => {
  const lines = [
    '#SBATCH --mem=512M', '#SBATCH --mem-per-cpu=1G', '#SBATCH --account="$USER"',
    '#SBATCH -n 3 -c4', '#SBATCH --gres=gpu:1', '#SBATCH --nodes=bad', '#SBATCH --time=1:60',
    '#SBATCH -p short', '#SBATCH --partition=long', '#SBATCH --output=$(whoami)',
  ];
  const {options, skipped} = batchOptions(lines.join('\n'));
  assert.equal(options.size, 0);
  for (const flag of ['--mem', '--mem-per-cpu', '--account', '-n', '-c', '--gres', '--nodes', '--time', '-p', '--partition', '--output'])
    assert(skipped.includes(flag), flag);
  assert.equal(batchOptions('#SBATCH -n 1\n#SBATCH hetjob\n#SBATCH -n 2').options.size, 0);
});

test('date controls round-trip wall time including seconds and reject DST gaps', t => {
  const old = process.env.TZ;
  t.after(() => { if (old == null) delete process.env.TZ; else process.env.TZ = old; });
  process.env.TZ = 'America/New_York';
  const read = value => timestamp({type: 'datetime-local', value, validity: {valid: true}});
  const seconds = Date.parse('2026-06-01T09:07:39-04:00') / 1000;
  assert.equal(localDateTime(seconds), '2026-06-01T09:07:39');
  assert.equal(read(localDateTime(seconds)), seconds);
  assert.equal(read('2026-06-01T09:07'), seconds - 39);
  assert.throws(() => read('2026-03-08T02:30'), /does not exist/);
  assert.throws(() => read('invalid'), /valid date/);
  assert.equal(read(''), undefined);
  assert.equal(timestamp({type: 'number', value: '0', validity: {valid: true}}), 0);
});

test('unit conversion accepts whole base units without rounding fractional requests', () => {
  assert.equal(scaledValue('1.15', 'hours', true), 69);
  assert.equal(scaledValue('1.5', 'days', true), 2160);
  assert.equal(scaledValue('1.25', 'GiB', true), 1280);
  assert.equal(scaledValue('', 'MiB', true), undefined);
  assert.throws(() => scaledValue('0.001', 'hours', true), /whole minutes/);
  assert.throws(() => scaledValue('0.1', 'GiB', true), /whole MiB/);
  assert.throws(() => scaledValue('1e50', 'minutes', true), /valid number/);
  assert.deepEqual(listEntries('rack[01-03,05]n[0,2], gpu01', true), ['rack[01-03,05]n[0,2]', 'gpu01']);
  assert.deepEqual(listEntries('a, b, ,c', false), ['a', 'b', 'c']);
});

test('completion preserves the prefix and avoids replacing part of a node range', () => {
  assert.equal(listPrefix('rack[01,04], gpu', true), 'rack[01,04], ');
  assert.equal(listPrefix('rack1,n[00,0', true), null);
  assert.equal(listPrefix('rack[01,04]', true), '');
  assert.equal(listPrefix('sun,another', false), 'sun,');
});

test('validation highlights the exact job component, including zero memory and missing directory', () => {
  const reject = (entry, field) => assert.throws(() => submit({script: 'run', jobs: [{...job}, entry]}),
    err => err.field === field && err.component === 1 && err.message.startsWith('#2'));
  reject({...job, memory_per_node: number(0), memory_per_cpu: number(1)}, 'memory_per_cpu');
  reject({...job, time_minimum: number(20), time_limit: number(10)}, 'time_minimum');
  reject({...job, minimum_nodes: 2, maximum_nodes: 1}, 'maximum_nodes');
  reject({...job, current_working_directory: ''}, 'current_working_directory');
  reject({...job, environment: ['BAD FIELD=1']}, 'environment');
  submit({script: 'run', job: {...job, time_minimum: number(20), time_limit: {infinite: true}, memory_per_cpu: {set: false}, memory_per_node: number(12)}});
  submit({job: {flags: ['EXTERNAL_JOB']}});
});

test('reservation creation validates the time window, access and resources without blocking partial updates', () => {
  const validate = item => validateRequest(op('reservation'), new URLSearchParams(), item, new Set(['existing']));
  const full = {name: 'new', start_time: number(60), duration: number(2), node_list: ['n1'], users: ['u']};
  validate(full);
  validate({name: 'Existing', comment: 'updated'});
  assert.throws(() => validate({...full, end_time: number(100)}), {field: 'end_time'});
  assert.throws(() => validate({...full, duration: number(0)}), {field: 'duration'});
  assert.throws(() => validate({...full, users: []}), {field: 'users'});
  assert.throws(() => validate({...full, node_list: []}), {field: 'partition'});
  assert.throws(() => validate({...full, groups: ['group']}), {field: 'groups'});
  validate({...full, end_time: number(180)});
});

test('confirmation keeps explicit zero, unset, unlimited and empty updates distinct', () => {
  const label = key => formLabel('slurm/job/submit', key);
  assert.deepEqual(reviewFields({job: {time_limit: number(0), memory_per_node: number(1024)}}, label),
    [['Time limit', '0 min', 'time_limit'], ['Memory per node', '1024 MiB', 'memory_per_node']]);
  assert.deepEqual(reviewFields({jobs: [{name: 'first'}, {environment: ['A=2', 'B=C']}]}, label), [
    ['Job components 1 · Job name', 'first', 'name'],
    ['Job components 2 · Environment variables', 'A=2\nB=C', 'environment'],
  ]);
  assert.deepEqual(summarize({limit: {infinite: true}, clear: {set: false}, empty: [], other: {set: true}}),
    [{line: 'limit.infinite = true', clear: false}, {line: 'clear.set = false', clear: false},
      {line: 'empty = []', clear: true}, {line: 'other.set = true', clear: false}]);
  assert.deepEqual(reviewFields({job: {time_limit: {infinite: true}, priority: {set: false}}}, label),
    [['Time limit', 'Unlimited', 'time_limit'], ['Priority', 'Unset', 'priority']]);
});

test('reservation labels distinguish the outer reservation from nested TRES names', () => {
  assert.equal(formLabel('slurm/reservation', 'name'), 'Reservation name');
  assert.equal(formLabel('slurm/reservation', 'name', value => ({
    'Reservation name': '预留名称',
    'Resource name': '资源名称',
  }[value] || value)), '预留名称');
  assert.equal(formLabel('slurm/reservation', 'name', value => ({
    'Reservation name': '预留名称',
    'Resource name': '资源名称',
  }[value] || value), true), '资源名称');
  assert.equal(formLabel('slurm/reservations', 'name', value => value), 'Reservation name');
  assert.equal(formLabel('slurm/reservations', 'name', value => value, true), 'Resource name');
  assert.equal(formLabel('slurm/job/submit', 'name', value => value, true), 'Job name');
});

test('reservation confirmation keeps batch names distinct from nested TRES names', () => {
  const label = (key, nested) => formLabel('slurm/reservations', key, value => value, nested);
  const fields = reviewFields({
    name: 'outer',
    tres: [{name: 'gpu', count: 2}],
    reservations: [{name: 'batch'}],
  }, label);
  assert.deepEqual(fields.map(([name, value]) => [name, value]), [
    ['Reservation name', 'outer'],
    ['Trackable resources 1 · Resource name', 'gpu'],
    ['Trackable resources 1 · count', '2'],
    ['Reservations 1 · Reservation name', 'batch'],
  ]);
});

test('server hints stay actionable and never replace an authentication error', () => {
  const result = {errors: [{error_number: 2063, error: 'Job cannot be submitted without the current working directory specified.'}]};
  assert.equal(requestHint({status: 422, result}).field, 'current_working_directory');
  for (const status of [401, 403]) assert.equal(requestHint({status, result}), undefined);
  assert.equal(requestHint({status: 422, result: {errors: [{error_number: 2002}, ...result.errors]}}), undefined);
  assert.equal(requestHint({result: {errors: [{description: 'Invalid account or account/partition combination specified'}]}}).field, 'account');
  assert.equal(requestHint({result: {errors: ['other failure']}}), undefined);
});
