import { useState } from 'react';

type Provider = 'lichess' | 'chesscom';
type ImportedGame = {
  id: string;
  title: string;
  date: string;
  result: string;
  url: string;
  pgn: string;
};

async function loadLichessGames(username: string): Promise<ImportedGame[]> {
  const response = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(username)}?max=8&pgnInJson=true`, {
    headers: { Accept: 'application/x-ndjson' },
  });
  if (!response.ok) throw new Error(response.status === 429 ? 'Lichess istek sınırına ulaşıldı. Bir dakika sonra yeniden dene.' : 'Lichess oyun arşivi alınamadı.');
  const body = await response.text();
  return body.split('\n').filter(Boolean).map((line, index) => {
    const game = JSON.parse(line) as { id?: string; pgn?: string; createdAt?: number; speed?: string; status?: string; winner?: string; players?: { white?: { user?: { name?: string } }; black?: { user?: { name?: string } } } };
    const white = game.players?.white?.user?.name ?? 'Beyaz';
    const black = game.players?.black?.user?.name ?? 'Siyah';
    return {
      id: game.id ?? String(index),
      title: `${white} – ${black}`,
      date: game.createdAt ? new Date(game.createdAt).toLocaleDateString('tr-TR') : 'Tarih yok',
      result: game.winner ? (game.winner === 'white' ? 'Beyaz kazandı' : 'Siyah kazandı') : game.status === 'draw' ? 'Berabere' : 'Sonuç yok',
      url: game.id ? `https://lichess.org/${game.id}` : 'https://lichess.org',
      pgn: game.pgn ?? '',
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
        window.clearTimeout(timer);
        delete globals[callback];
        script.remove();
        if (failure) reject(failure);
        else resolve(payload as T);
      };
      globals[callback] = payload => finish(undefined, payload);
      script.onerror = () => finish(new Error('Chess.com oyun arşivi şu anda okunamadı.'));
      script.src = target.toString();
      document.head.appendChild(script);
    });
  }
}

type ChessComArchive = { games?: Array<{ url?: string; pgn?: string; end_time?: number; time_class?: string; white?: { username?: string; result?: string }; black?: { username?: string; result?: string } }> };

async function loadChessComGames(username: string): Promise<ImportedGame[]> {
  const archiveData = await chessComJson<{ archives?: string[] }>(`https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/archives`);
  const latestArchives = (archiveData.archives ?? []).slice(-2).reverse();
  const games: ImportedGame[] = [];
  for (const archiveUrl of latestArchives) {
    let archive: ChessComArchive;
    try { archive = await chessComJson<ChessComArchive>(archiveUrl); } catch { continue; }
    for (const game of (archive.games ?? []).slice().reverse()) {
      if (!game.pgn) continue;
      const white = game.white?.username ?? 'Beyaz';
      const black = game.black?.username ?? 'Siyah';
      const won = game.white?.result === 'win' ? 'Beyaz kazandı' : game.black?.result === 'win' ? 'Siyah kazandı' : game.white?.result === 'agreed' || game.black?.result === 'agreed' ? 'Berabere' : 'Tamamlandı';
      games.push({
        id: game.url ?? String(games.length),
        title: `${white} – ${black}`,
        date: game.end_time ? new Date(game.end_time * 1000).toLocaleDateString('tr-TR') : 'Tarih yok',
        result: `${won}${game.time_class ? ' · ' + game.time_class : ''}`,
        url: game.url ?? `https://www.chess.com/member/${encodeURIComponent(username)}`,
        pgn: game.pgn,
      });
      if (games.length >= 8) break;
    }
    if (games.length >= 8) break;
  }
  return games.slice(0, 8);
}

export default function PlatformBridge({ provider, username }: { provider: Provider; username: string }) {
  const [games, setGames] = useState<ImportedGame[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const providerName = provider === 'lichess' ? 'Lichess' : 'Chess.com';

  async function syncGames() {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const result = provider === 'lichess' ? await loadLichessGames(username) : await loadChessComGames(username);
      setGames(result);
      setNotice(result.length ? `${result.length} oyun Veyra'ya aktarılmaya hazır.` : 'Bu hesapta dışa aktarılabilir oyun bulunamadı.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Oyun geçmişi alınamadı.');
    } finally {
      setLoading(false);
    }
  }

  async function copyPgn(pgn: string) {
    try {
      await navigator.clipboard.writeText(pgn);
      setNotice('PGN kopyalandı. Veyra Analiz sayfasında PGN içe aktar alanına yapıştırabilirsin.');
    } catch {
      setError('Panoya erişilemedi. Tarayıcı izinlerini kontrol et.');
    }
  }

  return <section className="platform-bridge">
    <div className="platform-bridge-heading">
      <div><p className="eyebrow">VEYRA PLATFORM BRIDGE</p><h2>Oyun geçmişini Veyra'ya taşı</h2><p>Ana hesabın <b>{providerName} · @{username}</b>. Son oyunlarını resmî herkese açık arşivinden getirip PGN olarak Veyra Analiz'de inceleyebilirsin.</p></div>
      <span className="platform-bridge-mark">↔</span>
    </div>
    <div className="platform-bridge-actions"><button className="account-primary" onClick={() => void syncGames()} disabled={loading}>{loading ? 'Oyunlar getiriliyor…' : `${providerName} oyunlarını eşitle`}</button><small>Bu işlem dış platformda hamle yapmaz; yalnızca erişilebilir oyun kayıtlarını okur.</small></div>
    {error && <p className="account-error" role="alert">{error}</p>}
    {notice && <p className="account-notice" role="status">{notice}</p>}
    {games.length > 0 && <div className="platform-bridge-games">{games.map(game => <article className="platform-bridge-game" key={game.id}>
      <div><b>{game.title}</b><small>{game.date} · {game.result}</small></div>
      <div className="platform-bridge-game-actions"><button type="button" onClick={() => void copyPgn(game.pgn)}>PGN kopyala</button><a href={game.url} target="_blank" rel="noreferrer">Oyunu aç ↗</a></div>
    </article>)}</div>}
    <p className="platform-bridge-footnote">Veyra bu aşamada oyunları otomatik olarak hesabına kaydetmez. PGN'yi kopyalayıp Analiz sayfasındaki içe aktarma alanına yapıştırabilirsin. Dış platform puanları Veyra Elo puanı değildir.</p>
  </section>;
}
