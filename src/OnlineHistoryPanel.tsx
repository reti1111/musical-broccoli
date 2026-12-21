import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

type Props = { session: Session; onOpenGame: (gameId: string) => Promise<void> | void };
type HistoryGame = {
  id: string; white_player_id: string; black_player_id: string; status: string;
  result: string | null; termination: string | null; rated: boolean;
  time_control_seconds: number; increment_seconds: number; started_at: string;
  finished_at: string | null;
};
type Player = { id: string; username: string; display_name: string };

function resultFor(game: HistoryGame, userId: string) {
  if (game.result === '1/2-1/2') return 'Beraberlik';
  const won = (game.result === '1-0' && game.white_player_id === userId) ||
    (game.result === '0-1' && game.black_player_id === userId);
  return won ? 'Galibiyet' : 'Mağlubiyet';
}

export default function OnlineHistoryPanel({ session, onOpenGame }: Props) {
  const [games, setGames] = useState<HistoryGame[]>([]);
  const [players, setPlayers] = useState<Record<string, Player>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError('');
      const { data, error: queryError } = await supabase.from('games')
        .select('id,white_player_id,black_player_id,status,result,termination,rated,time_control_seconds,increment_seconds,started_at,finished_at')
        .or('white_player_id.eq.' + session.user.id + ',black_player_id.eq.' + session.user.id)
        .eq('status', 'completed').order('started_at', { ascending: false }).limit(12);
      if (!active) return;
      if (queryError) { setError('Çevrim içi maç geçmişi yüklenemedi.'); setLoading(false); return; }
      const rows = (data ?? []) as HistoryGame[];
      setGames(rows);
      const ids = [...new Set(rows.map(game => game.white_player_id === session.user.id ? game.black_player_id : game.white_player_id))];
      if (ids.length) {
        const { data: profileRows } = await supabase.from('profiles').select('id,username,display_name').in('id', ids);
        if (active) setPlayers(Object.fromEntries((profileRows ?? []).map(player => [player.id, player as Player])));
      } else if (active) setPlayers({});
      if (active) setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [session.user.id]);

  return <section className="online-match-card online-history-card">
    <div><p className="online-kicker">KİŞİSEL MAÇ ARŞİVİ</p><h2>Son çevrim içi maçların</h2><p>Son 12 tamamlanmış Veyra maçını görüntüle ve maç raporunu yeniden aç.</p></div>
    {loading ? <p className="online-history-empty">Maç geçmişi yükleniyor…</p> : error ? <p className="online-history-error" role="alert">{error}</p> : games.length === 0 ? <p className="online-history-empty">Henüz tamamlanmış çevrim içi maçın yok.</p> :
      <div className="online-history-list">{games.map(game => {
        const opponentId = game.white_player_id === session.user.id ? game.black_player_id : game.white_player_id;
        const opponent = players[opponentId];
        const result = resultFor(game, session.user.id);
        return <article className="online-history-row" key={game.id}>
          <div className="online-history-opponent"><b>{opponent?.display_name ?? 'Veyra oyuncusu'}</b><small>@{opponent?.username ?? 'oyuncu'} · {game.time_control_seconds / 60} dk + {game.increment_seconds} sn</small></div>
          <span className={'online-history-result ' + (result === 'Galibiyet' ? 'win' : result === 'Mağlubiyet' ? 'loss' : 'draw')}>{result}</span>
          <button className="online-secondary" onClick={() => void onOpenGame(game.id)}>Maçı aç</button>
        </article>;
      })}</div>}
  </section>;
}
