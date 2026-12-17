import assert from 'node:assert/strict';
import test from 'node:test';
import { autoRefreshDelay, bindRefresh, sameData } from '../packages/ui/components/refresh.js';

test('queue polling respects both the connection preference and the global interval', () => {
  const toggle = {checked: false, parentElement: {}};
  assert.equal(autoRefreshDelay(toggle, 5, true), 5000);
  assert.ok(toggle.checked && !toggle.disabled);
  assert.match(toggle.parentElement.title, /Pause auto-refresh.*5 s/);
  assert.equal(autoRefreshDelay(toggle, 0, true), 0);
  assert.ok(!toggle.checked && toggle.disabled);
  assert.match(toggle.ariaDescription, /Settings/);
  assert.equal(autoRefreshDelay(toggle, 12, true), 12000);
  assert.ok(toggle.checked && !toggle.disabled);
  assert.equal(toggle.ariaDescription, null);
  assert.equal(autoRefreshDelay(toggle, 12, false), 0);
  assert.match(toggle.parentElement.title, /Start auto-refresh.*12 s/);
  assert.ok(!toggle.checked && !toggle.disabled);
  assert.equal(autoRefreshDelay(toggle, 0, false), 0);
  assert.equal(autoRefreshDelay(toggle, 5, false), 0);
  assert.ok(!toggle.checked && !toggle.disabled);
});

function setup(t, { delay = 0, reduced = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  globalThis.matchMedia = () => ({ matches: reduced });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'matchMedia', previous);
    else delete globalThis.matchMedia;
  });

  const classes = new Set();
  const icon = new EventTarget();
  icon.classList = { add: key => classes.add(key), remove: key => classes.delete(key) };
  const attrs = new Map();
  const button = {
    querySelector: () => icon,
    setAttribute: (key, value) => attrs.set(key, value),
    removeAttribute: key => attrs.delete(key),
  };
  const requests = [];
  const page = { ready: true, delay };
  const refresh = bindRefresh(button, {
    interval: () => page.delay,
    canRefresh: () => page.ready,
    load: (mode, stale, signal) => new Promise((resolve, reject) => {
      requests.push({ mode, stale, signal, resolve, reject });
    }),
  });
  return {
    page, button, icon, attrs, requests, refresh,
    spinning: () => classes.has('spinning'),
    turn: () => icon.dispatchEvent(new Event('animationiteration')),
  };
}

test('a quick refresh finishes a full turn without duplicating the request', async t => {
  const { button, attrs, requests, spinning, turn } = setup(t);
  const first = button.onclick();
  assert.equal(button.onclick(), first);
  assert.equal(requests.length, 1);
  assert.equal(attrs.get('aria-busy'), 'true');
  assert.equal(attrs.get('aria-disabled'), 'true');
  assert.ok(spinning());
  requests[0].resolve();
  await first;
  assert.equal(attrs.size, 0);
  assert.ok(spinning());
  turn();
  assert.ok(!spinning());
});

test('auto-refresh waits for idle, never overlaps a read and can be disabled', async t => {
  const { page, button, requests, refresh, spinning, turn } = setup(t, { delay: 5000 });
  page.ready = false;
  refresh.schedule();
  t.mock.timers.tick(5000);
  assert.equal(requests.length, 0);
  page.ready = true;
  t.mock.timers.tick(5000);
  assert.equal(requests[0].mode, 'auto');
  assert.equal(requests[0].stale(), false);
  t.mock.timers.tick(10000);
  turn();
  assert.ok(spinning());
  const pending = button.onclick();
  assert.equal(requests.length, 1);
  page.ready = false;
  assert.ok(requests[0].stale());
  requests[0].resolve();
  await pending;
  page.ready = true;
  t.mock.timers.tick(4999);
  assert.equal(requests.length, 1);
  page.delay = 0;
  refresh.schedule();
  t.mock.timers.tick(10000);
  assert.equal(requests.length, 1);
});

