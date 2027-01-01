import {useEffect,useMemo,useState} from 'react';
import {Chess,type Square} from 'chess.js';
import { useBoardDrag } from './boardDrag';
import {TACTICS_PUZZLES,tacticsPuzzleStart,type TacticsPuzzle} from './GambitTacticsArena';
import {DAILY_PUZZLES} from './dailyPuzzleBank';
import './challenge-modes.css';
const FILES='abcdefgh',GLYPHS:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'},STORAGE='veyra:puzzle-rush:v1';
type Best={score:number;date:string};
function readBest():Best{try{const v=JSON.parse(localStorage.getItem(STORAGE)||'{}');return{score:Math.max(0,Number(v.score)||0),date:typeof v.date==='string'?v.date:''};}catch{return{score:0,date:''};}}
function formatTime(s:number){return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
const DAILY_RUSH_PUZZLES:TacticsPuzzle[]=DAILY_PUZZLES.map(item=>{
 const position=new Chess(item.fen);
 const move=position.move({from:item.solution.slice(0,2) as Square,to:item.solution.slice(2,4) as Square,...(item.solution.length===5?{promotion:item.solution[4]}:{})});
 return {id:'daily-rush-'+item.id,title:item.title+' · '+String(item.id).padStart(3,'0'),theme:item.theme,level:item.difficulty==='Kolay'?'Başlangıç':item.difficulty==='Zor'?'İleri':'Orta',side:new Chess(item.fen).turn(),fen:item.fen,steps:[{by:'player',san:move.san}],concept:item.theme,hint:'Vezir ve şahın koordinasyonunu incele; rakip şahın bütün kaçış karelerini hesapla.',explain:'Doğru hamle '+move.san+'. Hamle, rakip şahın kaçış karelerini kapatarak matı tamamlıyor.'};
});
export const RUSH_PUZZLES:TacticsPuzzle[]=[...TACTICS_PUZZLES,...DAILY_RUSH_PUZZLES];
export default function PuzzleRushCenter(){
 const [running,setRunning]=useState(false),[finished,setFinished]=useState(false),[seconds,setSeconds]=useState(180),[score,setScore]=useState(0),[lives,setLives]=useState(3),[queue,setQueue]=useState<number[]>(()=>RUSH_PUZZLES.map((_,i)=>i)),[queueIndex,setQueueIndex]=useState(0),[fen,setFen]=useState(()=>tacticsPuzzleStart(TACTICS_PUZZLES[0])),[stepIndex,setStepIndex]=useState(0),[selected,setSelected]=useState<Square|null>(null),[notice,setNotice]=useState('3 dakika içinde olabildiğince çok taktiği çöz. Yanlış cevapta bir can kaybedersin.'),[best,setBest]=useState<Best>(readBest);
 const puzzle=RUSH_PUZZLES[queue[queueIndex]??0],game=useMemo(()=>new Chess(fen),[fen]),squares=useMemo(()=>{const a=Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square);return puzzle.side==='b'?a.reverse():a;},[puzzle.side]),legal=useMemo(()=>selected?game.moves({square:selected,verbose:true}).map(m=>m.to as Square):[],[game,selected]),step=puzzle.steps[stepIndex];
 useEffect(()=>{if(!running)return;const timer=window.setInterval(()=>setSeconds(v=>{if(v<=1){setRunning(false);setFinished(true);return 0;}return v-1;}),1000);return()=>window.clearInterval(timer);},[running]);
 useEffect(()=>{if(!finished)return;setBest(current=>{if(score<=current.score)return current;const next={score,date:new Date().toLocaleDateString('tr-TR')};try{localStorage.setItem(STORAGE,JSON.stringify(next));}catch{}return next;});},[finished,score]);
 const load=(i:number,q=queue)=>{const normalized=((i%q.length)+q.length)%q.length;const p=RUSH_PUZZLES[q[normalized]??0];setQueueIndex(normalized);setFen(tacticsPuzzleStart(p));setStepIndex(0);setSelected(null);};
 const next=(msg:string)=>{load(queueIndex+1);setNotice(msg);};
 const start=()=>{const q=RUSH_PUZZLES.map((_,i)=>i);for(let i=q.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[q[i],q[j]]=[q[j],q[i]];}setQueue(q);setQueueIndex(0);setFen(tacticsPuzzleStart(RUSH_PUZZLES[q[0]]));setStepIndex(0);setSelected(null);setSeconds(180);setScore(0);setLives(3);setFinished(false);setNotice('Başladı! Zorlayıcı hamleleri sırayla hesapla.');setRunning(true);};
 const wrong=()=>{const left=lives-1;setLives(left);if(left<=0){setRunning(false);setFinished(true);setNotice('Üç canını da kullandın. Tur tamamlandı.');}else next('Yanlış hamle. Bir can kaybettin; yeni konuma geç.');};
 const click=(sq:Square)=>{if(!running||finished)return;if(selected&&legal.includes(sq)){const expected=step?.by==='player'?game.moves({verbose:true}).find(m=>m.san===step.san):undefined,actual=game.moves({verbose:true}).find(m=>m.from===selected&&m.to===sq);if(!actual){setSelected(null);return;}if(!expected||actual.from!==expected.from||actual.to!==expected.to||actual.promotion!==expected.promotion){wrong();return;}const nextGame=new Chess(fen);nextGame.move(actual);let cursor=stepIndex+1;while(cursor<puzzle.steps.length&&puzzle.steps[cursor].by==='reply'){try{nextGame.move(puzzle.steps[cursor].san);cursor++;}catch{break;}}if(cursor>=puzzle.steps.length){setScore(v=>v+1);next('Doğru! +1 puan. Sıradaki taktik.');}else{setFen(nextGame.fen());setStepIndex(cursor);setSelected(null);setNotice('Güzel hamle. Rakibin cevabını hesapla ve devam et.');}return;}const piece=game.get(sq);setSelected(piece&&piece.color===game.turn()?sq:null);};
 const boardDrag=useBoardDrag<Square>((from,to)=>{
  if(!running||finished)return;
  const expected=step?.by==='player'?game.moves({verbose:true}).find(m=>m.san===step.san):undefined;
  const actual=game.moves({verbose:true}).find(m=>m.from===from&&m.to===to);
  if(!actual)return;
  if(!expected||actual.from!==expected.from||actual.to!==expected.to||actual.promotion!==expected.promotion){wrong();return;}
  const nextGame=new Chess(fen);nextGame.move(actual);let cursor=stepIndex+1;
  while(cursor<puzzle.steps.length&&puzzle.steps[cursor].by==='reply'){try{nextGame.move(puzzle.steps[cursor].san);cursor++;}catch{break;}}
  if(cursor>=puzzle.steps.length){setScore(v=>v+1);next('Doğru! +1 puan. Sıradaki taktik.');}
  else{setFen(nextGame.fen());setStepIndex(cursor);setSelected(null);setNotice('Güzel hamle. Rakibin cevabını hesapla ve devam et.');}
 },from=>{const piece=game.get(from);return Boolean(piece&&piece.color===game.turn()&&running&&!finished&&step?.by==='player');});
 return <section className="challenge-shell"><header className="challenge-head"><div><span>VEYRA CHESS · ZAMANLI TAKTİK</span><h2>Puzzle Rush</h2><p>3 dakikada mümkün olduğunca çok taktiği çöz. Yanlış cevaplar can götürür.</p></div><strong>♟</strong></header>
 <div className="rush-stats"><article><small>SÜRE</small><b className={seconds<=30?'urgent':''}>{formatTime(seconds)}</b></article><article><small>PUAN</small><b>{score}</b></article><article><small>CAN</small><b>{'♥ '.repeat(lives)||'—'}</b></article><article><small>REKOR</small><b>{best.score}</b></article></div>
 <div className="rush-layout"><div className="rush-board" role="grid" aria-label="Puzzle Rush tahtası">{squares.map((sq,i)=>{const p=game.get(sq),r=Math.floor(i/8),f=i%8;return <button type="button" key={sq} aria-label={sq} className={((r+f)%2?'dark':'light')+(selected===sq?' selected':'')+(selected&&legal.includes(sq)?' target':'')} {...boardDrag.squareProps(sq)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;click(sq);}}>{f===0&&<small>{8-r}</small>}{r===7&&<small>{FILES[f]}</small>}{p&&<span {...boardDrag.pieceProps(sq,p.color===game.turn()&&running&&!finished&&step?.by==='player')} className={p.color==='w'?'white-piece':'black-piece'}>{GLYPHS[p.color+p.type]}</span>}</button>;})}</div>
 <aside className="rush-info"><span className="challenge-tag">{puzzle.level} · {puzzle.theme}</span><h3>{puzzle.title}</h3><p>{notice}</p><small>Görev {queueIndex+1} · {RUSH_PUZZLES.length} doğrulanmış konum</small>{!running&&!finished&&<button className="challenge-primary" onClick={start}>3 dakikalık turu başlat</button>}{finished&&<><div className="rush-result"><b>Tur sonucu: {score} puan</b><span>{score>best.score?'Yeni rekor!':'En iyi skor: '+best.score}</span></div><button className="challenge-primary" onClick={start}>Tekrar oyna</button></>}{running&&<button className="challenge-secondary" onClick={()=>{setRunning(false);setFinished(true);setNotice('Turu erken bitirdin.');}}>Turu bitir</button>}</aside></div>
 <p className="challenge-footnote">İlk Rush sürümü Taktik Arenası'nın çok hamleli taktiklerine ek olarak, günlük bulmaca bankasındaki 730 benzersiz ve otomatik doğrulanmış mat konumunu kullanır. Toplam 736 görev bulunur.</p></section>;
}