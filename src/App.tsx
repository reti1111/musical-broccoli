import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { Chess, type Square, type PieceSymbol, type Color } from 'chess.js';

type Piece = { type: PieceSymbol; color: Color } | null;
type ClockPair = { w: number; b: number };
const glyphs: Record<string, string> = { wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟' };
const files = ['a','b','c','d','e','f','g','h'];
const controls = { '3+2': { minutes: 3, increment: 2 }, '5+0': { minutes: 5, increment: 0 }, '10+0': { minutes: 10, increment: 0 }, '15+10': { minutes: 15, increment: 10 } };

function formatTime(ms: number) {
  const safe = Math.max(0, ms);
  const total = Math.ceil(safe / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export default function App() {
  const [game,setGame] = useState(() => new Chess());
  const [selected,setSelected] = useState<Square|null>(null);
  const [targets,setTargets] = useState<Square[]>([]);
  const [orientation,setOrientation] = useState<Color>('w');
  const [history,setHistory] = useState<string[]>([]);
  const [notice,setNotice] = useState('Bir taş seç ve hedef kareye dokun.');
  const [promotion,setPromotion] = useState<{from:Square;to:Square;color:Color}|null>(null);
  const [lastMove,setLastMove] = useState<{from:Square;to:Square}|null>(null);
  const [timeControl,setTimeControl] = useState<keyof typeof controls>('10+0');
  const [clocks,setClocks] = useState<ClockPair>({w:600000,b:600000});
  const [clockStarted,setClockStarted] = useState(false);
  const [paused,setPaused] = useState(false);
  const [timeoutWinner,setTimeoutWinner] = useState<Color|null>(null);
  const board = useMemo(() => {
    const ranks = orientation === 'w' ? ['8','7','6','5','4','3','2','1'] : ['1','2','3','4','5','6','7','8'];
    const cols = orientation === 'w' ? files : [...files].reverse();
    return ranks.flatMap(rank => cols.map(file => `${file}${rank}` as Square));
  },[orientation]);
  const turnName = game.turn() === 'w' ? 'Beyaz' : 'Siyah';
  const status = timeoutWinner ? `SÜRE BİTTİ · ${timeoutWinner==='w'?'Beyaz':'Siyah'} kazandı` : game.isCheckmate() ? `ŞAH MAT · ${game.turn()==='w'?'Siyah':'Beyaz'} kazandı` : game.isStalemate() ? 'PAT · Berabere' : game.isDraw() ? 'BERABERE' : game.isCheck() ? `${turnName} şah altında` : paused ? 'OYUN DURAKLATILDI' : `${turnName} oynuyor`;
  const gameOver = game.isGameOver() || Boolean(timeoutWinner);

  useEffect(() => {
    if (!clockStarted || paused || gameOver) return;
    const timer = window.setInterval(() => {
      setClocks(current => {
        const side = game.turn();
        const remaining = current[side];
        if (remaining <= 1000) {
          window.clearInterval(timer);
          setTimeoutWinner(side === 'w' ? 'b' : 'w');
          setNotice('Süre doldu. Oyun sona erdi.');
          return { ...current, [side]: 0 };
        }
        return { ...current, [side]: remaining - 1000 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [game, clockStarted, paused, gameOver]);

  function refresh(next:Chess,move?:{from:Square;to:Square}) {
    setGame(next); setHistory(next.history()); setLastMove(move??null); setSelected(null); setTargets([]); setPromotion(null);
    setNotice(next.isCheckmate()?'Oyun bitti. Yeni oyun başlatabilirsin.':next.isCheck()?'Şah! Şahı güvene al.':'Hamle tamamlandı.');
  }
  function attemptMove(from:Square,to:Square,promote?:string) {
    if (gameOver || paused) return;
    const piece = game.get(from); if(!piece) return;
    if(piece.type==='p'&&(to.endsWith('8')||to.endsWith('1'))&&!promote){setPromotion({from,to,color:piece.color});return;}
    const next = new Chess(game.fen());
    try {
      next.move({from,to,...(promote?{promotion:promote}:{})});
      const increment = controls[timeControl].increment * 1000;
      setClocks(current => ({...current,[piece.color]:current[piece.color] + increment}));
      setClockStarted(true);
      refresh(next,{from,to});
    } catch { setNotice('Bu hamle kurallara uygun değil.'); setSelected(null); setTargets([]); }
  }
  function chooseSquare(square:Square) {
    if(gameOver||paused||promotion)return;
    const piece=game.get(square);
    if(selected&&targets.includes(square)){attemptMove(selected,square);return;}
    if(piece&&piece.color===game.turn()){
      const moves=game.moves({square,verbose:true});setSelected(square);setTargets(moves.map(m=>m.to));setNotice(`${square.toUpperCase()} seçildi · ${moves.length} yasal hamle`);return;
    }
    setSelected(null);setTargets([]);
  }
  function undo() {
    if(!history.length||gameOver)return;
    const next=new Chess(game.fen());next.undo();const prev=next.history({verbose:true}).at(-1);
    setGame(next);setHistory(next.history());setSelected(null);setTargets([]);setPromotion(null);
    setLastMove(prev?{from:prev.from,to:prev.to}:null);
    setClocks({w:controls[timeControl].minutes*60000,b:controls[timeControl].minutes*60000});
    setClockStarted(false);setPaused(false);setNotice('Son hamle geri alındı. Saatler yeni tur için sıfırlandı.');
  }
  function newGame(){
    setGame(new Chess());setHistory([]);setSelected(null);setTargets([]);setPromotion(null);setLastMove(null);
    setClocks({w:controls[timeControl].minutes*60000,b:controls[timeControl].minutes*60000});
    setClockStarted(false);setPaused(false);setTimeoutWinner(null);setNotice('Yeni oyun başladı. Beyaz başlar.');
  }
  function onDrop(event:DragEvent<HTMLButtonElement>,target:Square){
    event.preventDefault();const from=event.dataTransfer.getData('text/plain') as Square;
    if(!from||game.get(from)?.color!==game.turn())return;
    if(game.moves({square:from,verbose:true}).some(m=>m.to===target))attemptMove(from,target);else chooseSquare(target);
  }
  async function copyFen(){
    try { await navigator.clipboard.writeText(game.fen()); setNotice('FEN panoya kopyalandı.'); }
    catch { setNotice('FEN kopyalanamadı. Tarayıcı izinlerini kontrol et.'); }
  }
  function exportPgn(){
    const pgn=game.pgn();
    if(!pgn)return;
    const file=new Blob([pgn],{type:'application/x-chess-pgn;charset=utf-8'});
    const url=URL.createObjectURL(file);const link=document.createElement('a');
    link.href=url;link.download='checkmate-arena-oyunum.pgn';link.click();URL.revokeObjectURL(url);
    setNotice('Oyun PGN dosyası olarak indirildi.');
  }
  const rows:{number:number;white?:string;black?:string}[]=[];
  history.forEach((san,index)=>{const i=Math.floor(index/2);rows[i]??={number:i+1};if(index%2===0)rows[i].white=san;else rows[i].black=san;});

  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="#home"><span className="brand-mark">♞</span><span>CHECKMATE<span className="brand-accent"> ARENA</span></span></a><div className="top-actions"><span className="online-dot"/> <span className="top-label">BETA · OYUN ALANI</span></div></header>
    <section className="hero"><div><p className="eyebrow">STRATEJİNİ KONUŞTUR</p><h1>Her hamle <em>önemli.</em></h1><p className="hero-copy">Tahtaya geç. Planını kur. Oyunun kontrolü sende.</p></div><div className="hero-badge"><span>♛</span><div><b>CHECKMATE ARENA</b><small>Satranç, yeni bir arenada.</small></div></div></section>
    <section className="game-layout" aria-label="Satranç oyunu">
      <div className="board-column">
        <div className="player-strip opponent"><div className="avatar dark-avatar">♚</div><div className="player-meta"><b>Siyah</b><small>{game.turn()==='b'?'Hamle sırası':'Rakip'}</small></div><div className={`clock ${game.turn()==='b'&&clockStarted&&!paused?'clock-active':''}`}>{formatTime(clocks.b)}</div></div>
        <div className="board-frame"><div className="board" role="grid" aria-label="Satranç tahtası">
          {board.map(square=>{
            const piece=game.get(square) as Piece;const fi=files.indexOf(square[0]);const rank=Number(square[1]);const light=(fi+rank)%2===1;
            const isSelected=selected===square;const isTarget=targets.includes(square);const isLast=lastMove?.from===square||lastMove?.to===square;const isCheck=piece?.type==='k'&&piece.color===game.turn()&&game.isCheck();
            return <button key={square} role="gridcell" aria-label={`${square}${piece?` ${piece.color==='w'?'beyaz':'siyah'} ${piece.type}`:''}`} className={`square ${light?'light':'dark'} ${isSelected?'selected':''} ${isLast?'last-move':''} ${isCheck?'in-check':''}`} onClick={()=>chooseSquare(square)} onDragOver={e=>e.preventDefault()} onDrop={e=>onDrop(e,square)}>
              {fi===(orientation==='w'?0:7)&&<span className="coordinate rank-coordinate">{rank}</span>}
              {((orientation==='w'&&rank===1)||(orientation==='b'&&rank===8))&&<span className="coordinate file-coordinate">{square[0]}</span>}
              {piece&&<span draggable={!gameOver&&!paused} onDragStart={e=>{if(piece.color!==game.turn()||game.isGameOver()||paused){e.preventDefault();return;}e.dataTransfer.setData('text/plain',square);setSelected(square);setTargets(game.moves({square,verbose:true}).map(m=>m.to));}} className={`piece ${piece.color==='w'?'white-piece':'black-piece'}`} onClick={e=>{e.stopPropagation();chooseSquare(square);}}>{glyphs[`${piece.color}${piece.type}`]}</span>}
              {isTarget&&<span className={`move-dot ${piece?'capture-dot':''}`}/>}
            </button>;
          })}
        </div>{promotion&&<div className="promotion-overlay"><div className="promotion-card"><b>Piyon hangi taşa dönüşsün?</b><div className="promotion-options">{(['q','r','b','n'] as const).map(type=><button key={type} onClick={()=>attemptMove(promotion.from,promotion.to,type)}>{glyphs[`${promotion.color}${type}`]}</button>)}</div></div></div>}</div>
        <div className="player-strip"><div className="avatar light-avatar">♔</div><div className="player-meta"><b>Beyaz <span className="you-tag">SEN</span></b><small>{game.turn()==='w'?'Hamle sırası':'Oyuncu'}</small></div><div className={`clock ${game.turn()==='w'&&clockStarted&&!paused?'clock-active':''}`}>{formatTime(clocks.w)}</div></div>
      </div>
      <aside className="side-panel"><div className="panel-heading"><div><p className="eyebrow">CANLI OYUN</p><h2>Oyun paneli</h2></div><span className="live-pill"><i/> AKTİF</span></div>
        <div className="status-card"><span className="status-icon">♟</span><div><small>OYUN DURUMU</small><b>{status}</b></div></div>
        <div className="clock-settings"><label htmlFor="time-control">SÜRE KONTROLÜ</label><select id="time-control" value={timeControl} disabled={clockStarted} onChange={e=>{const value=e.target.value as keyof typeof controls;setTimeControl(value);setClocks({w:controls[value].minutes*60000,b:controls[value].minutes*60000});}}>{Object.entries(controls).map(([key,value])=><option key={key} value={key}>{key.replace('+',' + ')} dk (hamle başına +{value.increment} sn)</option>)}</select></div>
        <div className="controls"><button className="primary-button" onClick={newGame}><span>＋</span> Yeni oyun</button><div className="control-row"><button onClick={undo} disabled={!history.length||gameOver}>↶ <span>Geri al</span></button><button onClick={()=>{setOrientation(o=>o==='w'?'b':'w');setSelected(null);setTargets([]);}}>⇅ <span>Tahtayı çevir</span></button></div><div className="control-row"><button onClick={()=>setPaused(p=>!p)} disabled={!clockStarted||gameOver}>Ⅱ <span>{paused?'Devam et':'Duraklat'}</span></button><button onClick={copyFen}>▣ <span>FEN kopyala</span></button></div><button className="export-button" onClick={exportPgn} disabled={!history.length}>↓ <span>PGN olarak indir</span></button></div>
        <div className="moves-section"><div className="section-title"><h3>Hamle geçmişi</h3><span>{history.length} hamle</span></div><div className="moves-list">{rows.length?<table><tbody>{rows.map(row=><tr key={row.number}><td>{row.number}.</td><td>{row.white}</td><td>{row.black??'…'}</td></tr>)}</tbody></table>:<div className="empty-moves"><span>♙</span><b>İlk hamleni yap</b><small>Hamlelerin burada listelenecek.</small></div>}</div></div>
        <div className="notation-tip"><span>✦</span><p>{notice}</p></div>
      </aside>
    </section>
    <footer><span>© 2026 CHECKMATE ARENA</span><span>♞ <b>OYUNUNU GELİŞTİR.</b></span><span>İLK SÜRÜM · 0.2.0</span></footer>
  </main>;
}
