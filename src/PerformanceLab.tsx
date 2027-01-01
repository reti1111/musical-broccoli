import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { getHeapSnapshot, getPerformanceCapabilities } from './performanceProfile.mjs';

type ProbeResult = {
  startupMs: number;
  firstMoveMs: number;
  stopResponseMs: number;
  engine: string;
  heapBefore: number | null;
  heapAfter: number | null;
  completedAt: string;
};

function heapMb(value: number | null) {
  return value === null ? 'Tarayıcı paylaşmıyor' : (value / 1024 / 1024).toFixed(1) + ' MB';
}

export default function PerformanceLab() {
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [benchmarkMs, setBenchmarkMs] = useState<number | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const timerRef = useRef<number | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const readyAtRef = useRef(0);
  const firstGoAtRef = useRef(0);
  const stopAtRef = useRef(0);
  const phaseRef = useRef<'uci' | 'ready' | 'first-move' | 'stop-move'>('uci');
  const heapBeforeRef = useRef<number | null>(null);
  const engineNameRef = useRef('Stockfish 19 Lite · tek iş parçacığı');

  const capabilities = getPerformanceCapabilities(
    typeof navigator === 'undefined' ? {} : navigator,
    {
      crossOriginIsolated: typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated,
      sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
      webAssembly: typeof WebAssembly !== 'undefined',
      worker: typeof Worker !== 'undefined',
      ...getHeapSnapshot(typeof performance === 'undefined' ? {} : performance),
    },
  );

  const cleanup = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (stopTimerRef.current !== null) window.clearTimeout(stopTimerRef.current);
    timerRef.current = null;
    stopTimerRef.current = null;
  };

  useEffect(() => cleanup, []);

  const runEngineProbe = () => {
    cleanup();
    setError('');
    setResult(null);
    setRunning(true);
    startedAtRef.current = performance.now();
    heapBeforeRef.current = getHeapSnapshot(performance)?.usedJSHeapSize ?? null;
    phaseRef.current = 'uci';
    engineNameRef.current = 'Stockfish 19 Lite · tek iş parçacığı';
    let worker: Worker;
    try {
      worker = new Worker(import.meta.env.BASE_URL + 'stockfish/stockfish-19-lite-single.js');
      workerRef.current = worker;
    } catch (cause) {
      setRunning(false);
      setError('Motor Worker başlatılamadı: ' + String(cause));
      return;
    }
    timerRef.current = window.setTimeout(() => {
      setError('Motor testi 25 saniyede tamamlanmadı. Motor dosyalarını veya tarayıcı desteğini kontrol et.');
      setRunning(false);
      cleanup();
    }, 25000);
    worker.onerror = event => {
      setError('Stockfish Worker hatası: ' + (event.message || 'bilinmeyen hata'));
      setRunning(false);
      cleanup();
    };
    worker.onmessage = event => {
      const line = String(event.data ?? '').trim();
      if (line.startsWith('info string Veyra engine:')) {
        engineNameRef.current = line.slice('info string Veyra engine:'.length).trim();
        return;
      }
      if (line === 'uciok' && phaseRef.current === 'uci') {
        worker.postMessage('setoption name Threads value 1');
        worker.postMessage('setoption name Hash value 16');
        worker.postMessage('isready');
        phaseRef.current = 'ready';
        return;
      }
      if (line === 'readyok' && phaseRef.current === 'ready') {
        readyAtRef.current = performance.now();
        phaseRef.current = 'first-move';
        firstGoAtRef.current = performance.now();
        worker.postMessage('position startpos');
        worker.postMessage('go depth 8 movetime 1200');
        return;
      }
      if (line.startsWith('bestmove ') && phaseRef.current === 'first-move') {
        const firstMoveMs = performance.now() - firstGoAtRef.current;
        phaseRef.current = 'stop-move';
        worker.postMessage('position startpos');
        worker.postMessage('go infinite');
        stopTimerRef.current = window.setTimeout(() => {
          stopAtRef.current = performance.now();
          worker.postMessage('stop');
        }, 300);
        const startupMs = readyAtRef.current - startedAtRef.current;
        (worker as Worker & { __probeFirstMoveMs?: number; __probeStartupMs?: number }).__probeFirstMoveMs = firstMoveMs;
        (worker as Worker & { __probeFirstMoveMs?: number; __probeStartupMs?: number }).__probeStartupMs = startupMs;
        return;
      }
      if (line.startsWith('bestmove ') && phaseRef.current === 'stop-move') {
        const now = performance.now();
        const activeWorker = worker as Worker & { __probeFirstMoveMs?: number; __probeStartupMs?: number };
        const heapAfter = getHeapSnapshot(performance)?.usedJSHeapSize ?? null;
        setResult({
          startupMs: Math.round(activeWorker.__probeStartupMs ?? 0),
          firstMoveMs: Math.round(activeWorker.__probeFirstMoveMs ?? 0),
          stopResponseMs: Math.round(now - stopAtRef.current),
          engine: engineNameRef.current,
          heapBefore: heapBeforeRef.current,
          heapAfter,
          completedAt: new Date().toLocaleTimeString('tr-TR'),
        });
        setRunning(false);
        cleanup();
      }
    };
    worker.postMessage('uci');
  };

  const runRulesBenchmark = () => {
    const start = performance.now();
    let positions = 0;
    for (let index = 0; index < 120; index += 1) {
      const game = new Chess();
      for (let ply = 0; ply < 12 && !game.isGameOver(); ply += 1) {
        const moves = game.moves();
        if (!moves.length) break;
        game.move(moves[(index + ply) % moves.length]);
        positions += 1;
      }
    }
    setBenchmarkMs(Math.round(performance.now() - start));
  };

  return <section className="performance-lab">
    <header className="performance-lab-header">
      <div><span>VEYRA CHESS · DEVICE DIAGNOSTICS</span><h2>Performance Lab</h2><p>Ölçümleri bu cihazda, yalnızca sen başlattığında çalıştırır. Sonuçlar sunucuya gönderilmez.</p></div>
      <span className="performance-lab-mark">⌁</span>
    </header>
    <div className="performance-capability-grid">
      <article><small>İŞLEMCİ İPUCU</small><b>{capabilities.logicalCores ?? '—'}</b><span>mantıksal çekirdek</span></article>
      <article><small>BELLEK İPUCU</small><b>{capabilities.deviceMemoryGb ? capabilities.deviceMemoryGb + ' GB' : '—'}</b><span>tarayıcı tahmini · fiziksel ölçüm değil</span></article>
      <article><small>WASM / WORKER</small><b>{capabilities.webAssembly && capabilities.worker ? 'Hazır' : 'Sınırlı'}</b><span>tarayıcı desteği</span></article>
      <article><small>İZOLASYON</small><b>{capabilities.crossOriginIsolated ? 'Açık' : 'Kapalı'}</b><span>SharedArrayBuffer: {capabilities.sharedArrayBuffer ? 'evet' : 'hayır'}</span></article>
    </div>
    <div className="performance-lab-actions">
      <button type="button" onClick={runEngineProbe} disabled={running}>{running ? 'Stockfish ölçülüyor…' : 'Stockfish performans testi başlat'}</button>
      <button type="button" className="secondary" onClick={runRulesBenchmark}>Satranç kuralları testi</button>
    </div>
    {error && <p role="alert" className="performance-lab-error">{error}</p>}
    {running && <p role="status" className="performance-lab-status">Motor açılışı, ilk hamle ve durdurma yanıtı ölçülüyor. Test bitene kadar sekmeyi kapatma.</p>}
    {result && <div className="performance-result">
      <div className="performance-result-heading"><b>SON MOTOR ÖLÇÜMÜ</b><small>{result.completedAt} · {result.engine}</small></div>
      <div className="performance-capability-grid">
        <article><small>MOTOR AÇILIŞI</small><b>{result.startupMs} ms</b><span>UCI hazır yanıtına kadar</span></article>
        <article><small>İLK HAMLE</small><b>{result.firstMoveMs} ms</b><span>derinlik 8 · en çok 1,2 sn hedefi</span></article>
        <article><small>STOP YANITI</small><b>{result.stopResponseMs} ms</b><span>arama durdurma gecikmesi</span></article>
        <article><small>JS HEAP</small><b>{heapMb(result.heapAfter)}</b><span>önce: {heapMb(result.heapBefore)} · yalnızca destekleyen tarayıcılar</span></article>
      </div>
    </div>}
    {benchmarkMs !== null && <p className="performance-lab-status">Satranç kuralları mikro testi: 120 kısa oyun, {benchmarkMs} ms. Bu Stockfish gücü veya Elo ölçümü değildir.</p>}
    <div className="performance-lab-note"><b>Ölçüm sınırları</b><p>Donanım çekirdek ve bellek değerleri tarayıcının sağladığı ipuçlarıdır. JS heap yalnızca bazı Chromium sürümlerinde görünür; WASM belleğinin tamamını göstermez. Tek test sonucu gerçek oyun performansı veya Elo değildir.</p></div>
  </section>;
}
