import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Cloudflare Pages ships the isolation headers needed by threaded WebAssembly', () => {
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  assert.match(headers, /^\/\*/m);
  assert.match(headers, /Cross-Origin-Opener-Policy:\s*same-origin/i);
  assert.match(headers, /Cross-Origin-Embedder-Policy:\s*require-corp/i);
  assert.match(headers, /Origin-Agent-Cluster:\s*\?1/i);
});

test('Cloudflare deployment stays manual and keeps credentials in repository secrets', () => {
  const workflow = readFileSync(new URL('../.github/workflows/deploy-cloudflare.yml', import.meta.url), 'utf8');
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /secrets\.CLOUDFLARE_API_TOKEN/);
  assert.match(workflow, /secrets\.CLOUDFLARE_ACCOUNT_ID/);
  assert.match(workflow, /wrangler@4 pages deploy dist/);
  assert.doesNotMatch(workflow, /push:\s*\n\s*branches:/);
});
