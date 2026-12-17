import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldText, fieldValue, filterText, filterValues, matchesFilters, unspecified } from '../packages/ui/components/table-fields.js';
import {
  clearTableFilters, createGresVisibility, createTableView, onlyMyJobs, saveTableView, setOnlyMyJobs, setTableFilter, tableScope,
} from '../packages/ui/components/table-preferences.js';

test('allocated nodes expand compressed names and preserve padding and suffixes', () => {
  assert.deepEqual(filterValues('nodes', 'node[01-03,05],gpu07'), ['node01','node02','node03','node05','gpu07']);
  assert.deepEqual(filterValues('node_list', 'r[1-2]n[8-10].local'),
    ['r1n8.local','r1n9.local','r1n10.local','r2n8.local','r2n9.local','r2n10.local']);
  assert.deepEqual(filterValues('nodes', ''), [unspecified]);
  for (const name of ['n[4-1]', 'n[01,02', 'r[1-9999]n[1-9999]']) {
    assert.deepEqual(filterValues('nodes', name), [name]);
  }
});

test('list members are selectable while scalar commas remain intact', () => {
  assert.deepEqual(filterValues('partition', 'cpu, gpu'), ['cpu', 'gpu']);
  assert.deepEqual(filterValues('queue_id', '22_[1,3]'), ['22_[1,3]']);
  assert.deepEqual(filterValues('description', 'one, two'), ['one, two']);
  assert.deepEqual(filterValues('reason_list', '(Resources, priority)'), ['(Resources, priority)']);
  assert.deepEqual(filterValues('custom', 'one, two, three', {custom:['one, two','three']}), ['one, two','three']);
  assert.deepEqual(filterValues('cpus', 0), ['0']);
  assert.deepEqual(filterValues('Remote', false), ['false']);
});

test('time filters keep stable intervals and localized timestamp labels', () => {
  assert.deepEqual(filterValues('time_used', 61), filterValues('time_used', 67));
  assert.equal(filterText('start_time', '1720000000', 'zh-CN'), fieldText({start_time:1720000000}, 'start_time', 'zh-CN'));
});

test('Only my jobs scopes rows and state counts by exact owner alongside other filters', () => {
  const view = createTableView(['job_id'], 'test.jobs');
  setTableFilter(view, 'partition', ['gpu', 'cpu']);
  setTableFilter(view, 'job_state', ['RUNNING']);
  setOnlyMyJobs(view, 'alice', true);
  const matches = (user_name, partition = 'gpu', state = 'RUNNING', except) =>
    matchesFilters(view, {user_name, partition, job_state: [state]}, fieldValue, except);
  assert.ok(matches('alice'));
  assert.ok(!matches('alice2') && !matches('Alice') && !matches(undefined));
  assert.ok(!matches('alice', 'other'));
  assert.ok(!matches('alice', 'cpu', 'PENDING'));
  // Queue cards ignore the state filter, but still respect User and Partition.
  assert.ok(matches('alice', 'cpu', 'PENDING', 'job_state'));
  assert.ok(!matches('bob', 'cpu', 'PENDING', 'job_state'));
  assert.ok(!matches('alice', 'other', 'PENDING', 'job_state'));
  assert.ok(matches('bob', 'gpu', 'RUNNING', 'user_name'));
  setOnlyMyJobs(view, 'alice', false);
  assert.ok(matches('bob') && !matches('bob', 'other'));
});

