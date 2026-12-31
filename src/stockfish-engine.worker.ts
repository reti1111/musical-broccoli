import { createUciHandshake } from './stockfish-uci-handshake.mjs';
/// <reference types="vite/client" />
type DevEngine = {
  uci(command: string): void;
  setNnueBuffer(data: Uint8Array, index?: number): void;
  getRecommendedNnue(index?: number): string | undefined;
  listen: (data: string) => void;
  onError: (message: string) => void;
};
type EngineWorkerScope = {
  onmessage: ((event: MessageEvent<string>) => void) | null;
  postMessage(message: string): void;
  crossOriginIsolated?: boolean;
  location: Location;
};
type PackagedEngine = 'lite-single' | 'lite-mt' | 'asm';
const scope = self as unknown as EngineWorkerScope;
const pending: string[] = [];
let devEngine: DevEngine | null = null;
let packagedWorker: Worker | null = null;
let devReady = false;
let fallbackStarted = false;
let devStartRequested = false;
let initTimer: ReturnType<typeof setTimeout> | null = null;
let handshakeTimer: ReturnType<typeof setTimeout> | null = null;
const devHandshake = createUciHandshake();
function sendStatus(message: string) { scope.postMessage('info string Veyra engine: ' + message); }
function flushPendingToDev() {
  if (!devEngine) return;
  for (const command of pending.splice(0)) devEngine.uci(command);
}
function handleDevHandshakeLine(line: string) {
  const transition = devHandshake.accept(line);
  if (transition?.command) sendStatus('Stockfish Dev UCI isteği alındı: ' + transition.command + '.');
  if (transition?.ready) {
    devReady = true;
    if (handshakeTimer) clearTimeout(handshakeTimer);
    handshakeTimer = null;
    if (initTimer) clearTimeout(initTimer);
    initTimer = null;
    sendStatus('Stockfish Dev dev-20261121-1c6f497a UCI ve NNUE hazır; uciok/readyok alındı.');
    flushPendingToDev();
  }
}
function startPackagedEngine(engine: PackagedEngine, reason: string) {
  if (fallbackStarted || packagedWorker) return;
  if (engine === 'lite-mt' && !scope.crossOriginIsolated) {
    sendStatus('Lite çoklu iş parçacığı için cross-origin isolation gerekli; tek iş parçacıklı Lite kullanılıyor.');
    engine = 'lite-single';
  }
  fallbackStarted = true;
  devEngine = null;
  devReady = false;
  if (initTimer) clearTimeout(initTimer);
  initTimer = null;
  if (handshakeTimer) clearTimeout(handshakeTimer);
  handshakeTimer = null;
  devHandshake.reset();
  const filename = engine === 'lite-mt' ? 'stockfish-19-lite.js'
    : engine === 'asm' ? 'stockfish-19-asm.js' : 'stockfish-19-lite-single.js';
  try {
    const url = new URL(import.meta.env.BASE_URL + 'stockfish/' + filename, scope.location.origin);
    packagedWorker = new Worker(url, { type: 'classic' });
    packagedWorker.onmessage = event => scope.postMessage(String(event.data ?? ''));
    packagedWorker.onerror = event => sendStatus('Stockfish 19 motor hatası: ' + (event.message || 'bilinmeyen hata'));
    packagedWorker.onmessageerror = () => sendStatus('Stockfish 19 yanıtı okunamadı.');
    const label = engine === 'lite-mt' ? 'Lite Çoklu İş Parçacığı'
      : engine === 'asm' ? 'ASM-JS uyumluluk motoru' : 'Lite Tek İş Parçacığı';
    sendStatus(label + ' başlatıldı. ' + reason);
    for (const command of pending.splice(0)) packagedWorker.postMessage(command);
  } catch (error) { sendStatus('Stockfish 19 başlatılamadı: ' + String(error)); }
}
function startLiteFallback(reason: string) {
  // If Dev had already consumed the parent's `uci`, restart that handshake on Lite.
  if (devEngine) pending.unshift('uci');
  startPackagedEngine('lite-single', 'Otomatik yedek. Neden: ' + reason);
}
async function startDev() {
  if (fallbackStarted || devReady) return;
  if (!scope.crossOriginIsolated) { startLiteFallback('Tarayıcı cross-origin isolation sağlamıyor.'); return; }
  initTimer = setTimeout(() => startLiteFallback('Stockfish Dev başlatma zaman aşımı.'), 25000);
  try {
    const moduleUrl = new URL(import.meta.env.BASE_URL + 'stockfish/sf_dev.js', scope.location.origin);
    const module = await import(/* @vite-ignore */ moduleUrl.href) as { default: (options?: unknown) => Promise<DevEngine> };
    const engine = await module.default();
    if (fallbackStarted) return;
    engine.listen = line => {
      handleDevHandshakeLine(String(line).trim());
      // The parent UCI client owns the handshake and must receive uciok/readyok.
      scope.postMessage(line);
    };
    engine.onError = message => {
      startLiteFallback('Stockfish Dev çalışma hatası: ' + message);
    };
    const nnueFilename = engine.getRecommendedNnue(0);
    if (nnueFilename !== 'nn-bddd9d57eb87.nnue') throw new Error('Beklenmeyen NNUE eşleşmesi: ' + String(nnueFilename));
    const nnueUrl = new URL(import.meta.env.BASE_URL + 'api/stockfish-nnue/' + nnueFilename, scope.location.origin);
    const response = await fetch(nnueUrl, { cache: 'force-cache' });
    if (!response.ok) throw new Error('NNUE isteği HTTP ' + response.status);
    if (fallbackStarted) return;
    const network = await response.arrayBuffer();
    if (fallbackStarted) return;
    const digest = await crypto.subtle.digest('SHA-256', network);
    const checksum = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (checksum !== 'bddd9d57eb87bf09a6c4e1a3b3f1cc18855c83ee45fdbe18018ac3763b56b38e') throw new Error('NNUE tam SHA-256 doğrulaması başarısız.');
    if (fallbackStarted) return;
    engine.setNnueBuffer(new Uint8Array(network), 0);
    if (fallbackStarted) return;
    devEngine = engine;
    devHandshake.start();
    handshakeTimer = setTimeout(() => startLiteFallback('Stockfish Dev UCI el sıkışması zaman aşımı (uciok/readyok alınamadı).'), 12000);
    sendStatus('NNUE doğrulandı; Stockfish Dev UCI el sıkışması başlatılıyor.');
    flushPendingToDev();
  } catch (error) { startLiteFallback(error instanceof Error ? error.message : String(error)); }
}
scope.onmessage = event => {
  const command = String(event.data ?? '');
  if (command === 'veyra-engine lite') { startPackagedEngine('lite-single', 'Lite tek iş parçacığı seçildi.'); return; }
  if (command === 'veyra-engine lite-mt') { startPackagedEngine('lite-mt', 'Lite çoklu iş parçacığı seçildi.'); return; }
  if (command === 'veyra-engine asm') { startPackagedEngine('asm', 'ASM-JS uyumluluk motoru seçildi.'); return; }
  if (command === 'veyra-engine auto') {
    if (!devStartRequested && !fallbackStarted) { devStartRequested = true; void startDev(); }
    return;
  }
  if (packagedWorker) { packagedWorker.postMessage(command); return; }
  if (devEngine) { devEngine.uci(command); return; }
  pending.push(command);
};
