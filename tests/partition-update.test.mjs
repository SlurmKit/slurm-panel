import test from 'node:test';
import assert from 'node:assert/strict';
import { setLanguage, setDeepTranslation } from '../packages/ui/i18n/index.js';
import { summarize } from '../packages/ui/components/confirmation.js';
import {
  checkPartitionTarget, partitionAllowList, partitionChange, partitionFields, partitionItem, partitionValue,
} from '../packages/ui/slurm/partitions.js';
import { visibleOperation } from '../packages/ui/slurm/access.js';
import { createSlurmClient } from '../packages/ui/slurm/client.js';

const str = {type: 'string'};
const number = {type: 'integer'};
const array = (...options) => ({type: 'array', items: {type: 'string', enum: options}});
const schema = {properties: {
  name: str, cluster: {type: 'string', description: 'Cluster name (read-only)'},
  qos: {properties: {allowed: str, assigned: str, deny: str}},
  partition: {properties: {exclusive: str, state: array('UP', 'DOWN')}},
  priority: {properties: {tier: number, job_factor: {...number, readOnly: true}}},
  flags: array('DEFAULT', 'HIDDEN', 'DEFAULT_CLEAR', 'HIDDEN_CLEAR'),
  nodes: {properties: {configured: str, total: number}},
  cpus: {properties: {task_binding: array('VERBOSE', 'CPU_BIND_OFF'), total: number}},
  defaults: {properties: {memory_per_cpu: number, time: {properties: {number, set: {type: 'boolean'}}}}},
  accounts: {readOnly: true, properties: {allowed: str}},
  alternate: {...str, description: 'Partition name (read-only)'},
}};
const fields = partitionFields(schema, x => x);
const row = {
  name: 'dev', cluster: 'cluster', qos: {allowed: 'ALL', assigned: 'service', deny: ''},
  partition: {state: ['UP'], exclusive: 'NO'}, priority: {tier: 1},
  cpus: {total: 32, task_binding: ['VERBOSE']}, flags: ['DEFAULT'],
  defaults: {time: {set: true, infinite: false, number: 60}},
};
function edit(path, value, clear = false) {
  const field = fields.find(f => f.path === path);
  assert(field, path);
  return [path, partitionChange(field, partitionValue(row, path), value, clear)];
}
const patch = (...changes) => partitionItem(row, '', changes, true);
const expected = {name: 'dev', cluster: 'cluster', qos: {allowed: 'normal'}};

test('partition schema excludes read-only, removed and controller-only properties', () => {
  assert.deepEqual(fields.map(f => f.path), ['qos.allowed', 'qos.deny', 'qos.assigned',
    'partition.state', 'nodes.configured', 'defaults.time', 'partition.exclusive', 'priority.tier',
    'cpus.task_binding', 'flags']);
  const op = {method: 'POST', path: '/slurm/v0.0.45/partitions/', version: 'v0.0.45'};
  assert.equal(visibleOperation(op, {role: 'Standard user', denied: new Set()}), false);
  assert.equal(visibleOperation(op, {role: 'Administrator', denied: new Set()}), true);
});

test('issue 11: editing only AllowQOS sends exactly the three reviewed API fields', async t => {
  t.after(() => { setLanguage('en'); setDeepTranslation(false); });
  const body = {partitions: [patch(edit('qos.allowed', 'normal'), edit('qos.assigned', '  '),
    edit('partition.exclusive', ''), edit('partition.state', ['UP']), edit('priority.tier', 1),
    edit('defaults.time', {set: true, number: 60}), edit('flags', ['DEFAULT']))]};
  assert.deepEqual(body, {partitions: [expected]});
  const lines = ['partitions[0].name = "dev"', 'partitions[0].cluster = "cluster"',
    'partitions[0].qos.allowed = "normal"'];
  for (const locale of ['zh-CN', 'en']) {
    setLanguage(locale);
    for (const enabled of [false, true]) {
      setDeepTranslation(enabled);
      assert.deepEqual(summarize(body), lines.map(line => ({line, clear: false})));
    }
  }
  const client = createSlurmClient('http://localhost', async (url, init) => {
    assert.equal(url, 'http://localhost/slurm/v0.0.45/partitions/');
    assert.equal(init.method, 'POST');
    assert.equal(init.body, JSON.stringify({partitions: [expected]}));
    return new Response('{}');
  });
  await client.request({base: 'http://localhost'}, '/slurm/v0.0.45/partitions/', 'POST', body);
  assert.equal(row.qos.allowed, 'ALL');
});

