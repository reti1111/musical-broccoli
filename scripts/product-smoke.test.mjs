import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('all ten product pages are represented in navigation and route parsing', () => {
  const tabs = read('src/PageTabs.tsx');
  const app = read('src/App.tsx');
  const expected = ['home', 'play', 'variants', 'academy', 'openings', 'coach', 'analysis', 'records', 'accounts', 'settings'];
  for (const page of expected) {
    assert.ok(tabs.includes("'" + page + "'"), 'Missing navigation page: ' + page);
    assert.ok(app.includes("'" + page + "'"), 'Missing route handling: ' + page);
  }
});

test('Lichess linking uses PKCE and keeps its access token in tab session storage', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes('code_challenge_method'));
  assert.ok(accounts.includes('S256'));
  assert.ok(accounts.includes('sessionStorage'));
  assert.ok(accounts.includes('TOKEN_KEY'));
  assert.ok(accounts.includes('state'));
  assert.ok(!accounts.includes('type="password"'), 'The account screen must not request an external password');
});

test('Chess.com integration is explicitly based on its public profile API', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes('api.chess.com/pub'));
  assert.ok(accounts.includes('verified'));
});

test('Stockfish distribution remains pinned and integrity-checked', () => {
  const copier = read('scripts/copy-stockfish.mjs');
  assert.ok(copier.includes('createHash'));
  assert.ok(copier.includes('sha256'));
  assert.ok(copier.includes('stockfish-19-lite-single.wasm'));
  assert.ok(copier.includes('integrity check failed'));
});
