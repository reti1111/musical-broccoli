import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const packageRoot = join(root, '..', 'node_modules', '@hum2a', 'stockfish-studio');
const engineRoot = join(packageRoot, 'engine');
const devPackageRoot = join(root, '..', 'node_modules', '@lichess-org', 'stockfish-web');
const destination = join(root, '..', 'public', 'stockfish');
const required = process.argv.includes('--required');

const files = [
  {
    name: 'stockfish-19-lite-single.js',
    source: join(engineRoot, 'stockfish-19-lite-single.js'),
    size: 28230,
    sha256: 'ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a',
  },
  {
    name: 'stockfish-19-lite-single.wasm',
    source: join(engineRoot, 'stockfish-19-lite-single.wasm'),
    size: 1845971,
    sha256: 'ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de',
  },
  {
    name: 'sf_dev.js',
    source: join(devPackageRoot, 'sf_dev.js'),
    minimumSize: 1000,
  },
  {
    name: 'sf_dev.wasm',
    source: join(devPackageRoot, 'sf_dev.wasm'),
    minimumSize: 500000,
  },
  { name: 'stockfish-19-lite.js', source: join(destination, 'stockfish-19-lite.js'), size: 33556, downloadUrl: 'https://github.com/nmrugg/stockfish.js/releases/download/v19.0.2/stockfish-19-lite.js' },
  { name: 'stockfish-19-lite.wasm', source: join(destination, 'stockfish-19-lite.wasm'), size: 1697617, downloadUrl: 'https://github.com/nmrugg/stockfish.js/releases/download/v19.0.2/stockfish-19-lite.wasm' },
  { name: 'stockfish-19-asm.js', source: join(destination, 'stockfish-19-asm.js'), size: 3155722, downloadUrl: 'https://github.com/nmrugg/stockfish.js/releases/download/v19.0.2/stockfish-19-asm.js' },
  { name: 'StockfishWeb-COPYING.txt', source: join(packageRoot, 'LICENSE'), minimumSize: 30000 },
  { name: 'Copying.txt', source: join(packageRoot, 'LICENSE'), minimumSize: 30000 },
  { name: 'NOTICE.txt', source: join(packageRoot, 'NOTICE'), minimumSize: 1000 },
];

try {
  await mkdir(destination, { recursive: true });
  for (const file of files) {
    let sourceBytes;\n    try { sourceBytes = await readFile(file.source); } catch (error) {\n      if (!file.downloadUrl) throw error;\n      console.log('Downloading pinned ' + file.name + ' from Stockfish.js v19.0.2…');\n      const response = await fetch(file.downloadUrl, { signal: AbortSignal.timeout(120000) });\n      if (!response.ok) throw new Error(file.name + ' download failed: HTTP ' + response.status);\n      sourceBytes = Buffer.from(await response.arrayBuffer());\n      if (sourceBytes.length !== file.size) throw new Error(file.name + ' download size mismatch: ' + sourceBytes.length);\n      await writeFile(file.source, sourceBytes);\n    }
    // The npm tarball normalizes the worker script to CRLF; restore upstream LF bytes before hash verification.
    const bytes = file.downloadUrl ? sourceBytes : file.name.endsWith('.js')
      ? Buffer.from(sourceBytes.toString('utf8').replace(/\r\n/g, '\n'))
      : sourceBytes;
    if (file.size && bytes.length !== file.size) {
      throw new Error(file.name + ' has unexpected size: ' + bytes.length);
    }
    if (file.minimumSize && bytes.length < file.minimumSize) {
      throw new Error(file.name + ' is unexpectedly small: ' + sourceBytes.length + ' bytes (minimum ' + file.minimumSize + ')');
    }
    if (file.name.endsWith('.wasm')) {
      const hasWasmMagic = bytes.length >= 8 && bytes.subarray(0, 4).equals(Buffer.from([0x00, 0x61, 0x73, 0x6d]));
      if (!hasWasmMagic || !WebAssembly.validate(bytes)) {
        throw new Error(file.name + ' is not a valid WebAssembly module');
      }
    }
    if (file.sha256) {
      const digest = createHash('sha256').update(bytes).digest('hex');
      if (digest !== file.sha256) throw new Error(file.name + ' SHA-256 integrity check failed');
    }
    await writeFile(join(destination, file.name), bytes);
    console.log('Prepared ' + file.name + ' (' + bytes.length.toLocaleString() + ' bytes).');
  }
  console.log('Stockfish 19 Lite assets are ready. Stockfish 19 Lite fallback and the pinned Stockfish Dev WebAssembly assets are ready.');
} catch (error) {
  if (required) throw error;
  console.warn('Stockfish assets could not be prepared during postinstall. The app shell can still start; computer play and Stockfish analysis require the engine files. ' + String(error));
}
