import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';
import studyData from './studyData.json';
import { saveAnalyzedMistakes } from './mistakeInsights';
import { buildAnalysisSession } from './analysisSession.mjs';
import { readEngineAnalysisCache, writeEngineAnalysisCache } from './engineAnalysisCache';
import { classifyMoveLoss, moveFeedbackSummary, evaluationToChartY, verificationDepthForLoss, isBrilliantSacrifice, compareSideToMoveScores, normalizeMoveLossForBestMove, parseUciInfoLine, formatEngineScore } from './moveFeedback.mjs';
import { detectTacticalMotif } from './tacticalInsights.mjs';
import { analyzeOpeningRepertoire } from './repertoireInsights.mjs';
import { getBrowserEngineResourceProfile } from './engineResourceProfile.mjs';

type ArchiveGame={id:number;pgn:string;result:string;date:string;moves:number;outcome?:string;mode?:string;provider?:string};
type Props={archive:ArchiveGame[];onBack:()=>void;initialPgn?:string;autoStartDepth?:number;onEngineGuardReport?:(entries:Array<{ply:number;color:'w'|'b';bestUci:string;topCandidates:string[];lossCp:number;legalMoveCount:number}>)=>void};
type MoveCandidate={rank:number;uci:string;san:string;scoreCp:number;mateIn?:number|null;line:string[]};
type MoveRecord={ply:number;san:string;color:'w'|'b';bestSan:string;bestUci:string;topCandidates:string[];candidateLines:MoveCandidate[];legalMoveCount:number;bestLine:string[];replyLine:string[];loss:number;evalCp:number;evalWhite:number;evalMateIn?:number|null;evalWhiteMateIn?:number|null;evalBeforeCp?:number;evalBeforeMateIn?:number|null;label:string;phase:string;fen:string;afterFen:string;analysisDepth?:number};
type Opening={id:string;eco:string;name:string;moves:string[];idea?:string;plan?:string;blackPlan?:string;mistake?:string};
const openings=(studyData as {openings:Opening[]}).openings;
const GLYPHS:Record<string,string>={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const labelFor=(loss:number,brilliant=false)=>classifyMoveLoss(loss,{brilliant});
const labelColor=(label:string)=>label==='Brilliant'||label==='En iyi'||label==='Çok iyi'?'#70c9a0':label==='İyi'?'#a8d5bd':label==='Hafif hata'?'#d6b879':'#e58b78';
const scoreText=(cp:number,mateIn?:number|null)=>formatEngineScore(cp,mateIn);
const files='abcdefgh';
function hashPgn(value:string){let a=2166136261,b=5381;for(let i=0;i<value.length;i++){const code=value.charCodeAt(i);a=Math.imul(a^code,16777619);b=Math.imul(b^code,33);}return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');}
function boardAt(fen:string){return new Chess(fen).board();}
function pvToSan(fen:string,pv:string){const game=new Chess(fen);const san:string[]=[];for(const token of pv.trim().split(/\s+/)){if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token))break;try{const move=game.move({from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4]}:{})});san.push(move.san);}catch{break;}}return san;}
function uciKey(move:{from:string;to:string;promotion?:string}){return move.from+move.to+(move.promotion??'');}
function getOpening(moves:string[]){let best:Opening|null=null;for(const opening of openings){if(opening.moves.length>=(best?.moves.length??0)&&opening.moves.every((move,index)=>moves[index]===move))best=opening;}return best;}
type CoachInsight={threat:string;missed:string;idea:string;position:string;continuation:string};
function explainMove(entry:MoveRecord):CoachInsight{
 const after=new Chess(entry.fen);try{after.move(entry.san)}catch{}
 const forcing=after.moves({verbose:true}).filter(m=>m.san.includes('+')||m.san.includes('#')||!!m.captured);
 const checks=forcing.filter(m=>m.san.includes('+')||m.san.includes('#'));
 const captures=forcing.filter(m=>!!m.captured);
 const threat=checks.length?'Rakibin bu konumda yasal şah seçenekleri: '+checks.slice(0,2).map(m=>m.san).join(', ')+'. Bunların gerçekten tehdit oluşturup oluşturmadığını ve şahının güvenliğini kontrol et.':captures.length?'Rakibin bu konumda yasal taş alma seçenekleri: '+captures.slice(0,2).map(m=>m.san).join(', ')+'. Her almanın hedefini ve alışveriş sonrası materyal dengesini kontrol et.':'Bu konumda doğrudan şah veya taş alma hamlesi görünmüyor. Yine de rakibin konumsal tehditlerini ve zayıf kareleri kontrol et.';
 const root=new Chess(entry.fen);let best:ReturnType<Chess['move']>|null=null;
 if(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(entry.bestUci)){try{best=root.move({from:entry.bestUci.slice(0,2) as Square,to:entry.bestUci.slice(2,4) as Square,...(entry.bestUci[4]?{promotion:entry.bestUci[4]}:{})})}catch{}}
 const motif=detectTacticalMotif(entry.fen,entry.bestUci);
 let missed='Bu hamle için doğrulanmış bir taktik motifi bulunmadı; fark konumsal olabilir. En iyi aday '+entry.bestSan+'.';
 if(entry.loss<=25)missed='Bu hamlede belirgin bir taktik kaçırıldığına dair motor göstergesi yok. En iyi aday '+entry.bestSan+'.';
 else if(motif.motif!=='Belirlenemedi'&&motif.motif!=='Konumsal hamle')missed='Kaçan fırsat: '+motif.motif+' — '+motif.description+' En iyi aday '+entry.bestSan+'.';
 else if(best)missed='Stockfish’in daha iyi adayı '+best.san+'. '+motif.description+' Rakibin en güçlü savunmasını ve devamındaki materyal dengesini hesapla.';
 const idea=best?'Stockfish önerisi '+best.san+'. Fikir: '+(best.captured?'taş alışı; karşı alışlardan sonra materyal dengesini hesaplamak.':best.san.includes('#')?'mat ağı kurmak.':best.san.includes('+')?'tempo ve inisiyatif elde etmek.':best.flags.includes('k')?'rokla şahı güvene almak.':'taş koordinasyonunu ve konumsal baskıyı iyileştirmek.')+' Rakibin en kuvvetli cevabını da hesapla.':'Önerilen hamle '+entry.bestSan+'. Tahtada dene ve rakibin en dirençli cevabını hesapla.';
 const side=after.turn(),enemy=side==='w'?'b':'w';
 const vulnerable:string[]=[];
 after.board().forEach((rank,row)=>rank.forEach((piece,file)=>{if(piece&&piece.color===side){const square=(files[file]+String(8-row)) as Square;if(after.isAttacked(square,enemy)&&!after.isAttacked(square,side))vulnerable.push(square);}}));
 const position=after.isCheck()?'Hamle sonrasında sıradaki taraf şah altında; önce şahı kurtaran bütün yasal cevapları incele.':vulnerable.length?'Saldırı/koruma taramasında savunmasız görünen kareler: '+vulnerable.slice(0,3).join(', ')+'. Bu kareler otomatik olarak taş kaybı demek değildir; alışveriş dizisini hesapla.':'Basit saldırı/koruma taramasında doğrudan savunmasız taş görünmüyor. Bu, konumun tamamen güvenli olduğunu kanıtlamaz.';
 const continuation=entry.bestLine.length>1?'Motorun önerdiği devam: '+entry.bestLine.slice(0,10).join(' ')+'.':'Saklanmış çok hamleli devam çizgisi yok; daha yüksek derinlikte yeniden analiz et.';
 return {threat,missed,idea,position,continuation};
}


