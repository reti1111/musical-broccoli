import { useCallback, useEffect, useRef, useState } from 'react';

type Provider = 'lichess' | 'chesscom';
export type ImportedPlatformGame = {
  id: string;
  title: string;
  date: string;
  result: string;
  url: string;
  pgn: string;
  provider: Provider;
  outcome?: 'win' | 'loss' | 'draw';
  userColor?: 'w' | 'b';
};
type LinkedSource = { provider: Provider; username: string };
type SyncRecord = { lastSyncAt: number; imported: number; duplicates: number };
const SYNC_KEY = 'veyra-platform-sync-v1';
const AUTO_SYNC_INTERVAL = 12 * 60 * 60 * 1000;

function readSyncRecords(): Record<string, SyncRecord> {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY) || '{}') as Record<string, SyncRecord>; }
  catch { return {}; }
}
function writeSyncRecord(key: string, value: SyncRecord) {
  try { localStorage.setItem(SYNC_KEY, JSON.stringify({ ...readSyncRecords(), [key]: value })); }
  catch { /* Private browsing or storage quota: the sync still works for this visit. */ }
}
function syncKey(source: LinkedSource) {
  return source.provider + ':' + source.username.toLowerCase();
}
function formatSyncTime(value?: number) {
  return value ? new Date(value).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : 'Henüz eşitlenmedi';
}

async function loadLichessGames(username: string): Promise<ImportedPlatformGame[]> {
  const response = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(username)}?max=50&pgnInJson=true`, {
    headers: { Accept: 'application/x-ndjson' },
  });
  if (!response.ok) throw new Error(response.status === 429 ? 'Lichess istek sınırına ulaşıldı. Bir dakika sonra yeniden dene.' : 'Lichess oyun arşivi alınamadı.');
  const body = await response.text();
  return body.split('\n').filter(Boolean).map((line, index) => {
    const game = JSON.parse(line) as { id?: string; pgn?: string; createdAt?: number; status?: string; winner?: string; players?: { white?: { user?: { name?: string } }; black?: { user?: { name?: string } } } };
    const white = game.players?.white?.user?.name ?? 'Beyaz';
    const black = game.players?.black?.user?.name ?? 'Siyah';
    const userColor: ImportedPlatformGame['userColor'] = white.toLowerCase() === username.toLowerCase() ? 'w' : black.toLowerCase() === username.toLowerCase() ? 'b' : undefined;
    const winnerColor: 'w' | 'b' | undefined = game.winner === 'white' ? 'w' : game.winner === 'black' ? 'b' : undefined;
    const outcome: ImportedPlatformGame['outcome'] = !winnerColor ? (game.status === 'draw' ? 'draw' : undefined) : userColor ? (winnerColor === userColor ? 'win' : 'loss') : undefined;
    return {
      id: game.id ?? String(index), provider: 'lichess' as const,
      title: `${white} – ${black}`,
      date: game.createdAt ? new Date(game.createdAt).toLocaleDateString('tr-TR') : 'Tarih yok',
      result: game.winner ? (game.winner === 'white' ? 'Beyaz kazandı' : 'Siyah kazandı') : game.status === 'draw' ? 'Berabere' : 'Sonuç yok',
      url: game.id ? `https://lichess.org/${game.id}` : 'https://lichess.org',
      pgn: game.pgn ?? '', outcome, userColor,
    };
  }).filter(game => game.pgn);
}

async function chessComJson<T>(url: string): Promise<T> {
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(response.status === 429 ? 'Chess.com istek sınırına ulaşıldı. Daha sonra yeniden dene.' : 'Chess.com oyun arşivi alınamadı.');
    return await response.json() as T;
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return await new Promise<T>((resolve, reject) => {
      const callback = '__veyraChessCom_' + Math.random().toString(36).slice(2);
      const target = new URL(url);
      target.searchParams.set('callback', callback);
      const script = document.createElement('script');
      const globals = window as unknown as Record<string, ((payload: T) => void) | undefined>;
      const timer = window.setTimeout(() => finish(new Error('Chess.com arşiv isteği zaman aşımına uğradı.')), 12000);
      const finish = (failure?: Error, payload?: T) => {
        window.clearTimeout(timer); delete globals[callback]; script.remove();
        if (failure) reject(failure); else resolve(payload as T);
      };
      globals[callback] = payload => finish(undefined, payload);
      script.onerror = () => finish(new Error('Chess.com oyun arşivi şu anda okunamadı.'));
      script.src = target.toString(); document.head.appendChild(script);
    });
  }
}

