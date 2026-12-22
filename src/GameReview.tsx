import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import studyData from './studyData.json';
import { saveAnalyzedMistakes } from './mistakeInsights';
import { readEngineAnalysisCache, writeEngineAnalysisCache } from './engineAnalysisCache';
import { classifyMoveLoss } from './moveFeedback.mjs';

type ArchiveGame={id:number;pgn:string;result:string;date:string;moves:number;outcome?:string;mode?:string;provider?:string};
type Props={archive:ArchiveGame[];onBack:()=>void;initialPgn?:string;autoStartDepth?:number;onEngineGuardReport?:(entries:Array<{ply:number;color:'w'|'b';bestUci:string;topCandidates:string[];lossCp:number;legalMoveCount:number}>)=>void};
type MoveRecord={ply:number;san:string;color:'w'|'b';bestSan:string;bestUci:string;topCandidates:string[];legalMoveCount:number;bestLine:string[];replyLine:string[];loss:number;evalCp:number;evalWhite:number;label:string;phase:string;fen:string;afterFen:string};
type Opening={id:string;eco:string;name:string;moves:string[];idea?:string;plan?:string;blackPlan?:string;mistake?:string};
const openings=(studyData as {openings:Opening[]}).openings;
const ENGINE_URL=import.meta.env.BASE_URL+'stockfish/stockfish-19-lite-single.js';
const GLYPHS:Record<string,string>={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const labelFor=(loss:number)=>classifyMoveLoss(loss);
const labelColor=(label:string)=>label==='En iyi'||label==='Çok iyi'?'#70c9a0':label==='İyi'?'#a8d5bd':label==='Hafif hata'?'#d6b879':'#e58b78';
const scoreText=(cp:number)=>(cp>0?'+':'')+(cp/100).toFixed(2);
const files='abcdefgh';
function hashPgn(value:string){let a=2166136261,b=5381;for(let i=0;i<value.length;i++){const code=value.charCodeAt(i);a=Math.imul(a^code,16777619);b=Math.imul(b^code,33);}return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');}
function boardAt(fen:string){return new Chess(fen).board();}
function pvToSan(fen:string,pv:string){const game=new Chess(fen);const san:string[]=[];for(const token of pv.trim().split(/\s+/)){if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token))break;try{const move=game.move({from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4]}:{})});san.push(move.san);}catch{break;}}return san;}
function uciKey(move:{from:string;to:string;promotion?:string}){return move.from+move.to+(move.promotion??'');}
function getOpening(moves:string[]){let best:Opening|null=null;for(const opening of openings){if(opening.moves.length>=(best?.moves.length??0)&&opening.moves.every((move,index)=>moves[index]===move))best=opening;}return best;}
type CoachInsight={threat:string;missed:string;idea:string};
function explainMove(entry:MoveRecord):CoachInsight{
 const after=new Chess(entry.fen);try{after.move(entry.san)}catch{}
 const forcing=after.moves({verbose:true}).filter(m=>m.san.includes('+')||m.san.includes('#')||!!m.captured);
 const checks=forcing.filter(m=>m.san.includes('+')||m.san.includes('#'));
 const captures=forcing.filter(m=>!!m.captured);
 const threat=checks.length?'Rakibin hemen kullanabileceği şahlar: '+checks.slice(0,2).map(m=>m.san).join(', ')+'. Şah güvenliğini ve zorlayıcı cevapları kontrol et.':captures.length?'Rakibin hemen taş alabileceği hamleler: '+captures.slice(0,2).map(m=>m.san).join(', ')+'. Bu taşların savunmasını yeniden hesapla.':'Bu hamle sonrası doğrudan şah veya taş alma tehdidi görünmüyor. Rakibin aktif planını ve zayıf kareleri kontrol et.';
 const root=new Chess(entry.fen);let best:ReturnType<Chess['move']>|null=null;
 if(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(entry.bestUci)){try{best=root.move({from:entry.bestUci.slice(0,2) as Square,to:entry.bestUci.slice(2,4) as Square,...(entry.bestUci[4]?{promotion:entry.bestUci[4]}:{})})}catch{}}
 let missed='Belirgin bir zorlayıcı taktik motifi doğrulanmadı; fark konumsal olabilir.';
 if(best?.san.includes('#'))missed='Kaçan fırsat mat ağıydı: '+best.san+'. Şahın kaçış karelerini ve savunucuları say.';
 else if(best?.san.includes('+'))missed='Daha güçlü seçenek şah çekişti: '+best.san+'. Zorlayıcı hamle rakibin cevaplarını sınırlar.';
 else if(best?.captured)missed='Daha iyi hamle taş kazanıyordu: '+best.san+'. Hedefin savunucularını ve alışveriş sonrasını hesapla.';
 else if(best)missed='Kaçan aday '+best.san+'. Bu hamlenin hedef karesini, oluşturduğu tehdidi ve rakibin en iyi savunmasını hesapla.';
 if(entry.loss<=25)missed='Bu hamlede belirgin bir taktik kaçırıldığına dair motor göstergesi yok. En iyi aday '+entry.bestSan+'.';
 const idea=best?'Stockfish önerisi '+best.san+'. Fikir: '+(best.captured?'materyal kazanmak.':best.san.includes('+')?'tempo ve inisiyatif elde etmek.':best.flags.includes('k')?'rokla şahı güvene almak.':'taş koordinasyonunu ve konumsal baskıyı iyileştirmek.')+' Rakibin en kuvvetli cevabını da hesapla.':'Önerilen hamle '+entry.bestSan+'. Tahtada dene ve rakibin en dirençli cevabını hesapla.';
 return {threat,missed,idea};
}


