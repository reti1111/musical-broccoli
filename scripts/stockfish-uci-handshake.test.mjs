import test from 'node:test';
import assert from 'node:assert/strict';
import { createUciHandshake } from '../src/stockfish-uci-handshake.mjs';

test('UCI readiness requires uciok followed by readyok in order', () => {
  const handshake = createUciHandshake();
  assert.equal(handshake.accept('readyok'), null);
  handshake.start();
  assert.equal(handshake.accept('info string engine booting'), null);
  assert.deepEqual(handshake.accept('uciok'), { command: 'isready', ready: false });
  assert.equal(handshake.accept('uciok'), null);
  assert.deepEqual(handshake.accept('readyok'), { ready: true });
  assert.equal(handshake.accept('readyok'), null);
});

test('UCI readiness resets cleanly before a fallback/retry', () => {
  const handshake = createUciHandshake();
  handshake.start();
  assert.deepEqual(handshake.accept('uciok'), { command: 'isready', ready: false });
  handshake.reset();
  assert.equal(handshake.accept('readyok'), null);
  handshake.start();
  assert.deepEqual(handshake.accept('uciok'), { command: 'isready', ready: false });
  assert.deepEqual(handshake.accept('readyok'), { ready: true });
});
