import assert from 'node:assert/strict';
import test from 'node:test';
import { summarize } from '../packages/ui/components/confirmation.js';
import { accountLevel, allPartitions, createTableView, filterLabel } from '../packages/ui/components/table-preferences.js';
import { setLanguage } from '../packages/ui/i18n/index.js';
import { catalog } from '../packages/ui/slurm/openapi.js';
import { validateRequest } from '../packages/ui/slurm/validation.js';

const submit = { method: 'POST', version: 'v0.0.45', path: '/slurm/v0.0.45/job/submit' };
for (const key of ['job', 'jobs']) {
  test(`${key} rejects conflicting scripts and keeps one copy of identical scripts`, () => {
    const first = { current_working_directory: '/tmp', environment: ['DEMO=1'], script: '#!/bin/bash\necho hello' };
    const body = { script: '#!/bin/bash\n', [key]: key === 'jobs' ? [first] : first };
    assert.throws(() => validateRequest(submit, new URLSearchParams(), body), /conflicts/);
    body.script = first.script;
    validateRequest(submit, new URLSearchParams(), body);
    assert.equal(first.script, undefined);
    assert.deepEqual(summarize(body).filter(line => line.includes('echo hello')), ['script = #!/bin/bash\necho hello']);
  });
}

test('confirmation distinguishes explicit clears from omitted fields', () => {
  assert.deepEqual(summarize({ features: [] }), ['features = [] (Clear value)']);
  assert.deepEqual(summarize({ features: [], comment: 'updated', extra: { flags: {} }, weight: undefined }),
    ['features = [] (Clear value)', 'comment = updated', 'extra.flags = {} (Clear value)']);
});

test('old association filters migrate once and render in the current language after reload', t => {
  const key = 'slurm-panel.tables.example.associations';
  const storage = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: name => storage.get(name), setItem: (name, item) => storage.set(name, item),
  } });
  t.after(() => {
    setLanguage('en');
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  for (const [user, partition] of [['Account level', 'All partitions'], ['账户级', '所有分区']]) {
    storage.set(key, JSON.stringify({ filters: { user: [user, 'alice'], partition: [partition] } }));
    for (const language of ['zh-CN', 'en']) {
      setLanguage(language);
      const { filters } = createTableView(['cluster'], key);
      assert.deepEqual(filters.get('user'), [accountLevel, 'alice']);
      assert.deepEqual(filters.get('partition'), [allPartitions]);
      assert.equal(filterLabel(accountLevel), language === 'en' ? 'Account level' : '账户级');
      assert.equal(filterLabel(allPartitions), language === 'en' ? 'All partitions' : '所有分区');
      assert.deepEqual(JSON.parse(storage.get(key)).filters.user, [accountLevel, 'alice']);
    }
  }
});

for (const [resource, name] of [['wckeys', 'name'], ['clusters', 'update_time'], ['users_association', 'update_time']]) {
  test(`${resource} keeps GET filters and strips query fields only on JSON writes`, () => {
    const query = { in: 'query', name };
    const requestBody = { content: { 'application/json': { schema: { type: 'object' } } } };
    const operations = catalog({ paths: {
      [`/slurmdb/v0.0.45/${resource}/`]: {
        parameters: [query], get: {}, post: { requestBody, parameters: [{ in: 'query', name: 'flags' }] },
      },
    } });
    const write = operations.find(op => op.method === 'POST');
    assert.deepEqual(write.params, []);
    assert.equal(write.op.requestBody, requestBody);
    assert.deepEqual(operations.find(op => op.method === 'GET').params, [query]);
  });
}

test('node update keeps the path parameter', () => {
  const path = { in: 'path', name: 'node_name', required: true };
  const [update] = catalog({ paths: { '/slurm/v0.0.45/node/{node_name}': { post: { parameters: [path], requestBody: {} } } } });
  assert.deepEqual(update.params, [path]);
});
