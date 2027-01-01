import test from 'node:test';
import assert from 'node:assert/strict';
import { createLichessExplorerClient } from '../src/lichessExplorerClient.mjs';

const ok = value => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => value });
const limited = retryAfter => ({ ok: false, status: 429, headers: { get: name => name === 'Retry-After' ? retryAfter : null }, json: async () => ({}) });

test('Lichess Explorer requests are serialized even when callers request concurrently', async () => {
  let active = 0, maximum = 0, count = 0;
  const client = createLichessExplorerClient({
    fetchImpl: async () => {
      active += 1; maximum = Math.max(maximum, active); count += 1;
      await Promise.resolve();
      active -= 1;
      return ok({ count });
    },
  });
  await Promise.all([client.request('/one'), client.request('/two'), client.request('/three')]);
  assert.equal(maximum, 1);
  assert.equal(count, 3);
});

test('a 429 response waits at least 60 seconds before one automatic retry', async () => {
  let time = 1000, calls = 0;
  const waits = [];
  const client = createLichessExplorerClient({
    now: () => time,
    wait: async milliseconds => { waits.push(milliseconds); time += milliseconds; },
    fetchImpl: async () => (++calls === 1 ? limited(null) : ok({ moves: [] })),
  });
  const result = await client.request('/rate-limited');
  assert.deepEqual(result, { moves: [] });
  assert.equal(calls, 2);
  assert.ok(waits.at(-1) >= 60000);
});

test('Retry-After longer than one minute is respected', async () => {
  let time = 0, calls = 0;
  const waits = [];
  const client = createLichessExplorerClient({
    now: () => time,
    wait: async milliseconds => { waits.push(milliseconds); time += milliseconds; },
    fetchImpl: async () => (++calls === 1 ? limited('90') : ok({ ready: true })),
  });
  await client.request('/long-limit');
  assert.ok(waits.at(-1) >= 90000);
  assert.equal(calls, 2);
});

test('successful explorer results are cached and can be explicitly cleared', async () => {
  let calls = 0;
  const client = createLichessExplorerClient({ fetchImpl: async () => { calls += 1; return ok({ total: 7 }); } });
  assert.deepEqual(await client.request('/cached'), { total: 7 });
  assert.deepEqual(await client.request('/cached'), { total: 7 });
  assert.equal(calls, 1);
  client.clearCache();
  await client.request('/cached');
  assert.equal(calls, 2);
});

test('aborted requests do not call the network', async () => {
  let calls = 0;
  const client = createLichessExplorerClient({ fetchImpl: async () => { calls += 1; return ok({}); } });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(client.request('/aborted', { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls, 0);
});

test('malformed Retry-After metadata still enforces the minimum wait', async () => {
  let time = 0, calls = 0;
  const waits = [];
  const client = createLichessExplorerClient({
    now: () => time,
    wait: async milliseconds => { waits.push(milliseconds); time += milliseconds; },
    fetchImpl: async () => (++calls === 1 ? limited('not-a-date') : ok({ safe: true })),
  });
  await client.request('/bad-retry-after');
  assert.ok(waits.at(-1) >= 60000);
  assert.equal(calls, 2);
});
