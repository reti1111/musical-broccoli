import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { readPersonalMistakePuzzles, type StoredMistake } from './mistakeInsights';
import { getTrainingStats, localDayKey, readTrainingProgress, recordDailySolve, type TrainingProgress } from './personalTrainingProgress';
import { getDueReviewQueue, getReviewScheduleSummary, readReviewSchedule, recordReviewAttempt, type SpacedReviewSchedule } from './personalTrainingScheduler.mjs';

const FILES='abcdefgh';
const PIECES:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
type Puzzle=StoredMistake&{gameKey:string};
type Difficulty='all'|'easy'|'medium'|'hard';
type Mode='daily'|'archive'|'review';
function uciKey(move:{from:string;to:string;promotion?:string}){return move.from+move.to+(move.promotion??'');}
function puzzleKey(item:Puzzle){return item.gameKey+':'+item.ply;}
function isPlayable(item:StoredMistake&{gameKey:string}){
 try{const game=new Chess(item.fen);return !!game.moves({verbose:true}).find(candidate=>uciKey(candidate)===item.bestUci);}catch{return false;}
}
function hash(value:string){let result=2166136261;for(let i=0;i<value.length;i++){result^=value.charCodeAt(i);result=Math.imul(result,16777619);}return result>>>0;}
function difficultyOf(item:Puzzle):Exclude<Difficulty,'all'>{return item.loss<=100?'easy':item.loss<=200?'medium':'hard';}
const difficultyLabel={easy:'Kolay',medium:'Orta',hard:'Zor'};
const categoryLabels:Record<StoredMistake['category'],string>={'missed-check':'Kaçan şah / mat fırsatları','missed-capture':'Kaçan taş alma fırsatları','missed-castle':'Şah güvenliği ve rok','missed-promotion':'Piyon terfisi','positional':'Konumsal kararlar'};
export default function PersonalMistakeTrainer(){
 const [items,setItems]=useState<Puzzle[]>(()=>readPersonalMistakePuzzles().filter(isPlayable));
 const [mode,setMode]=useState<Mode>('daily');
 const [difficulty,setDifficulty]=useState<Difficulty>('all');
 const [category,setCategory]=useState('Tümü');
 const [activeKey,setActiveKey]=useState('');
 const [position,setPosition]=useState('');
 const [selected,setSelected]=useState<Square|null>(null);
 const [targets,setTargets]=useState<Square[]>([]);
 const [solved,setSolved]=useState(false);
 const [notice,setNotice]=useState('Günlük görevinden bir konum seç. Hamle yapmadan önce rakibin şah çekişlerini, almalarını ve tehditlerini hesapla.');
 const [progress,setProgress]=useState<TrainingProgress>(()=>readTrainingProgress());
 const [reviewSchedule,setReviewSchedule]=useState<SpacedReviewSchedule>(()=>readReviewSchedule());
 const [reviewClock,setReviewClock]=useState(()=>Date.now());
 const [attemptRecorded,setAttemptRecorded]=useState(false);
 const today=localDayKey();
 const dailyItems=useMemo(()=>[...items].sort((a,b)=>hash(today+':'+puzzleKey(a))-hash(today+':'+puzzleKey(b))).slice(0,3),[items,today]);
 const dailyKeys=useMemo(()=>new Set(dailyItems.map(puzzleKey)),[dailyItems]);
 const dailyGoal=dailyItems.length;
 const stats=getTrainingStats(progress,today);
 const reviewMeta=useMemo(()=>items.map(item=>({key:puzzleKey(item),category:item.category,loss:item.loss})),[items]);
 const reviewQueue=useMemo(()=>getDueReviewQueue(reviewMeta,reviewSchedule,reviewClock),[reviewMeta,reviewSchedule,reviewClock]);
 const reviewSummary=useMemo(()=>getReviewScheduleSummary(reviewMeta,reviewSchedule,reviewClock),[reviewMeta,reviewSchedule,reviewClock]);
 const reviewItems=useMemo(()=>reviewQueue.map(entry=>items.find(item=>puzzleKey(item)===entry.key)).filter((item):item is Puzzle=>Boolean(item)),[items,reviewQueue]);
 const categories=useMemo(()=>['Tümü',...Array.from(new Set(items.map(item=>item.category).filter(Boolean))).sort((a,b)=>a.localeCompare(b,'tr'))],[items]);
 const visibleItems=mode==='review'?reviewItems:mode==='daily'?dailyItems:items.filter(item=>(difficulty==='all'||difficultyOf(item)===difficulty)&&(category==='Tümü'||item.category===category));
 const active=useMemo(()=>items.find(item=>puzzleKey(item)===activeKey)??null,[items,activeKey]);
 const game=useMemo(()=>{try{return new Chess(position||active?.fen||new Chess().fen())}catch{return new Chess()}},[position,active]);
 const squares=Array.from({length:64},(_,index)=>(FILES[index%8]+String(8-Math.floor(index/8))) as Square);
 const refresh=()=>{const next=readPersonalMistakePuzzles().filter(isPlayable);setItems(next);setProgress(readTrainingProgress());setReviewSchedule(readReviewSchedule());setReviewClock(Date.now());setActiveKey('');setPosition('');setSelected(null);setTargets([]);setSolved(false);setAttemptRecorded(false);setNotice(next.length?'Yeni kişisel konumlar ve tekrar planı yenilendi.':'Henüz çözülebilir kişisel konum bulunamadı.');};
 const choose=(item:Puzzle)=>{setActiveKey(puzzleKey(item));setPosition(item.fen||'');setSelected(null);setTargets([]);setSolved(false);setAttemptRecorded(false);setNotice('Sıra '+(new Chess(item.fen||'').turn()==='w'?'beyazda':'siyahta')+'. Stockfish’in en iyi hamlesini tahtada bul.');};
 const click=(square:Square)=>{
  if(!active||solved)return;
  if(selected&&targets.includes(square)){
   const next=new Chess(game.fen());
   try{
    const request:{from:Square;to:Square;promotion?:'q'|'r'|'b'|'n'}={from:selected,to:square};
    if(active.bestUci?.length===5)request.promotion=active.bestUci[4] as 'q'|'r'|'b'|'n';
    const move=next.move(request);
    if(uciKey(move)===active.bestUci){
     setPosition(next.fen());setSolved(true);
     const nextSchedule=recordReviewAttempt(puzzleKey(active),true);
     setReviewSchedule(nextSchedule);setReviewClock(Date.now());setAttemptRecorded(true);
     const line=active.bestLine?.slice(1).join(' ');
     setNotice('Doğru! '+move.san+' Stockfish’in bu konumdaki en iyi hamlesi.'+(line?' Devam: '+line:''));
     if(dailyKeys.has(puzzleKey(active))){
      const nextProgress=recordDailySolve(today,puzzleKey(active),dailyGoal);
      setProgress(nextProgress);
     }
    }else{
     if(!attemptRecorded){const nextSchedule=recordReviewAttempt(puzzleKey(active),false);setReviewSchedule(nextSchedule);setReviewClock(Date.now());setAttemptRecorded(true);}
     setNotice('Yasal hamle; ancak kaydedilen en iyi hamle bu değil. Bu konum tekrar planında daha erken gösterilecek. Rakibin zorlayıcı cevaplarını yeniden hesapla.');
    }
   }catch{setNotice('Bu hamle yasal değil. Başka bir hedef kare dene.');}
   setSelected(null);setTargets([]);return;
  }
  const piece=game.get(square);
  if(piece&&piece.color===game.turn()){setSelected(square);setTargets(game.moves({square,verbose:true}).map(move=>move.to as Square));}
  else{setSelected(null);setTargets([]);}
 };
 const reset=()=>{if(!active)return;setPosition(active.fen||'');setSelected(null);setTargets([]);setSolved(false);setAttemptRecorded(false);setNotice('Konum sıfırlandı. En iyi hamleyi yeniden bul.');};
 const completedToday=stats.today.solved.length;
 const progressPercent=dailyGoal?Math.min(100,Math.round(completedToday/dailyGoal*100)):0;
 return <section className="training-course-card" style={{marginTop:20}}>
  <div className="training-section-head"><div><p className="eyebrow">KİŞİSEL ANTRENMAN · HER GÜN</p><h2>Hata arşivinden taktik akademisi</h2><p>Kendi oyunlarından seçilen gerçek konumları çöz; günlük hedefini tamamla ve serini koru.</p></div><button onClick={refresh}>Yenile</button></div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:10,marginBottom:14}}>
   <div style={{padding:14,borderRadius:12,background:'var(--surface-2,#263a30)'}}><small style={{opacity:.75}}>GÜNLÜK İLERLEME</small><div style={{fontSize:26,fontWeight:800}}>{completedToday}/{dailyGoal||0}</div><div style={{height:6,background:'#101c17',borderRadius:8,overflow:'hidden',marginTop:6}}><div style={{height:'100%',width:progressPercent+'%',background:'#70c9a0'}}/></div></div>
   <div style={{padding:14,borderRadius:12,background:'var(--surface-2,#263a30)'}}><small style={{opacity:.75}}>GÜNLÜK SERİ</small><div style={{fontSize:26,fontWeight:800}}>🔥 {stats.streak} gün</div><small style={{opacity:.75}}>Aralıksız tamamlanan gün</small></div>
   <div style={{padding:14,borderRadius:12,background:'var(--surface-2,#263a30)'}}><small style={{opacity:.75}}>TOPLAM ÇÖZÜM</small><div style={{fontSize:26,fontWeight:800}}>{stats.totalSolved}</div><small style={{opacity:.75}}>{stats.completedDays} tamamlanan gün</small></div>
  </div>
  <div style={{padding:14,border:'1px solid var(--border,#3b5145)',borderRadius:12,marginBottom:14,background:'var(--surface-2,#263a30)'}}>
   <div className="training-section-head"><div><p className="eyebrow">AKILLI TEKRAR PLANI</p><h3>Unutmadan tekrar et</h3><p>Game Review’de kaydedilen yasal motor konumları, doğru/yanlış yanıtlarına göre tekrar zamanına alınır.</p></div><b>{reviewSummary.due} tekrar bekliyor</b></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(115px,1fr))',gap:8}}>
    <div><small>YENİ KONUM</small><b style={{display:'block',fontSize:22}}>{reviewSummary.newCards}</b></div>
    <div><small>ZAMANI GELEN</small><b style={{display:'block',fontSize:22}}>{reviewSummary.due}</b></div>
    <div><small>İLERİ KUTU</small><b style={{display:'block',fontSize:22}}>{reviewSummary.mastered}</b></div>
    <div><small>YANLIŞ TEKRAR</small><b style={{display:'block',fontSize:22}}>{reviewSummary.lapses}</b></div>
   </div>
   <p style={{fontSize:12,opacity:.78,marginBottom:0}}>Aralıklar: yanlış yanıttan sonra 10 dakika; doğru yanıtlarda sırasıyla 1, 3, 7, 14 ve 30 gün. Bu, Veyra’nın basit Leitner-kutusu planıdır; bilimsel olarak kişiye özel kalibre edilmiş FSRS veya Elo tahmini değildir.</p>
   {reviewSummary.due===0&&reviewSummary.nextDueAt!==null&&<small style={{display:'block',marginTop:8}}>Bir sonraki planlı tekrar: {new Date(reviewSummary.nextDueAt).toLocaleString('tr-TR')}</small>}
  </div>
  <div style={{padding:14,border:'1px solid var(--border,#3b5145)',borderRadius:12,marginBottom:14}}>
   <div style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap',alignItems:'center'}}><div><b>Bugünün görevi</b><div style={{fontSize:12,opacity:.75}}>{today} · {dailyGoal?dailyGoal+' kişisel konum':'henüz görev yok'}</div></div><span style={{fontWeight:800,color:stats.today.completed?'#70c9a0':'inherit'}}>{stats.today.completed?'✓ Günlük hedef tamamlandı':'Hedef: '+dailyGoal+' bulmaca'}</span></div>
   {!dailyGoal&&<p style={{margin:'10px 0 0'}}>Günlük görev oluşturmak için Game Review’de en az bir oyunu tam analiz et. Kayıtlı ve yasal en iyi hamlesi bulunan konumlar burada belirir.</p>}
   {!!dailyGoal&&<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:8,marginTop:12}}>{dailyItems.map((item,index)=>{const done=stats.today.solved.includes(puzzleKey(item));return <button key={puzzleKey(item)} onClick={()=>choose(item)} style={{textAlign:'left',padding:10,borderRadius:10,border:activeKey===puzzleKey(item)?'2px solid #70c9a0':'1px solid var(--border,#3b5145)',background:done?'#176b5030':'transparent',color:'inherit'}}><b>{done?'✓ ':''}Görev {index+1}</b><span style={{display:'block',fontSize:12,opacity:.78,marginTop:3}}>{difficultyLabel[difficultyOf(item)]} · {item.loss} cp</span></button>})}</div>}
  </div>
  <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',marginBottom:12}}>
   <button onClick={()=>{setMode('daily');setDifficulty('all');setCategory('Tümü');setActiveKey('');setPosition('');setSolved(false);setAttemptRecorded(false);}}>Günlük görev</button>
   <button onClick={()=>{setMode('review');setActiveKey('');setPosition('');setSolved(false);setAttemptRecorded(false);}}>Akıllı tekrar ({reviewSummary.due})</button>
   <button onClick={()=>{setMode('archive');setActiveKey('');setPosition('');setSolved(false);setAttemptRecorded(false);}}>Tüm bulmacalar</button>
   {mode==='archive'&&<><span style={{fontSize:12,opacity:.75}}>Zorluk:</span>{(['all','easy','medium','hard'] as Difficulty[]).map(level=><button key={level} onClick={()=>setDifficulty(level)} aria-pressed={difficulty===level} style={{borderColor:difficulty===level?'#70c9a0':undefined,background:difficulty===level?'#176b5030':undefined}}>{level==='all'?'Tümü':difficultyLabel[level]}</button>)}<label style={{display:'inline-flex',gap:6,alignItems:'center',fontSize:12}}>Taktik teması <select value={category} onChange={event=>setCategory(event.target.value)} style={{maxWidth:190,padding:8,borderRadius:8}}>{categories.map(value=><option key={value} value={value}>{value==='Tümü'?value:categoryLabels[value as StoredMistake['category']]??value}</option>)}</select></label><small style={{opacity:.75}}>{visibleItems.length} konum</small></>}
  </div>
  {!items.length?<p>Henüz kişisel bulmaca yok. Bir oyunu Game Review’de tamamıyla analiz et; yeni analizlerde konum, doğru hamle ve devam varyantı kaydedilecek.</p>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10}}>
   <div style={{display:'grid',gap:8,alignContent:'start',maxHeight:380,overflowY:'auto'}}>{visibleItems.map(item=>{const key=puzzleKey(item);return <button key={key} onClick={()=>choose(item)} style={{textAlign:'left',padding:12,borderRadius:10,border:activeKey===key?'2px solid #70c9a0':'1px solid var(--border,#3b5145)',background:activeKey===key?'var(--surface-2,#263a30)':'transparent',color:'inherit'}}><b>{item.san} → ?</b><span style={{display:'block',fontSize:12,opacity:.78,marginTop:4}}>{difficultyLabel[difficultyOf(item)]} · {item.phase} · {item.loss} cp kayıp</span><span style={{display:'block',fontSize:11,opacity:.65,marginTop:3}}>{categoryLabels[item.category]??item.category}</span></button>})}{!visibleItems.length&&<p>{mode==='review'?'Şu anda tekrar zamanı gelen konum yok. Yeni Game Review analizleri tamamlandıkça yeni konumlar burada görünür.':'Bu zorlukta henüz bulmaca yok.'}</p>}</div>
   <div style={{minWidth:0,display:'grid',gap:10,alignContent:'start'}}>{active?<><div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><b>{active.color==='w'?'Beyaz':'Siyah'} oynuyor · {active.phase}</b><span>{difficultyLabel[difficultyOf(active)]} · {active.loss} cp kayıp</span></div><div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',width:'100%',maxWidth:420,aspectRatio:'1',border:'4px solid #263a30',borderRadius:8,overflow:'hidden'}}>{squares.map((square,index)=>{const piece=game.get(square),row=Math.floor(index/8),file=index%8;const legal=targets.includes(square);return <button key={square} onClick={()=>click(square)} aria-label={square} style={{position:'relative',border:0,padding:0,aspectRatio:'1',background:selected===square?'#b7c96b':legal?'#93b86d':(row+file)%2?'#77956f':'#e8e8d7',color:piece?.color==='w'?'#fff':'#18251e',textShadow:piece?.color==='w'?'0 1px 3px #222':'0 1px 1px #ddd',fontSize:'clamp(20px,4.6vw,40px)',lineHeight:1}}>{piece?PIECES[piece.color+piece.type]:''}{legal&&!piece?<span style={{position:'absolute',width:'27%',height:'27%',borderRadius:'50%',background:'#263a3066',left:'36%',top:'36%'}}/>:null}</button>})}</div><div role="status" aria-live="polite" style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)'}}>{notice}</div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button onClick={reset}>Konumu sıfırla</button>{solved&&<span style={{alignSelf:'center',color:'#70c9a0',fontWeight:800}}>✓ Çözüldü</span>}</div>{solved&&<div style={{padding:12,borderRadius:10,border:'1px solid #70c9a0'}}><b>Stockfish devam varyantı</b><p style={{marginBottom:0}}>{active.bestLine?.join(' ')||active.bestSan}</p><small>Partideki hamle: {active.san} · En iyi hamle: {active.bestSan}</small></div>}</>:<p>{mode==='daily'?'Bugünün görevlerinden birini seçerek başla.':'Soldan bir konum seçerek kendi hatanı yeniden çöz.'}</p>}</div>
  </div>}
  <small style={{display:'block',marginTop:12,opacity:.75}}>Zorluk tahmini motorun hamle kaybına göre belirlenir: 60–100 cp kolay, 101–200 cp orta, 200 cp üzeri zor. Günlük görevler cihazındaki kayıtlı bulmacalardan seçilir. Tekrar kutuları ve ilerleme bu tarayıcıda saklanır; bu ilk sürümde cihazlar arasında senkronizasyon yoktur.</small>
 </section>;
}