export default function GameReview({archive,onBack,initialPgn,autoStartDepth,onEngineGuardReport}:Props){
 const engineResources=getBrowserEngineResourceProfile();
 const [pgn,setPgn]=useState('');
 const [selectedId,setSelectedId]=useState('');
 const initialReviewDepth=Math.min(autoStartDepth??12,engineResources.defaultDepth);
 const [depth,setDepth]=useState(initialReviewDepth);
 const [multiPv,setMultiPv]=useState(engineResources.defaultMultiPv);
 const [strengthPreset,setStrengthPreset]=useState<'quick'|'standard'|'deep'>(initialReviewDepth<=8?'quick':initialReviewDepth<=12?'standard':'deep');
 const [settingsOpen,setSettingsOpen]=useState(false);
 const [evalBarPosition,setEvalBarPosition]=useState<'left'|'right'|'hidden'>('left');
 const [showBestMove,setShowBestMove]=useState(true);
 const [showMoveFeedback,setShowMoveFeedback]=useState(true);
 const [showMoveLabels,setShowMoveLabels]=useState(true);
 const [showEvalGraph,setShowEvalGraph]=useState(true);
 const autoStarted=useRef(false);
 const reportSourceRef=useRef('');
 const reportDepthRef=useRef(0);
 const reportMultiPvRef=useRef(3);
 const reportEngineRef=useRef('');
 const [running,setRunning]=useState(false);
 const [progress,setProgress]=useState(0);
 const [report,setReport]=useState<MoveRecord[]>([]);
 const [notice,setNotice]=useState('Arşivinden bir oyun seç veya PGN yapıştır.');
 const [activePly,setActivePly]=useState<number|null>(null);
 const [isPlaying,setIsPlaying]=useState(false);
 const [playbackDelay,setPlaybackDelay]=useState(1200);
 const [retryFrom,setRetryFrom]=useState<Square|null>(null);
 const [retryGame,setRetryGame]=useState<Chess|null>(null);
 const [retryPromotion,setRetryPromotion]=useState<{from:Square;to:Square}|null>(null);
 const [retryMessage,setRetryMessage]=useState('');
 const [hintLevel,setHintLevel]=useState(0);
 const workerRef=useRef<Worker|null>(null);
 const timeoutRef=useRef<number|null>(null);
 const cancelRef=useRef(false);
 const parsed=useMemo(()=>{try{const g=new Chess();g.loadPgn(pgn.trim());return g;}catch{return null;}},[pgn]);
 const verbose=useMemo(()=>parsed?.history({verbose:true})??[],[parsed]);
 const analysisSession=useMemo(()=>parsed?buildAnalysisSession(parsed,{selectedPly:activePly??1,report}):null,[parsed,activePly,report]);
 const verifiedReport=analysisSession?.report as MoveRecord[]??[];
 const selectedEntry=verifiedReport.find(entry=>entry.ply===activePly)??verifiedReport[0];
 const coachInsight=useMemo(()=>selectedEntry?explainMove(selectedEntry):null,[selectedEntry]);
 const tacticalInsight=useMemo(()=>selectedEntry?detectTacticalMotif(selectedEntry.fen,selectedEntry.bestUci):null,[selectedEntry]);
 const selectedMove=analysisSession&&selectedEntry?analysisSession.moves[selectedEntry.ply-1]??null:null;
 const currentPosition=useMemo(()=>selectedMove?new Chess(selectedMove.beforeFen):null,[selectedMove]);
 const retryPosition=useMemo(()=>{if(!selectedEntry)return null;return new Chess(selectedEntry.fen);},[selectedEntry]);
 const opening=useMemo(()=>getOpening(verbose.map(move=>move.san)),[verbose]);
 const repertoireSummary=useMemo(()=>analyzeOpeningRepertoire(archive,openings),[archive]);
 const board=retryGame??currentPosition;
 const canResume=report.length>0&&report.length<verbose.length&&reportSourceRef.current===pgn&&reportDepthRef.current===depth&&reportMultiPvRef.current===multiPv;
 const retryTargets=useMemo(()=>retryFrom&&retryGame?retryGame.moves({square:retryFrom,verbose:true}).map(move=>move.to as Square):[],[retryFrom,retryGame]);
 const counts=verifiedReport.reduce<Record<string,number>>((acc,item)=>{acc[item.label]=(acc[item.label]||0)+1;return acc;},{});
 const sideStats=(color:'w'|'b')=>{const list=verifiedReport.filter(item=>item.color===color);return {count:list.length,acpl:list.length?Math.round(list.reduce((sum,item)=>sum+item.loss,0)/list.length):0,inaccuracies:list.filter(item=>item.loss>60&&item.loss<=110).length,mistakes:list.filter(item=>item.loss>110&&item.loss<=300).length,blunders:list.filter(item=>item.loss>300).length};};
 const white=sideStats('w'),black=sideStats('b');
 const overallAcpl=verifiedReport.length?Math.round(verifiedReport.reduce((sum,item)=>sum+item.loss,0)/verifiedReport.length):0;
 const keyMoments=verifiedReport.filter(entry=>entry.loss>=80).sort((a,b)=>b.loss-a.loss).slice(0,8);
 const phaseStats=(['Açılış','Oyun ortası','Oyun sonu'] as const).map(phase=>{const list=verifiedReport.filter(item=>item.phase===phase);return {phase,count:list.length,acpl:list.length?Math.round(list.reduce((sum,item)=>sum+item.loss,0)/list.length):0};});
 const chartPoints=verifiedReport.map((entry,index)=>({x:24+index*(552/Math.max(1,verifiedReport.length-1)),y:evaluationToChartY(entry.evalWhite)}));
 const chartPath=chartPoints.map((point,index)=>(index?'L':'M')+' '+point.x+' '+point.y).join(' ');
 useEffect(()=>()=>{cancelRef.current=true;if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);workerRef.current?.terminate();},[]);
 useEffect(()=>{
  if(!isPlaying||!report.length)return;
  const timer=window.setTimeout(()=>{
   const currentIndex=report.findIndex(entry=>entry.ply===(activePly??report[0].ply));
   if(currentIndex<0||currentIndex>=report.length-1){setIsPlaying(false);return;}
   setActivePly(report[currentIndex+1].ply);
  },playbackDelay);
  return()=>window.clearTimeout(timer);
 },[isPlaying,report,activePly,playbackDelay]);
 const loadArchive=(id:string)=>{setIsPlaying(false);reportEngineRef.current='';setSelectedId(id);const item=archive.find(game=>String(game.id)===id);if(item){setPgn(item.pgn);setReport([]);setActivePly(null);setRetryGame(null);setNotice('Oyun yüklendi. Gerçek Stockfish incelemesini başlatabilirsin.');}};
 const start=(sourcePgn=pgn,depthOverride?:number,resume=false)=>{
  setIsPlaying(false);
  const runDepth=depthOverride??depth;
  let game:Chess;try{game=new Chess();game.loadPgn(sourcePgn.trim());}catch(error){setNotice('PGN okunamadı: '+String(error));return;}
  const moves=game.history({verbose:true});if(!moves.length){setNotice('Bu PGN içinde analiz edilecek hamle bulunamadı.');return;}
  const moveList=moves.map(m=>({from:m.from as Square,to:m.to as Square,...(m.promotion?{promotion:m.promotion}:{})}));
  let positions:string[];try{positions=buildAnalysisSession(game).positions.slice(0,-1);}catch(error){setNotice('PGN hamleleri doğrulanamadı: '+String(error));return;}
  const canResume=resume&&reportSourceRef.current===sourcePgn&&reportDepthRef.current===runDepth&&reportMultiPvRef.current===multiPv&&report.length>0&&report.length<moves.length;
  const seedEntries:MoveRecord[]=canResume?[...report]:[];
  workerRef.current?.terminate();if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);cancelRef.current=false;setReport(seedEntries);setProgress(Math.round(seedEntries.length/moves.length*100));setActivePly(Math.min(moves.length,seedEntries.length+1));setRetryGame(null);setRunning(true);setNotice(canResume?'Stockfish incelemesi kaldığı hamleden sürdürülüyor…':'Otomatik motor hazırlanıyor: Stockfish Dev (geliştirme derlemesi), gerekirse Stockfish 19 Lite…');
  if(!canResume){reportSourceRef.current=sourcePgn;reportDepthRef.current=runDepth;reportMultiPvRef.current=multiPv;reportEngineRef.current='';}
  let engineIdentity='';
  const cacheKeyFor=(engine:string)=>'game-review-multipv-v6|'+engine+'|'+sourcePgn.trim().length+'|'+hashPgn(sourcePgn.trim())+'|'+runDepth+'|'+multiPv;
  let worker:Worker;try{worker=new Worker(new URL('./stockfish-engine.worker.ts',import.meta.url),{type:'module'});}catch(error){setRunning(false);setNotice('Stockfish worker açılamadı: '+String(error));return;}workerRef.current=worker;
  let stage:'before'|'after'='before',index=seedEntries.length,bestMove='',beforeCp:number|null=null,beforeMateIn:number|null=null,lastCp:number|null=null,lastMateIn:number|null=null,lastScoreDepth=0,bestPv='',replyPv='',candidateMoves:string[]=[],candidateDepth=0;const candidateInfo=new Map<number,{depth:number;uci:string;scoreCp:number;mateIn:number|null;pv:string}>();let searchDepth=runDepth,verification=false;const entries:MoveRecord[]=[...seedEntries];
  const finish=(message:string)=>{if(timeoutRef.current!==null){window.clearTimeout(timeoutRef.current);timeoutRef.current=null;}if(workerRef.current===worker)workerRef.current=null;worker.terminate();setRunning(false);setNotice(message);};
  const fail=(message:string)=>{if(workerRef.current===worker)finish(message);};
  timeoutRef.current=window.setTimeout(()=>fail('Analiz zaman aşımına uğradı. Daha düşük derinlikte tekrar deneyebilirsin.'),Math.max(180000,moves.length*runDepth*2200));
  const search=(fen:string,which:'before'|'after')=>{stage=which;lastCp=null;lastMateIn=null;lastScoreDepth=0;if(which==='before'){bestPv='';candidateMoves=[];candidateDepth=0;candidateInfo.clear();}else replyPv='';worker.postMessage('position fen '+fen);worker.postMessage('go depth '+searchDepth);};
  worker.onerror=()=>fail('Stockfish motoru yüklenemedi.');worker.onmessage=(event:MessageEvent<string>)=>{
   if(workerRef.current!==worker||cancelRef.current)return;const line=String(event.data??'').trim();
   if(line==='uciok'){worker.postMessage('setoption name Threads value 1');worker.postMessage('setoption name Hash value '+engineResources.hashMb);worker.postMessage('setoption name MultiPV value '+multiPv);worker.postMessage('isready');return;}
   if(line.startsWith('info string Veyra engine: ')){const status=line.slice('info string Veyra engine: '.length);engineIdentity=status.includes('Stockfish Dev')?'sf-dev-20261121-1c6f497a':status.includes('Lite')?'sf19-lite-19.0.2':'';return;}
   if(line==='readyok'){
    if(!engineIdentity){fail('Motor sürümü doğrulanamadı. Güvenilir analiz için motor kimliği alınamadı.');return;}
    if(canResume&&reportEngineRef.current!==engineIdentity){entries.splice(0,entries.length);index=0;setReport([]);setProgress(0);setActivePly(1);setNotice('Motor sürümü önceki kısmi analizden farklı. Karışık sonuç oluşturmamak için analiz baştan başlatılıyor…');}
    reportEngineRef.current=engineIdentity;
    if(!canResume&&!onEngineGuardReport){const cached=readEngineAnalysisCache<MoveRecord[]>(cacheKeyFor(engineIdentity));if(cached?.length===moves.length&&cached.every((entry,index)=>entry.ply===index+1&&entry.fen===positions[index])){reportSourceRef.current=sourcePgn;reportDepthRef.current=runDepth;reportMultiPvRef.current=multiPv;setReport(cached);setProgress(100);setActivePly(1);setRetryGame(null);finish('Tamamlanmış Stockfish incelemesi aynı motor sürümünün önbelleğinden yüklendi.');return;}}
    setNotice('Stockfish gerçek motor analizi yapıyor…');search(positions[index],'before');return;
   }
   if(line.startsWith('info ')&&line.includes(' score ')){const info=parseUciInfoLine(line);if(!info||info.rank>multiPv)return;if(info.rank===1&&info.depth>=lastScoreDepth){lastCp=info.scoreCp;lastMateIn=info.mateIn;lastScoreDepth=info.depth;}if(stage==='before'){if(info.depth>candidateDepth){candidateDepth=info.depth;candidateInfo.clear();candidateMoves=[];}if(info.depth===candidateDepth){candidateInfo.set(info.rank,{depth:info.depth,uci:info.firstMove,scoreCp:info.scoreCp,mateIn:info.mateIn,pv:info.pv});if(!candidateMoves.includes(info.firstMove))candidateMoves.push(info.firstMove);if(info.rank===1)bestPv=info.pv;}}else if(info.rank===1)replyPv=info.pv;return;}
   if(line.startsWith('bestmove ')){const best=line.split(/\s+/)[1]||'';
    if(stage==='before'){if(lastCp===null||lastScoreDepth<searchDepth){fail('Stockfish bu konum için yeterli derinlikte geçerli bir değerlendirme vermedi. Eksik analizden hamle etiketi üretilmedi.');return;}beforeCp=lastCp;beforeMateIn=lastMateIn;bestMove=best;candidateDepth=0;if(!bestPv&&best!=='(none)')bestPv=best;if(best!=='(none)'&&!candidateMoves.includes(best))candidateMoves.unshift(best);const next=new Chess(positions[index]);next.move(moveList[index]);search(next.fen(),'after');return;}
    if(!replyPv&&best!=='(none)')replyPv=best;
    if(lastCp===null||lastScoreDepth<Math.min(8,searchDepth)||beforeCp===null){fail('Stockfish hamle sonrası yeterli derinlikte geçerli değerlendirme vermedi. Güvenilir olmayan hamle etiketi gösterilmedi.');return;}
    const mover=moves[index].color;const scoreComparison=compareSideToMoveScores(beforeCp,lastCp);if(!scoreComparison){fail('Motor değerlendirmesi geçersiz; hamle etiketi üretilmedi.');return;}const actualForMover=scoreComparison.afterForMoverCp;const loss=normalizeMoveLossForBestMove(scoreComparison.lossCp,uciKey(moveList[index]),bestMove);if(loss===null){fail('Motor değerlendirmesi geçersiz; hamle etiketi üretilmedi.');return;}
    const deeperDepth=!verification?verificationDepthForLoss(loss,runDepth):null;
    if(deeperDepth!==null){verification=true;searchDepth=deeperDepth;setNotice('Önemli bir değerlendirme farkı bulundu. Daha yüksek derinlikte doğrulanıyor…');search(positions[index],'before');return;}const bestPosition=new Chess(positions[index]);let bestSan='—';
    if(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestMove)){try{const result=bestPosition.move({from:bestMove.slice(0,2) as Square,to:bestMove.slice(2,4) as Square,...(bestMove[4]?{promotion:bestMove[4]}:{})});if(result)bestSan=result.san;}catch{/* invalid engine token */}}
    const phaseMaterial=bestPosition.board().flat().filter((piece):piece is NonNullable<typeof piece>=>!!piece).reduce((sum,piece)=>sum+(({q:9,r:5,b:3,n:3} as Record<string,number>)[piece.type]??0),0);const phase= index<20&&phaseMaterial>=50?'Açılış':phaseMaterial<=26?'Oyun sonu':'Oyun ortası';const after=new Chess(positions[index]);after.move(moveList[index]);const brilliant=isBrilliantSacrifice({fen:positions[index],playedUci:uciKey(moveList[index]),bestUci:bestMove,lossCp:loss,replyUci:replyPv});
    const candidateRecords:MoveCandidate[]=[...candidateInfo.entries()].sort((a,b)=>a[0]-b[0]).map(([rank,candidate])=>{const candidateGame=new Chess(positions[index]);let san='—';try{const move=candidateGame.move({from:candidate.uci.slice(0,2) as Square,to:candidate.uci.slice(2,4) as Square,...(candidate.uci[4]?{promotion:candidate.uci[4]}:{})});if(move)san=move.san;}catch{/* ignore invalid candidate */}return {rank,uci:candidate.uci,san,scoreCp:candidate.scoreCp,mateIn:candidate.mateIn,line:pvToSan(positions[index],candidate.pv)};});if(!candidateRecords.length&&bestMove!=='(none)')candidateRecords.push({rank:1,uci:bestMove,san:bestSan,scoreCp:beforeCp??0,mateIn:null,line:pvToSan(positions[index],bestPv)});entries.push({ply:index+1,san:moves[index].san,color:mover,bestSan,bestUci:bestMove,topCandidates:candidateRecords.map(candidate=>candidate.uci).slice(0,3),candidateLines:candidateRecords,legalMoveCount:new Chess(positions[index]).moves().length,bestLine:pvToSan(positions[index],bestPv),replyLine:pvToSan(after.fen(),replyPv),loss,evalCp:actualForMover,evalWhite:mover==='w'?actualForMover:-actualForMover,evalMateIn:lastMateIn===null?null:-lastMateIn,evalWhiteMateIn:lastMateIn===null?null:(mover==='w'?-lastMateIn:lastMateIn),evalBeforeCp:beforeCp,evalBeforeMateIn:beforeMateIn,label:labelFor(loss,brilliant),phase,fen:positions[index],afterFen:after.fen(),analysisDepth:searchDepth});
    verification=false;searchDepth=runDepth;index++;setProgress(Math.round(index/moves.length*100));setReport([...entries]);if(index>=moves.length){if(!onEngineGuardReport)writeEngineAnalysisCache(cacheKeyFor(engineIdentity),entries);saveAnalyzedMistakes(sourcePgn,entries);if(onEngineGuardReport)onEngineGuardReport(entries.map(entry=>({ply:entry.ply,color:entry.color,bestUci:entry.bestUci,topCandidates:entry.topCandidates,lossCp:entry.loss,legalMoveCount:entry.legalMoveCount})));finish(onEngineGuardReport?'Stockfish Fair Play taraması tamamlandı. Sunucuya ön inceleme raporu gönderiliyor.':'İnceleme tamamlandı. Hata örüntülerin kişisel gelişim raporuna kaydedildi.');return;}search(positions[index],'before');
   }
  };try{worker.postMessage('veyra-engine auto');worker.postMessage('uci');}catch(error){fail('Stockfish başlatılamadı: '+String(error));}
 };
 useEffect(()=>{if(initialPgn){setPgn(initialPgn);if(autoStartDepth){setDepth(autoStartDepth);setStrengthPreset(autoStartDepth<=8?'quick':autoStartDepth<=12?'standard':'deep');}}},[initialPgn,autoStartDepth]);
 useEffect(()=>{if(initialPgn&&autoStartDepth&&pgn===initialPgn&&!autoStarted.current){autoStarted.current=true;start(initialPgn,autoStartDepth);}},[initialPgn,autoStartDepth,pgn]);
 const chooseStrength=(preset:'quick'|'standard'|'deep')=>{setStrengthPreset(preset);setDepth(preset==='quick'?8:preset==='standard'?12:15);};
 const cancel=()=>{setIsPlaying(false);cancelRef.current=true;workerRef.current?.terminate();workerRef.current=null;if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);setRunning(false);setNotice('Analiz durduruldu.');};
 const commitRetryMove=(from:Square,to:Square,promotion?:'q'|'r'|'b'|'n')=>{
  if(!retryGame||!selectedEntry)return;
  const next=new Chess(retryGame.fen());
  try{
   const move=next.move({from,to,...(promotion?{promotion}:{})});
   const correct=uciKey(move)===selectedEntry.bestUci;
   setRetryGame(next);setRetryFrom(null);setRetryPromotion(null);setHintLevel(0);
   setRetryMessage(correct?'Doğru! Stockfish’in en iyi hamlesini buldun. Şimdi devam varyantını incele.':`Bu hamle yasal, ancak motorun en iyi tercihi değil. ${selectedEntry.loss} cp kaybın nedenini aşağıdaki rakip cevabıyla karşılaştır.`);
  }catch{setRetryPromotion(null);setRetryMessage('Bu hamle uygulanamadı; konumu tekrar kontrol et.');}
 };
 const moveRetry=(square:Square)=>{
  if(!retryGame||!selectedEntry||retryPromotion)return;
  if(!retryFrom){const piece=retryGame.get(square);if(piece&&piece.color===retryGame.turn()){setRetryFrom(square);setRetryMessage('Hedef kareyi seç.');}return;}
  if(retryTargets.includes(square)){
   const piece=retryGame.get(retryFrom);
   if(piece?.type==='p'&&(square.endsWith('8')||square.endsWith('1'))){setRetryPromotion({from:retryFrom,to:square});setRetryFrom(null);setRetryMessage('Terfi taşını seç.');return;}
   commitRetryMove(retryFrom,square);
  }else{const piece=retryGame.get(square);setRetryFrom(piece?.color===retryGame.turn()?square:null);}
 };
 const beginRetry=()=>{if(!selectedEntry)return;setIsPlaying(false);setRetryGame(new Chess(selectedEntry.fen));setRetryFrom(null);setRetryPromotion(null);setHintLevel(0);setRetryMessage('Tahtada bir taş seç, sonra hedef kareyi seçerek hamleni dene.');};
 const resetRetry=()=>{if(selectedEntry)setRetryGame(new Chess(selectedEntry.fen));setRetryFrom(null);setRetryPromotion(null);setHintLevel(0);setRetryMessage('Tekrar denemeye hazır.');};
  const boardDrag=useBoardDrag<Square>((from,to)=>{
   if(!retryGame||!selectedEntry||retryPromotion)return;
   const piece=retryGame.get(from);
   if(!piece||piece.color!==retryGame.turn())return;
   if(piece.type==='p'&&(to.endsWith('8')||to.endsWith('1'))){setRetryPromotion({from,to});setRetryFrom(null);setRetryMessage('Terfi taşını seç.');return;}
   commitRetryMove(from,to);
  },from=>{const piece=retryGame?.get(from);return Boolean(retryGame&&selectedEntry&&!retryPromotion&&piece&&piece.color===retryGame.turn());});
  const renderBoard=(position:Chess,interactive=false)=>{
   const selectedSquares=retryFrom?retryTargets:[];
   const bestUci=!interactive&&showBestMove&&selectedEntry?.bestUci&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(selectedEntry.bestUci)?selectedEntry.bestUci:'';
   let playedUci='';
   if(!interactive&&selectedEntry){try{const replay=new Chess(selectedEntry.fen);const played=replay.move(selectedEntry.san);if(played)playedUci=uciKey(played);}catch{/* Keep the played-move arrow absent if the SAN cannot be replayed. */}}
   const coords=(uci:string)=>{if(!/^[a-h][1-8][a-h][1-8]/.test(uci))return null;const square=(token:string)=>({x:(files.indexOf(token[0])+.5)*12.5,y:(8-Number(token[1])+.5)*12.5});return {from:square(uci.slice(0,2)),to:square(uci.slice(2,4))};};
   const bestArrow=bestUci?coords(bestUci):null;
   const playedArrow=playedUci&&playedUci!==bestUci?coords(playedUci):null;
   const targets=!interactive?(tacticalInsight?.targets??[]):[];
   return <div className="game-review-board" style={{position:'relative',width:'100%',maxWidth:440,aspectRatio:'1',border:'5px solid #263a30',borderRadius:8,overflow:'hidden'}}>
    <div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',width:'100%',height:'100%'}}>
     {position.board().flatMap((rank,row)=>rank.map((piece,col)=>{
      const square=(files[col]+(8-row)) as Square,dark=(row+col)%2===1,isSelected=retryFrom===square,legal=selectedSquares.includes(square);
      const bestSquare=!!bestUci&&(square===bestUci.slice(0,2)||square===bestUci.slice(2,4));
      const targetSquare=targets.includes(square);
      return <button key={square} {...boardDrag.squareProps(square)} {...boardDrag.pieceProps(square,interactive&&!!piece&&piece.color===position.turn())} onClick={()=>{if(interactive&&boardDrag.shouldIgnoreClick())return;if(interactive)moveRetry(square);}} disabled={!interactive} aria-label={square+(piece?' '+piece.color+' '+piece.type:'')} style={{position:'relative',border:0,padding:0,aspectRatio:'1',background:isSelected?'#b7c96b':legal?'#93b86d':targetSquare?'#d7a45c':bestSquare?'#c7b968':dark?'#77956f':'#e8e8d7',boxShadow:bestSquare?'inset 0 0 0 3px #d9b95d':targetSquare?'inset 0 0 0 3px #d98255':'none',color:piece?.color==='w'?'#fff':'#18251e',textShadow:piece?.color==='w'?'0 1px 3px #222,1px 1px 2px #222':'0 1px 1px #ddd',fontSize:'clamp(22px,5vw,42px)',lineHeight:1,cursor:interactive?'pointer':'default'}}>
       {piece?GLYPHS[piece.color==='w'?piece.type.toUpperCase():piece.type]:''}
       {legal&&!piece?<span style={{position:'absolute',width:'28%',height:'28%',borderRadius:'50%',background:'#263a3066',left:'36%',top:'36%'}}/>:null}
      </button>;
     }))}
    </div>
    {!interactive&&(bestArrow||playedArrow)&&<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
     <defs><marker id="veyra-review-best-arrow" markerWidth="5" markerHeight="5" refX="3.6" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#f3c85b"/></marker><marker id="veyra-review-played-arrow" markerWidth="5" markerHeight="5" refX="3.6" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#70b8e8"/></marker></defs>
     {playedArrow&&<line x1={playedArrow.from.x} y1={playedArrow.from.y} x2={playedArrow.to.x} y2={playedArrow.to.y} stroke="#70b8e8" strokeWidth="2.2" strokeLinecap="round" markerEnd="url(#veyra-review-played-arrow)" opacity=".92"/>}
     {bestArrow&&<line x1={bestArrow.from.x} y1={bestArrow.from.y} x2={bestArrow.to.x} y2={bestArrow.to.y} stroke="#f3c85b" strokeWidth="2.8" strokeLinecap="round" markerEnd="url(#veyra-review-best-arrow)" opacity=".96"/>}
    </svg>}
   </div>;
  };
 const sideCard=(title:string,stats:ReturnType<typeof sideStats>)=><article className="training-course-card"><small>{title}</small><div style={{fontSize:30,fontWeight:800}}>{stats.acpl} cp</div><p>ACPL · {stats.count} yarım hamle</p><div style={{display:'flex',gap:12,flexWrap:'wrap'}}><span>Hafif hata: {stats.inaccuracies}</span><span>Hata: {stats.mistakes}</span><span>Blunder: {stats.blunders}</span></div></article>;
 return <main className="app-shell" style={{maxWidth:1240,margin:'0 auto',padding:'28px 20px 70px',color:'var(--text,#f3f5f0)'}}>
  <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}><button className="study-back" onClick={onBack}>← Geri</button><div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}><span className="study-version">VEYRA · GAME REVIEW 2.0 · STOCKFISH DEV → 19 LITE</span><button onClick={()=>setSettingsOpen(v=>!v)} aria-expanded={settingsOpen} style={{border:'1px solid #496354',borderRadius:10,padding:'10px 13px',background:'#1a2a21',color:'#f3f5f0',fontWeight:800,cursor:'pointer'}}>⚙ Analiz ayarları</button></div></header>
  {settingsOpen&&<section className="training-course-card" style={{marginTop:14,display:'grid',gap:14}}>
   <div><h3 style={{margin:'0 0 8px'}}>Motor gücü · Stockfish Dev → 19 Lite yedek</h3><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button onClick={()=>chooseStrength('quick')} aria-pressed={strengthPreset==='quick'}>Hızlı · 8</button><button onClick={()=>chooseStrength('standard')} aria-pressed={strengthPreset==='standard'}>Standart · 12</button><button onClick={()=>chooseStrength('deep')} aria-pressed={strengthPreset==='deep'}>Derin · 15</button></div><small>Derin analiz daha uzun sürer; hesaplama bu cihazda Stockfish WASM ile yapılır.</small></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:12}}>
    <label style={{display:'grid',gap:6}}>Değerlendirme çubuğu<select value={evalBarPosition} onChange={e=>setEvalBarPosition(e.target.value as 'left'|'right'|'hidden')}><option value="left">Tahtanın solunda</option><option value="right">Tahtanın sağında</option><option value="hidden">Gizle</option></select></label>
    <label style={{display:'grid',gap:6}}>Özel derinlik<select value={depth} onChange={e=>{setDepth(Number(e.target.value));setStrengthPreset(Number(e.target.value)<=8?'quick':Number(e.target.value)<=12?'standard':'deep');}}><option value={8}>8 · Hızlı</option><option value={10}>10 · Dengeli</option><option value={12}>12 · Standart</option><option value={15}>15 · Derin</option></select></label><label style={{display:'grid',gap:6}}>Motor varyant sayısı<select value={multiPv} disabled={running} onChange={e=>{const next=Number(e.target.value);setMultiPv(next);setReport([]);setProgress(0);setActivePly(null);setRetryGame(null);setNotice('Motor varyant sayısı değişti. Tutarlı bir rapor için yeniden analiz başlat.');}}><option value={3}>3 · Dengeli</option><option value={5}>5 · Kapsamlı</option></select><small>5 varyant daha fazla işlem gücü ve süre kullanır.</small></label>
   </div>
   <div style={{display:'flex',gap:16,flexWrap:'wrap'}}><label><input type="checkbox" checked={showBestMove} onChange={e=>setShowBestMove(e.target.checked)}/> En iyi hamleyi tahtada vurgula</label><label><input type="checkbox" checked={showMoveFeedback} onChange={e=>setShowMoveFeedback(e.target.checked)}/> Koç geri bildirimini göster</label><label><input type="checkbox" checked={showMoveLabels} onChange={e=>setShowMoveLabels(e.target.checked)}/> Hamle sınıflandırmalarını göster</label><label><input type="checkbox" checked={showEvalGraph} onChange={e=>setShowEvalGraph(e.target.checked)}/> Değerlendirme grafiğini göster</label></div>
   <div style={{display:'flex',justifyContent:'flex-end'}}><button onClick={()=>setSettingsOpen(false)}>Tamam</button></div>
  </section>}
  <section className="study-hero" style={{marginTop:24}}><div><p className="eyebrow">GERÇEK MOTOR İNCELEMESİ</p><h1>Veyra <em>Game Review 2.0.</em></h1><p>Hamlelerini keşfet, tahtada yeniden dene ve oyun kaliteni iki taraf için ayrı incele.</p></div><div className="training-mark">♞</div></section>
  <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(280px,1fr))',gap:16,marginTop:22}}>
   <article className="training-course-card"><h3>Oyunu seç</h3><select value={selectedId} onChange={e=>loadArchive(e.target.value)} style={{width:'100%',padding:12,marginBottom:12}}><option value="">Arşivden oyun seç…</option>{archive.filter(item=>item.pgn).map(item=><option key={item.id} value={item.id}>{item.date} · {item.result} · {item.moves} yarım hamle</option>)}</select><label htmlFor="review-pgn">PGN içeriği</label><textarea id="review-pgn" value={pgn} onChange={e=>{setIsPlaying(false);setPgn(e.target.value);setSelectedId('');setReport([]);reportEngineRef.current='';}} rows={7} placeholder={'[Event "Veyra game"]\n\n1. e4 e5 2. Nf3 Nc6…'} style={{width:'100%',marginTop:8,padding:12,resize:'vertical'}}/><div style={{display:'flex',alignItems:'center',gap:12,marginTop:12,flexWrap:'wrap'}}><label>Derinlik <select value={depth} onChange={e=>{setDepth(Number(e.target.value));setStrengthPreset(Number(e.target.value)<=8?'quick':Number(e.target.value)<=12?'standard':'deep');}} disabled={running}><option value={8}>8 · Hızlı</option><option value={10}>10 · Dengeli</option><option value={12}>12 · Standart</option><option value={15}>15 · Derin</option></select></label><button onClick={()=>start(pgn,undefined,canResume)} disabled={running||!pgn.trim()}>{canResume?'↻ Kaldığın yerden sürdür':'♟ İncelemeyi başlat'}</button>{running&&<button onClick={cancel}>Durdur</button>}</div></article>
   <article className="training-course-card"><h3>İnceleme özeti</h3>{running?<><b>{progress}%</b><div style={{height:9,background:'var(--surface-2,#263a30)',borderRadius:9,overflow:'hidden',margin:'12px 0'}}><div style={{height:'100%',width:progress+'%',background:'#70c9a0',transition:'width .2s'}}/></div><p>Hamleler sırayla Stockfish'e soruluyor. Derinlik ve cihaz hızı süreyi etkiler.</p></>:verifiedReport.length?<><div style={{fontSize:38,fontWeight:800}}>{overallAcpl} cp</div><p>Genel ortalama centipawn kaybı (ACPL) · {verifiedReport.length} yarım hamle incelendi</p><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{Object.entries(counts).map(([label,count])=><span key={label} style={{padding:'5px 9px',borderRadius:20,background:'var(--surface-2,#263a30)'}}>{label}: {count}</span>)}</div></>:<p>PGN seçtikten sonra Stockfish analizi burada özetlenecek.</p>}</article>
  </section>
  <p role="status" style={{margin:'16px 0',color:'var(--muted,#a8b8ae)'}}>{notice}</p>
  {verifiedReport.length>0&&<section style={{marginTop:24,display:'grid',gap:20}}>
   {showEvalGraph&&<><div className="training-section-head"><div><p className="eyebrow">DEĞERLENDİRME GRAFİĞİ</p><h2>Oyunun gidişatı</h2></div><span>Centipawn · Beyaz açısından</span></div>
   <article className="training-course-card"><svg viewBox="0 0 600 130" role="button" tabIndex={0} aria-label="Hamle başına değerlendirme grafiği. Tıklayarak ilgili hamleye git; ok tuşlarıyla gezin." onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();const ratio=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));const entry=verifiedReport[Math.round(ratio*(verifiedReport.length-1))];if(entry){setIsPlaying(false);setActivePly(entry.ply);setRetryGame(null);setRetryFrom(null);setRetryMessage('');}}} onKeyDown={event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();const current=verifiedReport.findIndex(item=>item.ply===(activePly??verifiedReport[0]?.ply));const next=Math.max(0,Math.min(verifiedReport.length-1,current+(event.key==='ArrowRight'?1:-1)));if(verifiedReport[next]){setIsPlaying(false);setActivePly(verifiedReport[next].ply);}}}} style={{width:'100%',height:'auto',cursor:'pointer'}}><line x1="24" y1="65" x2="576" y2="65" stroke="#718579" strokeDasharray="4 5"/><line x1="24" y1="13" x2="576" y2="13" stroke="#718579" strokeOpacity=".22"/><line x1="24" y1="117" x2="576" y2="117" stroke="#718579" strokeOpacity=".22"/><line x1="24" y1="20" x2="24" y2="116" stroke="#718579"/><path d={chartPath} fill="none" stroke="#70c9a0" strokeWidth="3" strokeLinejoin="round"/>{chartPoints.map((point,index)=><circle key={index} cx={point.x} cy={point.y} r={activePly===verifiedReport[index].ply?6:verifiedReport[index].loss>110?4:2.4} fill={labelColor(verifiedReport[index].label)} stroke={activePly===verifiedReport[index].ply?'#fff':'none'} strokeWidth="1.5"/> )}</svg><div style={{display:'flex',justifyContent:'space-between',fontSize:12,color:'var(--muted,#a8b8ae)'}}><span>Başlangıç</span><span>Oyun sonu</span></div></article>
   </>}
   {keyMoments.length>0&&<><div className="training-section-head"><div><p className="eyebrow">KRİTİK ANLAR · EN BÜYÜK MOTOR KAYIPLARI</p><h2>Öncelikle bu hamleleri incele</h2></div><span>{keyMoments.length} önemli konum</span></div><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10}}>{keyMoments.map(entry=><button key={entry.ply} onClick={()=>{setIsPlaying(false);setActivePly(entry.ply);setRetryGame(null);setRetryFrom(null);setRetryMessage('');}} style={{textAlign:'left',padding:14,borderRadius:12,border:activePly===entry.ply?'2px solid #70c9a0':'1px solid var(--border,#3b5145)',background:activePly===entry.ply?'var(--surface-2,#263a30)':'transparent',color:'inherit'}}><small>{entry.color==='w'?'Beyaz':'Siyah'} · {Math.ceil(entry.ply/2)}. hamle</small><b style={{display:'block',margin:'5px 0'}}>{entry.san} · {entry.label}</b><strong>{entry.loss} cp kayıp</strong><small style={{display:'block',marginTop:5}}>Motor adayı: {entry.bestSan} · Derinlik {entry.analysisDepth??depth}</small></button>)}</div><p className="training-note">Kritik anlar, en az 80 cp kayıp gösteren motor karşılaştırmalarından seçilir; bu liste oyun sonucunu tek başına belirleyen hamlelerin kesin hükmü değildir.</p></>}
   <div className="training-section-head"><div><p className="eyebrow">TARAF BAZLI PERFORMANS</p><h2>Beyaz ve Siyah raporu</h2></div></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:14}}>{sideCard('♔ Beyaz',white)}{sideCard('♚ Siyah',black)}</div>
   <div className="training-section-head"><div><p className="eyebrow">OYUN AŞAMASI ANALİZİ</p><h2>Açılış · Oyun ortası · Oyun sonu</h2></div><span>ACPL · centipawn</span></div><div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:12}}>{phaseStats.map(item=><article className="training-course-card" key={item.phase}><small>{item.phase}</small><b style={{display:'block',fontSize:24}}>{item.count?item.acpl+' cp':'—'}</b><p>{item.count} yarım hamle</p></article>)}</div><div className="training-section-head"><div><p className="eyebrow">AÇILIŞ KİTABI KARŞILAŞTIRMASI</p><h2>{opening?opening.name:'Tanımlı açılış eşleşmesi bulunamadı'}</h2></div>{opening&&<span>{opening.eco}</span>}</div>
   <article className="training-course-card">{opening?<><p>{opening.idea}</p><p><b>Beyaz planı:</b> {opening.plan}</p><p><b>Siyah planı:</b> {opening.blackPlan}</p><p><b>Yaygın hata:</b> {opening.mistake}</p><p>Partinin ilk {opening.moves.length} yarım hamlesi açılış verisiyle eşleşti.</p></>:<p>Bu oyunun başlangıç hamleleri yerel Veyra açılış kataloğundaki varyantlarla eşleşmedi. PGN'nin başlangıç konumu standart dışıysa açılış tespiti sınırlı olabilir.</p>}</article>
   <article className="training-course-card"><h3>Kişisel repertuvar özeti</h3><p>Arşivde {repertoireSummary.analyzed} geçerli PGN incelendi; {repertoireSummary.matchedGames} oyun açılış kataloğuyla eşleşti, {repertoireSummary.unmatched} oyun eşleşmedi.</p>{repertoireSummary.mostPlayed?<><p><b>En sık oynadığın açılış:</b> {repertoireSummary.mostPlayed.name} ({repertoireSummary.mostPlayed.eco}) · {repertoireSummary.mostPlayed.games} oyun.</p><div style={{display:'grid',gap:8}}>{repertoireSummary.repertoire.slice(0,5).map(item=><div key={item.id} style={{display:'flex',justifyContent:'space-between',gap:10,flexWrap:'wrap'}}><span>{item.name}</span><small>{item.games} oyun · {item.completeLines} tam eşleşme · {item.deviations} erken ayrılma</small></div>)}</div><small>Erken ayrılma, arşivdeki hamle dizisinin katalog çizgisinden ilk kez ayrıldığı noktadır; tek başına açılış hatası veya kötü hamle anlamına gelmez.</small></>:<p>Repertuvar istatistiği için açılış kataloğuyla eşleşen kayıtlı oyun gerekli.</p>}</article>
   <div className="training-section-head"><div><p className="eyebrow">HAMLE HAMLE RAPOR</p><h2>Kritik anlar ve karar kalitesi</h2></div><span>{verifiedReport.length} hamle</span></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))',gap:10}}>{['En iyi','Çok iyi','İyi','Hafif hata','Hata','Büyük hata','Blunder'].map(label=><article key={label} style={{padding:12,borderRadius:12,background:'var(--surface-2,#263a30)'}}><small>{label}</small><b style={{display:'block',fontSize:24}}>{counts[label]||0}</b></article>)}</div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(250px,1fr))',gap:18,alignItems:'start'}}>
    <div style={{display:'grid',gap:8,maxHeight:620,overflowY:'auto'}}>{verifiedReport.map(item=><button key={item.ply} onClick={()=>{setIsPlaying(false);setActivePly(item.ply);setRetryGame(null);setRetryFrom(null);setRetryMessage('');}} style={{display:'flex',justifyContent:'space-between',gap:12,padding:12,borderRadius:10,border:activePly===item.ply?'2px solid #70c9a0':'1px solid var(--border,#3b5145)',background:activePly===item.ply?'var(--surface-2,#263a30)':'transparent',color:'inherit',textAlign:'left'}}><span>{Math.ceil(item.ply/2)}{item.color==='w'?'.':'…'} {item.san}</span>{showMoveLabels&&<b style={{color:labelColor(item.label)}}>{item.label}</b>}</button>)}</div>
    <div style={{display:'grid',gap:14}}>{board&&<article className="training-course-card"><h3>İnteraktif analiz tahtası</h3><div style={{display:'flex',gap:9,alignItems:'stretch',justifyContent:'center'}}>{evalBarPosition==='left'&&<div aria-label={'Değerlendirme '+scoreText(selectedEntry?.evalWhite??0,selectedEntry?.evalWhiteMateIn)} style={{width:22,minHeight:220,borderRadius:6,overflow:'hidden',background:'#263a30',position:'relative',border:'1px solid #52675b',flexShrink:0}}><div style={{position:'absolute',bottom:0,left:0,right:0,height:(50+50*Math.tanh((selectedEntry?.evalWhite??0)/350))+'%',background:'#f3f5f0'}}/><span style={{position:'absolute',top:5,left:0,right:0,textAlign:'center',fontSize:9,color:'#dce7df',writingMode:'vertical-rl',transform:'rotate(180deg)'}}>{scoreText(selectedEntry?.evalWhite??0)}</span></div>}<div style={{flex:1,minWidth:0,display:'flex',justifyContent:'center'}}>{renderBoard(board)}</div>{evalBarPosition==='right'&&<div aria-label={'Değerlendirme '+scoreText(selectedEntry?.evalWhite??0)} style={{width:22,minHeight:220,borderRadius:6,overflow:'hidden',background:'#263a30',position:'relative',border:'1px solid #52675b',flexShrink:0}}><div style={{position:'absolute',bottom:0,left:0,right:0,height:(50+50*Math.tanh((selectedEntry?.evalWhite??0)/350))+'%',background:'#f3f5f0'}}/><span style={{position:'absolute',top:5,left:0,right:0,textAlign:'center',fontSize:9,color:'#dce7df',writingMode:'vertical-rl',transform:'rotate(180deg)'}}>{scoreText(selectedEntry?.evalWhite??0)}</span></div>}</div><div style={{display:'flex',justifyContent:'space-between',gap:8,marginTop:10,flexWrap:'wrap'}}><button onClick={()=>{setIsPlaying(false);setActivePly(Math.max(1,(activePly??1)-1));}} disabled={(activePly??1)<=1}>← Önceki hamle</button><div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><button onClick={()=>{if(isPlaying){setIsPlaying(false);return;}if((activePly??1)>=verifiedReport.length||activePly===null)setActivePly(1);setIsPlaying(true);}} aria-pressed={isPlaying}>{isPlaying?'Ⅱ Duraklat':'▶ Otomatik oynat'}</button><label style={{fontSize:12}}>Hız <select value={playbackDelay} onChange={event=>setPlaybackDelay(Number(event.target.value))}><option value={2000}>Yavaş</option><option value={1200}>Normal</option><option value={600}>Hızlı</option></select></label><button onClick={()=>{setIsPlaying(false);setActivePly(1);}}>Başa dön</button></div><button onClick={()=>{setIsPlaying(false);setActivePly(Math.min(verifiedReport.length,(activePly??1)+1));}} disabled={(activePly??1)>=verifiedReport.length}>Sonraki hamle →</button></div><small>{selectedEntry?.ply}. yarım hamle · {selectedEntry?.phase}</small></article>}
     <article className="training-course-card">{selectedEntry?<><small>{selectedEntry.color==='w'?'Beyaz':'Siyah'} · {selectedEntry.phase}</small><h3>{selectedEntry.san} <span style={{color:labelColor(selectedEntry.label)}}>{selectedEntry.label}</span></h3>{showMoveFeedback&&<section style={{display:'grid',gap:10,margin:'14px 0'}}><h4 style={{margin:0}}>♟ Veyra Koç · Bu hamleden ne öğrenmelisin?</h4><div style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)',border:'1px solid #b7a05b'}}><b>Tahtadaki taktik fikri · {tacticalInsight?.motif??'Belirlenemedi'}</b><p style={{marginBottom:0}}>{tacticalInsight?.description??'Taktiksel fikir doğrulanamadı.'}</p><small>Mavi ok: partide oynanan hamle · Altın ok: Stockfish’in en iyi adayı · Vurgulu kareler: taktik hedefleri</small></div><div style={{padding:12,borderRadius:10,background:"var(--surface-2,#263a30)"}}><b>Rakibin tehdidi</b><p>{coachInsight?.threat}</p></div><div style={{padding:12,borderRadius:10,background:"var(--surface-2,#263a30)"}}><b>Kaçırılan taktik / fırsat</b><p>{coachInsight?.missed}</p></div><div style={{padding:12,borderRadius:10,background:"var(--surface-2,#263a30)"}}><b>Daha iyi hamlenin fikri</b><p>{coachInsight?.idea}</p></div><div style={{padding:12,borderRadius:10,background:"var(--surface-2,#263a30)"}}><b>Konumsal güvenlik taraması</b><p>{coachInsight?.position}</p></div><div style={{padding:12,borderRadius:10,background:"var(--surface-2,#263a30)"}}><b>Motorun devam çizgisi</b><p>{coachInsight?.continuation}</p></div><small>Koç açıklamaları motorun devam çizgisi ve basit saldırı/koruma taramasını kullanır. Bu tarama tek başına taş kaybını kanıtlamaz; ayrı bir doğal dil motoru yorumu değildir.</small></section>}<p className="move-feedback-engine-summary">{moveFeedbackSummary(selectedEntry.loss,selectedEntry.bestSan,selectedEntry.san,{brilliant:selectedEntry.label==='Brilliant'})}</p><p>Stockfish'in en iyi hamlesi: <b>{selectedEntry.bestSan}</b></p><p>Hamle öncesi en iyi oyun değerlendirmesi (oynayan taraf): <b>{scoreText(selectedEntry.evalBeforeCp??0,selectedEntry.evalBeforeMateIn)}</b></p><p>Oynanan hamle sonrası değerlendirme (aynı tarafın bakış açısından): <b>{scoreText(selectedEntry.evalCp,selectedEntry.evalMateIn)}</b></p><p>İki konum arasındaki motor farkı: <b>{selectedEntry.loss} cp</b></p><p>Hamle kaybı: <b>{selectedEntry.loss} cp</b></p>{selectedEntry.analysisDepth&&<p>Değerlendirme derinliği: <b>{selectedEntry.analysisDepth}</b>{selectedEntry.analysisDepth>(reportDepthRef.current)?' · derin doğrulama':''}</p>}<section style={{display:'grid',gap:10,marginTop:14}}><h4 style={{margin:0}}>Motor varyantları · MultiPV {multiPv}</h4>{selectedEntry.candidateLines.length?selectedEntry.candidateLines.map(candidate=><div key={candidate.rank} style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)',border:candidate.rank===1?'1px solid #70c9a0':'1px solid var(--border,#3b5145)'}}><div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><b>{candidate.rank===1?'1 · En iyi aday':candidate.rank+' · Alternatif'} · {candidate.san}</b><b>{scoreText(candidate.scoreCp,candidate.mateIn)}</b></div><p style={{marginBottom:0}}>{candidate.line.join(' ')||candidate.san}</p><small>En iyi adaya farkı: {candidate.rank===1?'0':(candidate.mateIn!==null&&candidate.mateIn!==undefined||selectedEntry.candidateLines[0]?.mateIn!==null&&selectedEntry.candidateLines[0]?.mateIn!==undefined?'Mat varyantı':((candidate.scoreCp-(selectedEntry.candidateLines[0]?.scoreCp??candidate.scoreCp))>0?'+':'')+(candidate.scoreCp-(selectedEntry.candidateLines[0]?.scoreCp??candidate.scoreCp))+' cp')}</small></div>):<div style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)'}}>Bu konum için alternatif aday varyantı alınamadı.</div>}<div style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)'}}><b>Partideki hamleye karşı en güçlü cevap</b><p style={{marginBottom:0}}>{selectedEntry.replyLine.join(' ')||'Motor varyantı alınamadı; derinliği artırıp yeniden analiz et.'}</p></div><small>{multiPv} aday aynı konumda aynı arama derinliğinde karşılaştırılır. Her adayın devam çizgisi ve en iyi adaya göre centipawn farkı gösterilir. Puanlar hamleyi yapacak tarafın perspektifindedir; daha yüksek MultiPV arama süresini ve cihaz yükünü artırır.</small></section><button onClick={beginRetry}>🎯 Doğru hamleyi kendin bul</button>{retryGame&&<div style={{marginTop:14}}><h4>Hata öncesi konum · Hamleni seç</h4>{renderBoard(retryGame,true)}<p>{retryMessage}</p>{retryPromotion&&<div role="group" aria-label="Terfi taşı seçimi" style={{display:'flex',gap:8,flexWrap:'wrap',margin:'10px 0'}}><b style={{width:'100%'}}>Hangi taşa terfi edeceksin?</b>{([{key:'q',label:'Vezir ♕'},{key:'r',label:'Kale ♖'},{key:'b',label:'Fil ♗'},{key:'n',label:'At ♘'}] as const).map(choice=><button key={choice.key} onClick={()=>commitRetryMove(retryPromotion.from,retryPromotion.to,choice.key)}>{choice.label}</button>)}<button onClick={()=>setRetryPromotion(null)}>Vazgeç</button></div>}<div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button onClick={()=>setHintLevel(level=>Math.min(2,level+1))} disabled={hintLevel>=2}>İpucu {hintLevel}/2</button><button onClick={resetRetry}>Tekrar başlat</button></div>{hintLevel>0&&<p>{hintLevel===1?'İpucu 1: Rakibin şah güvenliğini, açık hatları ve savunmasız taşları kontrol et. En iyi hamlenin başlangıç karesini düşün.':`İpucu 2: En iyi hamle ${selectedEntry.bestUci.slice(0,2)} karesindeki taştan başlıyor. Hedef kareyi hesaplamaya çalış.`}</p>}{retryGame.history().length>0&&<div style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)'}}><b>{retryMessage.startsWith('Doğru!')?'Doğru hamleden sonraki devam':'Oynadığın hamleden sonra motorun cevabı'}</b><p style={{marginBottom:0}}>{retryMessage.startsWith('Doğru!')?selectedEntry.bestLine.slice(1).join(' ')||'Devam varyantı mevcut değil.':selectedEntry.replyLine.join(' ')||'Rakip cevabı varyantı mevcut değil.'}</p></div>}</div>}</>:<p>Bir hamle seçerek detaylarını gör.</p>}</article>
    </div>
   </div>
   <p className="training-note">Motor: Stockfish Dev → Stockfish 19 Lite yedek. ACPL, motorun en iyi hamlesine göre ortalama centipawn kaybıdır; oyun aşaması materyal değerine göre yaklaşık sınıflandırılır. Tahta seçili hamlenin öncesini gösterir; altın ok en iyi adayı, mavi ok oynanan hamleyi belirtir. Grafik hamle sonrası değerlendirmeyi oynayan tarafın bakış açısından gösterir. Açılış karşılaştırması mevcut yerel Veyra kataloğuyla yapılır; çevrim içi master-game veri tabanı değildir. Kalite yüzdesi yaklaşık göstergedir, resmî Elo değildir.</p>
  </section>}
 </main>;
}
