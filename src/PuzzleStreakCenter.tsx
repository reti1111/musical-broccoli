import { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';
import { RUSH_PUZZLES } from './PuzzleRushCenter';
import { tacticsPuzzleStart } from './GambitTacticsArena';
import './challenge-modes.css';

const FILES = 'abcdefgh';
const GLYPHS: Record<string,string> = {
  wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',
  bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟',
};
const STORAGE = 'veyra:puzzle-streak:v1';
type Best = { score: number; date: string };
function readBest(): Best {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE) || '{}');
    return { score: Math.max(0, Number(value.score) || 0), date: typeof value.date === 'string' ? value.date : '' };
  } catch { return { score: 0, date: '' }; }
}

export default function PuzzleStreakCenter() {
  const [running,setRunning] = useState(false);
  const [finished,setFinished] = useState(false);
  const [score,setScore] = useState(0);
  const [lives,setLives] = useState(3);
  const [queue,setQueue] = useState<number[]>(() => RUSH_PUZZLES.map((_,index) => index));
  const [queueIndex,setQueueIndex] = useState(0);
  const [fen,setFen] = useState(() => tacticsPuzzleStart(RUSH_PUZZLES[0]));
  const [stepIndex,setStepIndex] = useState(0);
  const [selected,setSelected] = useState<Square|null>(null);
  const [notice,setNotice] = useState('Süre sınırı olmadan doğru hamleleri art arda bul. Üç yanlış cevap seriyi bitirir.');
  const [best,setBest] = useState<Best>(readBest);
  const puzzle = RUSH_PUZZLES[queue[queueIndex] ?? 0];
  const game = useMemo(() => new Chess(fen),[fen]);
  const step = puzzle.steps[stepIndex];
  const squares = useMemo(() => {
    const values = Array.from({length:64},(_,index)=>(FILES[index%8]+String(8-Math.floor(index/8))) as Square);
    return puzzle.side === 'b' ? values.reverse() : values;
  },[puzzle.side]);
  const legal = useMemo(() => selected ? game.moves({square:selected,verbose:true}).map(move=>move.to as Square) : [],[game,selected]);

  useEffect(() => {
    if (!finished) return;
    setBest(current => {
      if (score <= current.score) return current;
      const next = {score,date:new Date().toLocaleDateString('tr-TR')};
      try { localStorage.setItem(STORAGE,JSON.stringify(next)); } catch { /* Local record remains in memory. */ }
      return next;
    });
  },[finished,score]);

  const load = (index:number,nextQueue=queue) => {
    const normalized = ((index % nextQueue.length) + nextQueue.length) % nextQueue.length;
    const nextPuzzle = RUSH_PUZZLES[nextQueue[normalized] ?? 0];
    setQueueIndex(normalized);
    setFen(tacticsPuzzleStart(nextPuzzle));
    setStepIndex(0);
    setSelected(null);
  };
  const start = () => {
    const nextQueue = RUSH_PUZZLES.map((_,index)=>index);
    for (let index=nextQueue.length-1;index>0;index--) {
      const swap = Math.floor(Math.random()*(index+1));
      [nextQueue[index],nextQueue[swap]]=[nextQueue[swap],nextQueue[index]];
    }
    setQueue(nextQueue);
    setQueueIndex(0);
    setFen(tacticsPuzzleStart(RUSH_PUZZLES[nextQueue[0]]));
    setStepIndex(0);
    setSelected(null);
    setScore(0);
    setLives(3);
    setFinished(false);
    setNotice('Seri başladı. Her konumda bütün zorlayıcı cevapları hesapla.');
    setRunning(true);
  };
  const nextPuzzle = (message:string) => {
    load(queueIndex+1);
    setNotice(message);
  };
  const wrong = () => {
    const remaining = lives-1;
    setLives(remaining);
    if (remaining<=0) {
      setRunning(false);
      setFinished(true);
      setNotice('Üç canını kullandın. Seri tamamlandı.');
    } else nextPuzzle('Yanlış hamle. Bir can kaybettin; yeni konuma geç.');
  };
  const playMove = (from:Square,to:Square) => {
    if (!running || finished || step?.by!=='player') return;
    const actual = game.moves({verbose:true}).find(move=>move.from===from&&move.to===to);
    if (!actual) return;
    const expected = game.moves({verbose:true}).find(move=>move.san===step.san);
    if (!expected || actual.from!==expected.from || actual.to!==expected.to || actual.promotion!==expected.promotion) {
      wrong();
      return;
    }
    const nextGame = new Chess(fen);
    nextGame.move(actual);
    let cursor = stepIndex+1;
    while (cursor<puzzle.steps.length && puzzle.steps[cursor].by==='reply') {
      try { nextGame.move(puzzle.steps[cursor].san); cursor++; }
      catch { break; }
    }
    if (cursor>=puzzle.steps.length) {
      setScore(value=>value+1);
      nextPuzzle('Doğru! Seri +1. Sıradaki taktik hazır.');
    } else {
      setFen(nextGame.fen());
      setStepIndex(cursor);
      setSelected(null);
      setNotice('İyi hamle. Kombinasyonun devamını tamamla.');
    }
  };
  const clickSquare = (square:Square) => {
    if (!running || finished || step?.by!=='player') return;
    if (selected && legal.includes(square)) { playMove(selected,square); return; }
    const piece = game.get(square);
    setSelected(piece&&piece.color===game.turn()?square:null);
  };
  const boardDrag = useBoardDrag<Square>(
    (from,to)=>playMove(from,to),
    from=>{const piece=game.get(from);return Boolean(piece&&piece.color===game.turn()&&running&&!finished&&step?.by==='player');}
  );

  return <section className="challenge-shell">
    <header className="challenge-head"><div><span>VEYRA CHESS · SÜRESİZ TAKTİK SERİSİ</span><h2>Puzzle Streak</h2><p>Saat yok. Üç canın var. Doğru hesaplamayla serini uzat.</p></div><strong>♜</strong></header>
    <div className="rush-stats">
      <article><small>SERİ</small><b>{score}</b></article>
      <article><small>KALAN CAN</small><b>{'♥ '.repeat(lives)||'—'}</b></article>
      <article><small>REKOR</small><b>{best.score}</b></article>
      <article><small>GÖREV</small><b>{running?queueIndex+1:'—'}</b></article>
    </div>
    <div className="rush-layout">
      <div className="rush-board" role="grid" aria-label="Puzzle Streak tahtası">
        {squares.map((square,index)=>{
          const piece=game.get(square),row=Math.floor(index/8),file=index%8;
          return <button type="button" key={square} aria-label={square}
            className={((row+file)%2?'dark':'light')+(selected===square?' selected':'')+(selected&&legal.includes(square)?' target':'')}
            {...boardDrag.squareProps(square)}
            onClick={()=>{if(boardDrag.shouldIgnoreClick())return;clickSquare(square);}}>
            {file===0&&<small>{8-row}</small>}{row===7&&<small>{FILES[file]}</small>}
            {piece&&<span {...boardDrag.pieceProps(square,piece.color===game.turn()&&running&&!finished&&step?.by==='player')} className={piece.color==='w'?'white-piece':'black-piece'}>{GLYPHS[piece.color+piece.type]}</span>}
          </button>;
        })}
      </div>
      <aside className="rush-info">
        <span className="challenge-tag">{puzzle.level} · {puzzle.theme}</span>
        <h3>{puzzle.title}</h3><p role="status">{notice}</p>
        <small>{RUSH_PUZZLES.length} doğrulanmış konum · Çok hamleli kombinasyonlar</small>
        {!running&&!finished&&<button className="challenge-primary" onClick={start}>Seriyi başlat</button>}
        {finished&&<><div className="rush-result"><b>Seri sonucu: {score}</b><span>{score>best.score?'Yeni rekor!':'En iyi seri: '+best.score}</span></div><button className="challenge-primary" onClick={start}>Yeniden dene</button></>}
        {running&&<button className="challenge-secondary" onClick={()=>{setRunning(false);setFinished(true);setNotice('Seriyi erken bitirdin.');}}>Seriyi bitir</button>}
      </aside>
    </div>
    <p className="challenge-footnote">Puzzle Streak, Puzzle Rush ile aynı doğrulanmış görev havuzunu kullanır. Yanlış cevapta bir can azalır; ipucu veya motor yardımı verilmez. En iyi seri yalnızca bu tarayıcıda saklanır.</p>
  </section>;
}