test('switching pages invalidates a slow response without stopping the next refresh', async t => {
  const { attrs, requests, refresh, spinning } = setup(t);
  const previous = refresh.run();
  refresh.reset();
  assert.ok(requests[0].stale());
  assert.equal(requests[0].signal.aborted, true);
  assert.ok(!spinning());
  const current = refresh.run();
  assert.equal(requests[1].signal.aborted, false);
  requests[0].resolve();
  await previous;
  assert.equal(attrs.get('aria-busy'), 'true');
  assert.ok(spinning());
  assert.ok(!requests[1].stale());
  requests[1].resolve();
  await current;
  assert.equal(attrs.size, 0);
});

test('pausing retires an in-flight poll and an old response cannot replace a resumed read', async t => {
  const { page, requests, attrs, refresh, spinning } = setup(t, { delay: 5000 });
  refresh.schedule();
  t.mock.timers.tick(5000);
  const poll = requests[0];
  assert.equal(poll.mode, 'auto');
  page.delay = 0;
  refresh.schedule();
  assert.ok(poll.signal.aborted && poll.stale());
  assert.equal(attrs.size, 0);
  assert.ok(!spinning());
  t.mock.timers.tick(15000);
  assert.equal(requests.length, 1);
  page.delay = 5000;
  refresh.schedule();
  t.mock.timers.tick(5000);
  const next = requests[1];
  poll.resolve();
  await Promise.resolve();
  assert.ok(!next.stale() && !next.signal.aborted);
  assert.equal(attrs.get('aria-busy'), 'true');
  next.resolve();
  await Promise.resolve();
  assert.equal(attrs.size, 0);
});

test('pausing polling leaves manual refresh and initial searches in flight', async t => {
  const { page, requests, attrs, refresh } = setup(t);
  for (const mode of ['manual', 'initial']) {
    page.delay = 5000;
    const result = refresh.run(mode);
    const request = requests.at(-1);
    page.delay = 0;
    refresh.schedule();
    assert.ok(!request.signal.aborted && !request.stale());
    assert.equal(attrs.get('aria-busy'), 'true');
    request.resolve();
    await result;
    t.mock.timers.tick(15000);
    assert.equal(requests.at(-1), request);
  }
});

test('reduced motion and a failed read leave the button ready to retry', async t => {
  const { requests, attrs, refresh, spinning } = setup(t, { reduced: true });
  const pending = refresh.run();
  assert.ok(!spinning());
  requests[0].reject(new Error('unavailable'));
  await assert.rejects(pending, /unavailable/);
  assert.equal(attrs.size, 0);
  const retry = refresh.run();
  requests[1].resolve();
  await retry;
});

test('a hidden refresh icon does not start spinning again when the list reappears', async t => {
  const { requests, refresh, icon, spinning } = setup(t);
  const slow = refresh.run();
  icon.getAnimations = () => [];
  icon.dispatchEvent(new Event('animationcancel'));
  requests[0].resolve();
  await slow;
  assert.ok(!spinning());

  const fast = refresh.run();
  icon.getAnimations = () => [{}];
  requests[1].resolve();
  await fast;
  assert.ok(spinning());
  icon.dispatchEvent(new Event('animationcancel'));
  assert.ok(!spinning());
});

test('unchanged JSON records can reuse their views, but data and order changes must repaint', () => {
  const rows = [{ name: 'a', state: ['IDLE'] }, { name: 'b', limit: { set: true, number: 0 } }];
  assert.ok(sameData(rows, structuredClone(rows)));
  assert.ok(sameData(rows[0], { state: ['IDLE'], name: 'a' }));
  assert.ok(!sameData(rows, [...rows].reverse()));
  assert.ok(!sameData(rows, [rows[0]]));
  assert.ok(!sameData(rows, [rows[0], { name: 'b', limit: { set: true, number: 1 } }]));
  assert.ok(!sameData(null, {}));
  assert.ok(!sameData([], {}));
});
