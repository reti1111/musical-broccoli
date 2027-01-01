import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLichessTvEmbedUrl, LICHESS_TV_CHANNELS } from '../src/lichessTv.mjs';

test('Lichess TV exposes only the curated supported channel keys', () => {
  assert.deepEqual(LICHESS_TV_CHANNELS.map(channel => channel.key), ['bullet', 'blitz', 'rapid', 'classical', 'chess960']);
});

test('Lichess TV embed URL uses the official frame endpoint and Veyra theme', () => {
  const url = new URL(buildLichessTvEmbedUrl('rapid'));
  assert.equal(url.origin, 'https://lichess.org');
  assert.equal(url.pathname, '/tv/frame');
  assert.equal(url.searchParams.get('channel'), 'rapid');
  assert.equal(url.searchParams.get('theme'), 'green');
  assert.equal(url.searchParams.get('bg'), 'dark');
});

test('Lichess TV rejects untrusted or arbitrary channel input', () => {
  assert.throws(() => buildLichessTvEmbedUrl('https://evil.example'), TypeError);
  assert.throws(() => buildLichessTvEmbedUrl(''), TypeError);
});
