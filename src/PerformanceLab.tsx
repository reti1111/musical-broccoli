import { useEffect, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { compactArchive } from './archiveStorage.mjs';
import { getHeapSnapshot, getPerformanceCapabilities } from './performanceProfile.mjs';

type ProbeResult = {
  startupMs: number;
  firstMoveMs: number;
  stopResponseMs: number;
  mainThreadLongTasks: number | null;
  engine: string;
  heapBefore: number | null;
  heapAfter: number | null;
  completedAt: string;
};
type ArchiveProbe = { requested: number; retained: number; elapsedMs: number; pgnCharacters: number };
type StorageProbe = { usage: number | null; quota: number | null; cacheCount: number; indexedDb: boolean; completedAt: string };
type PageLoadProbe = { domContentLoadedMs: number; loadMs: number };

function heapMb(value: number | null) {
  return value === null ? 'Tarayıcı paylaşmıyor' : (value / 1024 / 1024).toFixed(1) + ' MB';
}
function formatBytes(value: number | null) {
  if (value === null) return '—';
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB';
  return (value / 1024 / 1024).toFixed(1) + ' MB';
}

export default function PerformanceLab() {
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [benchmarkMs, setBenchmarkMs] = useState<number | null>(null);
  const [archiveProbe, setArchiveProbe] = useState<ArchiveProbe | null>(null);
  const [archiveRunning, setArchiveRunning] = useState(false);
  const [storageProbe, setStorageProbe] = useState<StorageProbe | null>(null);
  const [pageLoad, setPageLoad] = useState<PageLoadProbe | null>(null);
  const [reportNotice, setReportNotice] = useState('');
  const workerRef = useRef<Worker | null>(null);
  const timerRef = useRef<number | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const observerRef = useRef<PerformanceObserver | null>(null);
  const longTaskCountRef = useRef(0);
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

  useEffect(() => {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (navigation) {
      setPageLoad({
        domContentLoadedMs: Math.round(navigation.domContentLoadedEventEnd),
        loadMs: Math.round(navigation.loadEventEnd),
      });
    }
  }, []);

  const cleanup = () => {
    workerRef.current?.terminate();
    workerRef.current = null;
    observerRef.current?.disconnect();
    observerRef.current = null;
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
    longTaskCountRef.current = 0;
    if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
      try {
        observerRef.current = new PerformanceObserver(list => {
          longTaskCountRef.current += list.getEntries().length;
        });
        observerRef.current.observe({ type: 'longtask', buffered: false });
      } catch {
        observerRef.current = null;
      }
    }
    phaseRef.current = 'uci';
    engineNameRef.current = 'Stockfish 19 Lite · tek iş parçacığı';
    let worker: Worker;
    try {
      worker = new Worker(import.meta.env.BASE_URL + 'stockfish/stockfish-19-lite-single.js');
      workerRef.current = worker;
    } catch (cause) {
      setRunning(false);
      setError('Motor Worker başlatılamadı: ' + String(cause));
      cleanup();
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
        const mainThreadLongTasks = observerRef.current ? longTaskCountRef.current : null;
        setResult({
          startupMs: Math.round(activeWorker.__probeStartupMs ?? 0),
          firstMoveMs: Math.round(activeWorker.__probeFirstMoveMs ?? 0),
          stopResponseMs: Math.round(now - stopAtRef.current),
          mainThreadLongTasks,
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

  const runArchiveBenchmark = async () => {
    setError('');
    setArchiveRunning(true);
    const started = performance.now();
    const entries = [];
    for (let index = 0; index < 1200; index += 1) {
      if (index > 0 && index % 100 === 0) await new Promise(resolve => window.setTimeout(resolve, 0));
      const game = new Chess();
      for (let ply = 0; ply < 10 && !game.isGameOver(); ply += 1) {
        const moves = game.moves();
        if (!moves.length) break;
        game.move(moves[(index * 31 + ply * 17) % moves.length]);
      }
      game.setHeader('Event', 'Veyra Performance Probe ' + index);
      const pgn = game.pgn();
      entries.push({
        id: index + 1,
        pgn,
        result: game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : '*',
        date: '2027-01-01T00:00:00.000Z',
        moves: game.history().length,
      });
    }
    const normalized = compactArchive(entries, 5000, 25_000_000);
    const elapsedMs = Math.round(performance.now() - started);
    setArchiveProbe({
      requested: entries.length,
      retained: normalized.length,
      elapsedMs,
      pgnCharacters: normalized.reduce((sum, entry) => sum + entry.pgn.length, 0),
    });
    setArchiveRunning(false);
  };

  const runStorageProbe = async () => {
    setError('');
    try {
      const estimate = await navigator.storage?.estimate?.();
      const cacheNames = typeof caches !== 'undefined' ? await caches.keys() : [];
      setStorageProbe({
        usage: typeof estimate?.usage === 'number' ? estimate.usage : null,
        quota: typeof estimate?.quota === 'number' ? estimate.quota : null,
        cacheCount: cacheNames.length,
        indexedDb: typeof indexedDB !== 'undefined',
        completedAt: new Date().toLocaleTimeString('tr-TR'),
      });
    } catch (cause) {
      setError('Depolama bilgisi okunamadı: ' + String(cause));
    }
  };

  const downloadReport = () => {
    const report = {
      app: 'VEYRA CHESS Performance Lab',
      createdAt: new Date().toISOString(),
      measurements: { pageLoad, stockfish: result, rulesBenchmarkMs: benchmarkMs, archiveProbe, storageProbe },
      browserHints: {
        logicalCores: capabilities.logicalCores,
        deviceMemoryGb: capabilities.deviceMemoryGb,
        tier: capabilities.tier,
        webAssembly: capabilities.webAssembly,
        worker: capabilities.worker,
        crossOriginIsolated: capabilities.crossOriginIsolated,
        sharedArrayBuffer: capabilities.sharedArrayBuffer,
      },
      lastError: error || null,
      privacy: 'Generated locally on request; not uploaded by Veyra.',
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'veyra-performance-report.json';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setReportNotice('Performans raporu bu cihaza indirildi; sunucuya gönderilmedi.');
  };

  return <section className="performance-lab">
    <header className="performance-lab-header">
      <div><span>VEYRA CHESS · DEVICE DIAGNOSTICS</span><h2>Performance Lab</h2><p>Ölçümler yalnızca sen başlattığında bu cihazda çalışır. Sonuçlar otomatik olarak sunucuya gönderilmez.</p></div>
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
      <button type="button" className="secondary" onClick={() => void runArchiveBenchmark()} disabled={archiveRunning}>{archiveRunning ? 'PGN arşivi ölçülüyor…' : '1.200 PGN arşiv testi'}</button>
      <button type="button" className="secondary" onClick={() => void runStorageProbe()}>Çevrimdışı depolamayı ölç</button>
      <button type="button" className="secondary" onClick={downloadReport}>Performans raporunu indir</button>
    </div>
    {reportNotice && <p role="status" className="performance-lab-status">{reportNotice}</p>}
    {error && <p role="alert" className="performance-lab-error">{error}</p>}
    {running && <p role="status" className="performance-lab-status">Stockfish tek iş parçacığı ve 16 MB Hash ile ölçülüyor. Arama bitene kadar sekmeyi kapatma.</p>}
    {pageLoad && <div className="performance-result"><div className="performance-result-heading"><b>SAYFA AÇILIŞ SÜRESİ</b><small>Tarayıcı Navigation Timing API · tam sayfa açılışı</small></div><div className="performance-capability-grid"><article><small>DOM HAZIR</small><b>{pageLoad.domContentLoadedMs} ms</b><span>DOMContentLoaded</span></article><article><small>TAM YÜKLEME</small><b>{pageLoad.loadMs} ms</b><span>load event</span></article></div></div>}
    {result && <div className="performance-result">
      <div className="performance-result-heading"><b>SON MOTOR ÖLÇÜMÜ</b><small>{result.completedAt} · {result.engine}</small></div>
      <div className="performance-capability-grid">
        <article><small>MOTOR AÇILIŞI</small><b>{result.startupMs} ms</b><span>UCI hazır yanıtına kadar</span></article>
        <article><small>İLK HAMLE</small><b>{result.firstMoveMs} ms</b><span>derinlik 8 · 1,2 sn hedefi</span></article>
        <article><small>STOP YANITI</small><b>{result.stopResponseMs} ms</b><span>arama durdurma gecikmesi</span></article>
        <article><small>ANA İŞ PARÇACIĞI</small><b>{result.mainThreadLongTasks === null ? 'Desteklenmiyor' : result.mainThreadLongTasks}</b><span>50 ms üzeri uzun görev sayısı · CPU yüzdesi değildir</span></article>
        <article><small>JS HEAP</small><b>{heapMb(result.heapAfter)}</b><span>önce: {heapMb(result.heapBefore)} · yalnızca destekleyen tarayıcılar</span></article>
      </div>
    </div>}
    {benchmarkMs !== null && <p className="performance-lab-status">Satranç kuralları mikro testi: 120 kısa oyun, {benchmarkMs} ms. Bu Stockfish gücü veya Elo ölçümü değildir.</p>}
    {archiveProbe && <div className="performance-result"><div className="performance-result-heading"><b>BÜYÜK PGN ARŞİV TESTİ</b><small>Sentetik veri · gerçek arşivine dokunulmadı</small></div><div className="performance-capability-grid"><article><small>GİRDİ</small><b>{archiveProbe.requested.toLocaleString('tr-TR')}</b><span>PGN kaydı</span></article><article><small>İŞLENEN</small><b>{archiveProbe.retained.toLocaleString('tr-TR')}</b><span>tekilleştirme sonrası kayıt</span></article><article><small>SÜRE</small><b>{archiveProbe.elapsedMs} ms</b><span>oluşturma + doğrulama + tekilleştirme</span></article><article><small>PGN METNİ</small><b>{formatBytes(archiveProbe.pgnCharacters)}</b><span>işlenen metin uzunluğu</span></article></div></div>}
    {storageProbe && <div className="performance-result"><div className="performance-result-heading"><b>ÇEVRİMDIŞI DEPOLAMA DURUMU</b><small>{storageProbe.completedAt} · salt okunur ölçüm</small></div><div className="performance-capability-grid"><article><small>KULLANIM</small><b>{formatBytes(storageProbe.usage)}</b><span>origin genelinde tahmini</span></article><article><small>KOTA</small><b>{formatBytes(storageProbe.quota)}</b><span>tarayıcı tahmini</span></article><article><small>CACHE</small><b>{storageProbe.cacheCount}</b><span>önbellek alanı</span></article><article><small>INDEXEDDB</small><b>{storageProbe.indexedDb ? 'Destekleniyor' : 'Yok'}</b><span>veritabanı API desteği</span></article></div></div>}
    <div className="performance-lab-note"><b>Ölçüm sınırları</b><p>Tarayıcılar gerçek işlemci yüzdesini güvenilir biçimde sunmaz. Bu nedenle Veyra tek iş parçacığı/16 MB motor ayarını, yanıt sürelerini ve destekleniyorsa 50 ms üzeri ana iş parçacığı görevlerini ölçer. Bellek ve depolama değerleri tarayıcı tahminidir; JS heap WASM belleğinin tamamını göstermez. PGN testi sentetik veri kullanır ve gerçek arşive yazmaz.</p></div>
  </section>;
}
