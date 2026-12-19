import { useState } from 'react';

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

async function loadLichessGames(username: string): Promise<ImportedPlatformGame[]> {
  const response = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(username)}?max=50&pgnInJson=true`, {
    headers: { Accept: 'application/x-ndjson' },
  });
  if (!response.ok) throw new Error(response.status === 429 ? 'Lichess istek sınırına ulaşıldı. Bir dakika sonra yeniden dene.' : 'Lichess oyun arşivi alınamadı.');
  const body = await response.text();
  return body.split('\n').filter(Boolean).map((line, index) => {
    const game = JSON.parse(line) as { id?: string; pgn?: string; createdAt?: number; speed?: string; status?: string; winner?: string; players?: { white?: { user?: { name?: string } }; black?: { user?: { name?: string } } } };
    const white = game.players?.white?.user?.name ?? 'Beyaz';
    const black = game.players?.black?.user?.name ?? 'Siyah';
    const userColor = white.toLowerCase() === username.toLowerCase() ? 'w' : black.toLowerCase() === username.toLowerCase() ? 'b' : undefined;
    const winnerColor = game.winner === 'white' ? 'w' : game.winner === 'black' ? 'b' : undefined;
    const outcome = !winnerColor ? (game.status === 'draw' ? 'draw' : undefined) : userColor ? (winnerColor === userColor ? 'win' : 'loss') : undefined;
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

export default function PlatformBridge({ provider, username, onImportGames }: {
  provider: Provider;
  username: string;
  onImportGames: (games: ImportedPlatformGame[]) => { added: number; duplicates: number };
}) {
  const [games, setGames] = useState<ImportedPlatformGame[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const providerName = provider === 'lichess' ? 'Lichess' : 'Chess.com';

  async function syncGames() {
    setLoading(true); setError(''); setNotice('');
    try {
      const result = provider === 'lichess' ? await loadLichessGames(username) : await loadChessComGames(username);
      setGames(result);
      const imported = onImportGames(result);
      setNotice(result.length
        ? `${imported.added} yeni oyun Veyra arşivine kaydedildi; ${imported.duplicates} oyun zaten arşivdeydi.`
        : 'Bu hesapta içe aktarılabilir PGN oyunu bulunamadı.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Oyun geçmişi alınamadı.');
    } finally { setLoading(false); }
  }

  return <section className="platform-bridge">
    <div className="platform-bridge-heading">
      <div><p className="eyebrow">VEYRA PLATFORM BRIDGE</p><h2>Oyun geçmişini Veyra'ya aktar</h2><p>Ana hesabın <b>{providerName} · @{username}</b>. Eşitleme, erişilebilir oyunların PGN kayıtlarını doğrudan Veyra oyun arşivine ekler.</p></div>
      <span className="platform-bridge-mark">↔</span>
    </div>
    <div className="platform-bridge-actions"><button className="account-primary" onClick={() => void syncGames()} disabled={loading}>{loading ? 'Oyunlar aktarılıyor…' : `${providerName} arşivini eşitle ve içe aktar`}</button><small>En fazla 50 oyun alınır. Aynı oyun ikinci kez eklenmez.</small></div>
    {error && <p className="account-error" role="alert">{error}</p>}
    {notice && <p className="account-notice" role="status">{notice}</p>}
    {games.length > 0 && <div className="platform-bridge-games">{games.slice(0, 8).map(game => <article className="platform-bridge-game" key={game.id}>
      <div><b>{game.title}</b><small>{game.date} · {game.result}</small></div>
      <div className="platform-bridge-game-actions"><a href={game.url} target="_blank" rel="noreferrer">Oyunu aç ↗</a></div>
    </article>)}</div>}
    <p className="platform-bridge-footnote">Aktarılan oyunlar Veyra'nın bu cihazdaki arşivine kaydedilir ve tekrar eşitlemede çoğaltılmaz. Dış platform puanları Veyra Elo puanı değildir. Bulut eşitleme ve canlı eşleşme ayrı sunucu altyapısı gerektirir.</p>
  </section>;
}
