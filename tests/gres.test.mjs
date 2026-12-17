import assert from 'node:assert/strict';
import test from 'node:test';
import {summarizeGres} from '../packages/ui/slurm/gres.js';

test('node counts include each node once per resource, independent of partitions and sockets', () => {
  const [gpu, mps] = summarizeGres([
    {partitions: ['batch', 'debug'], gres: 'gpu:a100:4(S:0,1),gpu:h100:2(S:2),mps:400',
      gres_used: 'gpu:a100:2(IDX:0,3),gpu:h100:0(IDX:N/A),mps:75(25/100,0/100,50/100,0/100)'},
    {gres: 'gpu:a100:2(S:0),gpu:a100:2(S:1)', gres_used: 'gpu:1(IDX:2)'},
    {gres: '', tres: 'cpu=16,mem=32G,billing=16'},
  ]);
  assert.deepEqual(gpu, {
    name: 'gpu', nodes: 2, total: 10, allocated: 3, noConsume: false, types: [
      {name: 'a100', nodes: 2, total: 8, allocated: 3, noConsume: false},
      {name: 'h100', nodes: 1, total: 2, allocated: 0, noConsume: false},
    ],
  });
  assert.deepEqual([mps.name, mps.nodes, mps.total, mps.allocated], ['mps', 1, 400, 75]);
});

test('GRES and TRES are alternative sources, not additional capacity', () => {
  const [gpu, shard] = summarizeGres([
    {gres: 'gpu:a100:4', gres_used: 'gpu:a100:1', tres: 'gres/gpu=4,gres/gpu:a100=4,gres/shard=2K',
      tres_used: 'gres/gpu=1,gres/gpu:a100=1,gres/shard=1K'},
    {tres: 'cpu=64,gres/gpu=8,gres/gpu:a100=4,gres/gpu:h100=4', tres_used: 'gres/gpu:h100=3,gres/gpu=5,gres/gpu:a100=2'},
  ]);
  assert.deepEqual([gpu.total, gpu.allocated], [12, 6]);
  assert.deepEqual(gpu.types.map(t => [t.name, t.total, t.allocated]), [['a100', 8, 3], ['h100', 4, 3]]);
  assert.deepEqual([shard.name, shard.total, shard.allocated], ['shard', 2048, 1024]);
});

test('untyped usage is not assigned to a model on a mixed node', () => {
  const [gpu] = summarizeGres([
    {gres: 'gpu:a100:2,gpu:h100:2', gres_used: 'gpu:1'},
    {gres: 'gpu:4', gres_used: 'gpu:0(IDX:N/A)'},
  ]);
  assert.deepEqual([gpu.total, gpu.allocated], [8, 1]);
  assert.deepEqual(gpu.types.map(t => [t.name, t.allocated]), [['', 0], ['a100', null], ['h100', null]]);
});

test('unknown allocation is different from idle or non-consumable capacity', () => {
  const [bandwidth, gpu] = summarizeGres([
    {gres: 'gpu:a100:4,bandwidth:lustre:no_consume:4G', gres_used: 'gpu:0,bandwidth:lustre:0'},
    {gres: 'gpu:h100:4', gres_used: 'N/A'},
  ]);
  assert.deepEqual([gpu.total, gpu.allocated, gpu.noConsume], [8, null, false]);
  assert.deepEqual(gpu.types.map(t => t.allocated), [0, null]);
  assert.deepEqual([bandwidth.total, bandwidth.allocated, bandwidth.noConsume], [4 * 1024 ** 3, null, true]);
});

test('missing typed counts do not silently lower the total allocation', () => {
  const configured = {gres: 'gpu:a100:4,gpu:h100:4'};
  const [partial] = summarizeGres([{...configured, gres_used: 'gpu:a100:0'}]);
  assert.equal(partial.allocated, null);
  assert.deepEqual(partial.types.map(t => t.allocated), [0, null]);
  const [idle] = summarizeGres([{...configured, gres_used: 'gpu:0(IDX:N/A)'}]);
  assert.equal(idle.allocated, 0);
  assert.deepEqual(idle.types.map(t => t.allocated), [0, 0]);
});

test('typed TRES refine untyped counts only when the totals agree', () => {
  const configured = {gres: 'gpu:4', tres: 'cpu=4,gres/gpu=4,gres/gpu:a100=2,gres/gpu:h100=2'};
  const [matching] = summarizeGres([{...configured, gres_used: 'gpu:3', tres_used: 'gres/gpu:a100=1,gres/gpu:h100=2'}]);
  assert.deepEqual(matching.types.map(t => [t.name, t.allocated]), [['a100', 1], ['h100', 2]]);
  const [mismatch] = summarizeGres([{...configured, gres_used: 'gpu:1', tres_used: 'gres/gpu=4,gres/gpu:a100=1'}]);
  assert.equal(mismatch.allocated, 1);
  assert.deepEqual(mismatch.types.map(t => t.allocated), [null, null]);
  const [remainder] = summarizeGres([{tres: 'gres/gpu=8,gres/gpu:a100=6', tres_used: 'gres/gpu=1'}]);
  assert.deepEqual(remainder.types.map(t => [t.name, t.total]), [['', 2], ['a100', 6]]);
  assert.equal(remainder.total, 8);
});

test('reusing identical device strings preserves per-node counts and never leaks across snapshots', () => {
  const nodes = Array.from({length: 1000}, () => ({gres: 'gpu:a100:4', gres_used: 'gpu:a100:2(IDX:0,2)'}));
  const [full] = summarizeGres(nodes);
  assert.deepEqual([full.nodes, full.total, full.allocated], [1000, 4000, 2000]);
  const [single] = summarizeGres([{...nodes[0], gres_used: 'gpu:a100:0(IDX:N/A)'}]);
  assert.deepEqual([single.nodes, single.total, single.allocated], [1, 4, 0]);
});

test('empty and malformed node fields do not invent devices', () => {
  assert.deepEqual(summarizeGres([]), []);
  assert.deepEqual(summarizeGres([{}, {gres: null, tres: 'cpu=4,billing=4'},
    {gres: '(null),N/A,foo:0,gpu:-1,gpu:bad,gpu:a:2.1,gpu:4extra,:2,gpu:9999999P'},
    {gres: [], tres: {type: 'cpu'}}, {tres: 'gres/gpu:8,gres/gpu=-2'}, {gres_used: 'gpu:6'}]), []);
});
