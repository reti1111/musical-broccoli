import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSyzygyClient, getSyzygyCategoryInfo, getSyzygyDtz, inspectSyzygyEligibility,
  judgeSyzygyMove, normalizeSyzygyResponse,
} from '../src/syzygyAssistant.mjs';

const ok = payload => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => payload });
const limited = retryAfter => ({ ok: false, status: 429, headers: { get: name => name === 'Retry-After' ? retryAfter : null }, json: async () => ({}) });
const response = {
  category: 'win', dtz: 13, precise_dtz: 12, dtm: 25, checkmate: false, stalemate: false,
  moves: [
    { uci: 'e2e4', san: 'e4', category: 'loss', dtz: -12, dtm: -24, zeroing: true },
    { uci: 'e2e3', san: 'e3', category: 'draw', dtz: 0, zeroing: false },
  ],
};

test('Syzygy eligibility requires standard chess, at most seven pieces and no castling rights', () => {
  assert.equal(inspectSyzygyEligibility('8/8/8/8/8/8/4K3/6k1 w - - 0 1').eligible, true);
  assert.equal(inspectSyzygyEligibility('8/8/8/8/8/8/4K3/6k1 w K - 0 1').reason, 'castling-rights');
  assert.equal(inspectSyzygyEligibility('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1').reason, 'too-many-pieces');
  assert.equal(inspectSyzygyEligibility('8/8/8/8/8/8/4K3/6k1 w - - 0 1', 'chess960').reason, 'unsupported-variant');
  assert.equal(inspectSyzygyEligibility('not a fen').reason, 'invalid-fen');
});

test('Syzygy response normalization keeps exact and optional fields while rejecting malformed moves', () => {
  const data = normalizeSyzygyResponse({ ...response, moves: [...response.moves, { uci: 'z9z9', san: 'bad', category: 'win' }] }, 'test-fen');
  assert.equal(data.fen, 'test-fen');
  assert.equal(data.precise_dtz, 12);
  assert.equal(data.dtm, 25);
  assert.equal(data.moves.length, 2);
  assert.equal(data.moves[0].zeroing, true);
});

test('50-move categories are distinguished from theoretical win/loss and unknown categories', () => {
  assert.equal(getSyzygyCategoryInfo('cursed-win').outcome, 'draw');
  assert.equal(getSyzygyCategoryInfo('blessed-loss').outcome, 'draw');
  assert.equal(getSyzygyCategoryInfo('syzygy-win').theoreticalOutcome, 'win');
  assert.equal(getSyzygyCategoryInfo('syzygy-win').outcome, 'unknown');
  assert.equal(getSyzygyCategoryInfo('maybe-loss').outcome, 'unknown');
});

test('move categories are interpreted from the opponent-to-move perspective', () => {
  const position = normalizeSyzygyResponse(response);
  assert.equal(judgeSyzygyMove(position, 'e2e4').status, 'kept');
  assert.equal(judgeSyzygyMove(position, 'e2e3').status, 'lost-win');
  assert.equal(judgeSyzygyMove(position, 'h2h4').status, 'unknown');
});

test('DTZ prefers precise_dtz and marks rounded DTZ as approximate', () => {
  assert.deepEqual(getSyzygyDtz({ dtz: 13, precise_dtz: 12 }), { value: 12, precise: true });
  assert.deepEqual(getSyzygyDtz({ dtz: 13 }), { value: 13, precise: false });
  assert.equal(getSyzygyDtz({}), null);
});

test('Syzygy client caches exact FEN queries and serializes concurrent network calls', async () => {
  let active = 0, maximum = 0, calls = 0;
  const client = createSyzygyClient({
    fetchImpl: async () => { active += 1; maximum = Math.max(maximum, active); calls += 1; active -= 1; return ok(response); },
  });
  const fen = '8/8/8/8/8/8/4K3/6k1 w - - 0 1';
  const [a, b] = await Promise.all([client.probe(fen), client.probe(fen)]);
  assert.equal(a.category, 'win');
  assert.equal(b.category, 'win');
  assert.equal(maximum, 1);
  assert.equal(calls, 1);
  client.clearCache();
  await client.probe(fen);
  assert.equal(calls, 2);
});

test('Syzygy client waits at least 60 seconds after HTTP 429 and retries once', async () => {
  let time = 0, calls = 0;
  const waits = [];
  const client = createSyzygyClient({
    now: () => time,
    wait: async ms => { waits.push(ms); time += ms; },
    fetchImpl: async () => (++calls === 1 ? limited(null) : ok(response)),
  });
  await client.probe('8/8/8/8/8/8/4K3/6k1 w - - 0 1');
  assert.ok(waits.at(-1) >= 60000);
  assert.equal(calls, 2);
});

test('unsupported positions do not call the tablebase endpoint', async () => {
  let calls = 0;
  const client = createSyzygyClient({ fetchImpl: async () => { calls += 1; return ok(response); } });
  const result = await client.probe('8/8/8/8/8/8/4K3/6k1 w K - 0 1');
  assert.equal(result.eligible, false);
  assert.equal(result.reason, 'castling-rights');
  assert.equal(calls, 0);
});