for (const [list, field] of [['jobs', 'user_name'], ['history/jobs', 'user']]) {
  test(`manual owner edits and reset stay in sync with Only my jobs in ${list}`, () => {
    const view = createTableView(['job_id'], 'test.' + list);
    setOnlyMyJobs(view, '', true);
    assert.equal(view.filters.size, 0);
    setTableFilter(view, field, ['bob', 'chris']);
    setOnlyMyJobs(view, 'alice', true);
    setTableFilter(view, field, ['alice', 'chris']);
    assert.ok(!onlyMyJobs(view, 'alice'));
    setOnlyMyJobs(view, 'alice', true);
    setOnlyMyJobs(view, 'alice', false);
    assert.deepEqual(view.filters.get(field), ['alice', 'chris']);
    setTableFilter(view, field, ['alice']);
    assert.ok(onlyMyJobs(view, 'alice'));
    setOnlyMyJobs(view, 'alice', false);
    assert.equal(view.filters.size, 0);
    setTableFilter(view, field, ['bob']);
    setOnlyMyJobs(view, 'alice', true);
    clearTableFilters(view);
    assert.ok(!onlyMyJobs(view, 'alice'));
    setOnlyMyJobs(view, 'alice', true);
    setOnlyMyJobs(view, 'alice', false);
    assert.equal(view.filters.size, 0);
  });
}

function mockPreferences(t) {
  const storage = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }});
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  return storage;
}

test('Home remembers hidden GRES per cluster and credential, including after a resource disappears', async t => {
  const storage = mockPreferences(t);
  const scope = (endpoint, token) => tableScope({endpoint, token, cluster: endpoint, key: token});
  const first = await scope('one', 'alice');
  const prefs = createGresVisibility(first);
  const names = ['gpu', 'fpga', 'mps', 'npu'];
  assert.deepEqual(names.filter(prefs.visible), names);
  prefs.set('fpga', false);
  prefs.only('gpu', ['gpu', 'mps', 'npu']);
  assert.deepEqual(names.filter(prefs.visible), ['gpu']);
  prefs.set('npu', true);
  const restored = createGresVisibility(first);
  assert.deepEqual([...names, 'nic'].filter(restored.visible), ['gpu', 'npu', 'nic']);
  for (const other of [await scope('one', 'bob'), await scope('two', 'alice')]) {
    assert.deepEqual(names.filter(createGresVisibility(other).visible), names);
  }
  restored.set('gpu', false);
  restored.set('npu', false);
  assert.deepEqual(names.filter(createGresVisibility(first).visible), []);
  restored.showAll();
  assert.equal(storage.size, 0);
  assert.deepEqual(names.filter(createGresVisibility(first).visible), names);
});

test('GRES visibility tolerates malformed preferences and uses memory when storage is blocked', t => {
  const storage = mockPreferences(t);
  storage.set('sample.home/gres', 'broken');
  assert.ok(createGresVisibility('sample.').visible('gpu'));
  storage.set('sample.home/gres', JSON.stringify([null, false, 'gpu', ['mps']]));
  assert.deepEqual(['gpu', 'mps'].filter(createGresVisibility('sample.').visible), ['mps']);
  Object.defineProperty(globalThis, 'localStorage', {configurable: true, get() { throw Error('blocked'); }});
  const view = createGresVisibility('sample.');
  assert.ok(view.visible('gpu'));
  view.set('gpu', false);
  assert.ok(!view.visible('gpu'));
  view.showAll();
  assert.ok(view.visible('gpu'));
});

test('queue polling persists per connection and never enables history polling', t => {
  const storage = mockPreferences(t);
  const open = (key = 'first.jobs') => createTableView(['job_id'], key, 'alice');
  assert.equal(open().autoRefresh, true);
  storage.set('first.jobs', JSON.stringify({filters: {partition: ['gpu']}}));
  const view = open();
  assert.equal(view.autoRefresh, true);
  view.autoRefresh = false;
  saveTableView(view);
  assert.equal(open().autoRefresh, false);
  assert.deepEqual(open().filters.get('partition'), ['gpu']);
  assert.equal(open('second.jobs').autoRefresh, true);
  clearTableFilters(view);
  saveTableView(view);
  assert.equal(open().autoRefresh, false);
  view.autoRefresh = true;
  saveTableView(view);
  assert.equal(open().autoRefresh, true);
  for (const key of ['first.history/jobs', 'first.nodes']) {
    storage.set(key, JSON.stringify({autoRefresh: true}));
    assert.equal(open(key).autoRefresh, undefined);
  }
});

