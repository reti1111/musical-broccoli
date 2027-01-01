import { useMemo, useRef, useState, useEffect } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';

type Step={by:'player'|'reply';san:string};
type Puzzle={id:string;title:string;theme:string;level:'Başlangıç'|'Orta'|'İleri';side:'w'|'b';setup?:string[];fen?:string;steps:Step[];concept:string;hint:string;explain:string;};
const PUZZLES:Puzzle[]=[
 {id:'legals-mate',title:'Legal Tuzağı',theme:'Açık şah · Mat ağı',level:'İleri',side:'w',setup:['e4','e5','Nf3','d6','Bc4','Bg4','Nc3','g6'],steps:[{by:'player',san:'Nxe5'},{by:'reply',san:'Bxd1'},{by:'player',san:'Bxf7+'},{by:'reply',san:'Ke7'},{by:'player',san:'Nd5#'}],concept:'Rakibin vezirini almasına izin veriyor gibi görünürken şahı zorlayıcı hamlelerle aç.',hint:'e5 karesindeki piyonu hedefle; atın merkezden şah kanadına sıçrayışı taktiği başlatıyor.',explain:'At fedasıyla e5 piyonu alınır. Siyah veziri alırsa fil f7+ ile şahı açılır ve at d5 üzerinden mat ağı kur.'},
 {id:'scholars-mate',title:'F7 zayıflığı',theme:'Çift saldırı · Mat',level:'Başlangıç',side:'w',setup:['e4','e5','Bc4','Nc6','Qh5','Nf6'],steps:[{by:'player',san:'Qxf7#'}],concept:'Vezir ve filin aynı zayıf kareye yönelmesi.',hint:'f7 karesine bak. Fil c4 çaprazında, vezir h5 üzerinden destek veriyor.',explain:'Qxf7 hamlesi mat eder: şahın kaçış kareleri ve savunma seçenekleri yetersizdir.'},
 {id:'fools-mate',title:'Şah kanadı ihlali',theme:'Açık çapraz · Mat',level:'Başlangıç',side:'b',setup:['f3','e5','g4'],steps:[{by:'player',san:'Qh4#'}],concept:'Şah önündeki piyonları gereksiz sürmek çaprazı açabilir.',hint:'Siyah vezirin d8-h4 çaprazını kontrol et; e1-h4 hattı açıldı.',explain:'Qh4# doğrudan mattır. f2 ve g2 piyonlarının ilerlemesi şahın çevresindeki savunmayı zayıflatmıştır.'},
 {id:'queen-rook-mate',title:'Vezir + kale matı',theme:'Korunan fedâ · Mat',level:'Orta',side:'w',fen:'7k/6pp/5Q2/8/8/8/8/6RK w - - 0 1',steps:[{by:'player',san:'Qxg7#'}],concept:'Şahın yanındaki piyonu alırken vezirin korumasını kontrol et.',hint:'g7 karesindeki piyonu hedefle. Kaleni g-hattında destek olarak kullan.',explain:'Vezir g7’de şah çeker; kale aynı dikeyde veziri korur ve siyah şahın kaçış karelerini kapatır.'},
 {id:'king-queen-mate',title:'Şah desteğiyle mat',theme:'Şah aktivitesi · Mat',level:'Başlangıç',side:'w',fen:'k7/8/1QK5/8/8/8/8/8 w - - 0 1',steps:[{by:'player',san:'Qb7#'}],concept:'Oyun sonunda şahın da saldırıya katılması mat ağını tamamlar.',hint:'Veziri b7’ye getir. Bu kareyi beyaz şahın koruduğunu fark et.',explain:'Qb7 mat eder. Beyaz şah b7 karesini korur; vezir a8 şahının kaçış karelerini kontrol eder.'},
 {id:'knight-fork-rook',title:'At çatalı: Şah ve kale',theme:'Çatal · Şah çekerek tempo kazanma',level:'Orta',side:'w',fen:'r3k3/8/8/1N6/8/8/8/6K1 w - - 0 1',steps:[{by:'player',san:'Nc7+'},{by:'reply',san:'Ke7'},{by:'player',san:'Nxa8'}],concept:'Şah çekişiyle rakibin hamlesini zorunlu hâle getirirken aynı anda ağır taşa saldır.',hint:'Atın c7 karesinden hem e8 şahına şah çektiğini hem a8 kalesine saldırdığını fark et.',explain:'Nc7+ çatalı şahı hareket etmeye zorlar. Şah e7’ye çekilince at a8’deki kaleyi alır. Çatalın gücü, şah çekişinin rakibe serbest bir savunma hamlesi bırakmamasıdır.'},
 {id:'queen-pin-rook',title:'Açmaz: Veziri kazan',theme:'Mutlak açmaz · Hat açma',level:'Orta',side:'w',fen:'4k3/4q3/8/8/1B6/8/8/4R1K1 w - - 0 1',steps:[{by:'player',san:'Rxe7+'},{by:'reply',san:'Kd8'}],concept:'Veziri şah ile aynı hat üzerinde tutan mutlak açmazı kullan; arka sıradaki şah nedeniyle vezir hattı terk edemez.',hint:'e1 kalesi ile e8 şahı arasındaki e-dikeyini incele. b4 filinin e7 karesini koruduğunu fark et.',explain:'Rxe7+ veziri alır ve şah çeker. Siyah şah veziri alan karedeki kaleyi alamaz; çünkü fil b4-e7 çaprazında kaleyi korur. Siyah şah kaçınca vezir kaybedilmiş olur.'},
 {id:'rook-file-pin',title:'Açmaz hattı: veziri kazan',theme:'Açmaz · Şah ve vezir aynı hatta',level:'Orta',side:'w',fen:'k7/q7/8/8/3B4/2K5/8/R7 w - - 0 1',steps:[{by:'player',san:'Rxa7+'},{by:'reply',san:'Kb8'}],concept:'Vezir şahın önünde aynı dikeyde kaldığında, hattın arkasındaki kaleyle açmazı kullan.',hint:'a1 kalesi ile a8 şahı arasındaki a-dikeyini incele. Vezirin a7 karesinden ayrılamadığını ve filin d4-a7 çaprazıyla kareyi koruduğunu fark et.',explain:'Rxa7+ veziri şah çekerek alır. Fil d4 üzerinden a7 karesini koruduğu için siyah şah kaleyi alamaz; Kb8 gibi bir şah hamlesinden sonra beyaz veziri kazanmış olur.'},
 {id:'opera-game-finish',title:'Opera Oyunu: Son saldırı',theme:'Açık hat · Saptırma · Mat ağı',level:'İleri',side:'w',setup:['e4','e5','Nf3','d6','d4','Bg4','dxe5','Bxf3','Qxf3','dxe5','Bc4','Nf6','Qb3','Qe7','Nc3','c6','Bg5','b5','Nxb5','cxb5','Bxb5+','Nbd7','O-O-O','Rd8'],steps:[{by:'player',san:'Rxd7'},{by:'reply',san:'Rxd7'},{by:'player',san:'Rd1'},{by:'reply',san:'Qe6'},{by:'player',san:'Bxd7+'},{by:'reply',san:'Nxd7'},{by:'player',san:'Qb8+'},{by:'reply',san:'Nxb8'},{by:'player',san:'Rd8#'}],concept:'Açık d hattını kullanarak savunucuları sırayla uzaklaştır ve son kaleyi mat ağına sok.',hint:'Önce d7 karesindeki savunucuyu ortadan kaldır. Rakibin kaleyle geri almasına izin verdiğinde d hattı açılacak.',explain:'Morphy’nin Opera Oyunu finalindeki kombinasyon: d7’deki at ve kaleyi saptır, kaleyi d hattına getir, fili d7’ye fedâ et ve vezirle şahı b8’e çek. Son Rd8# hamlesi fil tarafından korunur.'},
 {id:'bishop-skewer-queen',title:'Fil şişi: veziri kazan',theme:'Şiş · Şahı öne al',level:'İleri',side:'w',fen:'4q3/3k4/8/8/2B5/8/8/7K w - - 0 1',steps:[{by:'player',san:'Bb5+'},{by:'reply',san:'Kc8'},{by:'player',san:'Bxe8'}],concept:'Şahı öne alarak aynı çaprazdaki veziri arkada bırak.',hint:'Filin b5 karesinden hem şah çektiğini hem e8 vezirine uzanan çaprazı kontrol ettiğini gör.',explain:'Bb5+ şahı hareket etmeye zorlar. Şah c8’e çekilince fil e8’deki veziri alır.'},
 {id:'knight-fork-queen',title:'At çatalı: şah ve vezir',theme:'Çatal · Şah çekerek veziri kazan',level:'İleri',side:'w',fen:'2q3k1/8/2N1NPP1/2B5/8/8/8/K7 w - - 0 1',steps:[{by:'player',san:'Ne7+'},{by:'reply',san:'Kh8'},{by:'player',san:'Nxc8'}],concept:'Atın şah çekişiyle aynı anda vezire saldırmasını kullan.',hint:'e7 karesindeki atın g8 şahına ve c8 vezirine aynı anda saldırdığını hesapla.',explain:'Ne7+ şahı h8’e zorlar. Ardından Nxc8 ile vezir kazanılır.'},
 {id:'discovered-pin-queen',title:'Açığa çıkan hat: veziri kazan',theme:'Açmaz · Açığa çıkan saldırı',level:'İleri',side:'w',fen:'4k3/4q3/8/8/4B3/8/8/4R1K1 w - - 0 1',steps:[{by:'player',san:'Bf5'},{by:'reply',san:'Kd8'},{by:'player',san:'Rxe7'}],concept:'Aradaki fili çekerek kalenin vezire ve şah hattına bakmasını sağla.',hint:'Fil e4’ten ayrılınca e-dikeyindeki kalenin e7 vezirine ulaştığını fark et.',explain:'Bf5 hamlesi kalenin önündeki engeli kaldırır. Şah kaçınca Rxe7 ile vezir alınır.'},
 {id:'back-rank-mate',title:'Arka sıra matı',theme:'Mat ağı · Kaçış karelerini kapat',level:'Orta',side:'w',fen:'6k1/5ppp/8/8/8/8/4Q3/7K w - - 0 1',steps:[{by:'player',san:'Qe8#'}],concept:'Kendi piyonlarının kapattığı şahın kaçış karelerini kullan.',hint:'Vezirin e8’den f8 ve h8 karelerini kontrol ettiğini incele.',explain:'Qe8 mat eder. Siyah şahın kaçış kareleri kendi piyonları ve vezir tarafından kapatılmıştır.'}
];
export type TacticsPuzzle=Puzzle;
export const TACTICS_PUZZLES:readonly TacticsPuzzle[]=PUZZLES;
export function tacticsPuzzleStart(puzzle:TacticsPuzzle){return startPosition(puzzle).fen();}
const GLYPHS:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const FILES='abcdefgh',STORAGE='veyra:tactics-arena:v2',ENGINE_URL=import.meta.env.BASE_URL+'stockfish/stockfish-19-lite-single.js';
type Progress={solved:string[];attempts:number;correct:number;streak:number;dailySolvedDates:string[];};
function readProgress():Progress{try{const value=JSON.parse(localStorage.getItem(STORAGE)||'{}');return{solved:Array.isArray(value.solved)?value.solved:[],attempts:Number(value.attempts)||0,correct:Number(value.correct)||0,streak:Number(value.streak)||0,dailySolvedDates:Array.isArray(value.dailySolvedDates)?value.dailySolvedDates:[]};}catch{return{solved:[],attempts:0,correct:0,streak:0,dailySolvedDates:[]};}}
function writeProgress(value:Progress){try{localStorage.setItem(STORAGE,JSON.stringify(value));}catch{/* Keep the current session playable when storage is unavailable. */}}
function todayKey(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function dailyIndex(){const d=new Date();const day=Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);return day%PUZZLES.length;}
function startPosition(puzzle:Puzzle){if(puzzle.fen)return new Chess(puzzle.fen);const game=new Chess();for(const san of puzzle.setup??[])game.move(san);return game;}
function lineToSan(fen:string,uci:string){const game=new Chess(fen);const out:string[]=[];for(const token of uci.trim().split(/\s+/)){if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token))break;try{const move=game.move({from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4]}:{})});out.push(move.san);}catch{break;}}return out;}
export default function GambitTacticsArena(){
 const [index,setIndex]=useState(0),[fen,setFen]=useState(()=>startPosition(PUZZLES[0]).fen()),[stepIndex,setStepIndex]=useState(0),[selected,setSelected]=useState<Square|null>(null),[notice,setNotice]=useState('Tahtada doğru hamleyi bul. Rakibin cevabı doğru hamleden sonra otomatik oynanır.'),[hintLevel,setHintLevel]=useState(0),[solved,setSolved]=useState(false),[dailyMode,setDailyMode]=useState(false),[filter,setFilter]=useState<'Tümü'|'Başlangıç'|'Orta'|'İleri'>('Tümü'),[progress,setProgress]=useState<Progress>(readProgress),[engineState,setEngineState]=useState<'idle'|'loading'|'done'|'error'>('idle'),[engineResult,setEngineResult]=useState('');
 const engineRef=useRef<Worker|null>(null),engineTimer=useRef<number|null>(null);
 const puzzle=PUZZLES[index],game=useMemo(()=>new Chess(fen),[fen]),step=puzzle.steps[stepIndex];
 const legal=useMemo(()=>selected?game.moves({square:selected,verbose:true}).map(move=>move.to as Square):[],[game,selected]);
 const expected=useMemo(()=>step?.by==='player'?game.moves({verbose:true}).find(move=>move.san===step.san):undefined,[game,step]);
 const squares=useMemo(()=>{const list=Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square);return puzzle.side==='w'?list:[...list].reverse();},[puzzle.side]);
 const accuracy=progress.attempts?Math.round(progress.correct/progress.attempts*100):0;
 const filtered=PUZZLES.map((item,i)=>({item,i})).filter(({item})=>filter==='Tümü'||item.level===filter);
 const stopEngine=()=>{if(engineTimer.current!==null){window.clearTimeout(engineTimer.current);engineTimer.current=null;}engineRef.current?.terminate();engineRef.current=null;};
 useEffect(()=>()=>{if(engineTimer.current!==null)window.clearTimeout(engineTimer.current);engineRef.current?.terminate();},[]);
 const persist=(next:Progress)=>{setProgress(next);writeProgress(next);};
 const loadPuzzle=(nextIndex:number,isDaily=false)=>{stopEngine();const next=PUZZLES[nextIndex];setIndex(nextIndex);setFen(startPosition(next).fen());setStepIndex(0);setSelected(null);setHintLevel(0);setSolved(false);setDailyMode(isDaily);setEngineState('idle');setEngineResult('');setNotice(isDaily?'Günün taktiği hazır. En iyi hamleyi tahtada bul.':'Yeni konum hazır. En iyi hamleyi tahtada bul.');};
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
    if(cursor>=puzzle.steps.length){const date=todayKey();const done={...updated,solved:[...new Set([...updated.solved,puzzle.id])],streak:updated.streak+1,dailySolvedDates:dailyMode?[...new Set([...updated.dailySolvedDates,date])]:updated.dailySolvedDates};persist(done);setSolved(true);setStepIndex(cursor);setFen(next.fen());setSelected(null);setNotice('Mükemmel! Varyantı doğru tamamladın. '+puzzle.explain);return;}
    persist(updated);setStepIndex(cursor);setFen(next.fen());setSelected(null);setNotice(move.san+' doğru. Rakibin cevabı otomatik oynandı; sıradaki kritik hamleyi bul.');
   }catch{setNotice('Hamle doğrulanamadı. Baştan deneyebilirsin.');}
   return;
  }
  if(piece&&piece.color===game.turn()){setSelected(square);return;}
  setSelected(null);
 };
 const boardDrag=useBoardDrag<Square>((from,to)=>{
  if(solved||!step||step.by!=='player')return;
  const next=new Chess(fen);
  try{
   const move=next.move({from,to,promotion:'q'});
   if(move.san!==step.san){const updated={...progress,attempts:progress.attempts+1,streak:0};persist(updated);setNotice('Bu hamle konumda yasal ama taktiğin çözümü değil. Rakibin en güçlü cevabını yeniden hesapla.');setSelected(null);return;}
   const updated={...progress,attempts:progress.attempts+1,correct:progress.correct+1};let cursor=stepIndex+1;
   while(cursor<puzzle.steps.length&&puzzle.steps[cursor].by==='reply'){next.move(puzzle.steps[cursor].san);cursor++;}
   if(cursor>=puzzle.steps.length){const date=todayKey();const done={...updated,solved:[...new Set([...updated.solved,puzzle.id])],streak:updated.streak+1,dailySolvedDates:dailyMode?[...new Set([...updated.dailySolvedDates,date])]:updated.dailySolvedDates};persist(done);setSolved(true);setStepIndex(cursor);setFen(next.fen());setSelected(null);setNotice('Mükemmel! Varyantı doğru tamamladın. '+puzzle.explain);return;}
   persist(updated);setStepIndex(cursor);setFen(next.fen());setSelected(null);setNotice(move.san+' doğru. Rakibin cevabı otomatik oynandı; sıradaki kritik hamleyi bul.');
  }catch{setNotice('Hamle doğrulanamadı. Baştan deneyebilirsin.');}
 },from=>{const piece=game.get(from);return Boolean(piece&&piece.color===game.turn()&&!solved&&step?.by==='player');});
 const showHint=()=>{const next=Math.min(2,hintLevel+1);setHintLevel(next);setNotice(next===1?puzzle.hint:expected?'İpucu 2: '+expected.from.toUpperCase()+' → '+expected.to.toUpperCase()+' karesini dene.':'Bu konumun çözüm hamlesi tamamlandı.');};
 const analyzeWithStockfish=()=>{
  stopEngine();setEngineState('loading');setEngineResult('Stockfish 19 Lite konumu inceliyor…');
  let worker:Worker;try{worker=new Worker(ENGINE_URL);}catch{setEngineState('error');setEngineResult('Stockfish worker açılamadı.');return;}
  engineRef.current=worker;let lastScore='',lastPv='';
  engineTimer.current=window.setTimeout(()=>{if(engineRef.current===worker){stopEngine();setEngineState('error');setEngineResult('Motor yanıt vermedi. Tekrar deneyebilirsin.');}},25000);
  worker.onerror=()=>{if(engineRef.current===worker){stopEngine();setEngineState('error');setEngineResult('Stockfish yüklenemedi.');}};
  worker.onmessage=(event:MessageEvent<string>)=>{if(engineRef.current!==worker)return;const line=String(event.data??'').trim();
   if(line==='uciok'){worker.postMessage('setoption name Threads value 1');worker.postMessage('setoption name Hash value 32');worker.postMessage('isready');return;}
   if(line==='readyok'){worker.postMessage('position fen '+fen);worker.postMessage('go depth 12');return;}
   if(line.startsWith('info ')&&line.includes(' score ')){const score=line.match(/\bscore (cp|mate) (-?\d+)/);if(score){const raw=Number(score[2]);const whiteScore=game.turn()==='w'?raw:-raw;lastScore=score[1]==='mate'?(whiteScore>0?'Beyaz mat ediyor':'Siyah mat ediyor'):(whiteScore>0?'+':'')+(whiteScore/100).toFixed(2)+' (beyaz açısından)';}const pv=line.match(/\bpv (.+)$/);if(pv)lastPv=pv[1];return;}
   if(line.startsWith('bestmove ')){const best=line.split(/\s+/)[1];const bestSan=best&&best!=='(none)'?lineToSan(fen,best)[0]:'—';const variation=lastPv?lineToSan(fen,lastPv).slice(0,6).join(' '):bestSan;setEngineResult('Stockfish değerlendirmesi: '+(lastScore||'hesaplanamadı')+' · En iyi hamle: '+bestSan+' · Devam: '+(variation||'—'));setEngineState('done');stopEngine();}
  };
  worker.postMessage('uci');
 };
 const accuracyLabel=progress.attempts?'%'+accuracy:'—';
 return <section className="tactics-arena">
  <header className="tactics-arena-head"><div><p className="eyebrow">VEYRA · HESAPLA, BUL, UYGULA</p><h3>Taktik Arenası</h3><p>Açılış tuzakları ve mat konumlarında kritik hamleyi kendin bul. Günlük görevini tamamla, istersen Stockfish ile konumu incele.</p></div><strong>{progress.solved.length}/{PUZZLES.length}<small>çözülen taktik</small></strong></header>
  <div className="tactics-stats"><article><small>DOĞRULUK</small><b>{accuracyLabel}</b></article><article><small>DOĞRU HAMLE</small><b>{progress.correct}</b></article><article><small>DENEME</small><b>{progress.attempts}</b></article><article><small>GÜNLÜK GÖREV</small><b>{progress.dailySolvedDates.includes(todayKey())?'✓':'—'}</b></article></div>
  <div className="tactics-toolbar"><div className="tactics-filters">{(['Tümü','Başlangıç','Orta','İleri'] as const).map(level=><button type="button" key={level} className={filter===level?'active':''} onClick={()=>setFilter(level)}>{level}</button>)}</div><button type="button" className="tactics-daily" onClick={()=>loadPuzzle(dailyIndex(),true)}>✦ Günün taktiği</button></div>
  <div className="tactics-layout">
   <aside className="tactics-puzzle-list">{filtered.map(({item,i})=><button type="button" key={item.id} className={index===i?'active':''} onClick={()=>loadPuzzle(i)}><span>{progress.solved.includes(item.id)?'✓':String(i+1).padStart(2,'0')}</span><b>{item.title}</b><small>{item.theme} · {item.level}</small></button>)}</aside>
   <div className="tactics-board-panel">
    <div className="tactics-board-meta"><div><small>{dailyMode?'GÜNÜN GÖREVİ':'GÖREV '+(index+1)+'/'+PUZZLES.length}</small><b>{puzzle.title}</b></div><span>{solved?'Tamamlandı':step?.by==='player'?'Senin hamlen':'Varyant'}</span></div>
    <div className="tactics-board" role="grid" aria-label={puzzle.title+' taktik tahtası'}>{squares.map((square,index)=>{const piece=game.get(square),row=Math.floor(index/8),file=index%8;return <button type="button" role="gridcell" key={square} aria-label={square+(piece?' '+(piece.color==='w'?'beyaz':'siyah')+' '+piece.type:'')} className={'tactics-square '+((row+file)%2===0?'light':'dark')+(selected===square?' selected':'')+(hintLevel===2&&expected&&(square===expected.from||square===expected.to)?' hint-square':'')} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;chooseSquare(square);}}>{file===0&&<small>{puzzle.side==='w'?8-row:row+1}</small>}{piece&&<span {...boardDrag.pieceProps(square,piece.color===game.turn()&&!solved&&step?.by==='player')} className={piece.color==='w'?'white':'black'}>{GLYPHS[(piece.color==='w'?'w':'b')+piece.type]}</span>}{legal.includes(square)&&<i className={piece?'capture':'dot'}/>}</button>;})}</div>
    <div className="tactics-controls"><button type="button" onClick={()=>loadPuzzle(index,dailyMode)}>Yeniden başlat</button><button type="button" onClick={showHint} disabled={solved||hintLevel>=2}>İpucu {hintLevel}/2</button><button type="button" onClick={analyzeWithStockfish} disabled={engineState==='loading'}>♟ Stockfish analizi</button><button type="button" className="primary" onClick={()=>loadPuzzle((index+1)%PUZZLES.length)}>Sonraki taktik →</button></div>
    {engineResult&&<p className="tactics-engine-result" aria-live="polite">{engineResult}</p>}
    <p className="tactics-notice" role="status" aria-live="polite">{notice}</p>
    <div className="tactics-concept"><small>TAKTİK TEMASI</small><p>{puzzle.concept}</p>{solved&&<p className="tactics-explanation">{puzzle.explain}</p>}</div>
   </div>
  </div>
 </section>;
}
