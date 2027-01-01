import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Stockfish 20 Dev is clearly identified in Analysis Studio and isolated in a dedicated module worker', () => {
  const studio = read('src/AnalysisStudio.tsx');
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(studio.includes('STOCKFISH 20 DEV / 19 LITE'));
  assert.ok(studio.includes('dev-20261121-1c6f497a'));
  assert.ok(studio.includes('VEYRA CHESS ANALYSIS · 0.28.1'));
  assert.ok(studio.includes('Stockfish 20 Dev → Stockfish 19 Lite'));
  assert.ok(studio.includes("new Worker(new URL('./stockfish-engine.worker.ts',import.meta.url),{type:'module'})"));
  assert.ok(worker.includes("import.meta.env.BASE_URL + 'stockfish/sf_dev.js'"));
  assert.ok(worker.includes('crossOriginIsolated'));
  assert.ok(worker.includes("if (command === 'veyra-engine auto')"));
  assert.ok(!worker.trimEnd().endsWith('void startDev();'));
});

test('Stockfish Dev only starts after its exact matching NNUE is fetched and checksum-verified', () => {
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(worker.includes("nn-bddd9d57eb87.nnue"));
  assert.ok(worker.includes("checksum !== 'bddd9d57eb87bf09a6c4e1a3b3f1cc18855c83ee45fdbe18018ac3763b56b38e'"));
  assert.ok(worker.includes("join('');"));
  assert.ok(!worker.includes(".slice(0, 12)"));
  assert.equal('bddd9d57eb87bf09a6c4e1a3b3f1cc18855c83ee45fdbe18018ac3763b56b38e'.length, 64);
  assert.ok(worker.includes('engine.setNnueBuffer(new Uint8Array(network), 0)'));
  assert.ok(worker.includes('engine.getRecommendedNnue(0)'));
});

test('Stockfish Dev is not marked ready until both UCI handshake responses arrive', () => {
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(worker.includes("import { createUciHandshake } from './stockfish-uci-handshake.mjs'"));
  assert.ok(worker.includes('devHandshake.accept(line)'));
  assert.ok(worker.includes('flushPendingToDev();'));
  assert.ok(worker.includes("transition?.command"));
  assert.ok(worker.includes("transition?.ready"));
  assert.ok(worker.includes("devReady = true;"));
  assert.ok(worker.includes("Stockfish Dev UCI el sıkışması zaman aşımı"));
  assert.ok(worker.includes("uciok/readyok alınamadı"));
  assert.ok(worker.includes('parent UCI client owns the handshake'));
  assert.ok(worker.includes('scope.postMessage(line);'));
  assert.ok(worker.includes("startLiteFallback('Stockfish Dev çalışma hatası: ' + message)"));
});

test('Stockfish Dev initialization failures fall back to the existing Stockfish 19 Lite worker', () => {
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(worker.includes('startLiteFallback'));
  assert.ok(worker.includes("'stockfish-19-lite-single.js'"));
  assert.ok(worker.includes('pending.splice(0)'));
  assert.ok(worker.includes('25000'));
});

test('the NNUE Pages Function only proxies the pinned network and returns same-origin resources', () => {
  const route = read('functions/api/stockfish-nnue/[filename].ts');
  assert.ok(route.includes("filename !== 'nn-bddd9d57eb87.nnue'"));
  assert.ok(route.includes('tests.stockfishchess.org/api/nn/'));
  assert.ok(route.includes("'Cross-Origin-Resource-Policy': 'same-origin'"));
  assert.ok(route.includes("'Cache-Control': 'public, max-age=31536000, immutable'"));
});

