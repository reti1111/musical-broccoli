import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';

type Course={id:string;name:string;focus:string;moves:string[];lesson:string;};
const COURSES:Course[]=[
{id:'kings',name:'Şah Gambiti',focus:'Merkez ve hızlı gelişim',moves:['e4','e5','f4','exf4','Nf3','g5','Bc4','g4','O-O'],lesson:'Beyaz f-piyonunu vererek gelişim ve saldırı temposu arar. Siyahın ...g5–g4 planı alan kazanır ama şah güvenliğini ve gelişimini geciktirebilir.'},
{id:'evans',name:'Evans Gambiti',focus:'c3 ve d4 merkez kırışı',moves:['e4','e5','Nf3','Nc6','Bc4','Bc5','b4','Bxb4','c3','Ba5','d4'],lesson:'Beyaz b-piyonunu verip c3 ve d4 ile merkezi açmayı hedefler. Her merkez kırışından önce taşlarının gelişimini ve rakibin merkez karşılığını hesapla.'},
{id:'danish',name:'Danimarka Gambiti',focus:'Açık fil çaprazları',moves:['e4','e5','d4','exd4','c3','dxc3','Bc4','cxb2','Bxb2'],lesson:'Beyaz piyon(lar) karşılığında iki filin etkinliğini ve hızlı gelişimi hedefler. Siyahın merkezi kapatma hamlelerine dikkat et.'},
{id:'morra',name:'Smith–Morra Gambiti',focus:'Açık c ve d hatları',moves:['e4','c5','d4','cxd4','c3','dxc3','Nxc3','Nc6','Nf3','d6','Bc4'],lesson:'Beyaz c-piyonunu verip atla geri alarak açık hatlar ve gelişim temposu elde eder. Siyahın sağlam ...d6 ve ...a6 düzenine karşı acele saldırma.'},
{id:'benko',name:'Benko Gambiti',focus:'Vezir kanadında uzun vadeli baskı',moves:['d4','Nf6','c4','c5','d5','b5','cxb5','a6','bxa6','Bxa6'],lesson:'Siyah b-piyonunu vererek a ve b hatlarında uzun vadeli kale baskısı arar. Bu örnek ana fikri gösterir; devamı beyazın seçimine göre değişir.'}
];
const GLYPHS:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const FILES='abcdefgh';
const STORAGE='veyra:academy-gambit-lessons:v1';
function readDone():string[]{try{return JSON.parse(localStorage.getItem(STORAGE)||'[]');}catch{return [];}}
export default function GambitBoardTrainer(){
 const [courseId,setCourseId]=useState(COURSES[0].id),[ply,setPly]=useState(0),[fen,setFen]=useState(new Chess().fen()),[selected,setSelected]=useState<Square|null>(null),[notice,setNotice]=useState('Tahtada yasal hamleler yapabilir veya ana varyantı adım adım izleyebilirsin.'),[done,setDone]=useState<string[]>(readDone);
 const course=COURSES.find(item=>item.id===courseId)??COURSES[0];
 const game=useMemo(()=>new Chess(fen),[fen]);
 const legal=useMemo(()=>selected?game.moves({square:selected,verbose:true}).map(move=>move.to as Square):[],[game,selected]);
 const squares=Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square);
 const loadAt=(count:number)=>{const next=new Chess();for(const san of course.moves.slice(0,count))next.move(san);setFen(next.fen());setPly(count);setSelected(null);setNotice(count===course.moves.length?'Örnek çizgi tamamlandı. Şimdi konumu serbestçe inceleyebilirsin.':count===0?'Başlangıç konumundasın.':'Varyant '+count+' yarım hamle ileride.');};
 const chooseCourse=(id:string)=>{setCourseId(id);const item=COURSES.find(value=>value.id===id)!;const next=new Chess();for(const san of item.moves.slice(0,0))next.move(san);setFen(next.fen());setPly(0);setSelected(null);setNotice('Yeni ders başladı. İlk hamleyi tahtada dene veya varyantı izle.');};
 const clickSquare=(square:Square)=>{const piece=game.get(square);if(selected&&legal.includes(square)){const next=new Chess(fen);try{const move=next.move({from:selected,to:square,promotion:'q'});setFen(next.fen());setPly(0);setSelected(null);setNotice(move.san+' oynandı. Serbest çalışma modundasın; ana çizgiye dönmek için Baştan seç.');}catch{setNotice('Bu hamle yasal değil.');}return;}if(piece&&piece.color===game.turn()){setSelected(square);return;}setSelected(null);};
 const boardDrag=useBoardDrag<Square>((from,to)=>{const next=new Chess(fen);try{const move=next.move({from,to,promotion:'q'});setFen(next.fen());setPly(0);setSelected(null);setNotice(move.san+' oynandı. Serbest çalışma modundasın; ana çizgiye dönmek için Baştan seç.');}catch{setNotice('Bu hamle yasal değil.');}},from=>{const piece=game.get(from);return Boolean(piece&&piece.color===game.turn());});
 const playNext=()=>{if(ply>=course.moves.length){setNotice('Ana varyant tamamlandı.');return;}const next=new Chess(fen);try{const move=next.move(course.moves[ply]);setFen(next.fen());setPly(ply+1);setSelected(null);setNotice((ply%2===0?'Beyaz':'Siyah')+' hamlesi: '+move.san+'.');}catch{setNotice('Varyantta hamle doğrulama hatası. Baştan başlat.');}};
 const complete=()=>{const next=[...new Set([...done,course.id])];setDone(next);try{localStorage.setItem(STORAGE,JSON.stringify(next));}catch{/* Progress remains available for this session. */}setNotice('Ders tamamlandı. Öğrendiğin planı kendi oyununda aramayı dene.');};
 const reset=()=>loadAt(0);
 return <section className="gambit-trainer">
  <header className="gambit-trainer-head"><div><p className="eyebrow">VEYRA · TAHTA ÜZERİNDE ÖĞREN</p><h3>Gambit laboratuvarı</h3><p>Hamleleri yalnızca okumak yerine tahtada uygula. Tüm hamleler chess.js ile yasal olarak doğrulanır.</p></div><strong>{done.length}/{COURSES.length}<small>ders tamamlandı</small></strong></header>
  <div className="gambit-trainer-layout">
   <aside className="gambit-course-list">{COURSES.map(item=><button key={item.id} className={courseId===item.id?'active':''} onClick={()=>chooseCourse(item.id)}><span>{done.includes(item.id)?'✓':'♟'}</span><b>{item.name}</b><small>{item.focus}</small></button>)}</aside>
   <div className="gambit-board-panel">
    <div className="gambit-board-meta"><div><small>AKTİF DERS</small><b>{course.name}</b></div><span>{ply}/{course.moves.length} yarım hamle</span></div>
    <div className="gambit-board" role="grid" aria-label={course.name+' eğitim tahtası'}>{squares.map((square,index)=>{const piece=game.get(square),row=Math.floor(index/8),file=index%8;return <button type="button" role="gridcell" key={square} aria-label={square+(piece?' '+(piece.color==='w'?'beyaz':'siyah')+' '+piece.type:'')} className={'gambit-square '+((row+file)%2===0?'light':'dark')+(selected===square?' selected':'')} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;clickSquare(square);}}>{file===0&&<small>{8-row}</small>}{piece&&<span {...boardDrag.pieceProps(square,piece.color===game.turn())} className={piece.color==='w'?'white':'black'}>{GLYPHS[(piece.color==='w'?'w':'b')+piece.type]}</span>}{legal.includes(square)&&<i className={piece?'capture':'dot'}/>}</button>;})}</div>
    <div className="gambit-board-controls"><button onClick={reset}>Baştan</button><button onClick={()=>loadAt(Math.max(0,ply-1))} disabled={ply===0}>← Önceki</button><button className="primary" onClick={playNext} disabled={ply>=course.moves.length}>Sonraki hamle →</button><button onClick={()=>loadAt(course.moves.length)}>Çizgiyi göster</button></div>
    <p className="gambit-board-notice" aria-live="polite">{notice}</p>
    <div className="gambit-move-list">{course.moves.map((san,index)=><button key={index} className={index<ply?'played':index===ply?'next':''} onClick={()=>loadAt(index+1)}>{Math.floor(index/2)+1}{index%2===0?'.':'…'} {san}</button>)}</div>
    <article className="gambit-board-lesson"><small>BU DERSİN ANA FİKRİ</small><p>{course.lesson}</p><button onClick={complete}>{done.includes(course.id)?'Ders tamamlandı ✓':'Bu dersi tamamladım'}</button></article>
   </div>
  </div>
 </section>;
}
