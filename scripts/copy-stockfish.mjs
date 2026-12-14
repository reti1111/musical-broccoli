import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const destination = join(root, '..', 'public', 'stockfish');
const required = process.argv.includes('--required');
const base = 'https://cdn.jsdelivr.net/npm/stockfish@19.0.2';

const files = [
  {
    name: 'stockfish-19-lite-single.js',
    url: base + '/bin/stockfish-19-lite-single.js',
    size: 28360,
    sha256: '2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c',
  },
  {
    name: 'stockfish-19-lite-single.wasm',
    url: base + '/bin/stockfish-19-lite-single.wasm',
    size: 1845971,
    sha256: 'ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de',
  },
  {
    name: 'Copying.txt',
    url: base + '/Copying.txt',
    minimumSize: 30000,
    licenseText: true,
  },
];

async function download(file) {
  const target = join(destination, file.name);
  try {
    const existing = await readFile(target);
    const valid = file.sha256
      ? createHash('sha256').update(existing).digest('hex') === file.sha256
      : existing.length >= (file.minimumSize ?? 1);
    if (valid) return;
  } catch {
    // The file has not been downloaded yet.
  }

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(file.url, { signal: AbortSignal.timeout(45000) });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (file.size && bytes.length !== file.size) {
        throw new Error('Unexpected file size: ' + bytes.length);
      }
      if (file.sha256) {
        const digest = createHash('sha256').update(bytes).digest('hex');
        if (digest !== file.sha256) throw new Error('SHA-256 integrity check failed');
      }
      if (file.licenseText && !bytes.toString('utf8', 0, 80).includes('GNU GENERAL PUBLIC LICENSE')) {
        throw new Error('Downloaded license text did not match GPL header');
      }
      if (bytes.length < (file.minimumSize ?? 1)) throw new Error('Downloaded file is unexpectedly small');
      await writeFile(target, bytes);
      console.log('Prepared ' + file.name + ' (' + bytes.length.toLocaleString() + ' bytes).');
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error('Could not prepare ' + file.name + ': ' + String(lastError));
}

try {
  await mkdir(destination, { recursive: true });
  for (const file of files) await download(file);
  console.log('Stockfish 19 Lite assets are ready (only the 1.8 MB Lite engine is downloaded).');
} catch (error) {
  if (required) throw error;
  console.warn('Stockfish assets were not downloaded during dependency installation. The app preview can still start; computer play and engine analysis need a successful asset download. ' + String(error));
}
