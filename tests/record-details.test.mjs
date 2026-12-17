import assert from 'node:assert/strict';
import test from 'node:test';
import { historyPath, validRange } from '../packages/ui/components/job-history.js';
import { jobResources, nodeAllocation, recordFields } from '../packages/ui/components/record-details.js';
import { fieldText, fieldValue, filterText, scalar } from '../packages/ui/components/table-fields.js';
import { reasonHint, warningMessages } from '../packages/ui/slurm/diagnostics.js';
import { isAccountFlag, queryString } from '../packages/ui/slurm/openapi.js';

test('queue and accounting TRES compare requested with allocated and keep per-device names', () => {
  assert.deepEqual(jobResources({tres_req_str: 'cpu=2,mem=1G,gres/gpu=1', tres_alloc_str: 'cpu=4,mem=1G'}), [
    ['CPUs', '2', '4'], ['Memory', '1G', '1G'], ['gres/gpu', '1', null],
  ]);
  const requested = [{type: 'cpu', count: 4}, {type: 'mem', count: 16384}];
  const allocated = [{type: 'cpu', count: 8}, {type: 'mem', count: 16384},
    {type: 'energy', count: -2}, {type: 'gres', name: 'gpu:a100', count: 0}];
  assert.deepEqual(jobResources({tres: {requested, allocated}}), [
    ['CPUs', 4, 8], ['Memory', '16 GiB', '16 GiB'], ['gres/gpu:a100', null, 0],
  ]);
  assert.equal(scalar(allocated), 'cpu=8, mem=16384, gres/gpu:a100=0');
});

test('node allocation uses effective capacity only if all nodes report it', () => {
  const row = {cpus: 16, effective_cpus: 4, alloc_cpus: 2, real_memory: 2048, alloc_memory: 1024};
  const [cpu, memory] = nodeAllocation([row, row]);
  assert.equal(cpu.total, 8);
  assert.equal(cpu.allocated, 4);
  assert.equal(memory.total, 4096);
  assert.equal(memory.allocated, 2048);
  const fallback = nodeAllocation([row, {cpus: 12, alloc_cpus: 0}]);
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].total, 28);
  assert.equal(fallback[0].label, 'Allocated / total CPUs');
  assert.deepEqual(nodeAllocation([]), []);
  assert.deepEqual(nodeAllocation([{cpus: 10}]), []);
});

test('record fields flatten nested arrays and separate unlimited, zero, false and unset values', () => {
  const fields = recordFields({
    priority: {set: true, number: 0}, limit: {set: false, infinite: true, number: 0},
    memory: {set: false, number: 999}, suspended: false, time: {start: 0, elapsed: 90061},
    steps: [{step: {id: '9.0'}}, {step: {id: '9.1'}}], partitions: ['x', 'y'], missing: [],
  });
  const byKey = Object.fromEntries(fields.map(item => [item.path, item]));
  assert.equal(byKey['steps[1].step.id'].content, '9.1');
  assert.equal(byKey.partitions.content, 'x, y');
  assert.equal(byKey.priority.content, '0');
  assert.equal(byKey.suspended.content, 'false');
  assert.equal(byKey.limit.content, 'Unlimited');
  assert.equal(byKey['time.elapsed'].content, '1-01:01:01');
  assert.deepEqual(fields.filter(item => item.empty).map(item => item.path), ['memory', 'time.start', 'missing']);
  assert.equal(scalar({number: 1, set: true, name: 'unrelated'}), '{"number":1,"set":true,"name":"unrelated"}');
});

test('tables format exit status, fair share, missing reasons and CPU load consistently', () => {
  assert.equal(fieldValue({exit_code: {return_code: {set: true, number: 0}, signal: {id: {set: false}}}}, 'exit_code'), '0:0');
  assert.equal(fieldValue({exit_code: {return_code: 1, signal: {id: 9}}}, 'exit_code'), '1:9');
  assert.equal(fieldValue({fairshare: {factor: 0}}, 'fairshare'), 0);
  assert.equal(fieldValue({state: {reason: 'None'}}, 'state.reason'), null);
  assert.equal(fieldText({cpu_load: {set: true, number: 152}}, 'cpu_load', 'en'), '1.52');
  assert.equal(filterText('cpu_load', '152', 'en'), '1.52');
  assert.equal(fieldText({cpu_load: {set: false, number: 0}}, 'cpu_load', 'en'), '—');
});

test('job history sends moving and custom ranges and ignores malformed stored ranges', () => {
  const path = '/slurmdb/v0.0.45/jobs/';
  assert.equal(historyPath(path, 'hour', 100000), path + '?start_time=96400&end_time=100000');
  assert.equal(historyPath(path, 'day', 100000), path + '?start_time=13600&end_time=100000');
  assert.equal(historyPath(path, 'week', 1000000), path + '?start_time=395200&end_time=1000000');
  assert.equal(historyPath(path, {start: 10, end: 20, bad: 'ignored'}), path + '?start_time=10&end_time=20');
  for (const range of [null, 'all', {}, {start: '10', end: 20}, {start: 60, end: 60}, {start: -2, end: 20}, {start: 0, end: 1e13}]) {
    assert.equal(validRange(range), 'default');
    assert.equal(historyPath(path, range), path);
  }
});

test('account lookup uses bare Slurm flags only on supported reads and preserves other query parameters', () => {
  const params = ['with_assocs', 'with_coords', 'with_deleted'].map(name => ({name, in: 'query'}));
  const op = {method: 'GET', path: '/slurmdb/v0.0.42/account/{account_name}', params};
  assert.equal(queryString(op, '', true), '?with_assocs&with_coords');
  assert.equal(queryString(op, '?with_assocs=false&with_deleted=true&name=a%26b', true), '?name=a%26b&with_coords&with_deleted');
  assert.equal(queryString(op, 'with_coords=true'), '?with_coords');
  assert.equal(queryString(op, 'with_assocs=false'), '');
  assert.equal(queryString({...op, method: 'POST'}, 'with_assocs=true'), '?with_assocs=true');
  assert.equal(isAccountFlag({...op, path:'/slurmdb/v0.0.45/users/'}, 'with_assocs'), true);
  assert.equal(isAccountFlag({...op, path:'/slurmdb/v0.0.45/users_association'}, 'with_assocs'), false);
  assert.equal(isAccountFlag({...op, path:'/slurm/v0.0.45/jobs/'}, 'with_assocs'), false);
});

test('unknown scheduling reasons and meaningful warnings stay available', () => {
  assert.match(reasonHint('Resources'), /requested resources/);
  assert.match(reasonHint('QOSGrpGRES'), /shared/);
  assert.equal(reasonHint('UnknownPluginReason'), '');
  assert.equal(reasonHint('toString'), '');
  const warnings = [{description: 'Zero reservations to dump.'}, {description: 'slurmdb_jobs_get() found nothing'},
    {description: 'Check accounting'}, 'Check accounting'];
  assert.deepEqual(warningMessages(warnings, true), ['Check accounting']);
  assert.equal(warningMessages(warnings).length, 3);
});
