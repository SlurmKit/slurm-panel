import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldText, filterText, filterValues, unspecified } from '../packages/ui/components/table-fields.js';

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
