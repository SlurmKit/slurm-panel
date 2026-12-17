import assert from 'node:assert/strict';
import test from 'node:test';
import { commands, localRules, parentAssociation, parseRawLine, readRules, sameQos } from '../packages/ui/slurm/association-qos.js';

const parent = { cluster: 'alpha', account: 'lab', id: 5, qos: ['normal', 'highprio'] };
const row = { cluster: 'alpha', account: 'lab', user: 'pat', partition: '', id: 6, qos: ['normal'], default: { qos: 'normal' } };
const op = {
  path: '/slurmdb/v0.0.45/associations/',
  params: ['Include the raw QOS or delta_qos', 'Exclude limits from parents', 'cluster', 'id'].map(name => ({ name, in: 'query' })),
};

test('unsigned, stripped or merged REST results do not establish local authorization', async () => {
  for (const qos of [row.qos, parent.qos, [], ['-highprio', 'normal', 'highprio']]) {
    const rules = await readRules(op, row, async path => {
      const query = new URL(path, 'http://localhost').searchParams;
      assert.equal(query.get('Exclude limits from parents'), 'true');
      assert.equal(query.get('Include the raw QOS or delta_qos'), 'true');
      return { associations: [{ ...row, qos }] };
    });
    assert.equal(rules, undefined);
  }
  assert.equal(await readRules({ ...op, params: [] }, row, assert.fail), undefined);
});

test('signed rules are scoped to a single association', async () => {
  const data = { ...row, qos: ['-highprio', '+agent'] };
  const read = associations => readRules(op, row, async () => ({ associations }));
  assert.deepEqual(await read([data]), { added: ['agent'], excluded: ['highprio'] });
  assert.equal(await read([data, data]), undefined);
  assert.equal(await read([{ ...data, partition: 'cpu' }]), undefined);
  assert.equal(await read([{ ...data, cluster: 'beta' }]), undefined);
  assert.deepEqual(await read([{ ...row, raw_qos: [] }]), { inherited: true });
});

test('a fixed list matching the parent remains distinct from inheritance', () => {
  const prefix = 'alpha|6|lab|pat||';
  assert.deepEqual(parseRawLine(row, prefix), { inherited: true });
  assert.deepEqual(parseRawLine(row, prefix + 'normal,highprio'), { fixed: parent.qos });
  assert.deepEqual(parseRawLine(row, prefix + '-highprio'), { added: [], excluded: ['highprio'] });
  assert.equal(parseRawLine(row, 'beta|6|lab|pat||'), undefined);
  assert.equal(parseRawLine(row, prefix + 'normal,-highprio'), undefined);
  assert.equal(localRules(['+normal', '-normal']), undefined);
  assert.equal(parentAssociation(row, [row, parent, { ...parent, cluster: 'beta' }]), parent);
  assert.equal(sameQos(parent.qos, ['highprio', 'normal']), true);
  assert.equal(sameQos(parent.qos, [...parent.qos, 'agent']), false);
});

test('reset commands target one association and omit the default and parent list', () => {
  assert.equal(commands(row).restore, "sacctmgr modify user where cluster=alpha id=6 name=pat account=lab set QOS=''");
  assert.equal(commands({ ...row, id: 0 }), undefined);
  assert.equal(commands({ ...row, user: 'pat,other' }), undefined);
});
