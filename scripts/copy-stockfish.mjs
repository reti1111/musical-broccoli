import { mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const packageRoot = join(root, '..', 'node_modules', 'stockfish');
const destination = join(root, '..', 'public', 'stockfish');

await mkdir(destination, { recursive: true });
const files = [
  'bin/stockfish-19-lite-single.js',
  'bin/stockfish-19-lite-single.wasm',
  'Copying.txt',
];
for (const file of files) {
  const source = join(packageRoot, file);
  const target = join(destination, file.split('/').at(-1));
  try {
    await copyFile(source, target);
  } catch (error) {
    throw new Error(`Stockfish package file missing: ${file}. Run npm install before building.`, { cause: error });
  }
}
console.log('Stockfish 19 Lite single-threaded WASM assets copied to public/stockfish.');
