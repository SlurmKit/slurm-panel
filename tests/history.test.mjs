import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attemptKey, filterHistory, parseHistoryValues, pastRange, historyFields, historyFilters, historyQuery, invalidHistoryValue,
  periods, rangeBounds, validRange,
} from '../packages/ui/slurm/history.js';
import {createTableView, saveTableView, setOnlyMyJobs} from '../packages/ui/components/table-preferences.js';
import {historyRefreshDelay, showHistoryProgress} from '../packages/ui/components/job-history.js';

const op = {
  path: '/slurmdb/v0.0.45/jobs/',
  params: ['start_time', 'end_time', 'skip_steps', 'disable_truncate_usage_time', 'show_duplicates', ...Object.keys(historyFields)]
    .map(name => ({name, in: 'query'})),
};
const options = {username:'alice', details:true, now:1000000};
const params = q => new URL(q.path, 'https://example.org').searchParams;

test('history polling is opt-in and follows the configured interval', () => {
  const toggle = {checked:false, parentElement:{}};
  assert.equal(historyRefreshDelay(toggle, 5), 0);
  assert.equal(toggle.disabled, false);
  assert.match(toggle.parentElement.title, /Start auto-refresh/);
  toggle.checked = true;
  assert.equal(historyRefreshDelay(toggle, 5, '48h'), 5000);
  assert.equal(historyRefreshDelay(toggle, 30, 'week'), 30000);
  assert.match(toggle.parentElement.title, /Pause auto-refresh/);
  toggle.checked = false;
  assert.equal(historyRefreshDelay(toggle, 30, 'week'), 0);
});

test('a disabled interval or expired range pauses history until explicitly resumed', () => {
  const toggle = {checked:true, parentElement:{}};
  assert.equal(historyRefreshDelay(toggle, 0, '48h'), 0);
  assert.match(toggle.parentElement.title, /Settings/);
  assert.ok(toggle.disabled && !toggle.checked);
  assert.equal(historyRefreshDelay(toggle, 5, '48h'), 0);
  assert.ok(!toggle.disabled);
  toggle.checked = true;
  const now = Math.floor(Date.now() / 1000);
  assert.equal(historyRefreshDelay(toggle, 5, {start:1, end:now + 600}), 5000);
  assert.equal(historyRefreshDelay(toggle, 5, {start:1, end:now}), 0);
  assert.ok(toggle.disabled && !toggle.checked);
  assert.match(toggle.parentElement.title, /Past date ranges/);
  assert.equal(historyRefreshDelay(toggle, 5, 'hour'), 0);
  assert.ok(!toggle.disabled);
});

function progressControls(t) {
  t.mock.timers.enable({apis: ['setTimeout']});
  const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const doc = {activeElement: null};
  Object.defineProperty(globalThis, 'document', {configurable:true, value:doc});
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'document', before);
    else delete globalThis.document;
  });
  const refresh = {focus() { doc.activeElement = refresh; }};
  const cancel = {hidden:true, focus() { doc.activeElement = cancel; }};
  const status = {textContent:''};
  function start() {
    const controller = new AbortController();
    const stop = () => controller.abort();
    const finish = showHistoryProgress({refresh, cancel, status, signal:controller.signal, stop});
    return {stop, finish, signal:controller.signal};
  }
  return {start, refresh, cancel, status, doc};
}

test('quick history reads never replace Refresh, even after the delay elapses', t => {
  const {start, cancel, status} = progressControls(t);
  const read = start();
  t.mock.timers.tick(999);
  assert.ok(cancel.hidden);
  read.finish();
  t.mock.timers.tick(1000);
  assert.ok(cancel.hidden);
  assert.equal(status.textContent, '');
});

test('cancelling a slow history read restores keyboard focus and leaves the next search alone', t => {
  const {start, refresh, cancel, status, doc} = progressControls(t);
  refresh.focus();
  const first = start();
  t.mock.timers.tick(1000);
  assert.ok(!cancel.hidden);
  assert.equal(doc.activeElement, cancel);
  cancel.onclick();
  assert.ok(first.signal.aborted && cancel.hidden);
  assert.equal(doc.activeElement, refresh);
  assert.match(status.textContent, /Search cancelled/);
  const next = start();
  t.mock.timers.tick(1000);
  first.finish();
  assert.ok(!cancel.hidden && !next.signal.aborted);
  assert.equal(status.textContent, 'Searching job history…');
  next.finish();
  assert.ok(cancel.hidden);
  assert.equal(doc.activeElement, refresh);
});