test('empty drafts and matching values make no patch, clearing is explicit', () => {
  for (const next of [undefined, null, '', ' ', 'ALL', ' ALL '])
    assert.throws(() => patch(edit('qos.allowed', next)), /No changes/);
  assert.throws(() => patch(edit('partition.exclusive', '', true)), /No changes/);
  assert.throws(() => patch(edit('cpus.task_binding', [])), /No changes/);
  const item = patch(edit('qos.assigned', '', true), edit('cpus.task_binding', [], true),
    edit('priority.tier', 0), edit('partition.exclusive', 'NO'));
  assert.deepEqual(item, {name: 'dev', cluster: 'cluster', qos: {assigned: ''},
    cpus: {task_binding: []}, priority: {tier: 0}});
  assert.deepEqual(patch(edit('flags', []), edit('partition.state', ['DOWN'])),
    {name: 'dev', cluster: 'cluster', flags: ['DEFAULT_CLEAR'], partition: {state: ['DOWN']}});
  assert.deepEqual(patch(edit('flags', ['DEFAULT', 'HIDDEN'])).flags, ['HIDDEN']);
});

test('an unrestricted partition shows ALL only when no deny list applies', () => {
  assert.equal(partitionAllowList({allowed: '', deny: ''}), 'ALL');
  assert.equal(partitionAllowList({allowed: '', deny: 'batch'}), '');
  assert.equal(partitionAllowList({allowed: 'normal', deny: ''}), 'normal');
  assert.equal(partitionAllowList(undefined), undefined);
});

test('raw preview distinguishes omitted fields, empty values, strings, arrays, null and false', () => {
  const value = {partitions: [{omit: undefined, empty: '', many: [], nested: null},
    {name: 'a"b\nc', enabled: false, states: ['UP'], extra: {omit: undefined}, 'a.b': 0}]};
  assert.deepEqual(summarize(value), [
    {line: 'partitions[0].empty = ""', clear: true},
    {line: 'partitions[0].many = []', clear: true},
    {line: 'partitions[0].nested = null', clear: true},
    {line: 'partitions[1].name = "a\\"b\\nc"', clear: false},
    {line: 'partitions[1].enabled = false', clear: false},
    {line: 'partitions[1].states = ["UP"]', clear: false},
    {line: 'partitions[1].extra = {}', clear: true},
    {line: 'partitions[1]["a.b"] = 0', clear: false},
  ]);
  assert.deepEqual(summarize(undefined), []);
});

test('edit locks the name, excludes empty cluster IDs and rejects stale changes only on edited fields', () => {
  const changes = [edit('qos.allowed', 'normal')];
  assert.deepEqual(partitionItem({...row, cluster: ''}, 'new', changes, true),
    {name: 'dev', qos: {allowed: 'normal'}});
  assert.deepEqual(partitionItem(row, 'new', changes, false), {name: 'dev', qos: {allowed: 'normal'}});
  const check = rows => checkPartitionTarget(row, expected, rows, fields);
  assert.doesNotThrow(() => check([{...row, qos: {...row.qos, assigned: 'other'}}]));
  assert.throws(() => check([]), /no longer/);
  assert.throws(() => check([{...row, cluster: 'other'}]), /no longer/);
  assert.throws(() => check([{...row, qos: {allowed: 'changed'}}]), /qos.allowed/);
  assert.throws(() => check(undefined), /schema/);
});

test('create and edit cannot silently switch modes', () => {
  const item = partitionItem(null, ' dev ', [], true);
  assert.deepEqual(item, {name: 'dev'});
  assert.throws(() => partitionItem(null, ' ', [], true), /partition name/);
  assert.throws(() => partitionItem(null, 'Default', [], true), /DEFAULT/);
  assert.throws(() => checkPartitionTarget(null, item, [row], fields), /already exists/);
  assert.doesNotThrow(() => checkPartitionTarget(null, item, [], fields));
});
