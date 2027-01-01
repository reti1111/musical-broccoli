import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';
import './lichess-play.css';

const TOKEN_KEY = 'checkmate-arena-lichess-session-token-v1';
const RAPID_CONTROLS = [
  { label: '10 + 0 · Rapid', time: 10, increment: 0 },
  { label: '15 + 10 · Rapid', time: 15, increment: 10 },
];
type LichessGame = {
  id: string;
  initialFen: string;
  moves: string;
  myColor: 'w' | 'b';
  whiteName: string;
  blackName: string;
  status: string;
  wtime: number;
  btime: number;
  winc: number;
  binc: number;
  rated: boolean;
  updatedAt: number;
  opponentGone?: boolean;
};
type StreamEvent = Record<string, any>;

function formatClock(ms: number) {
  const safe = Math.max(0, ms);
  return Math.floor(safe / 60000) + ':' + String(Math.floor(safe / 1000) % 60).padStart(2, '0');
}

async function consumeNdjson(
  response: Response,
  signal: AbortSignal,
  onEvent: (event: StreamEvent) => void,
) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Lichess canlı veri akışı başlatılamadı.');
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        try { onEvent(JSON.parse(line) as StreamEvent); } catch { /* Ignore malformed keep-alive lines. */ }
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      try { onEvent(JSON.parse(buffer) as StreamEvent); } catch { /* Ignore an incomplete trailing line. */ }
    }
  } finally {
    try { await reader.cancel(); } catch { /* Stream may already be closed. */ }
  }
}

function apiError(response: Response, fallback: string) {
  if (response.status === 401 || response.status === 403) {
    return 'Lichess Board API izni bulunamadı (HTTP ' + response.status + '). Hesaplar bölümünden Lichess’i “Board API iznini al / yenile” ile yeniden bağla.';
  }
  if (response.status === 429) return 'Lichess istek sınırına ulaşıldı (HTTP 429). Bir dakika bekleyip yeniden dene.';
  return fallback + ' (HTTP ' + response.status + ')';
}