test('navigation clears a pending or visible cancel control without stealing focus', t => {
  const {start, cancel, status, doc} = progressControls(t);
  for (const duration of [100, 1200]) {
    const request = start();
    t.mock.timers.tick(duration);
    request.stop();
    t.mock.timers.tick(1500);
    assert.ok(cancel.hidden);
    assert.equal(cancel.onclick, null);
    assert.equal(status.textContent, '');
    assert.equal(doc.activeElement, null);
  }
});

test('a new view queries the last 48 hours and keeps full timestamps without downloading steps', () => {
  const initial = historyQuery(op, {}, options);
  assert.deepEqual(Object.fromEntries(params(initial)), {
    start_time:'827200', end_time:'1000000', skip_steps:'true', show_duplicates:'true', disable_truncate_usage_time:'true',
  });
  assert.equal(periods.get(validRange())[0], 'Last 48 hours');
  assert.deepEqual(historyQuery(op, {historyRange:'48h'}, options), initial);
  const later = historyQuery(op, {}, {...options, now:options.now + 30});
  assert.equal(params(later).get('start_time'), '827230');
  assert.equal(params(later).get('end_time'), '1000030');
  assert.equal(initial.key, later.key);
});

test('explicit history ranges override the default and seed the custom date fields', () => {
  for (const [historyRange, seconds] of [['quarter',900], ['hour',3600], ['six',21600], ['day',86400], ['48h',172800], ['week',604800]]) {
    const query = historyQuery(op, {historyRange}, options);
    const start = options.now - seconds;
    assert.equal(params(query).get('start_time'), String(start));
    assert.deepEqual(rangeBounds(historyRange, options.now), {start, end:options.now});
  }
  const cluster = historyQuery(op, {historyRange:'default'}, options);
  assert.equal(params(cluster).has('start_time'), false);
  assert.equal(params(cluster).has('end_time'), false);
  assert.notEqual(cluster.key, historyQuery(op, {}, options).key);
});

test('request full records for explicit step columns, sorting, filtering, or missing detail endpoints', () => {
  for (const view of [{selectedColumns:new Set(['steps'])}, {sort:'steps'}, {filters:new Map([['steps', ['abc']]])}]) {
    assert.equal(params(historyQuery(op, view, options)).has('skip_steps'), false);
  }
  assert.equal(historyQuery(op, {}, {...options, details:false}).skip, false);
  for (const flag of ['show_duplicates','disable_truncate_usage_time','skip_steps']) {
    assert.equal(historyQuery({...op,params:op.params.filter(p=>p.name!==flag)}, {}, options).skip, false);
  }
  const legacy = {...op, params:op.params.slice(0,3)};
  const query = historyQuery(legacy, {historyFilters:{users:['alice']}}, options);
  assert.equal(query.skip, false);
  assert.equal(params(query).has('users'), false);
});

test('multiple IDs, states and users use repeated parameters, QoS uses IDs and node ranges stay intact', () => {
  const historyFilters = {
    step:parseHistoryValues('step', '21， 22_3, 21'), users:['alice','bob'], state:['COMPLETED','FAILED'],
    node:parseHistoryValues('node', 'gpu[01,04-06],cpu7'), qos:['low','high'], exit_code:['1'],
    job_name:['x+y & test'], show_job_environment:['true'], show_batch_script:['true'],
  };
  const result = historyQuery(op, {historyFilters}, {...options,qos:[{id:3,name:'high'},{id:1,name:'low'}]});
  const q = params(result);
  for (const key of ['step','users','state','node','job_name']) assert.deepEqual(q.getAll(key),historyFilters[key]);
  assert.deepEqual(q.getAll('step'), ['21','22_3']);
  assert.deepEqual(q.getAll('node'), ['gpu[01,04-06],cpu7']);
  assert.deepEqual(q.getAll('qos'), ['1','3']);
  for (const key of ['show_job_environment','show_batch_script','exit_code']) assert.equal(q.has(key),false);
  assert.equal(params(historyQuery(op, {historyFilters}, options)).has('qos'),false);
  assert.notEqual(historyQuery(op, {historyFilters:{exit_code:['0']}}, options).key,result.key);
});

