import assert from 'node:assert/strict';
import test from 'node:test';
import { catalog } from '../packages/ui/slurm/openapi.js';
import { createSlurmClient } from '../packages/ui/slurm/client.js';

const name = { in: 'query', name: 'name' };
const requestBody = { content: { 'application/json': { schema: { type: 'object' } } } };

for (const version of ['v0.0.42', 'v0.0.43', 'v0.0.44', 'v0.0.45']) {
  test(`${version} QoS writes use the body and searches retain their filters`, () => {
    const path = `/slurmdb/${version}/qos/`;
    const filters = [{ $ref: '#/components/parameters/name' }, { in: 'query', name: 'preempt_mode' }];
    const operations = catalog({
      components: { parameters: { name } },
      paths: {
        [path]: {
          parameters: [{ in: 'query', name: 'id' }],
          get: { parameters: filters },
          post: { parameters: filters, requestBody },
        },
      },
    });
    const write = operations.find(op => op.method === 'POST');
    assert.deepEqual(write.params, []);
    assert.equal(write.op.requestBody, requestBody);
    const search = operations.find(op => op.method === 'GET');
    assert.deepEqual(search.params.map(p => p.name), ['id', 'name', 'preempt_mode']);
  });
}

test('relative QoS routes are normalized without changing other operations', () => {
  const operations = catalog({
    servers: [{ url: '/slurmdb/v0.0.45' }],
    paths: {
      '/qos': { post: { parameters: [name], requestBody } },
      '/users/': { post: { parameters: [name], requestBody } },
    },
  });
  assert.deepEqual(operations.find(op => op.path.endsWith('/qos')).params, []);
  assert.deepEqual(operations.find(op => op.path.endsWith('/users/')).params, [name]);
});

test('plain-text and JSON query/body conflicts explain HTTP 400 without an endpoint warning', async () => {
  const reason = 'Unexpected HTTP body provided when URL Query provided';
  for (const text of [reason, JSON.stringify({ errors: [{ description: reason }] })]) {
    const client = createSlurmClient('http://localhost', async () => new Response(text, { status: 400 }));
    await assert.rejects(client.request({ base: 'http://localhost' }, '/slurmdb/v0.0.45/qos/?name=aaa', 'POST', { qos: [{ name: 'aaa' }] }), error => {
      assert.equal(error.status, 400);
      assert.match(error.message, /query parameters and a JSON body/);
      assert.doesNotMatch(error.message, /endpoint/i);
      return true;
    });
  }
});
