import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attemptKey, filterHistory, parseHistoryValues, pastRange, historyFields, historyFilters, historyQuery, invalidHistoryValue,
} from '../packages/ui/slurm/history.js';
import {createTableView, saveTableView, setOnlyMyJobs} from '../packages/ui/components/table-preferences.js';

const op = {
  path: '/slurmdb/v0.0.45/jobs/',
  params: ['start_time', 'end_time', 'skip_steps', 'disable_truncate_usage_time', 'show_duplicates', ...Object.keys(historyFields)]
    .map(name => ({name, in: 'query'})),
};
const options = {username:'alice', details:true, now:100000};
const params = q => new URL(q.path, 'https://example.org').searchParams;

test('a new view queries the last hour and keeps full timestamps without downloading steps', () => {
  const initial = historyQuery(op, {}, options);
  assert.deepEqual(Object.fromEntries(params(initial)), {
    start_time:'96400', end_time:'100000', skip_steps:'true', show_duplicates:'true', disable_truncate_usage_time:'true',
  });
  const later = historyQuery(op, {}, {...options, now:100030});
  assert.notEqual(initial.path, later.path);
  assert.equal(initial.key, later.key);
  assert.equal(params(historyQuery(op, {historyRange:'quarter'}, options)).get('start_time'),'99100');
  assert.equal(params(historyQuery(op, {historyRange:'six'}, options)).get('start_time'),'78400');
  const cluster = historyQuery(op, {historyRange:'default'}, options);
  assert.equal(params(cluster).has('start_time'), false);
  assert.notEqual(cluster.key, initial.key);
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
  for (const range of ['hour','week','day','default',null,{start:100,end:10}]) assert.equal(pastRange(range),false);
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