test('Stockfish 19 Lite threaded and ASM-JS browser assets are pinned to the upstream v19.0.2 release', () => {
  const copy = read('scripts/copy-stockfish.mjs');
  assert.ok(copy.includes('v19.0.2/stockfish-19-lite.js'));
  assert.ok(copy.includes('v19.0.2/stockfish-19-lite.wasm'));
  assert.ok(copy.includes('v19.0.2/stockfish-19-asm.js'));
  assert.ok(copy.includes('size: 1697617'));
  assert.ok(copy.includes('size: 3155722'));
});

test('Stockfish 20 development package is pinned to the build that matches the NNUE', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies['@lichess-org/stockfish-web'], '0.6.1');
});


test('analysis worker startup timeout allows Dev NNUE initialization and Lite fallback to finish', () => {
  const studio = read('src/AnalysisStudio.tsx');
  assert.ok(studio.includes('55000+seconds*1000'));
  assert.ok(studio.includes('Math.min(240000,55000+positions.length*1500)'));
});

test('analysis screen can explicitly select Stockfish 19 Lite while automatic mode keeps Dev-to-Lite fallback', () => {
  const studio = read('src/AnalysisStudio.tsx');
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(studio.includes("'auto'|'lite'|'lite-mt'|'asm'"));
  assert.ok(studio.includes('Stockfish 19 Lite · Çoklu iş parçacığı'));
  assert.ok(studio.includes('Stockfish 19 ASM-JS'));
  assert.ok(studio.includes("worker.postMessage('veyra-engine '+engineMode)"));
  assert.ok(worker.includes("command === 'veyra-engine lite'"));
  assert.ok(worker.includes("command === 'veyra-engine lite-mt'"));
  assert.ok(worker.includes("command === 'veyra-engine asm'"));
  assert.ok(worker.includes("'stockfish-19-lite.js'"));
  assert.ok(worker.includes("'stockfish-19-asm.js'"));
  assert.ok(worker.includes("engine === 'lite-mt' && !scope.crossOriginIsolated"));
  assert.ok(worker.includes("startPackagedEngine('lite-single', 'Lite tek iş parçacığı seçildi.')"));
  assert.ok(worker.includes('devStartRequested'));
  assert.ok(worker.includes('if (fallbackStarted) return;'));
});

test('engine depth, time, MultiPV, eval bar and arrows are controlled inside Analysis Studio, not global Settings', () => {
  const studio = read('src/AnalysisStudio.tsx');
  const settings = read('src/SettingsCenter.tsx');
  assert.ok(studio.includes('Motor modeli'));
  assert.ok(studio.includes('Değerlendirme çubuğu'));
  assert.ok(studio.includes('Motor okları'));
  assert.ok(studio.includes('Varyant sayısı'));
  assert.ok(!settings.includes("{section==='analysis'&&<>"));
  assert.ok(!settings.includes("id:'analysis',title:'Motor ve analiz'"));
});

test('analysis board supports legal native drag-and-drop moves and promotion selection', () => {
  const studio = read('src/AnalysisStudio.tsx');
  assert.ok(studio.includes("from './boardDrag'"));
  assert.ok(studio.includes('boardDrag.pieceProps'));
  assert.ok(studio.includes('boardDrag.squareProps'));
  assert.ok(studio.includes('shouldIgnoreClick'));
  assert.ok(studio.includes('const handleDrop='));
  assert.ok(studio.includes('setPromotion({from,to,color:piece.color})'));
});


test('analysis board uses a vertical Lichess-style evaluation rail without changing board width when hidden', () => {
  const studio = read('src/AnalysisStudio.tsx');
  const css = read('src/experience.css');
  assert.ok(studio.includes('analysis-board-with-eval'));
  assert.ok(studio.includes('analysis-vertical-eval'));
  assert.ok(studio.includes("visibility:uiSettings.showEvaluationBar?'visible':'hidden'"));
  assert.ok(css.includes('.analysis-vertical-eval'));
});

