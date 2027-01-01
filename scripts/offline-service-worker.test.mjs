import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

test('service worker removes both current and legacy Veyra cache namespaces', () => {
  assert.ok(source.includes("const CACHE_PREFIXES = ['veyra-chess-', 'checkmate-arena-']"));
  assert.ok(source.includes('CACHE_PREFIXES.some(prefix => key.startsWith(prefix))'));
});

test('service worker keeps an app shell and uses a bounded cache', () => {
  assert.ok(source.includes("const MAX_CACHE_ENTRIES = 100"));
  assert.ok(source.includes("const MAX_CACHEABLE_RESPONSE_BYTES = 8 * 1024 * 1024"));
  assert.ok(source.includes("const INDEX_URL = new URL('index.html', APP_BASE).href"));
  assert.ok(source.includes('await trimCache(cache)'));
});

test('service worker does not cache cross-origin requests or non-static API requests', () => {
  assert.ok(source.includes('requestUrl.origin !== self.location.origin'));
  assert.ok(source.includes("if (!/^(script|style|image|font|worker)$/.test(request.destination)"));
  assert.ok(source.includes('function isCacheableAsset(request, response)'));
});

test('navigation falls back to the cached app entry point when offline', () => {
  assert.ok(source.includes("if (request.mode === 'navigate')"));
  assert.ok(source.includes('const cachedIndex = await caches.match(INDEX_URL)'));
  assert.ok(source.includes('return cachedIndex || new Response'));
});
