import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

type Props = {
  session: Session;
  onGameStarted: (gameId: string, message: string) => Promise<void> | void;
};
type PrivateRoom = {
  id: string;
  status: 'waiting' | 'active' | 'cancelled' | 'expired';
  expires_at: string;
  time_control_seconds: number;
  increment_seconds: number;
  invite_code?: string;
  invite_token?: string;
  game_id?: string | null;
};
const ROOM_TIMES = [
  { label: '3 + 2', seconds: 180, increment: 2 },
  { label: '5 + 3', seconds: 300, increment: 3 },
  { label: '10 + 0', seconds: 600, increment: 0 },
  { label: '15 + 10', seconds: 900, increment: 10 },
];

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Özel oda işlemi tamamlanamadı.';
}

export default function PrivateRoomPanel({ session, onGameStarted }: Props) {
  const [timeIndex, setTimeIndex] = useState(0);
  const [code, setCode] = useState('');
  const [room, setRoom] = useState<PrivateRoom | null>(null);
  const [inviteLink, setInviteLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const joinedToken = useRef('');
  const startedGame = useRef('');

  async function startGame(gameId: string, message: string) {
    if (!gameId || startedGame.current === gameId) return;
    startedGame.current = gameId;
    await onGameStarted(gameId, message);
  }

  async function createRoom() {
    setBusy(true); setError(''); setNotice('');
    try {
      const selected = ROOM_TIMES[timeIndex];
      const { data, error: invokeError } = await supabase.functions.invoke('veyra-game-api', {
        body: { action: 'create_private_room', time_control_seconds: selected.seconds, increment_seconds: selected.increment },
      });
      if (invokeError) throw invokeError;
      if (!data?.room?.id || !data.room.invite_code || !data.room.invite_token) throw new Error('Sunucu geçerli bir oda daveti döndürmedi.');
      const created = data.room as PrivateRoom;
      setRoom(created);
      const link = window.location.origin + window.location.pathname + '#/online?invite=' + encodeURIComponent(created.invite_token ?? '');
      setInviteLink(link);
      setNotice('Özel oda hazır. Kodunu veya davet bağlantısını arkadaşına gönder.');
    } catch (caught) { setError(errorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function joinRoom(event?: FormEvent, token?: string) {
    event?.preventDefault();
    const inviteToken = token?.trim() ?? '';
    const inviteCode = code.trim().toUpperCase();
    if (!inviteToken && !inviteCode) { setError('Oda kodunu gir veya arkadaşının davet bağlantısını aç.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('veyra-game-api', {
        body: { action: 'join_private_room', ...(inviteToken ? { invite_token: inviteToken } : { invite_code: inviteCode }) },
      });
      if (invokeError) throw invokeError;
      if (!data?.game_id) throw new Error('Odaya katılındı ancak maç kimliği alınamadı.');
      if (inviteToken) {
        window.history.replaceState(window.history.state, '', window.location.pathname + '#/online');
        joinedToken.current = inviteToken;
      }
      await startGame(data.game_id, 'Özel oda eşleşmesi tamamlandı. İyi oyunlar!');
    } catch (caught) { setError(errorMessage(caught)); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
    const token = params.get('invite') ?? '';
    if (!token || !session || joinedToken.current === token) return;
    joinedToken.current = token;
    void joinRoom(undefined, token);
  }, [session.user.id]);

  useEffect(() => {
    if (!room?.id || room.status !== 'waiting') return;
    let active = true;
    let checking = false;
    const checkRoom = async () => {
      if (!active || checking) return;
      checking = true;
      try {
        const { data, error: invokeError } = await supabase.functions.invoke('veyra-game-api', {
          body: { action: 'private_room_snapshot', room_id: room.id },
        });
        if (invokeError) throw invokeError;
        const current = data?.room as PrivateRoom | undefined;
        if (!active || !current) return;
        setRoom(previous => previous?.id === current.id ? { ...previous, ...current } : previous);
        if (current.status === 'active' && current.game_id) await startGame(current.game_id, 'Arkadaşın odaya katıldı. Özel maç başladı!');
        if (current.status === 'expired' || current.status === 'cancelled') setNotice('Bu oda artık kullanılamıyor.');
      } catch (caught) {
        if (active) setError(errorMessage(caught));
      } finally { checking = false; }
    };
    void checkRoom();
    const timer = window.setInterval(() => void checkRoom(), 2500);
    return () => { active = false; window.clearInterval(timer); };
  }, [room?.id, room?.status]);

  async function cancelRoom() {
    if (!room?.id) return;
    setBusy(true); setError('');
    try {
      const { error: invokeError } = await supabase.functions.invoke('veyra-game-api', {
        body: { action: 'cancel_private_room', room_id: room.id },
      });
      if (invokeError) throw invokeError;
      setRoom(null); setInviteLink(''); setNotice('Özel oda iptal edildi.');
    } catch (caught) { setError(errorMessage(caught)); }
    finally { setBusy(false); }
  }

  async function copyInvite(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Davet bilgisi panoya kopyalandı.');
    } catch { setError('Kopyalama izni alınamadı. Davet bilgisini seçip kopyalayabilirsin.'); }
  }

  return <section className="online-match-card private-room-card">
    <div>
      <p className="online-kicker">ARKADAŞINLA OYNA</p>
      <h2>Özel maç odası</h2>
      <p>Bir oda oluşturup bağlantıyı paylaş veya arkadaşının gönderdiği 10 karakterli kodla katıl. Özel odalar derecesizdir.</p>
    </div>
    {!room ? <>
      <label>Maç süresi<select value={timeIndex} onChange={event => setTimeIndex(Number(event.target.value))}>{ROOM_TIMES.map((item, index) => <option value={index} key={item.label}>{item.label}</option>)}</select></label>
      <button className="online-primary" onClick={() => void createRoom()} disabled={busy}>{busy ? 'Oda hazırlanıyor…' : '＋ Özel oda oluştur'}</button>
      <div className="private-room-divider"><span>veya</span></div>
      <form className="private-room-join" onSubmit={event => void joinRoom(event)}>
        <label>Arkadaşının oda kodu<input value={code} onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 10))} maxLength={10} placeholder="Örn. 7K4M9Q2ABC" autoComplete="off" /></label>
        <button className="online-secondary" disabled={busy || code.trim().length !== 10}>Odaya katıl</button>
      </form>
    </> : <div className="private-room-created">
      <span className="online-verified-badge">{room.status === 'active' ? 'Maç başladı' : room.status === 'waiting' ? 'Arkadaşın bekleniyor' : 'Oda kapandı'}</span>
      <label>Oda kodu<input readOnly value={room.invite_code ?? '—'} onFocus={event => event.currentTarget.select()} /></label>
      <button className="online-secondary" onClick={() => void copyInvite(room.invite_code ?? '')} disabled={!room.invite_code}>Kodu kopyala</button>
      <label>Davet bağlantısı<input readOnly value={inviteLink} onFocus={event => event.currentTarget.select()} /></label>
      <button className="online-primary" onClick={() => void copyInvite(inviteLink)} disabled={!inviteLink}>Davet bağlantısını kopyala</button>
      {room.status === 'waiting' && <button className="online-text-button" onClick={() => void cancelRoom()} disabled={busy}>Odayı iptal et</button>}
      <small>Oda 30 dakika sonra otomatik sona erer. Bağlantıyı yalnızca davet etmek istediğin kişiyle paylaş.</small>
    </div>}
    {error && <p className="online-alert error" role="alert">{error}</p>}
    {notice && <p className="online-alert" role="status">{notice}</p>}
  </section>;
}
