import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';
import { TACTICAL_CURRICULUM } from './tacticalCurriculum.mjs';

const FILES = 'abcdefgh';
const GLYPHS: Record<string,string> = { wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟' };
type Puzzle = (typeof TACTICAL_CURRICULUM)[number];

export default function TacticalCurriculum() {
  const [index,setIndex] = useState(0);
  const [fen,setFen] = useState(TACTICAL_CURRICULUM[0].fen);
  const [ply,setPly] = useState(0);
  const [selected,setSelected] = useState<Square|null>(null);
  const [notice,setNotice] = useState('Beyazın en iyi hamlesini bul. Rakibin zorunlu cevabını dikkatle izle.');
  const [completed,setCompleted] = useState<string[]>([]);
  const puzzle: Puzzle = TACTICAL_CURRICULUM[index];
  const game = useMemo(()=>new Chess(fen),[fen]);
  const squares = useMemo(()=>Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square),[]);
  const legal = useMemo(()=>selected?game.moves({square:selected,verbose:true}).map(move=>move.to as Square):[],[game,selected]);
  const reset = (nextIndex=index) => {
    const next = TACTICAL_CURRICULUM[nextIndex];
    setIndex(nextIndex);setFen(next.fen);setPly(0);setSelected(null);
    setNotice('Beyazın en iyi hamlesini bul. Rakibin zorunlu cevabını dikkatle izle.');
  };
  const play = (from:Square,to:Square) => {
    if(completed.includes(puzzle.id) && ply >= puzzle.line.length) return;
    const next = new Chess(fen);
    let move;
    try { move = next.move({from,to,promotion:'q'}); } catch { move = null; }
    if(!move) { setNotice('Bu hamle yasal değil.');setSelected(null);return; }
    if(move.san !== puzzle.line[ply]) {
      setNotice('Bu hamle yasal, ancak taktik fikri kaçırıyor. Rakibin şah çekişlerine ve taşların savunmasına tekrar bak.');
      setSelected(null);return;
    }
    let nextPly = ply + 1;
    let feedback = 'Doğru hamle: '+move.san+'.';
    if(nextPly < puzzle.line.length) {
      const reply = next.move(puzzle.line[nextPly]);
      nextPly += 1;
      feedback += ' Rakibin en dirençli cevabı: '+reply.san+'.';
    }
    setFen(next.fen());setPly(nextPly);setSelected(null);
    if(nextPly >= puzzle.line.length) {
      setCompleted(current=>current.includes(puzzle.id)?current:[...current,puzzle.id]);
      setNotice('Taktik tamamlandı! '+puzzle.explanation);
    } else setNotice(feedback+' Sıradaki hamlede kazancı tamamla.');
  };
  const boardDrag = useBoardDrag<Square>(play,from=>{const piece=game.get(from);return Boolean(piece&&piece.color===game.turn()&&game.turn()==='w'&&ply<puzzle.line.length);});
  const click = (square:Square) => {
    if(ply>=puzzle.line.length) return;
    if(selected && legal.includes(square)) { play(selected,square);return; }
    const piece=game.get(square);
    setSelected(piece&&piece.color===game.turn()&&piece.color==='w'?square:null);
  };
  return <section className="tactical-curriculum">
    <header><div><span>VEYRA TACTICS · ÇOK HAMLELİ ÇALIŞMA</span><h2>Taktik laboratuvarı</h2><p>Çatal, açmaz ve açık hat fikirlerini yasal hamle dizileriyle çalış.</p></div><b>{completed.length}/{TACTICAL_CURRICULUM.length}</b></header>
    <div className="tactical-curriculum-layout">
      <nav aria-label="Taktik bulmacaları">{TACTICAL_CURRICULUM.map((item,i)=><button type="button" key={item.id} className={i===index?'active':''} onClick={()=>reset(i)}><small>{item.level} · {item.rating}</small><b>{item.title}</b><span>{completed.includes(item.id)?'✓ Tamamlandı':item.theme}</span></button>)}</nav>
      <div className="tactical-curriculum-main">
        <div className="tactical-curriculum-board" role="grid" aria-label={puzzle.title}>{squares.map((square,i)=>{const piece=game.get(square),row=Math.floor(i/8),file=i%8;return <button type="button" role="gridcell" key={square} aria-label={square} className={((row+file)%2?'dark':'light')+(selected===square?' selected':'')+(selected&&legal.includes(square)?' target':'')} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;click(square);}}>{file===0&&<small>{8-row}</small>}{row===7&&<small>{FILES[file]}</small>}{piece&&<span {...boardDrag.pieceProps(square,game.get(square)?.color==='w'&&ply<puzzle.line.length)} className={piece.color==='w'?'white-piece':'black-piece'}>{GLYPHS[piece.color+piece.type]}</span>}</button>;})}</div>
        <aside><span>{puzzle.level} · {puzzle.rating} puan · {puzzle.theme}</span><h3>{puzzle.title}</h3><p>{puzzle.explanation}</p><div role="status" className={ply>=puzzle.line.length?'solved':''}>{notice}</div><div className="tactical-curriculum-progress"><i style={{width:(ply/puzzle.line.length*100)+'%'}}/></div><small>{ply}/{puzzle.line.length} yarım hamle · {completed.length} bulmaca tamamlandı</small><div><button type="button" onClick={()=>reset()}>Tekrar dene</button><button type="button" onClick={()=>reset((index+1)%TACTICAL_CURRICULUM.length)}>Sonraki bulmaca →</button></div></aside>
      </div>
    </div>
  </section>;
}