test('evaluation graph is interactive and jumps to the nearest recorded position', () => {
  const studio = read('src/AnalysisStudio.tsx');
  assert.ok(studio.includes('role="button" tabIndex={0}'));
  assert.ok(studio.includes('analysisSession.evaluationGraph.filter(item=>item.scoreWhite!==null)'));
  assert.ok(studio.includes('if(point)showHistoryPosition(point.ply)'));
});

test('analysis navigation includes Lichess-style J/K, Home/End, all-analysis and explorer shortcuts', () => {
  const studio = read('src/AnalysisStudio.tsx');
  assert.ok(studio.includes("key==='j'"));
  assert.ok(studio.includes("key==='k'"));
  assert.ok(studio.includes("key==='home'"));
  assert.ok(studio.includes("key==='end'"));
  assert.ok(studio.includes("key==='z'"));
  assert.ok(studio.includes('playExplorerMove(explorerResult.moves[0].uci)'));
});


test('Vercel preview provides cross-origin isolation and a pinned same-origin NNUE proxy', () => {
  const config = JSON.parse(read('vercel.json'));
  const headers = config.headers[0].headers;
  assert.ok(headers.some(header => header.key === 'Cross-Origin-Opener-Policy' && header.value === 'same-origin'));
  assert.ok(headers.some(header => header.key === 'Cross-Origin-Embedder-Policy' && header.value === 'require-corp'));
  const route = read('api/stockfish-nnue/[filename].js');
  assert.ok(route.includes("filename !== 'nn-bddd9d57eb87.nnue'"));
  assert.ok(route.includes('tests.stockfishchess.org/api/nn/'));
  assert.ok(route.includes("'Cross-Origin-Resource-Policy', 'same-origin'"));
  assert.ok(route.includes('Readable.fromWeb(upstream.body)'));
  assert.ok(!route.includes('upstream.arrayBuffer()'));
});

test('package version matches the current Stockfish 20 Dev changelog release', () => {
  const pkg = JSON.parse(read('package.json'));
  const changelog = read('CHANGELOG_0.27.0.md');
  assert.equal(pkg.version, '0.28.1');
  assert.ok(changelog.includes('# Veyra Chess 0.28.1 — Analysis Studio and Game Review 2.3'));
});


test('Stockfish Dev forwards UCI handshake responses and accepts parent options before readyok', () => {
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(worker.includes('handleDevHandshakeLine(String(line).trim());'));
  assert.ok(worker.includes('// The parent UCI client owns the handshake and must receive uciok/readyok.'));
  assert.ok(worker.includes('if (devEngine) { devEngine.uci(command); return; }'));
  assert.ok(worker.includes('if (!devEngine) return;'));
  assert.ok(worker.includes('devHandshake.start();'));
  assert.ok(worker.includes('flushPendingToDev();'));
});


test('Vite dev and preview servers provide COOP/COEP and a pinned NNUE streaming proxy', () => {
  const config = read('vite.config.ts');
  assert.ok(config.includes("'Cross-Origin-Opener-Policy': 'same-origin'"));
  assert.ok(config.includes("'Cross-Origin-Embedder-Policy': 'require-corp'"));
  assert.ok(config.includes("pathname.startsWith(nnuePrefix)"));
  assert.ok(config.includes("pathname !== nnuePrefix + 'nn-bddd9d57eb87.nnue'"));
  assert.ok(config.includes("https://tests.stockfishchess.org/api/nn/nn-bddd9d57eb87.nnue"));
  assert.ok(config.includes('expectedStockfishNnueBytes = 138360528'));
  assert.ok(config.includes('configureServer(server: any)'));
  assert.ok(config.includes('configurePreviewServer(server: any)'));
  assert.ok(config.includes('Readable.fromWeb'));
});


test('Stockfish Lite fallback restarts the parent UCI handshake if Dev already consumed uci', () => {
  const worker = read('src/stockfish-engine.worker.ts');
  assert.ok(worker.includes("if (devEngine) pending.unshift('uci');"));
  assert.ok(worker.includes('devReady = false;'));
});