export default function GameReview({archive,onBack,initialPgn,autoStartDepth,onEngineGuardReport}:Props){
 const [pgn,setPgn]=useState('');
 const [selectedId,setSelectedId]=useState('');
 const [depth,setDepth]=useState(autoStartDepth??12);
 const [strengthPreset,setStrengthPreset]=useState<'quick'|'standard'|'deep'>(autoStartDepth===8?'quick':autoStartDepth===15?'deep':'standard');
 const [settingsOpen,setSettingsOpen]=useState(false);
 const [evalBarPosition,setEvalBarPosition]=useState<'left'|'right'|'hidden'>('left');
 const [showBestMove,setShowBestMove]=useState(true);
 const [showMoveFeedback,setShowMoveFeedback]=useState(true);
 const [showMoveLabels,setShowMoveLabels]=useState(true);
 const [showEvalGraph,setShowEvalGraph]=useState(true);
 const autoStarted=useRef(false);
 const reportSourceRef=useRef('');
 const reportDepthRef=useRef(0);
 const [running,setRunning]=useState(false);
 const [progress,setProgress]=useState(0);
 const [report,setReport]=useState<MoveRecord[]>([]);
 const [notice,setNotice]=useState('Arşivinden bir oyun seç veya PGN yapıştır.');
 const [activePly,setActivePly]=useState<number|null>(null);
 const [retryFrom,setRetryFrom]=useState<Square|null>(null);
 const [retryGame,setRetryGame]=useState<Chess|null>(null);
 const [retryMessage,setRetryMessage]=useState('');
 const [hintLevel,setHintLevel]=useState(0);
 const workerRef=useRef<Worker|null>(null);
 const timeoutRef=useRef<number|null>(null);
 const cancelRef=useRef(false);
 const parsed=useMemo(()=>{try{const g=new Chess();g.loadPgn(pgn.trim());return g;}catch{return null;}},[pgn]);
 const verbose=useMemo(()=>parsed?.history({verbose:true})??[],[parsed]);
 const selectedEntry=report.find(entry=>entry.ply===activePly)??report[0];
 const coachInsight=useMemo(()=>selectedEntry?explainMove(selectedEntry):null,[selectedEntry]);
 const currentPosition=useMemo(()=>{if(!report.length)return null;const entry=report.find(item=>item.ply===activePly)??report[0];return new Chess(entry.afterFen);},[report,activePly]);
 const retryPosition=useMemo(()=>{if(!selectedEntry)return null;return new Chess(selectedEntry.fen);},[selectedEntry]);
 const opening=useMemo(()=>getOpening(verbose.map(move=>move.san)),[verbose]);
 const board=retryGame??currentPosition;
 const canResume=report.length>0&&report.length<verbose.length&&reportSourceRef.current===pgn&&reportDepthRef.current===depth;
 const retryTargets=useMemo(()=>retryFrom&&retryGame?retryGame.moves({square:retryFrom,verbose:true}).map(move=>move.to as Square):[],[retryFrom,retryGame]);
 const counts=report.reduce<Record<string,number>>((acc,item)=>{acc[item.label]=(acc[item.label]||0)+1;return acc;},{});
 const sideStats=(color:'w'|'b')=>{const list=report.filter(item=>item.color===color);return {count:list.length,avg:list.length?Math.round(list.reduce((sum,item)=>sum+Math.max(0,100-item.loss/12),0)/list.length):0,mistakes:list.filter(item=>item.loss>110).length,blunders:list.filter(item=>item.loss>300).length};};
 const white=sideStats('w'),black=sideStats('b');
 const average=report.length?Math.round(report.reduce((sum,item)=>sum+Math.max(0,100-item.loss/12),0)/report.length):0;
 const chartPoints=report.map((entry,index)=>({x:24+index*(552/Math.max(1,report.length-1)),y:100-Math.max(-8,Math.min(8,entry.evalWhite/100))*10}));
 const chartPath=chartPoints.map((point,index)=>(index?'L':'M')+' '+point.x+' '+point.y).join(' ');
 useEffect(()=>()=>{cancelRef.current=true;if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);workerRef.current?.terminate();},[]);
 const loadArchive=(id:string)=>{setSelectedId(id);const item=archive.find(game=>String(game.id)===id);if(item){setPgn(item.pgn);setReport([]);setActivePly(null);setRetryGame(null);setNotice('Oyun yüklendi. Gerçek Stockfish incelemesini başlatabilirsin.');}};
 const start=(sourcePgn=pgn,depthOverride?:number,resume=false)=>{
  const runDepth=depthOverride??depth;
  let game:Chess;try{game=new Chess();game.loadPgn(sourcePgn.trim());}catch(error){setNotice('PGN okunamadı: '+String(error));return;}
  const moves=game.history({verbose:true});if(!moves.length){setNotice('Bu PGN içinde analiz edilecek hamle bulunamadı.');return;}
  const headers=game.getHeaders();const startFen=headers.FEN||new Chess().fen();const moveList=moves.map(m=>({from:m.from as Square,to:m.to as Square,...(m.promotion?{promotion:m.promotion}:{})}));
  const positions:string[]=[];const replay=new Chess(startFen);try{for(const move of moveList){positions.push(replay.fen());replay.move(move);}}catch(error){setNotice('PGN hamleleri doğrulanamadı: '+String(error));return;}
  const canResume=resume&&reportSourceRef.current===sourcePgn&&reportDepthRef.current===runDepth&&report.length>0&&report.length<moves.length;
  const cacheKey='game-review|'+sourcePgn.trim().length+'|'+hashPgn(sourcePgn.trim())+'|'+runDepth;
  if(!canResume&&!onEngineGuardReport){
   const cached=readEngineAnalysisCache<MoveRecord[]>(cacheKey);
   if(cached?.length===moves.length&&cached.every((entry,index)=>entry.ply===index+1&&entry.fen===positions[index])){
    reportSourceRef.current=sourcePgn;reportDepthRef.current=runDepth;setReport(cached);setProgress(100);setActivePly(1);setRetryGame(null);setRunning(false);setNotice('Tamamlanmış Stockfish incelemesi bu cihazın önbelleğinden yüklendi. Motoru yeniden çalıştırmaya gerek yok.');return;
   }
  }
  const seedEntries:MoveRecord[]=canResume?[...report]:[];
  workerRef.current?.terminate();if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);cancelRef.current=false;setReport(seedEntries);setProgress(Math.round(seedEntries.length/moves.length*100));setActivePly(Math.min(moves.length,seedEntries.length+1));setRetryGame(null);setRunning(true);setNotice(canResume?'Stockfish incelemesi kaldığı hamleden sürdürülüyor…':'Stockfish 19 Lite başlatılıyor…');
  if(!canResume){reportSourceRef.current=sourcePgn;reportDepthRef.current=runDepth;}
  let worker:Worker;try{worker=new Worker(ENGINE_URL);}catch(error){setRunning(false);setNotice('Stockfish worker açılamadı: '+String(error));return;}workerRef.current=worker;
  let stage:'before'|'after'='before',index=seedEntries.length,bestMove='',beforeCp=0,lastCp=0,bestPv='',replyPv='',candidateMoves:string[]=[],candidateDepth=0;const entries:MoveRecord[]=[...seedEntries];
  const finish=(message:string)=>{if(timeoutRef.current!==null){window.clearTimeout(timeoutRef.current);timeoutRef.current=null;}if(workerRef.current===worker)workerRef.current=null;worker.terminate();setRunning(false);setNotice(message);};
  const fail=(message:string)=>{if(workerRef.current===worker)finish(message);};
  timeoutRef.current=window.setTimeout(()=>fail('Analiz zaman aşımına uğradı. Daha düşük derinlikte tekrar deneyebilirsin.'),Math.max(180000,moves.length*runDepth*2200));
  const search=(fen:string,which:'before'|'after')=>{stage=which;lastCp=0;if(which==='before'){bestPv='';candidateMoves=[];candidateDepth=0;}else replyPv='';worker.postMessage('position fen '+fen);worker.postMessage('go depth '+runDepth);};
  worker.onerror=()=>fail('Stockfish motoru yüklenemedi.');worker.onmessage=(event:MessageEvent<string>)=>{
   if(workerRef.current!==worker||cancelRef.current)return;const line=String(event.data??'').trim();
   if(line==='uciok'){worker.postMessage('setoption name Threads value 1');worker.postMessage('setoption name Hash value 64');worker.postMessage('setoption name MultiPV value '+(onEngineGuardReport?3:1));worker.postMessage('isready');return;}
   if(line==='readyok'){setNotice('Stockfish gerçek motor analizi yapıyor…');search(positions[index],'before');return;}
   if(line.startsWith('info ')&&line.includes(' score ')){const match=line.match(/\bscore (cp|mate) (-?\d+)/);if(match){const raw=Number(match[2]);lastCp=match[1]==='mate'?(raw>0?30000:-30000):raw;}const pv=line.match(/\bpv (.+)$/);if(pv){if(stage==='before'){const multiMatch=line.match(/\bmultipv (\d+)/);if(!multiMatch||Number(multiMatch[1])===1)bestPv=pv[1];if(onEngineGuardReport){const depthMatch=line.match(/\bdepth (\d+)/);const infoDepth=depthMatch?Number(depthMatch[1]):0;if(infoDepth>candidateDepth){candidateDepth=infoDepth;candidateMoves=[];}const first=pv[1].trim().split(/\s+/)[0];if(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(first)&&!candidateMoves.includes(first))candidateMoves.push(first);}}else replyPv=pv[1];}return;}
   if(line.startsWith('bestmove ')){const best=line.split(/\s+/)[1]||'';
    if(stage==='before'){beforeCp=lastCp;bestMove=best;candidateDepth=0;if(!bestPv&&best!=='(none)')bestPv=best;if(best!=='(none)'&&!candidateMoves.includes(best))candidateMoves.unshift(best);const next=new Chess(positions[index]);next.move(moveList[index]);search(next.fen(),'after');return;}
    if(!replyPv&&best!=='(none)')replyPv=best;
    const mover=moves[index].color;const actualForMover=-lastCp;const loss=Math.max(0,Math.min(5000,beforeCp-actualForMover));const bestPosition=new Chess(positions[index]);let bestSan='—';
    if(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestMove)){try{const result=bestPosition.move({from:bestMove.slice(0,2) as Square,to:bestMove.slice(2,4) as Square,...(bestMove[4]?{promotion:bestMove[4]}:{})});if(result)bestSan=result.san;}catch{/* invalid engine token */}}
    const pieces=bestPosition.board().flat().filter(piece=>piece&&piece.type!=='p'&&piece.type!=='k').length;const phase=index<20?'Açılış':pieces<=6?'Oyun sonu':'Oyun ortası';const after=new Chess(positions[index]);after.move(moveList[index]);
    entries.push({ply:index+1,san:moves[index].san,color:mover,bestSan,bestUci:bestMove,topCandidates:(onEngineGuardReport?candidateMoves.slice(0,3):[bestMove]),legalMoveCount:new Chess(positions[index]).moves().length,bestLine:pvToSan(positions[index],bestPv),replyLine:pvToSan(after.fen(),replyPv),loss,evalCp:actualForMover,evalWhite:mover==='w'?actualForMover:-actualForMover,label:labelFor(loss),phase,fen:positions[index],afterFen:after.fen()});
    index++;setProgress(Math.round(index/moves.length*100));setReport([...entries]);if(index>=moves.length){if(!onEngineGuardReport)writeEngineAnalysisCache(cacheKey,entries);saveAnalyzedMistakes(sourcePgn,entries);if(onEngineGuardReport)onEngineGuardReport(entries.map(entry=>({ply:entry.ply,color:entry.color,bestUci:entry.bestUci,topCandidates:entry.topCandidates,lossCp:entry.loss,legalMoveCount:entry.legalMoveCount})));finish(onEngineGuardReport?'Stockfish Fair Play taraması tamamlandı. Sunucuya ön inceleme raporu gönderiliyor.':'İnceleme tamamlandı. Hata örüntülerin kişisel gelişim raporuna kaydedildi.');return;}search(positions[index],'before');
   }
  };try{worker.postMessage('uci');}catch(error){fail('Stockfish başlatılamadı: '+String(error));}
 };
 useEffect(()=>{if(initialPgn){setPgn(initialPgn);if(autoStartDepth){setDepth(autoStartDepth);setStrengthPreset(autoStartDepth<=8?'quick':autoStartDepth<=12?'standard':'deep');}}},[initialPgn,autoStartDepth]);
 useEffect(()=>{if(initialPgn&&autoStartDepth&&pgn===initialPgn&&!autoStarted.current){autoStarted.current=true;start(initialPgn,autoStartDepth);}},[initialPgn,autoStartDepth,pgn]);
 const chooseStrength=(preset:'quick'|'standard'|'deep')=>{setStrengthPreset(preset);setDepth(preset==='quick'?8:preset==='standard'?12:15);};
 const cancel=()=>{cancelRef.current=true;workerRef.current?.terminate();workerRef.current=null;if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);setRunning(false);setNotice('Analiz durduruldu.');};
 const moveRetry=(square:Square)=>{if(!retryGame||!selectedEntry)return;if(!retryFrom){const piece=retryGame.get(square);if(piece&&piece.color===retryGame.turn()){setRetryFrom(square);setRetryMessage('Hedef kareyi seç.');}return;}if(retryTargets.includes(square)){const next=new Chess(retryGame.fen());try{const move=next.move({from:retryFrom,to:square,promotion:'q'});const correct=uciKey(move)===selectedEntry.bestUci;setRetryGame(next);setRetryFrom(null);setHintLevel(0);setRetryMessage(correct?'Doğru! Stockfish’in en iyi hamlesini buldun. Şimdi devam varyantını incele.':`Bu hamle yasal, ancak motorun en iyi tercihi değil. ${selectedEntry.loss} cp kaybın nedenini aşağıdaki rakip cevabıyla karşılaştır.`);}catch{setRetryFrom(null);}}else{const piece=retryGame.get(square);setRetryFrom(piece?.color===retryGame.turn()?square:null);}};
 const beginRetry=()=>{if(!selectedEntry)return;setRetryGame(new Chess(selectedEntry.fen));setRetryFrom(null);setHintLevel(0);setRetryMessage('Tahtada bir taş seç, sonra hedef kareyi seçerek hamleni dene.');};
 const resetRetry=()=>{if(selectedEntry)setRetryGame(new Chess(selectedEntry.fen));setRetryFrom(null);setHintLevel(0);setRetryMessage('Tekrar denemeye hazır.');};
 const renderBoard=(position:Chess,interactive=false)=>{const selectedSquares=retryFrom?retryTargets:[];const bestFrom=!interactive&&showBestMove&&selectedEntry?selectedEntry.bestUci.slice(0,2):'';const bestTo=!interactive&&showBestMove&&selectedEntry?selectedEntry.bestUci.slice(2,4):'';return <div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',width:'100%',maxWidth:440,aspectRatio:'1',border:'5px solid #263a30',borderRadius:8,overflow:'hidden'}}>{position.board().flatMap((rank,row)=>rank.map((piece,col)=>{const square=(files[col]+(8-row)) as Square;const dark=(row+col)%2===1;const isSelected=retryFrom===square;const legal=selectedSquares.includes(square);const bestSquare=square===bestFrom||square===bestTo;return <button key={square} onClick={()=>interactive&&moveRetry(square)} disabled={!interactive} aria-label={square+(piece?' '+piece.color+piece.type:'')} style={{position:'relative',border:0,padding:0,aspectRatio:'1',background:isSelected?'#b7c96b':legal?'#93b86d':bestSquare?'#c7b968':dark?'#77956f':'#e8e8d7',boxShadow:bestSquare?'inset 0 0 0 3px #d9b95d':'none',color:piece?.color==='w'?'#fff':'#18251e',textShadow:piece?.color==='w'?'0 1px 3px #222,1px 1px 2px #222':'0 1px 1px #ddd',fontSize:'clamp(22px,5vw,42px)',lineHeight:1,cursor:interactive?'pointer':'default'}}>{piece?GLYPHS[piece.color==='w'?piece.type.toUpperCase():piece.type]:''}{legal&&!piece?<span style={{position:'absolute',width:'28%',height:'28%',borderRadius:'50%',background:'#263a3066',left:'36%',top:'36%'}}/>:null}</button>}))}</div>;};
 const sideCard=(title:string,stats:ReturnType<typeof sideStats>,color:string)=><article className="training-course-card"><small>{title}</small><div style={{fontSize:30,fontWeight:800}}>{stats.avg}%</div><p>Yaklaşık hamle kalitesi · {stats.count} hamle</p><div style={{display:'flex',gap:12,flexWrap:'wrap'}}><span>Hata: {stats.mistakes}</span><span>Blunder: {stats.blunders}</span></div><div style={{height:6,background:'var(--surface-2,#263a30)',borderRadius:8,marginTop:10}}><div style={{height:'100%',width:stats.avg+'%',background:color,borderRadius:8}}/></div></article>;
 return <main className="app-shell" style={{maxWidth:1240,margin:'0 auto',padding:'28px 20px 70px',color:'var(--text,#f3f5f0)'}}>
  <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}><button className="study-back" onClick={onBack}>← Geri</button><div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}><span className="study-version">VEYRA · GAME REVIEW 4.0 · STOCKFISH 19 LITE</span><button onClick={()=>setSettingsOpen(v=>!v)} aria-expanded={settingsOpen} style={{border:'1px solid #496354',borderRadius:10,padding:'10px 13px',background:'#1a2a21',color:'#f3f5f0',fontWeight:800,cursor:'pointer'}}>⚙ Analiz ayarları</button></div></header>
  {settingsOpen&&<section className="training-course-card" style={{marginTop:14,display:'grid',gap:14}}>
   <div><h3 style={{margin:'0 0 8px'}}>Motor gücü · Stockfish 19 Lite</h3><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button onClick={()=>chooseStrength('quick')} aria-pressed={strengthPreset==='quick'}>Hızlı · 8</button><button onClick={()=>chooseStrength('standard')} aria-pressed={strengthPreset==='standard'}>Standart · 12</button><button onClick={()=>chooseStrength('deep')} aria-pressed={strengthPreset==='deep'}>Derin · 15</button></div><small>Derin analiz daha uzun sürer; hesaplama bu cihazda Stockfish WASM ile yapılır.</small></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12}}>
    <label style={{display:'grid',gap:6}}>Değerlendirme çubuğu<select value={evalBarPosition} onChange={e=>setEvalBarPosition(e.target.value as 'left'|'right'|'hidden')}><option value="left">Tahtanın solunda</option><option value="right">Tahtanın sağında</option><option value="hidden">Gizle</option></select></label>
    <label style={{display:'grid',gap:6}}>Özel derinlik<select value={depth} onChange={e=>{setDepth(Number(e.target.value));setStrengthPreset(Number(e.target.value)<=8?'quick':Number(e.target.value)<=12?'standard':'deep');}}><option value={8}>8 · Hızlı</option><option value={10}>10 · Dengeli</option><option value={12}>12 · Standart</option><option value={15}>15 · Derin</option></select></label>
   </div>
   <div style={{display:'flex',gap:16,flexWrap:'wrap'}}><label><input type="checkbox" checked={showBestMove} onChange={e=>setShowBestMove(e.target.checked)}/> En iyi hamleyi tahtada vurgula</label><label><input type="checkbox" checked={showMoveFeedback} onChange={e=>setShowMoveFeedback(e.target.checked)}/> Koç geri bildirimini göster</label><label><input type="checkbox" checked={showMoveLabels} onChange={e=>setShowMoveLabels(e.target.checked)}/> Hamle sınıflandırmalarını göster</label><label><input type="checkbox" checked={showEvalGraph} onChange={e=>setShowEvalGraph(e.target.checked)}/> Değerlendirme grafiğini göster</label></div>
   <div style={{display:'flex',justifyContent:'flex-end'}}><button onClick={()=>setSettingsOpen(false)}>Tamam</button></div>
  </section>}
  <section className="study-hero" style={{marginTop:24}}><div><p className="eyebrow">GERÇEK MOTOR İNCELEMESİ</p><h1>Veyra <em>Game Review 4.0.</em></h1><p>Hamlelerini keşfet, tahtada yeniden dene ve oyun kaliteni iki taraf için ayrı incele.</p></div><div className="training-mark">♞</div></section>
  <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:16,marginTop:22}}>
   <article className="training-course-card"><h3>Oyunu seç</h3><select value={selectedId} onChange={e=>loadArchive(e.target.value)} style={{width:'100%',padding:12,marginBottom:12}}><option value="">Arşivden oyun seç…</option>{archive.filter(item=>item.pgn).map(item=><option key={item.id} value={item.id}>{item.date} · {item.result} · {item.moves} yarım hamle</option>)}</select><label htmlFor="review-pgn">PGN içeriği</label><textarea id="review-pgn" value={pgn} onChange={e=>{setPgn(e.target.value);setSelectedId('');setReport([]);}} rows={7} placeholder={'[Event "Veyra game"]\n\n1. e4 e5 2. Nf3 Nc6…'} style={{width:'100%',marginTop:8,padding:12,resize:'vertical'}}/><div style={{display:'flex',alignItems:'center',gap:12,marginTop:12,flexWrap:'wrap'}}><label>Derinlik <select value={depth} onChange={e=>{setDepth(Number(e.target.value));setStrengthPreset(Number(e.target.value)<=8?'quick':Number(e.target.value)<=12?'standard':'deep');}} disabled={running}><option value={8}>8 · Hızlı</option><option value={10}>10 · Dengeli</option><option value={12}>12 · Standart</option><option value={15}>15 · Derin</option></select></label><button onClick={()=>start(pgn,undefined,canResume)} disabled={running||!pgn.trim()}>{canResume?'↻ Kaldığın yerden sürdür':'♟ İncelemeyi başlat'}</button>{running&&<button onClick={cancel}>Durdur</button>}</div></article>
   <article className="training-course-card"><h3>İnceleme özeti</h3>{running?<><b>{progress}%</b><div style={{height:9,background:'var(--surface-2,#263a30)',borderRadius:9,overflow:'hidden',margin:'12px 0'}}><div style={{height:'100%',width:progress+'%',background:'#70c9a0',transition:'width .2s'}}/></div><p>Hamleler sırayla Stockfish'e soruluyor. Derinlik ve cihaz hızı süreyi etkiler.</p></>:report.length?<><div style={{fontSize:38,fontWeight:800}}>{average}%</div><p>Yaklaşık hamle kalitesi skoru · {report.length} hamle incelendi</p><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{Object.entries(counts).map(([label,count])=><span key={label} style={{padding:'5px 9px',borderRadius:20,background:'var(--surface-2,#263a30)'}}>{label}: {count}</span>)}</div></>:<p>PGN seçtikten sonra Stockfish analizi burada özetlenecek.</p>}</article>
  </section>
  <p role="status" style={{margin:'16px 0',color:'var(--muted,#a8b8ae)'}}>{notice}</p>
  {report.length>0&&<section style={{marginTop:24,display:'grid',gap:20}}>
   {showEvalGraph&&<><div className="training-section-head"><div><p className="eyebrow">DEĞERLENDİRME GRAFİĞİ</p><h2>Oyunun gidişatı</h2></div><span>Centipawn · Beyaz açısından</span></div>
   <article className="training-course-card"><svg viewBox="0 0 600 130" role="img" aria-label="Hamle başına değerlendirme grafiği" style={{width:'100%',height:'auto'}}><line x1="24" y1="100" x2="576" y2="100" stroke="#718579" strokeDasharray="4 5"/><line x1="24" y1="20" x2="24" y2="116" stroke="#718579"/><path d={chartPath} fill="none" stroke="#70c9a0" strokeWidth="3" strokeLinejoin="round"/>{chartPoints.map((point,index)=><circle key={index} cx={point.x} cy={point.y} r={report[index].loss>110?4:2.4} fill={labelColor(report[index].label)}/> )}</svg><div style={{display:'flex',justifyContent:'space-between',fontSize:12,color:'var(--muted,#a8b8ae)'}}><span>Başlangıç</span><span>Oyun sonu</span></div></article>
   </>}
   <div className="training-section-head"><div><p className="eyebrow">TARAF BAZLI PERFORMANS</p><h2>Beyaz ve Siyah raporu</h2></div></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:14}}>{sideCard('♔ Beyaz',white,'#f3f5f0')}{sideCard('♚ Siyah',black,'#70c9a0')}</div>
   <div className="training-section-head"><div><p className="eyebrow">AÇILIŞ KİTABI KARŞILAŞTIRMASI</p><h2>{opening?opening.name:'Tanımlı açılış eşleşmesi bulunamadı'}</h2></div>{opening&&<span>{opening.eco}</span>}</div>
   <article className="training-course-card">{opening?<><p>{opening.idea}</p><p><b>Beyaz planı:</b> {opening.plan}</p><p><b>Siyah planı:</b> {opening.blackPlan}</p><p><b>Yaygın hata:</b> {opening.mistake}</p><p>Partinin ilk {opening.moves.length} yarım hamlesi açılış verisiyle eşleşti.</p></>:<p>Bu oyunun başlangıç hamleleri yerel Veyra açılış kataloğundaki varyantlarla eşleşmedi. PGN'nin başlangıç konumu standart dışıysa açılış tespiti sınırlı olabilir.</p>}</article>
   <div className="training-section-head"><div><p className="eyebrow">HAMLE HAMLE RAPOR</p><h2>Kritik anlar ve karar kalitesi</h2></div><span>{report.length} hamle</span></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))',gap:10}}>{['En iyi','Çok iyi','İyi','Hafif hata','Hata','Büyük hata','Blunder'].map(label=><article key={label} style={{padding:12,borderRadius:12,background:'var(--surface-2,#263a30)'}}><small>{label}</small><b style={{display:'block',fontSize:24}}>{counts[label]||0}</b></article>)}</div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',gap:18,alignItems:'start'}}>
    <div style={{display:'grid',gap:8,maxHeight:620,overflowY:'auto'}}>{report.map(item=><button key={item.ply} onClick={()=>{setActivePly(item.ply);setRetryGame(null);setRetryFrom(null);setRetryMessage('');}} style={{display:'flex',justifyContent:'space-between',gap:12,padding:12,borderRadius:10,border:activePly===item.ply?'2px solid #70c9a0':'1px solid var(--border,#3b5145)',background:activePly===item.ply?'var(--surface-2,#263a30)':'transparent',color:'inherit',textAlign:'left'}}><span>{Math.ceil(item.ply/2)}{item.color==='w'?'.':'…'} {item.san}</span>{showMoveLabels&&<b style={{color:labelColor(item.label)}}>{item.label}</b>}</button>)}</div>
    <div style={{display:'grid',gap:14}}>{board&&<article className="training-course-card"><h3>İnteraktif analiz tahtası</h3><div style={{display:'flex',gap:9,alignItems:'stretch',justifyContent:'center'}}>{evalBarPosition==='left'&&<div aria-label={'Değerlendirme '+scoreText(selectedEntry?.evalWhite??0)} style={{width:22,minHeight:220,borderRadius:6,overflow:'hidden',background:'#263a30',position:'relative',border:'1px solid #52675b',flexShrink:0}}><div style={{position:'absolute',bottom:0,left:0,right:0,height:(50+50*Math.tanh((selectedEntry?.evalWhite??0)/350))+'%',background:'#f3f5f0'}}/><span style={{position:'absolute',top:5,left:0,right:0,textAlign:'center',fontSize:9,color:'#dce7df',writingMode:'vertical-rl',transform:'rotate(180deg)'}}>{scoreText(selectedEntry?.evalWhite??0)}</span></div>}<div style={{flex:1,minWidth:0,display:'flex',justifyContent:'center'}}>{renderBoard(board)}</div>{evalBarPosition==='right'&&<div aria-label={'Değerlendirme '+scoreText(selectedEntry?.evalWhite??0)} style={{width:22,minHeight:220,borderRadius:6,overflow:'hidden',background:'#263a30',position:'relative',border:'1px solid #52675b',flexShrink:0}}><div style={{position:'absolute',bottom:0,left:0,right:0,height:(50+50*Math.tanh((selectedEntry?.evalWhite??0)/350))+'%',background:'#f3f5f0'}}/><span style={{position:'absolute',top:5,left:0,right:0,textAlign:'center',fontSize:9,color:'#dce7df',writingMode:'vertical-rl',transform:'rotate(180deg)'}}>{scoreText(selectedEntry?.evalWhite??0)}</span></div>}</div><div style={{display:'flex',justifyContent:'space-between',gap:8,marginTop:10}}><button onClick={()=>setActivePly(Math.max(1,(activePly??1)-1))} disabled={(activePly??1)<=1}>← Önceki hamle</button><button onClick={()=>setActivePly(Math.min(report.length,(activePly??1)+1))} disabled={(activePly??1)>=report.length}>Sonraki hamle →</button></div><small>{selectedEntry?.ply}. yarım hamle · {selectedEntry?.phase}</small></article>}
     <article className="training-course-card">{selectedEntry?<><small>{selectedEntry.color==='w'?'Beyaz':'Siyah'} · {selectedEntry.phase}</small><h3>{selectedEntry.san} <span style={{color:labelColor(selectedEntry.label)}}>{selectedEntry.label}</span></h3>{showMoveFeedback&&<section style={{display:'grid',gap:10,margin:'14px 0'}}><h4 style={{margin:0}}>♟ Veyra Koç · Bu hamleden ne öğrenmelisin?</h4><div style={{padding:12,borderRadius:10,background:"var(--surface-2,#263a30)"}}><b>Rakibin tehdidi</b><p>{coachInsight?.threat}</p></div><div style={{padding:12,borderRadius:10,background:"var(--surface-2,#263a30)"}}><b>Kaçırılan taktik / fırsat</b><p>{coachInsight?.missed}</p></div><div style={{padding:12,borderRadius:10,background:"var(--surface-2,#263a30)"}}><b>Daha iyi hamlenin fikri</b><p>{coachInsight?.idea}</p></div><small>İpuçları, hamle sonrası yasal şah/taş alma fırsatları ve Stockfish'in en iyi hamlesinden türetilir; ayrı bir doğal dil motor yorumu değildir.</small></section>}<p>Stockfish'in en iyi hamlesi: <b>{selectedEntry.bestSan}</b></p><p>Hamle sonrası değerlendirme (oynayan taraf): <b>{scoreText(selectedEntry.evalCp)}</b></p><p>Hamle kaybı: <b>{selectedEntry.loss} cp</b></p><section style={{display:'grid',gap:10,marginTop:14}}><h4 style={{margin:0}}>Varyant karşılaştırması</h4><div style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)'}}><b>En iyi devam · Stockfish</b><p style={{marginBottom:0}}>{selectedEntry.bestLine.join(' ')||selectedEntry.bestSan}</p></div><div style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)'}}><b>Partideki hamleye karşı en güçlü cevap</b><p style={{marginBottom:0}}>{selectedEntry.replyLine.join(' ')||'Motor varyantı alınamadı; derinliği artırıp yeniden analiz et.'}</p></div><small>Varyantlar, ilgili konumda Stockfish'in son hesapladığı ana varyanttan (PV) dönüştürülür. Motor derinliği ve donanım sonucu etkiler.</small></section><button onClick={beginRetry}>🎯 Doğru hamleyi kendin bul</button>{retryGame&&<div style={{marginTop:14}}><h4>Hata öncesi konum · Hamleni seç</h4>{renderBoard(retryGame,true)}<p>{retryMessage}</p><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button onClick={()=>setHintLevel(level=>Math.min(2,level+1))} disabled={hintLevel>=2}>İpucu {hintLevel}/2</button><button onClick={resetRetry}>Tekrar başlat</button></div>{hintLevel>0&&<p>{hintLevel===1?'İpucu 1: Rakibin şah güvenliğini, açık hatları ve savunmasız taşları kontrol et. En iyi hamlenin başlangıç karesini düşün.':`İpucu 2: En iyi hamle ${selectedEntry.bestUci.slice(0,2)} karesindeki taştan başlıyor. Hedef kareyi hesaplamaya çalış.`}</p>}{retryGame.history().length>0&&<div style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)'}}><b>{retryMessage.startsWith('Doğru!')?'Doğru hamleden sonraki devam':'Oynadığın hamleden sonra motorun cevabı'}</b><p style={{marginBottom:0}}>{retryMessage.startsWith('Doğru!')?selectedEntry.bestLine.slice(1).join(' ')||'Devam varyantı mevcut değil.':selectedEntry.replyLine.join(' ')||'Rakip cevabı varyantı mevcut değil.'}</p></div>}</div>}</>:<p>Bir hamle seçerek detaylarını gör.</p>}</article>
    </div>
   </div>
   <p className="training-note">Motor: Stockfish 19 Lite WASM. Grafik hamle sonrası değerlendirmeyi oynayan tarafın bakış açısından gösterir. Açılış karşılaştırması mevcut yerel Veyra kataloğuyla yapılır; çevrim içi master-game veri tabanı değildir. Kalite yüzdesi yaklaşık göstergedir, resmî Elo değildir.</p>
  </section>}
 </main>;
}
