import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Chess, type Square } from 'chess.js';
import { explainEngineDecision, formatArchiveReport, formatCoachScore, formatEngineCandidates, formatPositionReport } from './coachIntelligence.mjs';
import { buildAdaptiveStudyPlan, formatMistakeLearningReport } from './coachLearning.mjs';
import { readMistakeInsights, type MistakeInsightSnapshot } from './mistakeInsights';
import { parseUciInfoLine } from './moveFeedback.mjs';

type ArchiveGame = { id:number; pgn:string; result:string; date:string; moves:number; outcome?:'win'|'loss'|'draw'; mode?:string; color?:'w'|'b' };
type CoachProfile = 'ada'|'kaan'|'mira'|'orion';
type Candidate = { rank:number; depth:number; score:number; mate?:number; san:string[]; uci:string[] };
type ChatMessage = { id:string; role:'user'|'coach'; text:string; time:string };
type Props = { archive?:ArchiveGame[]; onBack:()=>void; onOpenReview:()=>void };
const COACHES:Record<CoachProfile,{name:string;title:string;rating:string;style:string;avatar:string;accent:string;intro:string}> = {
 ada:{name:'Ada',title:'Temel gelişim koçu',rating:'Yeni başlayan – 1200',style:'Sakin, adım adım ve öğretici',avatar:'♙',accent:'#83c9a4',intro:'Önce taş güvenliği, merkez ve gelişim. Her fikri küçük adımlarla birlikte çalışacağız.'},
 kaan:{name:'Kaan',title:'Strateji koçu',rating:'1000 – 1800',style:'Plan, piyon yapısı ve konumsal oyun',avatar:'♘',accent:'#d6b879',intro:'Bir pozisyonda yalnızca hamleyi değil, o hamlenin arkasındaki planı arayacağız.'},
 mira:{name:'Mira',title:'Taktik ve hesaplama koçu',rating:'1400 – 2200',style:'Aday hamleler ve somut varyantlar',avatar:'♕',accent:'#8cb9df',intro:'Önce şah çekişleri, alışlar ve tehditler. Sonra varyantları disiplinli biçimde hesaplayacağız.'},
 orion:{name:'Orion',title:'İleri seviye koç',rating:'1800+',style:'Savunma, hassas hesap ve oyun sonu',avatar:'♚',accent:'#c3a6e8',intro:'Kritik konumlarda aday hamleleri, rakibin kaynaklarını ve teknik dönüşümü inceleyeceğiz.'}
};
const FILES='abcdefgh';
const STORAGE='veyra-ai-coach-v1';
const DAILY_FALLBACK=[['Isınma · 5 dakika','10 taktik motifini çöz; her pozisyonda aday hamleleri sırala.'],['Ana çalışma · 10 dakika','Son oyunlarından bir kritik konumu aç ve üç aday hamle hesapla.'],['Kapanış · 5 dakika','Bugünün tek dersini not et ve yarın tekrar et.']];
const shell:CSSProperties={maxWidth:1240,margin:'0 auto',padding:'28px 20px 72px',color:'var(--text,#f3f5f0)'};
const card:CSSProperties={background:'var(--surface,#17251f)',border:'1px solid var(--border,#34483d)',borderRadius:18,padding:18};
const button:CSSProperties={border:'1px solid var(--border,#496354)',borderRadius:10,padding:'10px 13px',background:'var(--surface-2,#263a30)',color:'inherit',fontWeight:750,cursor:'pointer'};
function fmtTime(){return new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});}
function localDayKey(){const date=new Date();return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');}
function readSaved():{coach:CoachProfile;done:boolean[];messages:ChatMessage[]}{try{const raw=localStorage.getItem(STORAGE);if(raw){const value=JSON.parse(raw);return{coach:typeof value.coach==='string'&&value.coach in COACHES?value.coach:'ada',done:value.day===localDayKey()&&Array.isArray(value.done)?DAILY_FALLBACK.map((_,i)=>Boolean(value.done[i])):[false,false,false],messages:Array.isArray(value.messages)?value.messages.filter((item:unknown)=>item&&typeof item==='object'&&'text'in item&&'role'in item).slice(-30):[]};}}catch{}return{coach:'ada',done:[false,false,false],messages:[]};}
function archiveSummary(archive:ArchiveGame[]){const valid=archive.slice(0,100).filter(item=>item.pgn);let wins=0,losses=0,draws=0,totalPlies=0;const openings=new Map<string,number>();for(const item of valid){if(item.outcome==='win')wins++;else if(item.outcome==='loss')losses++;else if(item.outcome==='draw')draws++;try{const game=new Chess();game.loadPgn(item.pgn);const moves=game.history();totalPlies+=moves.length;if(moves.length>=2){const key=moves.slice(0,4).join(' ');openings.set(key,(openings.get(key)??0)+1);}}catch{}}return{count:valid.length,wins,losses,draws,avgMoves:valid.length?Math.round(totalPlies/valid.length/2):0,topOpenings:[...openings.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3)};}
function moveSan(fen:string,uci:string[]){const game=new Chess(fen),out:string[]=[];for(const token of uci){try{const move=game.move({from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4]}:{})});out.push(move.san);}catch{break;}}return out;}
function coachSideToMove(fen:string):'w'|'b'{try{return new Chess(fen).turn();}catch{return 'w';}}
function buildCoachReply(question:string,coach:CoachProfile,fen:string,candidates:Candidate[],summary:ReturnType<typeof archiveSummary>,mistakes:MistakeInsightSnapshot){const q=question.toLocaleLowerCase('tr-TR'),profile=COACHES[coach],best=candidates.find(candidate=>candidate.rank===1)??candidates[0];if(/merhaba|selam/.test(q))return profile.intro+' İstersen tahtadaki konumu değerlendirebilir, son oyunlarını inceleyebilir veya açılış, taktik, strateji ve oyun sonu üzerine çalışabiliriz.';if(/konum|pozisyon|değerlendir|tahtada ne|şah güvenliği|kaç yasal hamle|tehdit altında|taşlarım güvende|askıda taş|korunmayan taş|taktik taraması/.test(q))return formatPositionReport(fen,candidates);if(/tekrar eden hata|hatalarım|gelişmem gereken|zayıf yön|kişisel çalışma|hangi alanda/.test(q))return formatMistakeLearningReport(mistakes);if(/neden.*hamle|hamle.*neden iyi|hamleyi açıkla|açıkla.*hamle|varyantı açıkla/.test(q))return explainEngineDecision(fen,candidates);if(/oyunlarım|arşiv|performans|istatistik|galibiyet oran/.test(q))return formatArchiveReport(summary);if(/en iyi hamle|ne oynamalı|hamle öner|best move/.test(q)){return best?profile.name+': Bu konumda Stockfish’in ilk adayı '+best.san[0]+'.\n'+formatEngineCandidates(candidates,coachSideToMove(fen))+'\nBu çizgiyi körü körüne ezberleme; rakibin en zorlayıcı cevabını ve hamlenin amacını da kontrol et.':'Önce Pozisyon Laboratuvarı bölümünde Stockfish analizini başlat.';}if(/açılış|opening/.test(q))return 'Açılışta üç temel hedefi kontrol et: merkez üzerinde etki, hafif taşların gelişimi ve şah güvenliği. Aynı taşı gereksiz yere tekrar oynama; rakibin merkez hamlesine nasıl cevap vereceğini önceden belirle.';if(/taktik|çatal|açmaz|şiş|fed/.test(q))return 'Taktik ararken aday hamleleri şu sırayla tara: 1) Şah çekişleri, 2) Taş alışları, 3) Doğrudan tehditler. Her aday için rakibin en güçlü cevabını hesapla. Sadece ilk görünen cevaba güvenme.';if(/oyun sonu|endgame|piyon/.test(q))return 'Oyun sonunda şahını aktif bir taşa dönüştür. Geçer piyonları şah desteğiyle ilerlet. Kale oyunlarında kaleyi pasif savunmaya hapsetme; aktif şah ve kesme fikrini ara.';if(/plan|strateji|ne yapayım/.test(q))return 'Plan kurarken önce konumsal envanter çıkar: şah güvenliği, taş aktivitesi, zayıf kareler, piyon yapısı ve rakibin tehdidi. Ardından en kötü yerleşmiş taşını iyileştiren hamleyi ara. Somut taktik varsa planı ertele.';if(/hata|kaybettim|mağlub/.test(q))return 'Bir mağlubiyeti tek bir kötü hamleye indirgeme. Kritik pozisyonu bul, önce kendi aday hamlelerini yaz, sonra motor varyantıyla karşılaştır. Hatanın türünü (hesaplama, tehdit görme, plan, zaman yönetimi) belirlemek tekrarını azaltır.';return profile.name+': Sorunu birlikte somutlaştıralım. Tahtadaki konumu değerlendirerek başlayabilir veya kayıtlı oyunlarının özetini isteyebilirsin. Çalışma yöntemimiz: konumu değerlendir, aday hamleleri üret, rakibin en iyi cevabını hesapla ve fikri kendi cümlelerinle açıkla.';}
export default function VeyraCoach({archive=[],onBack,onOpenReview}:Props){
 const initial=useMemo(readSaved,[]);
 const [coach,setCoach]=useState<CoachProfile>(initial.coach);
 const [done,setDone]=useState<boolean[]>(initial.done);
 const [messages,setMessages]=useState<ChatMessage[]>(initial.messages);
 const [draft,setDraft]=useState('');
 const [fen,setFen]=useState(()=>new Chess().fen());
 const [selected,setSelected]=useState<Square|null>(null);
 const [notice,setNotice]=useState('Tahtada bir konum kur veya mevcut FEN kodunu yapıştır.');
 const [engineStatus,setEngineStatus]=useState('Motor henüz başlatılmadı.');
 const [candidates,setCandidates]=useState<Candidate[]>([]);
 const [analyzing,setAnalyzing]=useState(false);
 const [depth,setDepth]=useState(14);
 const workerRef=useRef<Worker|null>(null);
 const timeoutRef=useRef<number|null>(null);
 const summary=useMemo(()=>archiveSummary(archive),[archive]);
 const mistakeInsights=useMemo(()=>readMistakeInsights(),[archive]);
 const adaptivePlan=useMemo(()=>buildAdaptiveStudyPlan(mistakeInsights),[mistakeInsights]);
 const current=useMemo(()=>{try{return new Chess(fen);}catch{return new Chess();}},[fen]);
 const profile=COACHES[coach];
 useEffect(()=>{try{localStorage.setItem(STORAGE,JSON.stringify({coach,done,day:localDayKey(),messages:messages.slice(-30)}));}catch{}},[coach,done,messages]);
 useEffect(()=>()=>{if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);workerRef.current?.terminate();workerRef.current=null;},[]);
 const stop=()=>{if(timeoutRef.current!==null){window.clearTimeout(timeoutRef.current);timeoutRef.current=null;}workerRef.current?.terminate();workerRef.current=null;setAnalyzing(false);};
 const analyze=()=>{
  try{new Chess(fen);}catch{setCandidates([]);setAnalyzing(false);setNotice('FEN geçersiz. Analizden önce FEN doğrula düğmesini kullan.');return;}
  stop();setCandidates([]);setAnalyzing(true);setEngineStatus('Stockfish Dev başlatılıyor; NNUE ve UCI doğrulanıyor.');setNotice('Stockfish Dev başlatılıyor; gerekirse Stockfish 19 Lite yedek kullanılacak.');
  let worker:Worker;try{worker=new Worker(new URL('./stockfish-engine.worker.ts',import.meta.url),{type:'module'});}catch(error){setAnalyzing(false);setNotice('Motor başlatılamadı: '+String(error));return;}
  workerRef.current=worker;let bestDepth=0;const latest=new Map<number,Candidate>();
  timeoutRef.current=window.setTimeout(()=>{if(workerRef.current===worker){stop();setEngineStatus('Motor zaman sınırına ulaştı.');setNotice('Motor zaman sınırına ulaştı. Daha düşük derinlik deneyebilirsin.');}},75000);
  const finish=()=>{if(timeoutRef.current!==null){window.clearTimeout(timeoutRef.current);timeoutRef.current=null;}if(workerRef.current===worker)workerRef.current=null;worker.terminate();setAnalyzing(false);};
  worker.onerror=(event)=>{finish();const detail=event.message||'ayrıntı yok';setEngineStatus('Stockfish worker hatası: '+detail);setNotice('Stockfish worker hata verdi.');};
  worker.onmessage=(event:MessageEvent<string>)=>{
   if(workerRef.current!==worker)return;
   const line=String(event.data??'').trim();
   if(line.startsWith('info string Veyra engine:')){setEngineStatus(line.replace('info string Veyra engine:','').trim());return;}
   if(line==='uciok'){worker.postMessage('setoption name MultiPV value 3');worker.postMessage('isready');return;}
   if(line==='readyok'){worker.postMessage('position fen '+fen);worker.postMessage('go depth '+depth);setNotice('Üç aday varyant hesaplanıyor…');return;}
   if(line.startsWith('info ')){
    const info=parseUciInfoLine(line);if(!info||info.rank>3)return;
    const uci:string[]=[],replay=new Chess(fen);
    for(const token of info.pv.trim().split(/\s+/)){if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token))break;try{replay.move({from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4]}:{})});uci.push(token);}catch{break;}}
    if(!uci.length)return;
    const mateMatch=line.match(/\bscore mate (-?\d+)/);
    const candidate:Candidate={rank:info.rank,depth:info.depth,score:info.scoreCp,...(mateMatch?{mate:Number(mateMatch[1])}:{}),uci,san:moveSan(fen,uci)};
    if(info.depth < bestDepth) return;
    if(info.depth > bestDepth){bestDepth=info.depth;latest.clear();}
    const previous=latest.get(info.rank);
    if(!previous||info.depth>=previous.depth)latest.set(info.rank,candidate);
    setCandidates([...latest.values()].sort((a,b)=>a.rank-b.rank));
    setNotice('Derinlik '+info.depth+' · '+latest.size+' varyant');
    return;
   }
   if(line.startsWith('bestmove ')){finish();setNotice('Analiz tamamlandı.');}
  };
  worker.postMessage('veyra-engine auto');worker.postMessage('uci');
 };
 const addCoachMessage=(text:string)=>{const message:ChatMessage={id:Date.now()+'-'+Math.random(),role:'coach',text,time:fmtTime()};setMessages(list=>[...list,message]);};
 const submit=(event:FormEvent)=>{event.preventDefault();const question=draft.trim();if(!question)return;setMessages(list=>[...list,{id:Date.now()+'-u',role:'user',text:question,time:fmtTime()}]);setDraft('');addCoachMessage(buildCoachReply(question,coach,fen,candidates,summary,mistakeInsights));};
 const playMove=(square:Square)=>{if(selected){const next=new Chess(fen);try{next.move({from:selected,to:square});stop();setFen(next.fen());setSelected(null);setCandidates([]);setNotice('Konum güncellendi. Yeni analiz başlatabilirsin.');return;}catch{}}const piece=current.get(square);setSelected(piece?.color===current.turn()?square:null);};
 const resetBoard=()=>{stop();setFen(new Chess().fen());setSelected(null);setCandidates([]);setNotice('Başlangıç konumu yüklendi.');};
 const loadFen=()=>{try{const next=new Chess(fen);stop();setFen(next.fen());setSelected(null);setCandidates([]);setNotice('FEN doğrulandı ve yüklendi.');}catch{setNotice('FEN geçersiz. Lütfen tam ve yasal bir FEN gir.');}};
 const completion=Math.round(done.filter(Boolean).length/DAILY_FALLBACK.length*100);
 const latestGames=archive.slice(0,5);
 const addQuickQuestion=(text:string)=>{setDraft(text);};
 return <main className="app-shell veyra-coach-shell" style={shell}>
  <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap',marginBottom:24}}>
   <button style={button} onClick={onBack}>← Ana sayfa</button>
   <div style={{textAlign:'right'}}><div style={{fontSize:11,letterSpacing:2,color:'#a8d5bd',fontWeight:900}}>THINK. PLAY. MASTER.</div><b style={{letterSpacing:1}}>VEYRA <span style={{color:'#d6b879'}}>COACH</span></b></div>
  </header>
  <section style={{...card,display:'grid',gridTemplateColumns:'1fr auto',gap:20,alignItems:'center',background:'linear-gradient(120deg,#10251c,#1b3428)'}}>
   <div><small style={{letterSpacing:2,color:'#a8d5bd',fontWeight:900}}>MOTOR DESTEKLİ SATRANÇ REHBERİ</small><h1 style={{fontSize:'clamp(30px,5vw,48px)',lineHeight:1.05,margin:'10px 0'}}>Daha iyi düşün.<br/><span style={{color:'#d6b879'}}>Daha iyi oyna.</span></h1><p style={{color:'#c1d0c7',maxWidth:650,lineHeight:1.65,margin:0}}>Oyun arşivini incele, konumları Stockfish ile hesapla ve çalışma planını kendi hedeflerine göre düzenle.</p></div>
   <div style={{width:100,height:100,borderRadius:28,display:'grid',placeItems:'center',fontSize:62,background:'#d6b87918',border:'1px solid #d6b87966',color:'#d6b879'}}>{profile.avatar}</div>
  </section>
  <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))',gap:12,margin:'18px 0'}}>
   {[['İncelenebilir oyun',summary.count],['Galibiyet',summary.wins],['Beraberlik',summary.draws],['Mağlubiyet',summary.losses],['Ortalama uzunluk',summary.avgMoves+' hamle']].map(([label,value])=><article key={label} style={{...card,padding:14}}><small style={{color:'#a8b8ae'}}>{label}</small><div style={{fontSize:27,fontWeight:900,marginTop:5}}>{value}</div></article>)}
  </section>
  <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:16,alignItems:'start'}}>
   <div style={{display:'grid',gap:16}}>
    <article style={card}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10}}><div><small style={{color:'#a8d5bd',fontWeight:900,letterSpacing:1}}>KOÇUNU SEÇ</small><h2 style={{margin:'5px 0 0'}}>Çalışma tarzın</h2></div><span style={{fontSize:25}}>✦</span></div>
     <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:9,marginTop:14}}>
      {(Object.keys(COACHES) as CoachProfile[]).map(id=><button key={id} onClick={()=>setCoach(id)} aria-pressed={coach===id} style={{...button,textAlign:'left',borderColor:coach===id?COACHES[id].accent:undefined,background:coach===id?'#263a30':'var(--surface-2,#263a30)'}}><span style={{fontSize:25,display:'block',color:COACHES[id].accent}}>{COACHES[id].avatar}</span><b>{COACHES[id].name}</b><small style={{display:'block',opacity:.75,marginTop:3}}>{COACHES[id].title}</small></button>)}
     </div>
     <p style={{color:'#bdc9c1',lineHeight:1.6}}>{profile.intro}</p><small style={{color:'#91a69a'}}>{profile.rating} · {profile.style}</small>
    </article>
    <article style={card}>
     <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center'}}><div><small style={{color:'#a8d5bd',fontWeight:900,letterSpacing:1}}>KİŞİSEL ÇALIŞMA PLANI</small><h2 style={{margin:'5px 0'}}>Bugünün 20 dakikası</h2><small style={{display:'block',color:'#91a69a',marginTop:4}}>{adaptivePlan.sourceLabel}</small></div><b style={{color:'#d6b879'}}>{completion}%</b></div>
     <div style={{height:8,background:'#0d1713',borderRadius:9,overflow:'hidden',margin:'12px 0 16px'}}><div style={{height:'100%',width:completion+'%',background:'linear-gradient(90deg,#176b50,#a8d5bd)',transition:'width .2s'}}/></div>
     {adaptivePlan.tasks.map(([title,description],i)=><label key={title} style={{display:'flex',gap:11,alignItems:'flex-start',padding:'11px 0',borderTop:'1px solid #34483d',cursor:'pointer'}}><input type="checkbox" checked={done[i]} onChange={e=>setDone(old=>old.map((v,index)=>index===i?e.target.checked:v))}/><span><b>{title}</b><small style={{display:'block',color:'#a8b8ae',lineHeight:1.5,marginTop:3}}>{description}</small></span></label>)}
    </article>
    <article style={card}>
     <small style={{color:'#a8d5bd',fontWeight:900,letterSpacing:1}}>KİŞİSEL HATA HAFIZASI</small><h2 style={{margin:'5px 0 12px'}}>Tekrarlanan çalışma sinyalleri</h2><div style={{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:8}}>{[['İncelenen oyun',mistakeInsights.games],['Kayıtlı hamle',mistakeInsights.mistakes],['Ort. kayıp',mistakeInsights.mistakes?mistakeInsights.averageLoss+' cp':'—']].map(([label,value])=><div key={label} style={{padding:10,borderRadius:10,background:'#0e1c16'}}><small style={{display:'block',color:'#91a69a'}}>{label}</small><b style={{fontSize:20}}>{value}</b></div>)}</div><p style={{lineHeight:1.55,color:'#c1d0c7',marginBottom:8}}><b>{adaptivePlan.focusTitle}</b><br/>{adaptivePlan.focusDescription}</p><small style={{color:'#91a69a'}}>Bu bölüm, Game Review'da kaydedilen 60 cp üzeri motor kayıplarını en iyi hamlenin biçimine göre gruplar. Tek başına düşünme hatasının nedenini kanıtlamaz.</small><div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:12}}>{mistakeInsights.categories.slice(0,3).map(item=><span key={item.id} style={{padding:'5px 8px',borderRadius:8,background:'#24382e',fontSize:11}}>{item.label}: {item.count}</span>)}</div><button style={{...button,marginTop:12}} onClick={()=>addQuickQuestion('Tekrar eden hatalarım neler?')}>Hata hafızamı koça sor →</button>
    </article>
    <article style={card}>
     <small style={{color:'#a8d5bd',fontWeight:900,letterSpacing:1}}>SON OYUNLARINDAN</small><h2 style={{margin:'5px 0 12px'}}>Çalışma geçmişi</h2>
     {latestGames.length?latestGames.map(game=><div key={game.id} style={{display:'flex',justifyContent:'space-between',gap:10,padding:'10px 0',borderTop:'1px solid #34483d'}}><span><b>{game.result}</b><small style={{display:'block',color:'#a8b8ae'}}>{game.date} · {game.moves} yarım hamle</small></span><span style={{color:game.outcome==='win'?'#a8d5bd':game.outcome==='loss'?'#e7a39b':'#d6b879'}}>{game.outcome==='win'?'Galibiyet':game.outcome==='loss'?'Mağlubiyet':game.outcome==='draw'?'Beraberlik':'Arşiv'}</span></div>):<p style={{color:'#a8b8ae'}}>Henüz arşiv kaydı yok. Birkaç oyun oynadıktan sonra burada kişisel özetin oluşacak.</p>}
     {summary.topOpenings.length>0&&<div style={{marginTop:10,padding:12,background:'#0e1c16',borderRadius:12}}><b>Tekrarlanan başlangıç dizileri</b>{summary.topOpenings.map(([line,count])=><small key={line} style={{display:'block',marginTop:6,color:'#b7c7bd'}}>{line} · {count} oyun</small>)}</div>}
     <button style={{...button,marginTop:12}} onClick={onOpenReview}>Tam oyun analizini aç →</button>
    </article>
   </div>
   <div style={{display:'grid',gap:16}}>
    <article style={card}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10}}><div><small style={{color:'#a8d5bd',fontWeight:900,letterSpacing:1}}>POZİSYON LABORATUVARI</small><h2 style={{margin:'5px 0'}}>Bir konumu birlikte çöz</h2></div><span style={{fontSize:24}}>♟</span></div>
     <div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',aspectRatio:'1',overflow:'hidden',borderRadius:12,border:'4px solid #263a30',marginTop:12}}>
      {current.board().flatMap((rank,row)=>rank.map((piece,col)=>{const square=(FILES[col]+(8-row)) as Square;const dark=(row+col)%2===1;return <button key={square} onClick={()=>playMove(square)} aria-label={square+(piece?' '+piece.color+piece.type:'')} style={{position:'relative',border:0,padding:0,aspectRatio:'1',background:selected===square?'#b7c96b':dark?'#77956f':'#e8e8d7',color:piece?.color==='w'?'#fff':'#18251e',fontSize:'clamp(18px,4vw,38px)',lineHeight:1,textShadow:piece?.color==='w'?'0 1px 3px #222':'none'}}>{piece?(piece.color==='w'?{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'}[piece.type]:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}[piece.type]):''}</button>}))}
     </div>
     <label style={{display:'block',fontSize:12,fontWeight:800,marginTop:12}}>FEN KONUMU</label><textarea value={fen} onChange={e=>{setFen(e.target.value);setCandidates([]);setSelected(null);}} rows={2} style={{width:'100%',marginTop:6,padding:10,borderRadius:9,background:'#0d1713',color:'inherit',border:'1px solid #496354',resize:'vertical'}}/>
     <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:9}}><button style={button} onClick={loadFen}>FEN doğrula</button><button style={button} onClick={resetBoard}>Sıfırla</button><label style={{display:'flex',gap:6,alignItems:'center'}}>Derinlik <select value={depth} onChange={e=>setDepth(Number(e.target.value))}><option value={10}>10</option><option value={12}>12</option><option value={14}>14</option><option value={16}>16</option><option value={18}>18</option></select></label><button style={{...button,background:analyzing?'#7b463f':'#176b50'}} onClick={()=>{if(analyzing){stop();setNotice('Analiz durduruldu.');}else analyze();}}>{analyzing?'Analizi durdur':'♞ Stockfish ile analiz et'}</button></div>
     <p role="status" style={{color:'#a8d5bd',fontSize:13}}>{notice}</p>
     <p data-testid="coach-engine-status" aria-live="polite" style={{color:'#91a69a',fontSize:12}}>{engineStatus}</p>
     {candidates.map(candidate=><div key={candidate.rank} style={{padding:12,borderRadius:10,background:'#0e1c16',marginTop:9}}><div style={{display:'flex',justifyContent:'space-between'}}><b>{candidate.rank}. {candidate.san[0]??'—'}</b><small>Derinlik {candidate.depth} · {formatCoachScore(candidate.score,candidate.mate,current.turn())}</small></div><p style={{margin:'7px 0 0',color:'#c2d0c8'}}>{candidate.san.slice(0,9).join(' ')}</p></div>)}
    </article>
    <article style={card}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10}}><div><small style={{color:'#a8d5bd',fontWeight:900,letterSpacing:1}}>KOÇ İLE SOHBET</small><h2 style={{margin:'5px 0'}}>Sor, hesapla, öğren</h2></div></div>
     <p style={{fontSize:12,color:'#91a69a'}}>Bu sürümde sohbet yanıtları kural tabanlı yerel rehberdir; gerçek üretken yapay zekâ bağlantısı yapılandırılmamıştır. Konum analizi Stockfish motoruyla yapılır.</p>
     <div aria-live="polite" style={{display:'grid',gap:9,maxHeight:300,overflowY:'auto',padding:'8px 2px'}}>{messages.length?messages.map(message=><div key={message.id} style={{justifySelf:message.role==='user'?'end':'start',maxWidth:'92%',padding:12,borderRadius:12,background:message.role==='user'?'#244a38':'#0e1c16',border:'1px solid #34483d'}}><small style={{color:'#a8d5bd'}}>{message.role==='user'?'Sen':profile.name+' · Veyra Coach'} · {message.time}</small><p style={{margin:'6px 0 0',lineHeight:1.55}}>{message.text}</p></div>):<div style={{padding:14,borderRadius:12,background:'#0e1c16',color:'#c3d1c8'}}>{profile.intro}<br/><small style={{color:'#91a69a'}}>Başlamak için aşağıdaki sorulardan birini seç.</small></div>}</div>
     <div style={{display:'flex',gap:7,flexWrap:'wrap',margin:'10px 0'}}>{['Bu konumu değerlendir','Taşlarım güvende mi?','Bu konumda en iyi hamle ne?','Bu hamle neden iyi?','Oyun arşivimi özetle','Tekrar eden hatalarım neler?','Taktik nasıl hesaplanır?','Oyun sonu planım ne olmalı?'].map(q=><button key={q} style={{...button,fontSize:11}} onClick={()=>addQuickQuestion(q)}>{q}</button>)}</div>
      <form onSubmit={submit} style={{display:'flex',gap:8,alignItems:'stretch'}}><textarea value={draft} onChange={e=>setDraft(e.target.value)} rows={2} placeholder="Satranç sorunu yaz…" style={{flex:1,minWidth:0,padding:11,borderRadius:10,background:'#0d1713',color:'inherit',border:'1px solid #496354',resize:'vertical'}}/><button type="submit" style={{...button,background:'#176b50'}} disabled={!draft.trim()}>Gönder</button></form>

    </article>
   </div>
  </section>
  <footer style={{marginTop:22,padding:14,borderTop:'1px solid #34483d',color:'#91a69a',fontSize:12}}>Motor analizi: Stockfish Dev → Stockfish 19 Lite otomatik yedek. Arşiv özeti kayıtlı PGN'lerden hesaplanır. Sohbet yanıtları bu sürümde kural tabanlı yerel rehberdir; bulut tabanlı üretken yapay zekâ değildir. Kişisel çalışma verileri bu tarayıcıda saklanır.</footer>
 </main>;
}
