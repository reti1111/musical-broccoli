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
};

const scope = self as unknown as EngineWorkerScope;
const pending: string[] = [];
let devEngine: DevEngine | null = null;
let liteWorker: Worker | null = null;
let devReady = false;
let fallbackStarted = false;
let devStartRequested = false;
let initTimer: ReturnType<typeof setTimeout> | null = null;

function sendStatus(message: string) {
  scope.postMessage('info string Veyra engine: ' + message);
}

function flushPendingToDev() {
  if (!devEngine || !devReady) return;
  for (const command of pending.splice(0)) devEngine.uci(command);
}

function startLiteFallback(reason: string) {
  if (fallbackStarted) return;
  fallbackStarted = true;
  devEngine = null;
  if (initTimer) clearTimeout(initTimer);
  initTimer = null;

  try {
    const liteUrl = new URL(import.meta.env.BASE_URL + 'stockfish/stockfish-19-lite-single.js', self.location.origin);
    liteWorker = new Worker(liteUrl, { type: 'classic' });
    liteWorker.onmessage = event => scope.postMessage(String(event.data ?? ''));
    liteWorker.onerror = () => sendStatus('Stockfish 19 Lite yedeği de başlatılamadı.');
    liteWorker.onmessageerror = () => sendStatus('Stockfish 19 Lite yanıtı okunamadı.');
    sendStatus('Stockfish Dev kullanılamadı; Stockfish 19 Lite otomatik yedeği etkin. Neden: ' + reason);
    for (const command of pending.splice(0)) liteWorker.postMessage(command);
  } catch (error) {
    sendStatus('İki motor da başlatılamadı: ' + String(error));
  }
}

async function startDev() {
  if (fallbackStarted || devReady) return;
  if (!scope.crossOriginIsolated) {
    startLiteFallback('Tarayıcı cross-origin isolation sağlamıyor.');
    return;
  }

  initTimer = setTimeout(() => {
    startLiteFallback('Stockfish Dev başlatma zaman aşımı.');
  }, 25000);

  try {
    const moduleUrl = new URL(import.meta.env.BASE_URL + 'stockfish/sf_dev.js', self.location.origin);
    const module = await import(/* @vite-ignore */ moduleUrl.href) as { default: (options?: unknown) => Promise<DevEngine> };
    const engine = await module.default();
    if (fallbackStarted) return;

    engine.listen = line => scope.postMessage(line);
    engine.onError = message => {
      if (!devReady) startLiteFallback('Stockfish Dev yükleme hatası: ' + message);
      else sendStatus('Stockfish Dev bildirdi: ' + message);
    };

    const nnueFilename = engine.getRecommendedNnue(0);
    if (nnueFilename !== 'nn-bddd9d57eb87.nnue') {
      throw new Error('Beklenmeyen NNUE eşleşmesi: ' + String(nnueFilename));
    }

    const nnueUrl = new URL(import.meta.env.BASE_URL + 'api/stockfish-nnue/' + nnueFilename, self.location.origin);
    const response = await fetch(nnueUrl, { cache: 'force-cache' });
    if (!response.ok) throw new Error('NNUE isteği HTTP ' + response.status);
    if (fallbackStarted) return;
    const network = await response.arrayBuffer();
    if (fallbackStarted) return;
    const digest = await crypto.subtle.digest('SHA-256', network);
    const checksum = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 12);
    if (checksum !== 'bddd9d57eb87') throw new Error('NNUE SHA-256 doğrulaması başarısız.');

    if (fallbackStarted) return;
    engine.setNnueBuffer(new Uint8Array(network), 0);
    if (fallbackStarted) return;

    devEngine = engine;
    devReady = true;
    if (initTimer) clearTimeout(initTimer);
    initTimer = null;
    sendStatus('Stockfish Dev dev-20261121-1c6f497a hazır; eşleşen NNUE doğrulandı.');
    flushPendingToDev();
  } catch (error) {
    startLiteFallback(error instanceof Error ? error.message : String(error));
  }
}

scope.onmessage = event => {
  const command = String(event.data ?? '');
  // Engine selection must arrive before UCI traffic; defer expensive Dev startup until requested.
  if (command === 'veyra-engine lite') {
    devStartRequested = true;
    startLiteFallback('Kullanıcı Stockfish 19 Lite motorunu seçti.');
    return;
  }
  if (command === 'veyra-engine auto') {
    if (!devStartRequested && !fallbackStarted) {
      devStartRequested = true;
      void startDev();
    }
    return;
  }
  if (liteWorker) {
    liteWorker.postMessage(command);
    return;
  }
  if (devEngine && devReady) {
    devEngine.uci(command);
    return;
  }
  pending.push(command);
};