test('job records distinguish requeues and clusters without relying on step data', () => {
  const row = {cluster:'alpha',job_id:5,time:{submission:100},steps:[]};
  assert.equal(attemptKey(row),attemptKey({...row,steps:[{id:1}]}));
  assert.notEqual(attemptKey(row),attemptKey({...row,time:{submission:130}}));
  assert.notEqual(attemptKey(row),attemptKey({...row,cluster:'beta'}));
});

test('only closed custom ranges are archival snapshots', () => {
  assert.equal(pastRange({start:1,end:10},10),true);
  assert.equal(pastRange({start:1,end:11},10),false);
  for (const range of ['hour','week','day','48h','default',null,{start:100,end:10}]) assert.equal(pastRange(range),false);
});

test('invalid and unknown stored parameters cannot become API options', () => {
  for (const id of ['-5', '0', '123abc', '5;6', '123_']) assert.ok(invalidHistoryValue('step',[id]));
  assert.ok(invalidHistoryValue('exit_code',['-1']));
  assert.deepEqual(historyFilters(op, {users:'alice',step:[1],state:['INVALID'],account:[''],skip_steps:['false']}), {});
  assert.deepEqual(historyFilters(op, {exit_code:['0','127'],job_name:['a']}),{exit_code:['0','127'],job_name:['a']});
});

test('combined results check actual state, return code and accounting names even when ignored by Slurm', () => {
  const row = {job_id:1, user:'alice',group:'dev',account:'acct',partition:'gpu',name:'check',qos:'fast',
    state:{current:['FAILED'],reason:'NonZeroExitCode'},exit_code:{return_code:{set:true,number:1}},
    reservation:{name:'test'},wckey:{wckey:'analysis'}};
  const data = {jobs:[row,{...row, job_id:2, user:'bob'},{...row, job_id:3, state:{current:['COMPLETED']}},
    {...row, job_id:4,exit_code:{return_code:{set:false,number:1}}}],warnings:[]};
  const query = {users:['alice'], groups:['dev'],account:['acct'],partition:['gpu'],job_name:['check'],qos:['fast'],
    state:['CANCELLED','FAILED'], reason:['NonZeroExitCode'],exit_code:['1'],reservation:['test'],wckey:['analysis']};
  assert.deepEqual(filterHistory(data, query),{jobs:[row],warnings:[]});
  assert.equal(filterHistory(data, {exit_code:['0']}).jobs.length,0);
  assert.equal(filterHistory(data, {qos:['slow']}).jobs.length,0);
  assert.equal(data.jobs.length,4);
  assert.equal(filterHistory(data, {}),data);
});

test('the owner shortcut overrides the history query without discarding it or leaking it to another login', t => {
  const saved = new Map();
  const before = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value),
  }});
  t.after(()=>{if(before) Object.defineProperty(globalThis,'localStorage',before); else delete globalThis.localStorage});
  const view = () => createTableView(['job_id'],'one.history/jobs','alice');
  const v = view();
  v.historyFilters={users:['bob','carol'],step:['42']};
  v.historyRange={start:105,end:120};
  const all = historyQuery(op,v,options);
  setOnlyMyJobs(v,'alice',true);
  saveTableView(v);
  const restored = view();
  const mine = historyQuery(op,restored,options);
  assert.notEqual(mine.key,all.key);
  assert.deepEqual(params(mine).getAll('users'),['alice']);
  assert.equal(params(mine).get('start_time'),'105');
  assert.equal(params(mine).get('step'),'42');
  assert.equal(createTableView(['job_id'],'two.history/jobs','bob').historyFilters,undefined);
  setOnlyMyJobs(restored,'alice',false);
  assert.deepEqual(historyQuery(op,restored,options),all);
});