test('queue scope survives reload per credential and restores the previous user selection', async t => {
  const storage = mockPreferences(t);
  const profile = {endpoint: 'https://a.example', cluster: 'a', token: 'first', key: 'one'};
  const scope = await tableScope(profile);
  const other = await tableScope({...profile, token: 'second', key: 'two'});
  const anotherCluster = await tableScope({...profile, endpoint: 'https://b.example', cluster: 'b'});
  const queue = (prefix, user) => createTableView(['job_id'], prefix + 'jobs', user);
  const view = queue(scope, 'alice');
  setTableFilter(view, 'user_name', ['bob', 'chris']);
  setOnlyMyJobs(view, 'alice', true);
  setTableFilter(view, 'qos', ['normal']);
  saveTableView(view);
  assert.ok(!storage.get(scope + 'jobs').includes('alice'));
  assert.ok(onlyMyJobs(queue(scope, 'alice'), 'alice'));
  assert.equal(queue(other, 'bob').filters.size, 0);
  assert.equal(queue(anotherCluster, 'alice').filters.size, 0);
  assert.deepEqual(queue(scope, '').filters.get('user_name'), ['bob', 'chris']);
  assert.equal(createTableView(['job_id'], scope + 'history/jobs', 'alice').filters.size, 0);
  const restored = queue(scope, 'alice');
  setTableFilter(restored, 'user_name', ['alice']);
  setOnlyMyJobs(restored, 'alice', false);
  saveTableView(restored);
  assert.deepEqual(Object.fromEntries(queue(scope, 'alice').filters),
    {user_name: ['bob', 'chris'], qos: ['normal']});
});

test('history uses the accounting owner and keeps time range, filters and queue preferences independent', t => {
  const storage = mockPreferences(t);
  const key = 'test.history/jobs';
  const range = {start: 1720000000, end: 1720086400};
  const history = () => createTableView(['job_id', 'user'], key, 'alice');
  const view = history();
  view.historyRange = range;
  view.search = 'training';
  setTableFilter(view, 'user', ['bob', 'chris']);
  setTableFilter(view, 'state.current', ['COMPLETED']);
  setOnlyMyJobs(view, 'alice', true);
  saveTableView(view);
  assert.ok(!storage.get(key).includes('alice'));
  const restored = history();
  assert.ok(onlyMyJobs(restored, 'alice'));
  assert.deepEqual(restored.historyRange, range);
  assert.equal(restored.search, 'training');
  assert.equal(createTableView(['job_id'], 'test.jobs', 'alice').filters.size, 0);
  const matches = (user, current, except) =>
    matchesFilters(restored, {user, state: {current: [current]}}, fieldValue, except);
  assert.ok(matches('alice', 'COMPLETED'));
  assert.ok(!matches('alice', 'FAILED'));
  assert.ok(!matches('bob', 'COMPLETED'));
  assert.ok(matches('bob', 'COMPLETED', 'user'));
  assert.ok(!matchesFilters(restored, {user_name: 'alice', state: {current: ['COMPLETED']}}, fieldValue));
  setOnlyMyJobs(restored, 'alice', false);
  saveTableView(restored);
  assert.deepEqual(Object.fromEntries(history().filters), {user: ['bob', 'chris'], 'state.current': ['COMPLETED']});
  assert.deepEqual(history().historyRange, range);
});

test('a user column in unrelated lists or a history query dialog never enables the owner switch', t => {
  const storage = mockPreferences(t);
  for (const list of ['associations', 'wckeys/wckeys', 'history/GET/slurmdb/jobs/jobs']) {
    const key = 'test.' + list;
    storage.set(key, JSON.stringify({myJobsOnly: true, filters: {user: ['bob']}}));
    const view = createTableView(['user'], key, 'alice');
    setOnlyMyJobs(view, 'alice', true);
    assert.deepEqual(Object.fromEntries(view.filters), {user: ['bob']});
    assert.ok(!onlyMyJobs(view, 'alice'));
  }
});
