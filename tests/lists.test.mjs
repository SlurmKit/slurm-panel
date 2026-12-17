import assert from 'node:assert/strict';
import test from 'node:test';
import {createListReader, jobCounts} from '../packages/ui/slurm/lists.js';
import {createSlurmClient} from '../packages/ui/slurm/client.js';

const queue = {path:'/slurm/v0.0.45/jobs/',params:[{in:'query', name:'update_time'}]};
const states = {path:queue.path+'state/',params:[]};
const history = {path:'/slurmdb/v0.0.45/jobs/',params:[]};
const target = {base:'https://cluster.invalid',token:'test'};

test('initial visits reuse a recent snapshot only for the same connection and query', async t => {
  let now = 100000, n = 0;
  t.mock.method(Date, 'now', ()=>now);
  const reader = createListReader(async () => ({jobs:[{job_id:++n}]}));
  const visit = (key,login=target,mode='initial') => reader.list(login,history,mode,undefined,{key,path:history.path+'?begin='+now});
  const first = await visit('hour');
  now += 4999;
  assert.equal(await visit('hour'),first);
  assert.notEqual(await visit('hour',{...target}),first);
  assert.equal(n,2);
  now += 1;
  assert.notEqual(await visit('hour'),first);
  await visit('hour',target,'manual');
  await visit('hour',target,'auto');
  await visit('week');
  assert.equal(n,6);
  reader.clear(target);
  await visit('week');
  assert.equal(n,7);
});

test('controller lists accept an explicit unchanged response and a genuine transition to zero jobs', async () => {
  const first = {last_update:{set:true,number:300},jobs:[{job_id:1}]};
  const empty = {last_update:{set:true,number:340},jobs:[],warnings:[{description:'Zero jobs to dump'}]};
  const responses = [first,null,{jobs:[],warnings:[{description:'No job changes since update_time[300]'}]},empty,empty];
  const urls=[];
  const reader = createListReader(async (target,path)=>{urls.push(path);return responses.shift()});
  assert.equal(await reader.list(target,queue,'initial'),first);
  assert.equal(await reader.list(target,queue,'auto'),first);
  assert.equal(await reader.list(target,queue,'auto'),first);
  assert.equal(await reader.list(target,queue,'auto'),empty);
  assert.equal(await reader.list(target,queue,'manual'),empty);
  assert.deepEqual(urls,[queue.path,...Array(3).fill(queue.path+'?update_time=300'),queue.path]);
});

test('conditional GET requires a supported operation and an actual last update', async () => {
  for (const [op,last_update] of [[history,100],[{...queue,params:[]},100],[queue,{set:false,number:100}],[queue,0]]) {
    const reader = createListReader(async (target,path)=>{
      assert.equal(path,op.path);
      return {jobs:[],last_update};
    });
    await reader.list(target,op,'initial');
    await reader.list(target,op,'auto');
  }
});

test('aborted requests and failed authorization cannot populate the list cache', async () => {
  let n=0;
  const controller = new AbortController();
  const reader = createListReader(async () => {
    if (++n===1) controller.abort();
    if (n===3) throw Object.assign(Error('denied'),{status:403});
    return {n};
  });
  await reader.list(target,queue,'initial',controller.signal);
  assert.equal((await reader.list(target,queue,'initial')).n,2);
  await assert.rejects(reader.list(target,queue,'auto'),/denied/);
  assert.equal((await reader.list(target,queue,'initial')).n,4);
});

test('home uses compact job states and falls back to the queue on unsupported responses', async () => {
  const signal = new AbortController().signal;
  const full={jobs:[{job_id:1,job_state:['RUNNING']}]};
  const compact=await jobCounts(async op=>{
    assert.equal(op,states);
    return {jobs:[{job_id:'1',state:['RUNNING']}]};
  },states,queue,signal);
  assert.deepEqual(compact.jobs,[{job_state:['RUNNING']}]);
  for(const response of [undefined, {jobs:[{state:'wrong'}]}, Error('unavailable')]) {
    const read=async op=>{
      if (op===queue) return full;
      if (response instanceof Error) throw response;
      return response;
    };
    assert.equal(await jobCounts(read,response&&states,queue,signal),full);
  }
  await assert.rejects(jobCounts(async op=>{
    assert.equal(op,states);
    throw Object.assign(Error('unauthorized'),{status:401});
  },states,queue,signal),/unauthorized/);
});

test('the client distinguishes Slurm 304 from an empty response and does not retry a cancelled history read', async () => {
  const client = createSlurmClient(target.base, async ()=>new Response(null,{status:304}));
  assert.equal(await client.read(target,queue.path+'?update_time=120'),null);
  await assert.rejects(client.read(target,queue.path),/HTTP 304/);
  let n=0;
  const controller = new AbortController();
  const waiting = createSlurmClient(target.base, async (_,options)=>{
    n++;
    return new Promise((resolve,reject)=>{
      options.signal.addEventListener('abort',()=>reject(options.signal.reason));
    });
  });
  const pending = waiting.read(target,history.path,controller.signal);
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(waiting.read(target,history.path,controller.signal),{name:'AbortError'});
  assert.equal(n,1);
});