export default function LichessServerPlay({ onBack, autoSeek = false }: { onBack: () => void; autoSeek?: boolean }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '');
  const [accountId, setAccountId] = useState('');
  const [accountName, setAccountName] = useState('');
  const [timeIndex, setTimeIndex] = useState(0);
  const [rated, setRated] = useState(false);
  const [queueState, setQueueState] = useState<'idle' | 'searching' | 'playing'>('idle');
  const [game, setGame] = useState<LichessGame | null>(null);
  const [selected, setSelected] = useState<Square | null>(null);
  const [promotionPending, setPromotionPending] = useState<{ from: Square; to: Square } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('Lichess sunucusunda eşleşmek için Board API izni gerekir.');
  const [now, setNow] = useState(Date.now());
  const eventAbortRef = useRef<AbortController | null>(null);
  const seekAbortRef = useRef<AbortController | null>(null);
  const gameAbortRef = useRef<AbortController | null>(null);
  const activeGameRef = useRef('');
  const autoStartedRef = useRef(false);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const openGameRef = useRef<((gameId: string) => Promise<void>) | null>(null);

  const stopStreams = useCallback(() => {
    eventAbortRef.current?.abort();
    seekAbortRef.current?.abort();
    gameAbortRef.current?.abort();
    if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
    reconnectTimerRef.current = null;
    eventAbortRef.current = null;
    seekAbortRef.current = null;
    gameAbortRef.current = null;
    reconnectAttemptsRef.current = 0;
  }, []);

  const scheduleGameReconnect = useCallback((gameId: string, reason: string) => {
    if (!gameId || reconnectTimerRef.current !== null) return;
    const attempt = reconnectAttemptsRef.current + 1;
    reconnectAttemptsRef.current = attempt;
    const delay = Math.min(30_000, 1_000 * (2 ** Math.min(attempt - 1, 5)));
    setError('');
    setNotice('Lichess canlı akışı kesildi (' + reason + '). ' + Math.ceil(delay / 1000) + ' saniye sonra otomatik yeniden bağlanılıyor · deneme ' + attempt + '.');
    reconnectTimerRef.current = window.setTimeout(() => {
      reconnectTimerRef.current = null;
      if (localStorage.getItem('veyra-lichess-live-game-id') !== gameId || !navigator.onLine) return;
      activeGameRef.current = '';
      void openGameRef.current?.(gameId);
    }, delay);
  }, []);

  const position = useMemo(() => {
    const current = new Chess(game?.initialFen && game.initialFen !== 'startpos' ? game.initialFen : undefined);
    for (const uci of (game?.moves ?? '').split(/\s+/).filter(Boolean)) {
      try {
        current.move({
          from: uci.slice(0, 2) as Square,
          to: uci.slice(2, 4) as Square,
          ...(uci[4] ? { promotion: uci[4] as PieceSymbol } : {}),
        });
      } catch { break; }
    }
    return current;
  }, [game?.initialFen, game?.moves]);

  const myTurn = Boolean(game && game.status === 'started' && position.turn() === game.myColor);
  const elapsed = game && game.status === 'started' ? Math.max(0, now - game.updatedAt) : 0;
  const whiteClock = game ? Math.max(0, game.wtime - (position.turn() === 'w' && game.status === 'started' ? elapsed : 0)) : 0;
  const blackClock = game ? Math.max(0, game.btime - (position.turn() === 'b' && game.status === 'started' ? elapsed : 0)) : 0;
  const statusLabel = !game ? '' : game.status === 'started' ? (myTurn ? 'Hamle sende' : 'Rakibin hamlesi') : ({
    mate: 'Şah mat', resign: 'Maç terk edildi', draw: 'Berabere', stalemate: 'Pat',
    outoftime: 'Süre doldu', aborted: 'Maç iptal edildi', noStart: 'Maç başlamadı',
    cheat: 'Lichess tarafından sonlandırıldı', variantEnd: 'Maç tamamlandı',
  } as Record<string, string>)[game.status] ?? 'Maç tamamlandı';

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    if (!token) return;
    void fetch('https://lichess.org/api/account', {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    }).then(async response => {
      if (!response.ok) throw new Error(apiError(response, 'Lichess hesabı okunamadı.'));
      return await response.json() as { id?: string; username?: string };
    }).then(account => {
      if (!alive) return;
      setAccountId(account.id ?? account.username ?? '');
      setAccountName(account.username ?? account.id ?? 'Lichess oyuncusu');
      setError('');
    }).catch(cause => {
      if (alive) setError(cause instanceof Error ? cause.message : 'Lichess hesabı doğrulanamadı.');
    });
    return () => { alive = false; };
  }, [token]);

  useEffect(() => () => stopStreams(), [stopStreams]);
  const openGame = useCallback(async (gameId: string) => {
    if (!token || !gameId || activeGameRef.current === gameId) return;
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    activeGameRef.current = gameId;
    let gameEnded = false;
    eventAbortRef.current?.abort();
    seekAbortRef.current?.abort();
    const controller = new AbortController();
    gameAbortRef.current?.abort();
    gameAbortRef.current = controller;
    setQueueState('playing');
    setSelected(null);
    setPromotionPending(null);
    setNotice('Lichess maçı açılıyor…');
    try {
      const response = await fetch('https://lichess.org/api/board/game/stream/' + encodeURIComponent(gameId), {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/x-ndjson' },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(apiError(response, 'Lichess maç akışı açılamadı.'));
      await consumeNdjson(response, controller.signal, event => {
        if (event.type === 'gameFull') {
          const whiteId = String(event.white?.id ?? '').toLowerCase();
          const blackId = String(event.black?.id ?? '').toLowerCase();
          const ownId = accountId.toLowerCase();
          const myColor: 'w' | 'b' = whiteId === ownId ? 'w' : blackId === ownId ? 'b' : String(event.color ?? 'white') === 'black' ? 'b' : 'w';
          const state = event.state ?? {};
          if ((state.status ?? 'started') === 'started') localStorage.setItem('veyra-lichess-live-game-id', gameId);
          else { localStorage.removeItem('veyra-lichess-live-game-id'); gameEnded = true; }
          reconnectAttemptsRef.current = 0;
          setGame({
            id: gameId,
            initialFen: event.initialFen ?? 'startpos',
            moves: state.moves ?? '',
            myColor,
            whiteName: event.white?.name ?? event.white?.id ?? 'Beyaz',
            blackName: event.black?.name ?? event.black?.id ?? 'Siyah',
            status: state.status ?? 'started',
            wtime: Number(state.wtime ?? 0),
            btime: Number(state.btime ?? 0),
            winc: Number(state.winc ?? 0),
            binc: Number(state.binc ?? 0),
            rated: Boolean(event.rated),
            updatedAt: Date.now(),
          });
          setNotice('Lichess sunucusuna bağlısın. Bu maçta motor ve hamle yardımı kapalıdır.');
        } else if (event.type === 'gameState') {
          if (event.status && event.status !== 'started') { localStorage.removeItem('veyra-lichess-live-game-id'); gameEnded = true; }
          reconnectAttemptsRef.current = 0;
          setGame(current => current ? {
            ...current,
            moves: event.moves ?? current.moves,
            status: event.status ?? current.status,
            wtime: Number(event.wtime ?? current.wtime),
            btime: Number(event.btime ?? current.btime),
            winc: Number(event.winc ?? current.winc),
            binc: Number(event.binc ?? current.binc),
            updatedAt: Date.now(),
          } : current);
        } else if (event.type === 'opponentGone') {
          setGame(current => current ? { ...current, opponentGone: Boolean(event.gone) } : current);
        }
      });
      if (gameAbortRef.current === controller) gameAbortRef.current = null;
      if (!controller.signal.aborted && !gameEnded) {
        activeGameRef.current = '';
        scheduleGameReconnect(gameId, 'akış kapandı');
      } else if (gameEnded) {
        activeGameRef.current = '';
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        if (gameAbortRef.current === controller) gameAbortRef.current = null;
        activeGameRef.current = '';
        const message = cause instanceof Error ? cause.message : 'Lichess maç bağlantısı kesildi.';
        if (message.includes('(HTTP 404)')) {
          localStorage.removeItem('veyra-lichess-live-game-id');
          setQueueState('idle');
          setNotice('Bu Lichess maçı artık erişilebilir değil.');
        } else if (message.includes('(HTTP 401)') || message.includes('(HTTP 403)')) {
          setQueueState('idle');
          setError(message);
          setNotice('Hesap bağlantısını kontrol edip yeniden bağlan.');
        } else {
          scheduleGameReconnect(gameId, message);
        }
      }
    }
  }, [accountId, scheduleGameReconnect, token]);

  useEffect(() => {
    openGameRef.current = openGame;
    return () => { if (openGameRef.current === openGame) openGameRef.current = null; };
  }, [openGame]);

  useEffect(() => {
    const resume = () => {
      const activeGameId = localStorage.getItem('veyra-lichess-live-game-id');
      if (!activeGameId || !token || !navigator.onLine) return;
      if (gameAbortRef.current && !gameAbortRef.current.signal.aborted) return;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      activeGameRef.current = '';
      void openGame(activeGameId);
    };
    const onOffline = () => {
      gameAbortRef.current?.abort();
      gameAbortRef.current = null;
      activeGameRef.current = '';
      setNotice('İnternet bağlantısı kesildi. Lichess maçın korunuyor; bağlantı gelince otomatik eşitlenecek.');
    };
    const onVisible = () => { if (document.visibilityState === 'visible') resume(); };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', resume);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [openGame, token]);

  useEffect(() => {
    const activeGameId = localStorage.getItem('veyra-lichess-live-game-id');
    if (activeGameId && accountId && !game) void openGame(activeGameId);
  }, [accountId, game, openGame]);

  const startSeek = useCallback(async () => {
    if (!token) { setError('Önce Hesap bağlantıları bölümünden Lichess hesabını Board API izniyle bağla.'); return; }
    if (!accountId) { setError('Lichess hesabı doğrulanıyor. Birkaç saniye sonra tekrar dene.'); return; }
    stopStreams();
    activeGameRef.current = '';
    setGame(null);
    setError('');
    setBusy(true);
    setQueueState('searching');
    setNotice('Lichess eşleştirme kuyruğuna bağlanıyor…');
    try {
      const eventController = new AbortController();
      eventAbortRef.current = eventController;
      const eventResponse = await fetch('https://lichess.org/api/stream/event', {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/x-ndjson' },
        signal: eventController.signal,
      });
      if (!eventResponse.ok) throw new Error(apiError(eventResponse, 'Lichess olay akışı açılamadı.'));
      void consumeNdjson(eventResponse, eventController.signal, event => {
        if (event.type === 'gameStart' && event.game?.id) void openGame(String(event.game.id));
      }).catch(() => undefined);

      const seekController = new AbortController();
      seekAbortRef.current = seekController;
      const control = RAPID_CONTROLS[timeIndex] ?? RAPID_CONTROLS[0];
      const body = new URLSearchParams({
        time: String(control.time),
        increment: String(control.increment),
        rated: String(rated),
        variant: 'standard',
      });
      const seekResponse = await fetch('https://lichess.org/api/board/seek', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/x-ndjson',
        },
        body,
        signal: seekController.signal,
      });
      if (!seekResponse.ok) throw new Error(apiError(seekResponse, 'Lichess eşleştirme isteği kabul edilmedi.'));
      void consumeNdjson(seekResponse, seekController.signal, () => undefined).catch(() => undefined);
      setNotice('Lichess rakip arıyor. Bu ekranı açık tut; eşleşme bulunduğunda tahta otomatik açılacak.');
    } catch (cause) {
      stopStreams();
      setQueueState('idle');
      setError(cause instanceof Error ? cause.message : 'Lichess eşleştirmesi başlatılamadı.');
    } finally { setBusy(false); }
  }, [accountId, openGame, rated, stopStreams, timeIndex, token]);

  useEffect(() => {
    if (!autoSeek || autoStartedRef.current || !accountId || queueState !== 'idle') return;
    autoStartedRef.current = true;
    void startSeek();
  }, [accountId, autoSeek, queueState, startSeek]);

  const cancelSeek = () => {
    stopStreams();
    setQueueState('idle');
    setNotice('Lichess eşleştirme kuyruğundan ayrıldın.');
  };

  const reconnectActiveGame = () => {
    const gameId = localStorage.getItem('veyra-lichess-live-game-id');
    if (!gameId) { setQueueState('idle'); return; }
    activeGameRef.current = '';
    setError('');
    void openGame(gameId);
  };

  const sendMove = async (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (!game || !token || !myTurn || busy) return;
    const candidate = new Chess(position.fen());
    let move;
    try { move = candidate.move({ from, to, ...(promotion ? { promotion } : {}) }); }
    catch { return; }
    if (!move) return;
    const uci = move.from + move.to + (move.promotion ?? '');
    setBusy(true);
    setError('');
    try {
      const response = await fetch('https://lichess.org/api/board/game/' + encodeURIComponent(game.id) + '/move/' + uci, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(apiError(response, 'Hamle Lichess sunucusuna gönderilemedi.'));
      setSelected(null);
      setPromotionPending(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Hamle gönderilemedi.');
    } finally { setBusy(false); }
  };

  const clickSquare = (square: Square) => {
    if (!game || !myTurn || busy || promotionPending) return;
    const piece = position.get(square);
    if (!selected) {
      if (piece?.color === game.myColor) setSelected(square);
      return;
    }
    if (selected === square) { setSelected(null); return; }
    const legal = position.moves({ square: selected, verbose: true }).find(move => move.to === square);
    if (legal) {
      if (legal.promotion) setPromotionPending({ from: selected, to: square });
      else void sendMove(selected, square);
    } else if (piece?.color === game.myColor) setSelected(square);
    else setSelected(null);
  };
  const boardDrag = useBoardDrag<Square>((from, to) => {
    if (!game || !myTurn || busy || promotionPending) return;
    const legal = position.moves({ square: from, verbose: true }).find(move => move.to === to);
    if (!legal) return;
    if (legal.promotion) setPromotionPending({ from, to });
    else void sendMove(from, to);
  }, from => { const piece = position.get(from); return Boolean(game && piece?.color === game.myColor && myTurn && !busy && !promotionPending); });

  const resign = async () => {
    if (!game || !token || !window.confirm('Lichess maçını terk etmek istiyor musun?')) return;
    setBusy(true);
    try {
      const response = await fetch('https://lichess.org/api/board/game/' + encodeURIComponent(game.id) + '/resign', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
      });
      if (!response.ok) throw new Error(apiError(response, 'Maç terk edilemedi.'));
      setNotice('Maç Lichess sunucusunda terk edildi.');
      localStorage.removeItem('veyra-lichess-live-game-id');
      setGame(current => current ? { ...current, status: 'resign' } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Maç terk edilemedi.'); }
    finally { setBusy(false); }
  };

  const squares = useMemo(() => {
    const all: Square[] = [];
    for (let rank = 8; rank >= 1; rank--) for (const file of 'abcdefgh') all.push((file + rank) as Square);
    return game?.myColor === 'b' ? all.reverse() : all;
  }, [game?.myColor]);
  const legalTargets = selected ? position.moves({ square: selected, verbose: true }).map(move => move.to) : [];
  const currentTime = RAPID_CONTROLS[timeIndex] ?? RAPID_CONTROLS[0];

  return <section className="lichess-server-panel">
    <div className="lichess-server-heading">
      <div><p className="online-kicker">LICHESS BOARD API</p><h2>Lichess sunucusunda oyna</h2><p>Rakip eşleşmesi ve maç Lichess sunucusunda gerçekleşir; Veyra yalnızca tahtayı gösterir.</p></div>
      <div className="lichess-server-heading-actions"><button type="button" className="online-text-button" onClick={()=>{if(game?.status==='started'){setError('Lichess maçı devam ederken Veyra analiz ekranlarına geçiş kapalı. Önce maçı tamamla veya terk et.');return;}stopStreams();onBack();}}>← Veyra Arena’ya dön</button><a href="https://lichess.org" target="_blank" rel="noreferrer">Lichess ↗</a></div>
    </div>
    {error && <div className="online-alert error" role="alert">{error}</div>}
    {notice && <div className="online-alert" role="status">{notice}</div>}
    {!token ? <div className="lichess-server-empty"><b>Lichess hesabı bağlı değil</b><p>Hesap bağlantılarından Lichess'i Board API izniyle bağla. Bu özellik normal Lichess hesabını kullanır.</p><a className="online-primary online-link-button" href="#/accounts">Hesap bağlantılarına git</a></div>
    : !game ? <div className="lichess-server-queue">
      <div className="lichess-server-account"><span>♞</span><div><small>BAĞLI LICHESS HESABI</small><b>@{accountName || 'Hesap doğrulanıyor…'}</b></div><span className="online-verified-badge">Lichess</span></div>
      <label>Süre kontrolü<select value={timeIndex} onChange={event => setTimeIndex(Number(event.target.value))} disabled={queueState === 'searching'}>{RAPID_CONTROLS.map((control,index)=><option key={control.label} value={index}>{control.label}</option>)}</select></label>
      <label className="lichess-rated-toggle"><input type="checkbox" checked={rated} onChange={event => setRated(event.target.checked)} disabled={queueState === 'searching'}/> Dereceli maç iste</label>
      <p className="online-footnote">Board API eşleştirmesi yalnızca Rapid / Classical / Correspondence havuzlarında kullanılabilir. Bu hızlı eşleşme ekranında 10+0 ve 15+10 seçenekleri sunulur.</p>
      {queueState === 'searching' ? <button className="online-secondary" onClick={cancelSeek} disabled={busy}>Eşleştirmeden ayrıl</button> : queueState === 'playing' ? <><button className="online-secondary" onClick={reconnectActiveGame}>Maça yeniden bağlan</button>{localStorage.getItem('veyra-lichess-live-game-id')&&<a className="online-text-button" href={'https://lichess.org/'+encodeURIComponent(localStorage.getItem('veyra-lichess-live-game-id')||'')} target="_blank" rel="noreferrer">Maçı Lichess'te aç ↗</a>}</> : <button className="online-primary" onClick={() => void startSeek()} disabled={busy || !accountId}>{busy ? 'Bağlanıyor…' : '⚡ Lichess hızlı eşleş'}</button>}
      <div className="lichess-server-foot">Lichess'in kendi sunucusu rakibi bulur ve maç sonucunu kaydeder. Veyra hesabı gerekmez; Lichess hesabı ve Board API izni gerekir.</div>
    </div> : <div className="lichess-live-game">
      <div className="lichess-live-top"><div><p className="online-kicker">CANLI LICHESS MAÇI</p><h3>{statusLabel}</h3><small>{game.rated ? 'Dereceli' : 'Derecesiz'} · {game.id}</small></div><a href={'https://lichess.org/' + encodeURIComponent(game.id)} target="_blank" rel="noreferrer">Maçı Lichess'te aç ↗</a></div>
      <div className="lichess-board-layout">
        <div className="lichess-board-column">
          <div className="lichess-player-row"><span>{game.myColor === 'w' ? game.blackName : game.whiteName}</span><b>{formatClock(game.myColor === 'w' ? blackClock : whiteClock)}</b></div>
          <div className="lichess-live-board">{squares.map(square => {
            const piece = position.get(square);
            const light = ('abcdefgh'.indexOf(square[0]) + Number(square[1])) % 2 === 0;
            const chosen = selected === square;
            const target = legalTargets.includes(square);
            return <button type="button" key={square} className={'lichess-live-square ' + (light ? 'light' : 'dark') + (chosen ? ' selected' : '') + (target ? ' target' : '')} {...boardDrag.squareProps(square)} onClick={() => { if (boardDrag.shouldIgnoreClick()) return; clickSquare(square); }} aria-label={square}>
              {piece && <span {...boardDrag.pieceProps(square, piece.color === game?.myColor && myTurn && !busy && !promotionPending)} className={piece.color === 'w' ? 'white-piece' : 'black-piece'}>{({wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'} as Record<string,string>)[piece.color + piece.type]}</span>}
            </button>;
          })}</div>
          <div className="lichess-player-row"><span>{game.myColor === 'w' ? game.whiteName : game.blackName} · Sen</span><b>{formatClock(game.myColor === 'w' ? whiteClock : blackClock)}</b></div>
        </div>
        <aside className="lichess-live-info">
          <div><small>MAÇ DURUMU</small><b>{statusLabel}</b></div>
          <div><small>HAMLELER</small><b>{position.history().length}</b></div>
          <div><small>SON HAMLE</small><b>{position.history().slice(-1)[0] ?? '—'}</b></div>
          {game.opponentGone && <div className="lichess-opponent-away">Rakibin bağlantısı kesilmiş görünüyor. Lichess durum güncellemelerini bekle.</div>}
          {game.status === 'started' && <button className="online-secondary" onClick={() => void resign()} disabled={busy}>Maçı terk et</button>}
          {game.status !== 'started' && <button className="online-primary" onClick={() => { setGame(null); setQueueState('idle'); activeGameRef.current = ''; }}>Yeni Lichess maçı</button>}
          <button className="online-secondary" disabled={game.status === 'started'} onClick={() => { stopStreams(); setGame(null); setQueueState('idle'); activeGameRef.current = ''; setNotice('Lichess tahtası kapatıldı.'); }}>Tahtayı kapat</button>
        </aside>
      </div>
      {promotionPending && <div className="lichess-promotion"><b>Terfi taşı seç</b>{(['q','r','b','n'] as PieceSymbol[]).map(piece=><button type="button" key={piece} onClick={()=>void sendMove(promotionPending.from,promotionPending.to,piece)}>{({q:'♕',r:'♖',b:'♗',n:'♘'} as Record<string,string>)[piece]}</button>)}</div>}
      <p className="online-footnote">Lichess canlı oyunlarında Veyra motor analizi, ipucu, hamle önerisi ve otomatik hamle kullanmaz. Bu, Lichess Fair Play kurallarına uyum içindir.</p>
    </div>}
  </section>;
}
