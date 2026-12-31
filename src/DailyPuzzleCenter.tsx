import {useCallback,useEffect,useMemo,useState} from 'react';
import {Chess,type Square} from 'chess.js';
import { useBoardDrag } from './boardDrag';
import {supabase} from './supabase';
import {DAILY_END,DAILY_START,DAILY_PUZZLES,dailyPuzzleFor,localPuzzleDay,type DailyPuzzle} from './dailyPuzzleBank';
import './daily-puzzle.css';

type CloudStats={streak:number;longest_streak:number;total_solved:number;completed:boolean;solved_dates?:string[]};
type CloudPuzzle=Pick<DailyPuzzle,'id'|'key'|'title'|'theme'|'difficulty'|'rating'|'fen'>;
type LocalProgress={solved:string[]};
const STORAGE='veyra:daily-puzzles:2026-2027:v1';
const FILES='abcdefgh';
const PIECES:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
function readLocal():LocalProgress{try{const value=JSON.parse(localStorage.getItem(STORAGE)||'{}');return {solved:Array.isArray(value.solved)?[...new Set<string>(value.solved.filter((x:unknown):x is string=>typeof x==='string'))]:[]};}catch{return {solved:[]};}}
function writeLocal(solved:string[]){try{localStorage.setItem(STORAGE,JSON.stringify({solved:[...new Set(solved)]}));}catch{/* local progress remains usable in memory */}}
function previousDay(key:string){const d=new Date(key+'T12:00:00');d.setDate(d.getDate()-1);return localPuzzleDay(d);}
function calculateStats(solved:string[],today:string){
 const set=new Set(solved);let streak=0,cursor=set.has(today)?today:previousDay(today);
 while(set.has(cursor)){streak++;cursor=previousDay(cursor);}
 let longest=0,current=0,prev='';
 for(const day of [...set].sort()){current=prev&&previousDay(day)===prev?current+1:1;longest=Math.max(longest,current);prev=day;}
 return {streak,longest,total:set.size};
}
function monthLabel(year:number,month:number){return new Date(year,month,1).toLocaleDateString('tr-TR',{month:'long'});}
function monthCells(year:number,month:number){const first=new Date(year,month,1).getDay();const offset=(first+6)%7;const count=new Date(year,month+1,0).getDate();return [...Array(offset).fill(0),...Array.from({length:count},(_,i)=>i+1)];}
export default function DailyPuzzleCenter(){
 const [today,setToday]=useState(()=>localPuzzleDay());const [year,setYear]=useState(Number(localPuzzleDay().slice(0,4))===2027?2027:2026);
 const [selectedDay,setSelectedDay]=useState(today);const [local,setLocal]=useState<LocalProgress>(()=>readLocal());
 const [cloud,setCloud]=useState<CloudStats|null>(null);const [cloudPuzzle,setCloudPuzzle]=useState<CloudPuzzle|null>(null);const [userId,setUserId]=useState<string|null>(null);
 const [selected,setSelected]=useState<Square|null>(null);const [targets,setTargets]=useState<Square[]>([]);
 const [solved,setSolved]=useState(false);const [notice,setNotice]=useState('En iyi hamleyi hesapla ve tahtada uygula.');
 const [attempts,setAttempts]=useState(0);const [hintLevel,setHintLevel]=useState(0);const [loading,setLoading]=useState(false);
 const localPuzzle=dailyPuzzleFor(selectedDay);
 const scheduledLocal=cloudPuzzle?DAILY_PUZZLES.find(item=>item.id===cloudPuzzle.id):null;
 const puzzle=selectedDay===today&&cloudPuzzle?(scheduledLocal??null):localPuzzle;
 const game=useMemo(()=>new Chess(puzzle?.fen),[puzzle?.fen]);
 const squares=useMemo(()=>Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square),[]);
 const isToday=selectedDay===today;const canSolve=isToday&&!!puzzle&&!!puzzle.solution&&today>=DAILY_START&&today<=DAILY_END;const hintFrom=hintLevel>=1?puzzle?.solution.slice(0,2):undefined;const hintTo=hintLevel>=2?puzzle?.solution.slice(2,4):undefined;
 const localStats=useMemo(()=>calculateStats(local.solved,today),[local.solved,today]);
 const mergedSolvedDates=[...new Set([...local.solved,...(cloud?.solved_dates??[])])];
 const mergedStats=calculateStats(mergedSolvedDates,today);
 const stats={streak:mergedStats.streak,longest_streak:mergedStats.longest,total_solved:mergedStats.total,completed:mergedSolvedDates.includes(today)};
 const loadCloud=useCallback(async()=>{
  const {data:{session}}=await supabase.auth.getSession();setUserId(session?.user.id??null);
  if(!session){setCloud(null);setCloudPuzzle(null);return;}
  setCloudPuzzle(null);
  const {data,error}=await supabase.functions.invoke('veyra-game-api',{body:{action:'daily_puzzle_snapshot',puzzle_date:today}});
  if(!error&&!data?.error&&data?.stats){setCloud(data.stats as CloudStats);if(data.puzzle){setCloudPuzzle({id:Number(data.puzzle.id),key:String(data.puzzle.puzzle_key),title:String(data.puzzle.title),theme:String(data.puzzle.theme),difficulty:String(data.puzzle.difficulty),rating:Number(data.puzzle.rating),fen:String(data.puzzle.fen)});}if(data.stats.completed)setSolved(true);}
 },[today]);
 useEffect(()=>{void loadCloud();const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{void loadCloud();});return()=>subscription.unsubscribe();},[loadCloud]);
 useEffect(()=>{const refresh=()=>{const next=localPuzzleDay();setToday(current=>current===next?current:next);};const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);};},[]);
 useEffect(()=>{setSelectedDay(today);setYear(Number(today.slice(0,4))===2027?2027:2026);},[today]);
 useEffect(()=>{setSelected(null);setTargets([]);setSolved(local.solved.includes(selectedDay)||(cloud?.solved_dates?.includes(selectedDay)??false));setAttempts(0);setHintLevel(0);setNotice(selectedDay===today?'En iyi hamleyi hesapla ve tahtada uygula.':'Arşiv bulmacası. Seri kazanmak için günün bulmacasını çöz.');},[selectedDay,puzzle?.id,local.solved,cloud?.solved_dates]);
 const finish=useCallback(async()=>{
  if(!puzzle||!canSolve||solved)return;
  const next=[...new Set([...local.solved,today])];writeLocal(next);setLocal({solved:next});setSolved(true);setSelected(null);setTargets([]);setNotice(puzzle.goal==='tactic'?'Harika! Taktik hamlesini doğru buldun. Günlük ilerlemen kaydedildi.':'Harika! Günün mat bulmacasını çözdün. Serin güncellendi.');
  if(userId&&puzzle.goal==='tactic'){
   setNotice('Taktik doğru! Bu yeni taktik kaydı henüz bulut doğrulamasına aktarılmadı; çözüm bu cihazda saklandı.');
  }else if(userId){
   const {data,error}=await supabase.functions.invoke('veyra-game-api',{body:{action:'daily_puzzle_solve',puzzle_date:today,puzzle_id:puzzle.id,uci:puzzle.solution}});
   if(!error&&!data?.error&&data?.stats)setCloud(data.stats as CloudStats);
   else setNotice('Bulmaca çözüldü ve cihazına kaydedildi. Hesap eşitlemesi şu an tamamlanamadı.');
  }
 },[puzzle,canSolve,solved,local.solved,today,userId]);
 const clickSquare=(square:Square)=>{
  if(!canSolve||solved||!puzzle)return;
  if(selected&&targets.includes(square)){
   try{
    const attemptGame=new Chess(puzzle.fen);const move=attemptGame.move({from:selected,to:square,promotion:'q'});
    const uci=move.from+move.to+(move.promotion??'');
    if(uci===puzzle.solution&&(puzzle.goal==='tactic'||attemptGame.isCheckmate())){void finish();return;}
    setAttempts(v=>v+1);setNotice('Bu hamle değil. Rakibin şahının kaçış karelerini yeniden incele.');
   }catch{setAttempts(v=>v+1);setNotice('Bu hamle yasal değil. Başka bir devam yolu ara.');}
   setSelected(null);setTargets([]);return;
  }
  const piece=game.get(square);
  if(piece&&piece.color===game.turn()){setSelected(square);setTargets(game.moves({square,verbose:true}).map(m=>m.to as Square));}
  else{setSelected(null);setTargets([]);}
 };
 const boardDrag=useBoardDrag<Square>((from,to)=>{
  if(!canSolve||solved||!puzzle)return;
  try{const attemptGame=new Chess(puzzle.fen);const move=attemptGame.move({from,to,promotion:'q'});const uci=move.from+move.to+(move.promotion??'');if(uci===puzzle.solution&&(puzzle.goal==='tactic'||attemptGame.isCheckmate())){void finish();return;}setAttempts(v=>v+1);setNotice('Bu hamle değil. Rakibin şahının kaçış karelerini yeniden incele.');}
  catch{setAttempts(v=>v+1);setNotice('Bu hamle yasal değil. Başka bir devam yolu ara.');}
  setSelected(null);setTargets([]);
 },from=>{const piece=game.get(from);return Boolean(piece&&piece.color===game.turn()&&canSolve&&!solved&&!!puzzle);});
 const chooseDate=(day:string)=>{setSelectedDay(day);setYear(Number(day.slice(0,4)));};
 return <section className="daily-puzzle-shell">
  <header className="daily-puzzle-header"><div><span>VEYRA CHESS · DAILY 2026—2027</span><h2>Günün Bulmacası</h2><p>Her takvim günü için tek bir görev. Çözümünü kaydet, serini koru ve gelişimini izle.</p></div><div className="daily-puzzle-mark">♟</div></header>
  <div className="daily-puzzle-stats"><article><small>GÜNCEL SERİ</small><b>🔥 {stats.streak}</b><span>gün üst üste</span></article><article><small>EN UZUN SERİ</small><b>{stats.longest_streak}</b><span>gün</span></article><article><small>TAMAMLANAN GÜN</small><b>{stats.total_solved}</b><span>bulmaca</span></article><article><small>BUGÜN</small><b>{stats.completed?'✓':'—'}</b><span>{stats.completed?'Tamamlandı':'Bekliyor'}</span></article></div>
  <div className="daily-puzzle-main">
   <div className="daily-puzzle-board-wrap"><div className="daily-puzzle-board" role="grid" aria-label="Günlük satranç bulmacası">{squares.map((square,index)=>{const piece=game.get(square),row=Math.floor(index/8),file=index%8;return <button type="button" key={square} className={((row+file)%2?'dark':'light')+(selected===square?' selected':'')+(targets.includes(square)?' target':'')+(hintFrom===square?' hint-from':'')+(hintTo===square?' hint-to':'')} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;clickSquare(square);}} aria-label={square}>{file===0&&<small>{8-row}</small>}{row===7&&<small>{FILES[file]}</small>}{piece&&<span {...boardDrag.pieceProps(square,piece.color===game.turn()&&canSolve&&!solved)} className={piece.color==='w'?'white-piece':'black-piece'}>{PIECES[piece.color+piece.type]}</span>}</button>;})}</div></div>
   <aside className="daily-puzzle-info"><span className="daily-puzzle-tag">{puzzle?.difficulty??'ARŞİV'} · {puzzle?.rating??'—'} PUAN</span><h3>{puzzle?.title??'Bu tarihte bulmaca yok'}</h3><p>{puzzle?.theme??'2026–2027 takvimi dışındaki tarihler için günlük bulmaca bulunmuyor.'}</p><b className="daily-puzzle-date">{new Date(selectedDay+'T12:00:00').toLocaleDateString('tr-TR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</b><div className={solved?'daily-puzzle-feedback success':'daily-puzzle-feedback'}>{solved?'✓ Bulmaca tamamlandı.':notice}</div>{canSolve&&!solved&&<div className="daily-puzzle-actions"><button type="button" onClick={()=>{const next=Math.min(2,hintLevel+1);setHintLevel(next);setNotice(next===1?'İpucu 1/2: Hangi taşı oynatman gerektiğini bul.': 'İpucu 2/2: Hedef kare de işaretlendi.');}} disabled={hintLevel>=2}> {hintLevel===0?'İpucu al':hintLevel===1?'Hedefi göster':'İpuçları gösterildi'} </button><small>{attempts} yanlış deneme · İpuçları isteğe bağlıdır.</small></div>}{!canSolve&&<small>Arşiv modu · Eski günler seriye eklenmez.</small>}</aside>
  </div>
  <section className="daily-calendar"><div className="daily-calendar-head"><div><span>730 GÜNLÜK TAKVİM</span><h3>Bulmaca arşivi</h3></div><div className="daily-year-switch"><button type="button" className={year===2026?'active':''} onClick={()=>setYear(2026)}>2026</button><button type="button" className={year===2027?'active':''} onClick={()=>setYear(2027)}>2027</button></div></div>
   <div className="daily-month-grid">{Array.from({length:12},(_,month)=><article className="daily-month" key={year+'-'+month}><h4>{monthLabel(year,month)}</h4><div className="daily-weekdays">{['P','S','Ç','P','C','C','P'].map((d,i)=><span key={i}>{d}</span>)}</div><div className="daily-days">{monthCells(year,month).map((day,index)=>{if(!day)return <i key={'blank-'+index}/>;const key=year+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');const done=local.solved.includes(key)||(cloud?.solved_dates?.includes(key)??false)||(key===today&&!!cloud?.completed);const future=key>today;return <button type="button" key={key} disabled={future||key<DAILY_START||key>DAILY_END} className={(done?'done ':'')+(key===selectedDay?'selected ':'')+(future?'future ':'')} onClick={()=>chooseDate(key)} title={done?'Çözüldü':future?'Henüz açılmadı':'Arşiv bulmacasını görüntüle'}>{done?'✓':day}</button>;})}</div></article>)}</div>
   <p className="daily-calendar-note">Her günün bulmacası tarih üzerinden sabitlenir; aynı gün içinde herkes aynı pozisyonu görür. Arşiv bulmacaları tekrar çözülebilir ancak seri yalnızca günün bulmacasıyla ilerler.</p>
  </section>
  {!userId&&<p className="daily-cloud-note">Misafir ilerlemesi bu cihazda saklanır. Hesabınla giriş yaparsan sonraki günlük çözümlerin hesabında da saklanır.</p>}
 </section>;
}
