import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';

type Step={by:'player'|'reply';san:string};
type Puzzle={id:string;title:string;theme:string;level:string;side:'w'|'b';setup:string[];steps:Step[];concept:string;hint:string;explain:string;};
const PUZZLES:Puzzle[]=[
 {id:'legals-mate',title:'Legal Tuzağı',theme:'Açık şah · Mat ağı',level:'Orta',side:'w',setup:['e4','e5','Nf3','d6','Bc4','Bg4','Nc3','g6'],steps:[{by:'player',san:'Nxe5'},{by:'reply',san:'Bxd1'},{by:'player',san:'Bxf7+'},{by:'reply',san:'Ke7'},{by:'player',san:'Nd5#'}],concept:'Rakibin vezirini almasına izin veriyor gibi görünürken şahı zorlayıcı hamlelerle aç.',hint:'e5 karesindeki piyonu hedefle; atın merkezden şah kanadına sıçrayışı taktiği başlatıyor.',explain:'At fedasıyla e5 piyonu alınır. Siyah veziri alırsa fil f7+ ile şahı açılır ve at d5 üzerinden mat ağı kurar.'},
 {id:'scholars-mate',title:'F7 zayıflığı',theme:'Çift saldırı · Mat',level:'Başlangıç',side:'w',setup:['e4','e5','Bc4','Nc6','Qh5','Nf6'],steps:[{by:'player',san:'Qxf7#'}],concept:'Vezir ve filin aynı zayıf kareye yönelmesi.',hint:'f7 karesine bak. Fil c4 çaprazında, vezir h5 üzerinden destek veriyor.',explain:'Qxf7 hamlesi mat eder: şahın kaçış kareleri ve savunma seçenekleri yetersizdir.'},
 {id:'fools-mate',title:'Şah kanadı ihlali',theme:'Açık çapraz · Mat',level:'Başlangıç',side:'b',setup:['f3','e5','g4'],steps:[{by:'player',san:'Qh4#'}],concept:'Şah önündeki piyonları gereksiz sürmek çaprazı açabilir.',hint:'Siyah vezirin d8-h4 çaprazını kontrol et; e1-h4 hattı açıldı.',explain:'Qh4# doğrudan mattır. f2 ve g2 piyonlarının ilerlemesi şahın çevresindeki savunmayı zayıflatmıştır.'}
];
const GLYPHS:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const FILES='abcdefgh',STORAGE='veyra:tactics-arena:v1';
type Progress={solved:string[];attempts:number;correct:number;streak:number;};
function readProgress():Progress{try{const value=JSON.parse(localStorage.getItem(STORAGE)||'{}');return{solved:Array.isArray(value.solved)?value.solved:[],attempts:Number(value.attempts)||0,correct:Number(value.correct)||0,streak:Number(value.streak)||0};}catch{return{solved:[],attempts:0,correct:0,streak:0};}}
function writeProgress(value:Progress){try{localStorage.setItem(STORAGE,JSON.stringify(value));}catch{/* Keep the current session playable when storage is unavailable. */}}
function startPosition(puzzle:Puzzle){const game=new Chess();for(const san of puzzle.setup)game.move(san);return game;}
export default function GambitTacticsArena(){
 const [index,setIndex]=useState(0),[fen,setFen]=useState(()=>startPosition(PUZZLES[0]).fen()),[stepIndex,setStepIndex]=useState(0),[selected,setSelected]=useState<Square|null>(null),[notice,setNotice]=useState('Tahtada doğru hamleyi bul. Rakibin cevabı doğru hamleden sonra otomatik oynanır.'),[hintLevel,setHintLevel]=useState(0),[solved,setSolved]=useState(false),[progress,setProgress]=useState<Progress>(readProgress);
 const puzzle=PUZZLES[index],game=useMemo(()=>new Chess(fen),[fen]),step=puzzle.steps[stepIndex];
 const legal=useMemo(()=>selected?game.moves({square:selected,verbose:true}).map(move=>move.to as Square):[],[game,selected]);
 const expected=useMemo(()=>step?.by==='player'?game.moves({verbose:true}).find(move=>move.san===step.san):undefined,[game,step]);
 const squares=useMemo(()=>{const list=Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square);return puzzle.side==='w'?list:[...list].reverse();},[puzzle.side]);
 const persist=(next:Progress)=>{setProgress(next);writeProgress(next);};
 const loadPuzzle=(nextIndex:number)=>{const next=PUZZLES[nextIndex];setIndex(nextIndex);setFen(startPosition(next).fen());setStepIndex(0);setSelected(null);setHintLevel(0);setSolved(false);setNotice('Yeni konum hazır. En iyi hamleyi tahtada bul.');};
 const chooseSquare=(square:Square)=>{
  if(solved||!step||step.by!=='player')return;
  const piece=game.get(square);
  if(selected&&legal.includes(square)){
   const next=new Chess(fen);
   try{
    const move=next.move({from:selected,to:square,promotion:'q'});
    if(move.san!==step.san){const updated={...progress,attempts:progress.attempts+1,streak:0};persist(updated);setNotice('Bu hamle konumda yasal ama taktiğin çözümü değil. Rakibin en güçlü cevabını yeniden hesapla.');setSelected(null);return;}
    const updated={...progress,attempts:progress.attempts+1,correct:progress.correct+1};let cursor=stepIndex+1;
    while(cursor<puzzle.steps.length&&puzzle.steps[cursor].by==='reply'){next.move(puzzle.steps[cursor].san);cursor++;}
    if(cursor>=puzzle.steps.length){const done={...updated,solved:[...new Set([...updated.solved,puzzle.id])],streak:updated.streak+1};persist(done);setSolved(true);setStepIndex(cursor);setFen(next.fen());setSelected(null);setNotice('Mükemmel! Varyantı doğru tamamladın. '+puzzle.explain);return;}
    persist(updated);setStepIndex(cursor);setFen(next.fen());setSelected(null);setNotice(move.san+' doğru. Rakibin cevabı otomatik oynandı; sıradaki kritik hamleyi bul.');
   }catch{setNotice('Hamle doğrulanamadı. Baştan deneyebilirsin.');}
   return;
  }
  if(piece&&piece.color===game.turn()){setSelected(square);return;}
  setSelected(null);
 };
 const showHint=()=>{const next=Math.min(2,hintLevel+1);setHintLevel(next);setNotice(next===1?puzzle.hint:expected?'İpucu 2: '+expected.from.toUpperCase()+' → '+expected.to.toUpperCase()+' karesini dene.':'Bu konumun çözüm hamlesi tamamlandı.');};
 const reset=()=>loadPuzzle(index);
 const accuracy=progress.attempts?Math.round(progress.correct/progress.attempts*100):0;
 return <section className="tactics-arena">
  <header className="tactics-arena-head"><div><p className="eyebrow">VEYRA · HESAPLA, BUL, UYGULA</p><h3>Taktik Arenası</h3><p>Gambit ve açılış konumlarında kritik hamleyi kendin bul. Doğru devam yolunu tamamla.</p></div><strong>{progress.solved.length}/{PUZZLES.length}<small>çözülen taktik</small></strong></header>
  <div className="tactics-stats"><article><small>DOĞRULUK</small><b>%{accuracy}</b></article><article><small>DOĞRU HAMLE</small><b>{progress.correct}</b></article><article><small>DENEME</small><b>{progress.attempts}</b></article><article><small>SERİ</small><b>{progress.streak}</b></article></div>
  <div className="tactics-layout">
   <aside className="tactics-puzzle-list">{PUZZLES.map((item,i)=><button type="button" key={item.id} className={index===i?'active':''} onClick={()=>loadPuzzle(i)}><span>{progress.solved.includes(item.id)?'✓':String(i+1).padStart(2,'0')}</span><b>{item.title}</b><small>{item.theme} · {item.level}</small></button>)}</aside>
   <div className="tactics-board-panel">
    <div className="tactics-board-meta"><div><small>GÖREV {index+1}/{PUZZLES.length}</small><b>{puzzle.title}</b></div><span>{solved?'Tamamlandı':step?.by==='player'?'Senin hamlen':'Varyant'}</span></div>
    <div className="tactics-board" role="grid" aria-label={puzzle.title+' taktik tahtası'}>{squares.map((square,index)=>{const piece=game.get(square),row=Math.floor(index/8),file=index%8;return <button type="button" role="gridcell" key={square} aria-label={square+(piece?' '+(piece.color==='w'?'beyaz':'siyah')+' '+piece.type:'')} className={'tactics-square '+((row+file)%2===0?'light':'dark')+(selected===square?' selected':'')+(hintLevel===2&&expected&&(square===expected.from||square===expected.to)?' hint-square':'')} onClick={()=>chooseSquare(square)}>{file===0&&<small>{puzzle.side==='w'?8-row:row+1}</small>}{piece&&<span className={piece.color==='w'?'white':'black'}>{GLYPHS[(piece.color==='w'?'w':'b')+piece.type]}</span>}{legal.includes(square)&&<i className={piece?'capture':'dot'}/>}</button>;})}</div>
    <div className="tactics-controls"><button type="button" onClick={reset}>Yeniden başlat</button><button type="button" onClick={showHint} disabled={solved||hintLevel>=2}>İpucu {hintLevel}/2</button><button type="button" className="primary" onClick={()=>loadPuzzle((index+1)%PUZZLES.length)}>Sonraki taktik →</button></div>
    <p className="tactics-notice" aria-live="polite">{notice}</p>
    <div className="tactics-concept"><small>TAKTİK TEMASI</small><p>{puzzle.concept}</p>{solved&&<p className="tactics-explanation">{puzzle.explain}</p>}</div>
   </div>
  </div>
 </section>;
}