type ChessComArchive = { games?: Array<{ url?: string; pgn?: string; end_time?: number; time_class?: string; white?: { username?: string; result?: string }; black?: { username?: string; result?: string } }> };
function chessComOutcome(status?: string): 'win' | 'loss' | 'draw' | undefined {
  if (status === 'win') return 'win';
  if (['checkmated','timeout','resigned','abandoned','lose'].includes(status ?? '')) return 'loss';
  if (['agreed','stalemate','insufficient','repetition','timevsinsufficient','50move'].includes(status ?? '')) return 'draw';
  return undefined;
}
async function loadChessComGames(username: string): Promise<ImportedPlatformGame[]> {
  const archiveData = await chessComJson<{ archives?: string[] }>(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`);
  const latestArchives = (archiveData.archives ?? []).slice(-6).reverse();
  const games: ImportedPlatformGame[] = [];
  for (const archiveUrl of latestArchives) {
    let archive: ChessComArchive;
    try { archive = await chessComJson<ChessComArchive>(archiveUrl); } catch { continue; }
    for (const game of (archive.games ?? []).slice().reverse()) {
      if (!game.pgn || !game.url) continue;
      const white = game.white?.username ?? 'Beyaz';
      const black = game.black?.username ?? 'Siyah';
      const userColor = white.toLowerCase() === username.toLowerCase() ? 'w' : black.toLowerCase() === username.toLowerCase() ? 'b' : undefined;
      const userStatus = userColor === 'w' ? game.white?.result : userColor === 'b' ? game.black?.result : undefined;
      const outcome = chessComOutcome(userStatus);
      const resultText = game.white?.result === 'win' ? 'Beyaz kazandı' : game.black?.result === 'win' ? 'Siyah kazandı' : outcome === 'draw' ? 'Berabere' : 'Tamamlandı';
      games.push({
        id: game.url, provider: 'chesscom', title: `${white} – ${black}`,
        date: game.end_time ? new Date(game.end_time * 1000).toLocaleDateString('tr-TR') : 'Tarih yok',
        result: `${resultText}${game.time_class ? ' · ' + game.time_class : ''}`,
        url: game.url, pgn: game.pgn, outcome, userColor,
      });
      if (games.length >= 50) break;
    }
    if (games.length >= 50) break;
  }
  return games.slice(0, 50);
}

export default function PlatformBridge({ accounts, onImportGames }: {
  accounts: LinkedSource[];
  onImportGames: (games: ImportedPlatformGame[]) => { added: number; duplicates: number };
}) {
  const [games, setGames] = useState<ImportedPlatformGame[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('Otomatik eşitleme hesap ekranı açıldığında başlar.');
  const [lastSync, setLastSync] = useState<Record<string, SyncRecord>>(() => readSyncRecords());
  const syncing = useRef(false);
  const mounted = useRef(true);
  const importGamesRef = useRef(onImportGames);
  const sourceSignature = accounts.map(syncKey).sort().join('|');
  useEffect(() => { importGamesRef.current = onImportGames; }, [onImportGames]);

  const syncAll = useCallback(async (force = false) => {
    if (syncing.current || accounts.length === 0) return;
    syncing.current = true;
    if (mounted.current) { setLoading(true); setError(''); if (force) setNotice('Bağlı hesapların arşivleri eşitleniyor…'); }
    let addedTotal = 0;
    let duplicateTotal = 0;
    const failures: string[] = [];
    const collected: ImportedPlatformGame[] = [];
    try {
      // Keep requests sequential: both providers enforce public API rate limits.
      for (const source of accounts) {
        const key = syncKey(source);
        const previous = readSyncRecords()[key];
        if (!force && previous?.lastSyncAt && Date.now() - previous.lastSyncAt < AUTO_SYNC_INTERVAL) continue;
        try {
          const result = source.provider === 'lichess'
            ? await loadLichessGames(source.username)
            : await loadChessComGames(source.username);
          const imported = importGamesRef.current(result);
          addedTotal += imported.added;
          duplicateTotal += imported.duplicates;
          collected.push(...result);
          const record = { lastSyncAt: Date.now(), imported: imported.added, duplicates: imported.duplicates };
          writeSyncRecord(key, record);
          if (mounted.current) setLastSync(readSyncRecords());
        } catch (cause) {
          failures.push((source.provider === 'lichess' ? 'Lichess' : 'Chess.com') + ': ' + (cause instanceof Error ? cause.message : 'eşitleme başarısız'));
        }
      }
      if (mounted.current) {
        setGames(current => {
          const merged = new Map(current.map(game => [game.provider + ':' + game.id, game]));
          collected.forEach(game => merged.set(game.provider + ':' + game.id, game));
          return [...merged.values()].sort((a,b) => b.date.localeCompare(a.date));
        });
        if (failures.length) {
          setError(failures.join(' · '));
          setNotice('Başarılı eşitlemeler tamamlandı. Sorun yaşayan kaynaklar daha sonra yeniden denenecek.');
        } else if (addedTotal || duplicateTotal) {
          setNotice(`${addedTotal} yeni oyun arşive eklendi; ${duplicateTotal} kayıt zaten vardı.`);
        } else if (collected.length) {
          setNotice('Arşiv güncel. Yeni oyun bulunmadı; mevcut kayıtlar tekrar eklenmedi.');
        } else {
          setNotice(force ? 'Bağlı hesaplarda aktarılabilir yeni PGN bulunamadı.' : 'Otomatik eşitleme kontrolü tamamlandı; kayıtlı eşitleme aralığı henüz dolmadı.');
        }
      }
    } finally {
      syncing.current = false;
      if (mounted.current) setLoading(false);
    }
  }, [accounts, sourceSignature]);

  useEffect(() => {
    mounted.current = true;
    void syncAll(false);
    const interval = window.setInterval(() => void syncAll(false), 15 * 60 * 1000);
    const onVisible = () => { if (document.visibilityState === 'visible') void syncAll(false); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { mounted.current = false; window.clearInterval(interval); document.removeEventListener('visibilitychange', onVisible); };
  }, [syncAll]);

  return <section className="platform-bridge">
    <div className="platform-bridge-heading">
      <div><p className="eyebrow">VEYRA PLATFORM BRIDGE · AUTO SYNC</p><h2>Dış oyun arşivi eşitleme</h2><p>Bağlı ve doğrulanmış hesapların oyunları otomatik kontrol edilir. İlk kontrol bu ekran açıldığında, sonraki kontroller en erken 12 saatte bir yapılır.</p></div>
      <span className="platform-bridge-mark">↔</span>
    </div>
    <div className="platform-bridge-sources">{accounts.map(source => {
      const record = lastSync[syncKey(source)];
      return <div className="platform-bridge-source" key={syncKey(source)}>
        <span className="platform-bridge-source-icon">{source.provider === 'lichess' ? '♞' : '♟'}</span>
        <div><b>{source.provider === 'lichess' ? 'Lichess' : 'Chess.com'} · @{source.username}</b><small>Son eşitleme: {formatSyncTime(record?.lastSyncAt)}</small></div>
        <span className="platform-bridge-source-status">{record ? 'Bağlı' : 'Bekliyor'}</span>
      </div>;
    })}</div>
    <div className="platform-bridge-actions"><button className="account-primary" onClick={() => void syncAll(true)} disabled={loading}>{loading ? 'Arşivler eşitleniyor…' : 'Şimdi eşitle'}</button><small>Her kaynaktan en fazla 50 oyun. Aynı oyun ikinci kez eklenmez.</small></div>
    {error && <p className="account-error" role="alert">{error}</p>}
    {notice && <p className="account-notice" role="status">{notice}</p>}
    {games.length > 0 && <div className="platform-bridge-games">{games.slice(0, 12).map(game => <article className="platform-bridge-game" key={game.provider + ':' + game.id}>
      <div><b>{game.title}</b><small>{game.provider === 'lichess' ? 'Lichess' : 'Chess.com'} · {game.date} · {game.result}</small></div>
      <div className="platform-bridge-game-actions"><a href={game.url} target="_blank" rel="noreferrer">Oyunu aç ↗</a></div>
    </article>)}</div>}
    <p className="platform-bridge-footnote">Oyunlar bu cihazdaki Veyra arşivine PGN olarak kaydedilir ve Oyun arşivi sayfasından açılıp incelenebilir. Otomatik kontrol, Veyra açıkken ve Hesaplar ekranı ziyaret edildiğinde çalışır; tarayıcı kapalıyken arka planda çalışmaz. Bulut eşitleme için ayrıca sunucu gerekir. Dış platform puanları Veyra Elo puanı değildir.</p>
  </section>;
}
