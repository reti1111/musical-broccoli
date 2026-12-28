import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { loadSettings, saveSettings, type AppSettings } from './settingsStore';
import { readEngineAnalysisCache, writeEngineAnalysisCache } from './engineAnalysisCache';

type Candidate={rank:number;depth:number;score:number;mate?:number;pv:string[];uci:string[]};
type Variation={id:string;name:string;fen:string;san:string[];createdAt:string;parentId?:string;branchPly?:number};
type Props={onBack:()=>void};
type ExplorerMove={uci:string;san:string;white:number;draws:number;black:number;averageRating?:number};
type ExplorerResult={opening?:{eco:string;name:string};white:number;draws:number;black:number;moves:ExplorerMove[]};
type TablebaseResult={category:string;dtz?:number;dtm?:number;moves:Array<{uci:string;san:string;category:string;dtz?:number;dtm?:number}>};
type CloudEvalPv={moves:string;cp?:number;mate?:number};
type CloudEvalResult={fen:string;knodes:number;depth:number;pvs:CloudEvalPv[]};
const FILES='abcdefgh';
const GLYPHS:Record<string,string>={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
const PIECES=['K','Q','R','B','N','P','k','q','r','b','n','p'];
const INITIAL_FEN='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const VARIATION_KEY='checkmate-arena-analysis-variations-v1';
function readBoard(fen:string){
 const board=Array(64).fill('.');
 const ranks=fen.trim().split(/\s+/)[0].split('/');
 ranks.forEach((rank,row)=>{let file=0;for(const token of rank){if(/[1-8]/.test(token))file+=Number(token);else board[row*8+file++]=token;}});
 return board;
}
function boardFen(board:string[]){
 const ranks=[] as string[];
 for(let row=0;row<8;row++){let out='',empty=0;for(let file=0;file<8;file++){const piece=board[row*8+file];if(piece==='.'){empty++;}else{if(empty){out+=empty;empty=0;}out+=piece;}}if(empty)out+=empty;ranks.push(out);}
 return ranks.join('/');
}
function parseSquare(index:number){return (FILES[index%8]+String(8-Math.floor(index/8))) as Square;}
function scoreText(candidate:Candidate){if(candidate.mate!==undefined)return 'Mat '+(candidate.mate>0?'+':'−')+Math.abs(candidate.mate);return (candidate.score>=0?'+':'')+(candidate.score/100).toFixed(2);}
function cloudScoreText(pv:CloudEvalPv){if(pv.mate!==undefined)return 'Mat '+(pv.mate>0?'+':'−')+Math.abs(pv.mate);if(pv.cp!==undefined)return (pv.cp>=0?'+':'')+(pv.cp/100).toFixed(2);return '—';}
function makeWorker(){return new Worker(new URL('./stockfish-engine.worker.ts',import.meta.url),{type:'module'});}

export default function AnalysisStudio({onBack}:Props){
 const [game,setGame]=useState(()=>new Chess());
 const [past,setPast]=useState<string[]>([]);
 const [selected,setSelected]=useState<Square|null>(null);
 const [flipped,setFlipped]=useState(false);
 const [annotations,setAnnotations]=useState<Array<{kind:'arrow'|'circle';from:Square;to?:Square;color:string}>>([]);
 const [annotationStart,setAnnotationStart]=useState<Square|null>(null);
 const [showThreats,setShowThreats]=useState(false);
 const [showAllCandidateArrows,setShowAllCandidateArrows]=useState(false);
 const [showShortcutHelp,setShowShortcutHelp]=useState(false);
 const [explorerResult,setExplorerResult]=useState<ExplorerResult|null>(null);
 const [tablebaseResult,setTablebaseResult]=useState<TablebaseResult|null>(null);
 const [explorerSource,setExplorerSource]=useState<'masters'|'lichess'>('masters');
 const [cloudEvalResult,setCloudEvalResult]=useState<CloudEvalResult|null>(null);
 const [cloudEvalLoading,setCloudEvalLoading]=useState(false);
 const [cloudEvalError,setCloudEvalError]=useState('');
 const [positionDataLoading,setPositionDataLoading]=useState(false);
 const [positionDataError,setPositionDataError]=useState('');
 const [selectedCandidateRank,setSelectedCandidateRank]=useState(1);
 const [showBestMoveArrow,setShowBestMoveArrow]=useState(true);
 const [gameGraph,setGameGraph]=useState<Array<{ply:number;score:number|null}>>([]);
 const [graphLoading,setGraphLoading]=useState(false);
 const [graphProgress,setGraphProgress]=useState({done:0,total:0});
 const [graphStatus,setGraphStatus]=useState('Parti değerlendirme grafiği henüz hesaplanmadı.');
 const [historyPreviewPly,setHistoryPreviewPly]=useState<number|null>(null);
 const [targets,setTargets]=useState<Square[]>([]);
 const [promotion,setPromotion]=useState<{from:Square;to:Square;color:'w'|'b'}|null>(null);
 const [fenInput,setFenInput]=useState(INITIAL_FEN);
 const [pgnInput,setPgnInput]=useState('');
 const [notice,setNotice]=useState('Analiz etmek istediğin pozisyonu kur veya FEN kodu yükle.');
 const [editMode,setEditMode]=useState(false);
 const [editorPieces,setEditorPieces]=useState<string[]>(()=>readBoard(INITIAL_FEN));
 const [editorTurn,setEditorTurn]=useState<'w'|'b'>('w');
 const [editorCastling,setEditorCastling]=useState<string[]>(['K','Q','k','q']);
 const [editorEp,setEditorEp]=useState('-');
 const [editorTool,setEditorTool]=useState('Q');
 const [depth,setDepth]=useState(()=>loadSettings().analysisDepth);
 const [seconds,setSeconds]=useState(()=>loadSettings().analysisSeconds);
 const [multiPv,setMultiPv]=useState(()=>loadSettings().multiPv);
 const [engineMode,setEngineMode]=useState<'auto'|'lite'>(()=>{try{return localStorage.getItem('veyra-analysis-engine-mode-v1')==='lite'?'lite':'auto';}catch{return 'auto';}});
 const [engineStatus,setEngineStatus]=useState('Motor henüz başlatılmadı.');
 const [analyzing,setAnalyzing]=useState(false);
 const [autoAnalysis,setAutoAnalysis]=useState(false);
 const autoAnalysisKeyRef=useRef('');
 const [candidates,setCandidates]=useState<Candidate[]>([]);
 const [uiSettings,setUiSettings]=useState(()=>loadSettings());
 const [analysisStatus,setAnalysisStatus]=useState('Henüz analiz yapılmadı.');
 const updateAnalysisPreferences=(patch:Partial<AppSettings>)=>{
  const next={...loadSettings(),...patch};
  saveSettings(next);setUiSettings(next);
  if(patch.analysisDepth!==undefined)setDepth(next.analysisDepth);
  if(patch.analysisSeconds!==undefined)setSeconds(next.analysisSeconds);
  if(patch.multiPv!==undefined)setMultiPv(next.multiPv);
 };
 const changeEngineMode=(mode:'auto'|'lite')=>{
  setEngineMode(mode);
  try{localStorage.setItem('veyra-analysis-engine-mode-v1',mode);}catch{/* Preferences remain active for this session. */}
  stopAnalysis();setCandidates([]);setEngineStatus(mode==='lite'?'Stockfish 19 Lite seçildi.':'Otomatik motor seçildi: Dev, uygun değilse Lite.');
  setAnalysisStatus('Motor tercihi değişti. Yeni analiz başlat.');autoAnalysisKeyRef.current='';
 };
 const [variations,setVariations]=useState<Variation[]>(()=>{try{return JSON.parse(localStorage.getItem(VARIATION_KEY)||'[]');}catch{return [];}});
 const [activeVariation,setActiveVariation]=useState<Variation|null>(null);
 const [previewPly,setPreviewPly]=useState(0);
 const [branchOrigin,setBranchOrigin]=useState<{parentId:string;ply:number;parentName:string}|null>(null);
 const [variationName,setVariationName]=useState('');
 const [note,setNote]=useState('');
 const [savedNotes,setSavedNotes]=useState<Record<string,string>>(()=>{try{return JSON.parse(localStorage.getItem('checkmate-arena-analysis-notes-v1')||'{}');}catch{return {};}});
 const workerRef=useRef<Worker|null>(null);
 const timeoutRef=useRef<number|null>(null);
 const crossOriginIsolationReady=typeof crossOriginIsolated!=='undefined'&&crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined';
 const fen=game.fen();
 const sideToMove=game.turn();
 const moves=game.history();
 const board=useMemo(()=>{if(activeVariation){const preview=new Chess(activeVariation.fen);for(const san of activeVariation.san.slice(0,previewPly)){try{preview.move(san);}catch{break;}}return preview;}if(historyPreviewPly!==null){const positionFen=historyPreviewPly===moves.length?game.fen():historyPreviewPly===0?(past[0]??game.fen()):(past[historyPreviewPly]??game.fen());return new Chess(positionFen);}return game;},[activeVariation,previewPly,historyPreviewPly,moves.length,past,game]);
 const legalTargets=useMemo(()=>selected&&!activeVariation?game.moves({square:selected,verbose:true}).map(move=>move.to as Square):[],[game,selected,activeVariation]);
 const stopAnalysis=()=>{
  if(timeoutRef.current!==null){window.clearTimeout(timeoutRef.current);timeoutRef.current=null;}
  workerRef.current?.terminate();workerRef.current=null;setAnalyzing(false);setGraphLoading(false);
 };
 const showHistoryPosition=(ply:number|null)=>{stopAnalysis();setAutoAnalysis(false);autoAnalysisKeyRef.current='';setHistoryPreviewPly(ply);setSelected(null);setTargets([]);setNotice(ply===null?'Canlı konuma dönüldü.':ply===0?'Başlangıç konumu gösteriliyor.':ply+'. yarım hamle sonrası gösteriliyor.');};
 useEffect(()=>()=>{if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);workerRef.current?.terminate();workerRef.current=null;},[]);
 useEffect(()=>{const refresh=()=>setUiSettings(loadSettings());window.addEventListener('checkmate-settings-change',refresh);return()=>window.removeEventListener('checkmate-settings-change',refresh);},[]);
 useEffect(()=>{try{localStorage.setItem(VARIATION_KEY,JSON.stringify(variations));}catch{/* Storage quota or privacy mode. */}},[variations]);
 useEffect(()=>{try{localStorage.setItem('checkmate-arena-analysis-notes-v1',JSON.stringify(savedNotes));}catch{/* Storage can be unavailable. */}},[savedNotes]);
 useEffect(()=>{setNote(savedNotes[fen]??'');},[fen,savedNotes]);
 useEffect(()=>{
  if(!autoAnalysis){autoAnalysisKeyRef.current='';return;}
  if(editMode||activeVariation||promotion)return;
  const requestKey=[fen,depth,seconds,multiPv,engineMode].join('|');
  if(autoAnalysisKeyRef.current===requestKey)return;
  const timer=window.setTimeout(()=>{autoAnalysisKeyRef.current=requestKey;startAnalysis();},220);
  return()=>window.clearTimeout(timer);
 },[autoAnalysis,fen,depth,seconds,multiPv,engineMode,editMode,activeVariation,promotion]);
 const updateGame=(next:Chess)=>{
  stopAnalysis();setGameGraph([]);setGraphStatus('Konum değişti. Parti grafiğini yeniden hesapla.');setHistoryPreviewPly(null);setPast(history=>[...history,game.fen()]);setGame(next);setFenInput(next.fen());setCandidates([]);setActiveVariation(null);setPreviewPly(0);setSelected(null);setTargets([]);setPromotion(null);setAnalysisStatus('Konum değişti. Yeni analiz başlatabilirsin.');
 };
 const handleDrop=(from:Square,to:Square)=>{
  if(editMode||activeVariation||historyPreviewPly!==null||promotion)return;
  const piece=game.get(from);
  if(!piece||piece.color!==game.turn())return;
  const legal=game.moves({square:from,verbose:true}).some(move=>move.to===to);
  if(!legal){setNotice('Sürüklenen hamle yasal değil.');return;}
  if(piece.type==='p'&&(to.endsWith('8')||to.endsWith('1'))){setSelected(from);setPromotion({from,to,color:piece.color});return;}
  const next=new Chess(game.fen());
  try{next.move({from,to});updateGame(next);}catch{setNotice('Sürüklenen hamle uygulanamadı.');}
 };
 const handleSquare=(square:Square)=>{
  if(editMode){
   const boardCopy=[...editorPieces],index=(8-Number(square[1]))*8+FILES.indexOf(square[0]);
   boardCopy[index]=editorTool==='erase'?'.':editorTool;setEditorPieces(boardCopy);return;
  }
  if(activeVariation||historyPreviewPly!==null)return;
  if(promotion)return;
  if(selected&&legalTargets.includes(square)){
   const piece=game.get(selected);
   if(piece?.type==='p'&&(square.endsWith('8')||square.endsWith('1'))){setPromotion({from:selected,to:square,color:piece.color});return;}
   const next=new Chess(game.fen());
   try{next.move({from:selected,to:square});updateGame(next);}catch{setNotice('Bu hamle yasal değil.');}
   return;
  }
  const piece=game.get(square);
  if(piece&&piece.color===game.turn()){setSelected(square);setTargets(game.moves({square,verbose:true}).map(move=>move.to as Square));}
  else{setSelected(null);setTargets([]);}
 };
 const choosePromotion=(promotionPiece:'q'|'r'|'b'|'n')=>{
  if(!promotion)return;const next=new Chess(game.fen());
  try{next.move({...promotion,promotion:promotionPiece});updateGame(next);}catch{setNotice('Terfi hamlesi uygulanamadı.');}
  setPromotion(null);
 };
 const undo=()=>{if(!past.length||activeVariation)return;setHistoryPreviewPly(null);stopAnalysis();setGameGraph([]);setGraphStatus('Hamle geri alındı. Grafiği yeniden hesapla.');const fen=past[past.length-1];try{setGame(new Chess(fen));setFenInput(fen);setPast(list=>list.slice(0,-1));setCandidates([]);setSelected(null);setTargets([]);setNotice('Önceki konuma dönüldü.');}catch{setNotice('Önceki konum geri yüklenemedi.');}};
 const reset=()=>{setHistoryPreviewPly(null);stopAnalysis();setGameGraph([]);setGraphStatus('Yeni konum yüklendi. Grafiği yeniden hesapla.');setGame(new Chess());setFenInput(INITIAL_FEN);setPast([]);setCandidates([]);setSelected(null);setTargets([]);setActiveVariation(null);setBranchOrigin(null);setEditMode(false);setNotice('Standart başlangıç konumu yüklendi.');};
 const loadFen=()=>{
  try{const next=new Chess(fenInput.trim());setHistoryPreviewPly(null);stopAnalysis();setGameGraph([]);setGraphStatus('FEN konumu yüklendi. Grafiği yeniden hesapla.');setGame(next);setPast([]);setCandidates([]);setActiveVariation(null);setBranchOrigin(null);setSelected(null);setTargets([]);setNotice('FEN konumu yasal olarak yüklendi.');}
  catch(error){setNotice('FEN yüklenemedi: '+String(error));}
 };
 const beginEdit=()=>{
  stopAnalysis();const parts=game.fen().split(/\s+/);
  setEditorPieces(readBoard(game.fen()));setEditorTurn(parts[1]==='b'?'b':'w');
  setEditorCastling(parts[2]==='-'?[]:parts[2].split(''));setEditorEp(parts[3]||'-');
  setEditorTool('Q');setEditMode(true);setActiveVariation(null);setBranchOrigin(null);setSelected(null);setTargets([]);
 };
 const commitEditor=()=>{
  const castling=['K','Q','k','q'].filter(right=>editorCastling.includes(right)).join('')||'-';
  const fenValue=boardFen(editorPieces)+' '+editorTurn+' '+castling+' '+(editorEp.trim()||'-')+' 0 1';
  try{const next=new Chess(fenValue);setHistoryPreviewPly(null);setGameGraph([]);setGraphStatus('Düzenlenmiş konum yüklendi. Grafiği yeniden hesapla.');setGame(next);setFenInput(next.fen());setPast([]);setCandidates([]);setEditMode(false);setActiveVariation(null);setBranchOrigin(null);setNotice('Düzenlenmiş pozisyon yasal FEN olarak yüklendi.');}
  catch(error){setNotice('Pozisyon geçersiz: '+String(error));}
 };
 const clearEditor=()=>setEditorPieces(Array(64).fill('.'));
 const copyFen=async()=>{try{await navigator.clipboard.writeText(activeVariation?activeVariation.fen:fen);setNotice('FEN panoya kopyalandı.');}catch{setNotice('Panoya erişim izni verilmedi. FEN alanından elle kopyalayabilirsin.');}};
 const startAnalysis=()=>{
  if(editMode||activeVariation)return;
  stopAnalysis();
  const cacheKey=[fen,depth,seconds,multiPv,engineMode].join('|');
  const cached=readEngineAnalysisCache<Candidate[]>(cacheKey);
  if(cached?.length){
   setCandidates(cached);setAnalyzing(false);setAnalysisStatus('Önbellekten yüklendi · '+cached.length+' varyant · tekrar hesaplama gerekmedi.');return;
  }
  setCandidates([]);setAnalyzing(true);setAnalysisStatus('Stockfish hazırlanıyor…');
  let worker:Worker;
  try{worker=makeWorker();}catch(error){setAnalyzing(false);setAnalysisStatus('Motor başlatılamadı: '+String(error));return;}
  workerRef.current=worker;let finished=false;
  const latest=new Map<number,Candidate>();
  const finish=()=>{if(timeoutRef.current!==null){window.clearTimeout(timeoutRef.current);timeoutRef.current=null;}if(workerRef.current===worker)workerRef.current=null;worker.terminate();setAnalyzing(false);};
  const fail=(message:string)=>{if(finished)return;finished=true;finish();setAnalysisStatus(message);};
  // Motor başlangıcı (Dev + NNUE indirme veya Lite yedeği) analiz süresinden bağımsızdır.
  // Eski 10 sn ek süre, 25 sn'lik worker başlangıç zaman aşımından önce ana worker'ı öldürebiliyordu.
  timeoutRef.current=window.setTimeout(()=>fail('Motor zaman sınırına ulaştı. Bağlantıyı, motor dosyalarını veya analiz süresini kontrol et.'),55000+seconds*1000);
  worker.onerror=()=>fail('Stockfish worker hata verdi. Motor dosyalarını ve tarayıcı desteğini kontrol et.');
  worker.onmessageerror=()=>fail('Stockfish mesajı okunamadı.');
  worker.onmessage=(event:MessageEvent<string>)=>{
   if(workerRef.current!==worker||finished)return;
   const line=String(event.data??'').trim();
   if(line.startsWith('info string Veyra engine:')){const status=line.slice('info string Veyra engine:'.length).trim();setEngineStatus(status);setAnalysisStatus(status);return;}
   if(line.startsWith('id name ')){setEngineStatus(line.slice(8).trim());return;}
   if(line==='uciok'){worker.postMessage('setoption name MultiPV value '+multiPv);worker.postMessage('isready');return;}
   if(line==='readyok'){worker.postMessage('position fen '+fen);worker.postMessage('go depth '+depth+' movetime '+(seconds*1000));setAnalysisStatus('Stockfish pozisyonu hesaplıyor…');return;}
   if(line.startsWith('info ')){
    const d=Number(line.match(/\bdepth (\d+)/)?.[1]??0),rank=Number(line.match(/\bmultipv (\d+)/)?.[1]??1);
    const scoreMatch=line.match(/\bscore (cp|mate) (-?\d+)/),pvMatch=line.match(/\bpv (.+)$/);
    if(!d||!scoreMatch||!pvMatch)return;
    const kind=scoreMatch[1],raw=Number(scoreMatch[2]),scoreSide=kind==='mate'?Math.sign(raw||1)*30000:raw;
    const scoreWhite=sideToMove==='w'?scoreSide:-scoreSide;
    const replay=new Chess(fen),san:string[]=[],uci:string[]=[];
    for(const token of pvMatch[1].split(/\s+/)){
     if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token))break;
     const move={from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4]}:{})};
     try{const result=replay.move(move);if(!result)break;san.push(result.san);uci.push(token);}catch{break;}
    }
    if(!san.length)return;
    latest.set(rank,{rank,depth:d,score:scoreWhite,...(kind==='mate'?{mate:sideToMove==='w'?raw:-raw}:{}),pv:san,uci});
    setCandidates([...latest.values()].sort((a,b)=>a.rank-b.rank));setAnalysisStatus('Derinlik '+d+' · '+latest.size+' varyant güncelleniyor');
    return;
   }
   if(line.startsWith('bestmove ')){finished=true;const completed=[...latest.values()].sort((a,b)=>a.rank-b.rank);if(completed.length)writeEngineAnalysisCache(cacheKey,completed);finish();setAnalysisStatus('Analiz tamamlandı. Sonuçlar yerel Stockfish motoruyla üretildi.');}
  };
  try{worker.postMessage('veyra-engine '+engineMode);worker.postMessage('uci');}catch(error){fail('Motor başlatılamadı: '+String(error));}
 };
  const startGameGraph=()=>{
   if(editMode||activeVariation||historyPreviewPly!==null){setGraphStatus('Grafik için canlı ana konuma dön.');return;}
   stopAnalysis();
   const allPositions=[...past,game.fen()];
   const step=Math.max(1,Math.ceil((allPositions.length-1)/80));
   const positions=allPositions.map((position,ply)=>({fen:position,ply})).filter((item,index)=>index===0||index===allPositions.length-1||index%step===0);
   setGameGraph([]);setGraphProgress({done:0,total:positions.length});setGraphLoading(true);setGraphStatus('Stockfish her konumu sırayla değerlendiriyor…');
   let worker:Worker;
   try{worker=makeWorker();}catch(error){setGraphLoading(false);setGraphStatus('Grafik motoru başlatılamadı: '+String(error));return;}
   workerRef.current=worker;let index=0,lastScore:number|null=null,lastDepth=0,finished=false;
   const values:Array<{ply:number;score:number|null}>=[];
   const finish=(message:string)=>{if(finished)return;finished=true;if(timeoutRef.current!==null){window.clearTimeout(timeoutRef.current);timeoutRef.current=null;}if(workerRef.current===worker)workerRef.current=null;worker.terminate();setGraphLoading(false);setGameGraph(values);setGraphStatus(message);};
   // Grafik worker'ı da ilk kez NNUE indirebilir; 12 sn'lik eski alt sınır yedek motor başlamadan dolabiliyordu.
   timeoutRef.current=window.setTimeout(()=>finish('Grafik zaman sınırına ulaştı. Tamamlanan konumlar gösteriliyor.'),Math.min(240000,55000+positions.length*1500));
   worker.onerror=()=>finish('Stockfish hata verdi. Tamamlanan konumlar korunuyor.');
   worker.onmessageerror=()=>finish('Motor yanıtı okunamadı. Tamamlanan konumlar korunuyor.');
   const evaluateCurrent=()=>{lastScore=null;lastDepth=0;worker.postMessage('position fen '+positions[index].fen);worker.postMessage('go movetime 450');};
   worker.onmessage=(event:MessageEvent<string>)=>{
    if(workerRef.current!==worker||finished)return;
    const line=String(event.data??'').trim();
    if(line==='uciok'){worker.postMessage('isready');return;}
    if(line==='readyok'){evaluateCurrent();return;}
    if(line.startsWith('info ')){
     const d=Number(line.match(/\bdepth (\d+)/)?.[1]??0),scoreMatch=line.match(/\bscore (cp|mate) (-?\d+)/);
     if(!scoreMatch||d<lastDepth)return;
     const kind=scoreMatch[1],raw=Number(scoreMatch[2]),side=positions[index].fen.split(/\s+/)[1]??'w';
     const score=kind==='mate'?(raw>0?1:-1)*(30000-Math.min(100,Math.abs(raw))*100):raw;
     lastScore=side==='w'?score:-score;lastDepth=d;return;
    }
    if(line.startsWith('bestmove ')){
     values.push({ply:positions[index].ply,score:lastScore});index++;setGraphProgress({done:index,total:positions.length});
     if(index>=positions.length){finish('Grafik tamamlandı · '+values.filter(value=>value.score!==null).length+'/'+positions.length+' konum değerlendirildi.');return;}
     evaluateCurrent();
    }
   };
   try{worker.postMessage('veyra-engine '+engineMode);worker.postMessage('uci');}catch(error){finish('Motor başlatılamadı: '+String(error));}
  };
 const saveVariation=(candidate:Candidate)=>{
  const baseName=variationName.trim()||('Varyant '+(variations.length+1));
  const item:Variation={id:Date.now().toString()+'-'+candidate.rank,name:baseName,fen,san:candidate.pv,createdAt:new Date().toLocaleDateString('tr-TR'),...(branchOrigin?{parentId:branchOrigin.parentId,branchPly:branchOrigin.ply}:{})};
  setVariations(list=>[item,...list].slice(0,40));setVariationName('');setNotice('Varyant yerel çalışma listene kaydedildi.');
 };
 const previewVariation=(variation:Variation)=>{stopAnalysis();setHistoryPreviewPly(null);setActiveVariation(variation);setPreviewPly(0);setSelected(null);setTargets([]);setNotice(variation.name+' varyantı gösteriliyor.');};
 const branchFromPreview=()=>{if(!activeVariation)return;const parent=activeVariation,next=new Chess(board.fen());stopAnalysis();setHistoryPreviewPly(null);setGame(next);setFenInput(next.fen());setPast([]);setCandidates([]);setBranchOrigin({parentId:parent.id,ply:previewPly,parentName:parent.name});setActiveVariation(null);setPreviewPly(0);setSelected(null);setTargets([]);setNotice(parent.name+' varyasyonunun '+previewPly+'. hamlesinden yeni dal açıldı. Hamle yapıp analiz ederek bu dalı kaydedebilirsin.');};
 const removeVariation=(id:string)=>{const removed=new Set([id]);let changed=true;while(changed){changed=false;for(const item of variations){if(item.parentId&&removed.has(item.parentId)&&!removed.has(item.id)){removed.add(item.id);changed=true;}}}setVariations(current=>current.filter(item=>!removed.has(item.id)));if(activeVariation&&removed.has(activeVariation.id)){setActiveVariation(null);setPreviewPly(0);}if(branchOrigin&&removed.has(branchOrigin.parentId))setBranchOrigin(null);};
 const loadPgn=()=>{
  try{
   const next=new Chess();next.loadPgn(pgnInput.trim());
   const replay=new Chess(),positions=[replay.fen()];
   for(const move of next.history({verbose:true})){replay.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})});positions.push(replay.fen());}
   stopAnalysis();setGameGraph([]);setGraphStatus('PGN içe aktarıldı. Grafiği yeniden hesapla.');
   setGame(next);setFenInput(next.fen());setPast(positions.slice(0,-1));setHistoryPreviewPly(null);setCandidates([]);setActiveVariation(null);setBranchOrigin(null);setSelected(null);setTargets([]);setEditMode(false);setNotice('PGN başarıyla yüklendi · '+next.history().length+' yarım hamle.');
  }catch(error){setNotice('PGN yüklenemedi: '+String(error));}
 };
 const exportPgn=()=>{
  const content=game.pgn()||'[Event "VEYRA CHESS ANALYSIS"]\n\n*';
  const url=URL.createObjectURL(new Blob([content],{type:'application/x-chess-pgn'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='checkmate-analysis.pgn';document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
 };
 const saveNote=()=>{setSavedNotes(current=>({...current,[fen]:note}));setNotice('Bu pozisyonun notu yerel olarak kaydedildi.');};
 const loadPositionData=async()=>{
  const positionFen=board.fen(),pieceCount=board.board().flat().filter(Boolean).length;
  setPositionDataLoading(true);setPositionDataError('');setExplorerResult(null);setTablebaseResult(null);
  try{
   let explorerUrl='https://explorer.lichess.ovh/masters?fen='+encodeURIComponent(positionFen)+'&moves=10&topGames=0&recentGames=0';
   const headers:Record<string,string>={Accept:'application/json'};
   if(explorerSource==='lichess'){
    const token=sessionStorage.getItem('checkmate-arena-lichess-session-token-v1');
    if(!token)throw new Error('Lichess oyun veritabanı için Hesap bağlantıları bölümünden Lichess hesabını bağla.');
    explorerUrl='https://explorer.lichess.ovh/lichess?variant=standard&speeds=blitz,rapid,classical&ratings=1600,1800,2000,2200,2500&fen='+encodeURIComponent(positionFen)+'&moves=10&topGames=0&recentGames=0';
    headers.Authorization='Bearer '+token;
   }
   const explorerResponse=await fetch(explorerUrl,{headers});
   if(!explorerResponse.ok)throw new Error((explorerSource==='masters'?'Usta oyunları':'Lichess oyunları')+' verisi alınamadı (HTTP '+explorerResponse.status+').');
   const explorer=await explorerResponse.json() as ExplorerResult;
   setExplorerResult(explorer);
   if(pieceCount<=7){
    const tablebaseResponse=await fetch('https://tablebase.lichess.org/standard?fen='+encodeURIComponent(positionFen),{headers:{Accept:'application/json'}});
    if(tablebaseResponse.ok)setTablebaseResult(await tablebaseResponse.json() as TablebaseResult);
   }
  }catch(error){setPositionDataError(error instanceof Error?error.message:'Lichess verileri yüklenemedi.');}
  finally{setPositionDataLoading(false);}
 };
 const loadCloudEvaluation=async()=>{
  const positionFen=board.fen();
  setCloudEvalLoading(true);setCloudEvalError('');setCloudEvalResult(null);
  try{
   const url='https://lichess.org/api/cloud-eval?fen='+encodeURIComponent(positionFen)+'&multiPv='+Math.max(1,Math.min(5,multiPv))+'&variant=standard';
   const response=await fetch(url,{headers:{Accept:'application/json'}});
   if(response.status===404)throw new Error('Bu konum Lichess bulut değerlendirme önbelleğinde yok. Yerel Stockfish analiziyle inceleyebilirsin.');
   if(!response.ok)throw new Error('Bulut değerlendirmesi alınamadı (HTTP '+response.status+').');
   const result=await response.json() as CloudEvalResult;
   if(!Array.isArray(result.pvs)||!result.pvs.length)throw new Error('Lichess bu konum için kullanılabilir varyant döndürmedi.');
   setCloudEvalResult(result);
  }catch(error){setCloudEvalError(error instanceof Error?error.message:'Bulut değerlendirmesi alınamadı.');}
  finally{setCloudEvalLoading(false);}
 };
 const previewCloudLine=(line:CloudEvalPv,index:number)=>{
  const replay=new Chess(cloudEvalResult?.fen??board.fen()),san:string[]=[];
  for(const token of line.moves.split(/\s+/).filter(Boolean)){
   try{const move=replay.move({from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4] as 'q'|'r'|'b'|'n'}:{})});if(!move)break;san.push(move.san);}catch{break;}
  }
  if(!san.length){setCloudEvalError('Bulut varyantı bu konumda oynatılamadı.');return;}
  const item:Variation={id:'cloud-'+Date.now()+'-'+index,name:'Lichess Bulut #'+(index+1),fen:cloudEvalResult?.fen??board.fen(),san,createdAt:new Date().toLocaleDateString('tr-TR')};
  stopAnalysis();setHistoryPreviewPly(null);setActiveVariation(item);setPreviewPly(0);setSelected(null);setTargets([]);setNotice('Lichess bulut varyantı tahtada açıldı.');
 };
 useEffect(()=>{setExplorerResult(null);setTablebaseResult(null);setPositionDataError('');setCloudEvalResult(null);setCloudEvalError('');},[fen]);
 const playExplorerMove=(uci:string)=>{
  if(editMode||activeVariation||historyPreviewPly!==null){setNotice('Gezgin hamlesini oynamak için canlı konuma dön.');return;}
  const next=new Chess(game.fen());
  try{next.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,...(uci[4]?{promotion:uci[4]}:{})});updateGame(next);setExplorerResult(null);setTablebaseResult(null);}catch{setNotice('Gezgin hamlesi bu konumda yasal değil.');}
 };
 const activeCandidate=candidates.find(candidate=>candidate.rank===selectedCandidateRank)??candidates[0];
 const pointForSquare=(square:string)=>({x:((flipped?7-FILES.indexOf(square[0]):FILES.indexOf(square[0]))+.5)*12.5,y:((flipped?Number(square[1])-1:8-Number(square[1]))+.5)*12.5});
 const arrowLines=(showAllCandidateArrows?candidates:(activeCandidate?[activeCandidate]:[])).map(candidate=>{const uci=candidate.uci[0]??'';return uci.length>=4?{rank:candidate.rank,from:pointForSquare(uci.slice(0,2)),to:pointForSquare(uci.slice(2,4))}:null;}).filter((item):item is {rank:number;from:{x:number;y:number};to:{x:number;y:number}}=>item!==null);
 const annotationLines=annotations.filter(mark=>mark.kind==='arrow'&&mark.to).map(mark=>({from:pointForSquare(mark.from),to:pointForSquare(mark.to!),color:mark.color}));
 const evaluationWhitePercent=50+Math.max(-1000,Math.min(1000,candidates[0]?.score??0))/20;
 const graphPolyline=gameGraph.map((point,index)=>{if(point.score===null)return null;const x=gameGraph.length<=1?50:index/(gameGraph.length-1)*100;const y=30-Math.max(-800,Math.min(800,point.score))/800*27;return x+','+y;}).filter((point):point is string=>point!==null).join(' ');
 const threatenedSquares=showThreats?Array.from({length:64},(_,index)=>parseSquare(index)).filter(square=>board.isAttacked(square,board.turn()==='w'?'b':'w')):[];
 useEffect(()=>{
  const onKeyDown=(event:KeyboardEvent)=>{
   const target=event.target as HTMLElement|null;
   if(target&&(['INPUT','TEXTAREA','SELECT'].includes(target.tagName)||target.isContentEditable))return;
   const key=event.key.toLowerCase();
   if((key==='arrowleft'||key==='j')&&event.shiftKey){event.preventDefault();setSelectedCandidateRank(value=>Math.max(1,value-1));}
   else if((key==='arrowright'||key==='k')&&event.shiftKey){event.preventDefault();setSelectedCandidateRank(value=>Math.min(multiPv,value+1));}
   else if(key==='arrowleft'||key==='j'){event.preventDefault();if(activeVariation)setPreviewPly(value=>Math.max(0,value-1));else showHistoryPosition(Math.max(0,(historyPreviewPly??moves.length)-1));}
   else if(key==='arrowright'||key==='k'){event.preventDefault();if(activeVariation)setPreviewPly(value=>Math.min(activeVariation.san.length,value+1));else showHistoryPosition(Math.min(moves.length,(historyPreviewPly??moves.length)+1));}
   else if(key==='arrowup'||key==='home'||key==='0'){event.preventDefault();if(activeVariation)setPreviewPly(0);else showHistoryPosition(0);}
   else if(key==='arrowdown'||key==='end'||key==='$'){event.preventDefault();if(activeVariation)setPreviewPly(activeVariation.san.length);else showHistoryPosition(null);}
   else if(key==='f')setFlipped(value=>!value);
    else if(key==='x')setShowThreats(value=>!value);
    else if(key==='a')setShowBestMoveArrow(value=>!value);
    else if(key==='v')setShowAllCandidateArrows(value=>!value);
    else if(key==='e'&&!editMode&&!activeVariation)void loadPositionData();
   else if(key==='b'&&!activeVariation)beginEdit();
   else if(key==='l'&&!editMode&&!activeVariation){setAutoAnalysis(value=>{if(value){stopAnalysis();setAnalysisStatus('Otomatik analiz kapatıldı.');autoAnalysisKeyRef.current='';return false;}setAnalysisStatus('Otomatik analiz açık.');autoAnalysisKeyRef.current='';return true;});}
   else if(key==='z'&&!editMode&&!activeVariation){setShowAllCandidateArrows(value=>!value);setAutoAnalysis(value=>{if(value){stopAnalysis();setAnalysisStatus('Tüm bilgisayar analizi kapatıldı.');autoAnalysisKeyRef.current='';return false;}setAnalysisStatus('Tüm bilgisayar analizi açıldı.');autoAnalysisKeyRef.current='';return true;});}
   else if(key==='?'||key==='/')setShowShortcutHelp(value=>!value);
   else if(key===' '&&event.shiftKey&&explorerResult?.moves[0]?.uci&&!editMode&&!activeVariation&&historyPreviewPly===null){event.preventDefault();playExplorerMove(explorerResult.moves[0].uci);}
   else if(key===' '&&activeCandidate?.uci[0]&&!editMode&&!activeVariation&&historyPreviewPly===null){event.preventDefault();const uci=activeCandidate.uci[0],next=new Chess(game.fen());try{next.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,...(uci[4]?{promotion:uci[4]}:{})});updateGame(next);setNotice('Seçili Stockfish hamlesi tahtaya uygulandı.');}catch{setNotice('Motor hamlesi artık yasal değil.');}}
  };
  window.addEventListener('keydown',onKeyDown);return()=>window.removeEventListener('keydown',onKeyDown);
 },[activeVariation,previewPly,historyPreviewPly,moves.length,flipped,editMode,activeCandidate,game,explorerSource,multiPv,explorerResult]);

 return <main className="app-shell analysis-shell">
  <header className="study-topbar"><button className="study-back" onClick={onBack}>← Ana sayfa</button><a className="brand" href="#analysis" onClick={event=>event.preventDefault()}><span className="brand-mark">♞</span><span>VEYRA<span className="brand-accent"> ANALYSIS</span></span></a><span className="study-version">STOCKFISH DEV · 19 LITE FALLBACK · WASM</span></header>
  <section className="study-hero"><div><p className="eyebrow">ANALİZ TAHTASI 2.1</p><h1>Konumunu <em>incele.</em></h1><p>Lichess tarzı analiz alanı: sürükle-bırak hamle, motor çizgileri, pozisyon gezgini ve analiz ekranına özel ayarlar.</p></div><div className="analysis-engine-status"><i className={analyzing?'busy':''}/><span>{analyzing?'Motor çalışıyor':engineStatus}</span></div></section>
  <div className="analysis-toolbar"><button className={!editMode?'active':''} onClick={()=>{setActiveVariation(null);setEditMode(false);}}>Tahta</button><button className={editMode?'active':''} onClick={beginEdit}>Pozisyon düzenle</button><button onClick={()=>setFlipped(value=>!value)} aria-pressed={flipped}>Tahtayı çevir</button><button onClick={reset}>Başlangıç konumu</button><button onClick={undo} disabled={!past.length||!!activeVariation||editMode}>↶ Geri al</button><button onClick={copyFen}>FEN kopyala</button><button onClick={()=>setShowThreats(value=>!value)} aria-pressed={showThreats}>Rakip saldırı alanı</button><button onClick={()=>setShowBestMoveArrow(value=>!value)} aria-pressed={showBestMoveArrow}>En iyi hamle oku</button><button onClick={()=>setShowAllCandidateArrows(value=>!value)} aria-pressed={showAllCandidateArrows}>Tüm aday okları</button><button onClick={startGameGraph} disabled={graphLoading||editMode||!!activeVariation||historyPreviewPly!==null}>{graphLoading?'Grafik hesaplanıyor…':'Parti grafiği'}</button><button onClick={()=>setAnnotations([])} disabled={!annotations.length}>İşaretleri temizle</button><button onClick={()=>setShowShortcutHelp(true)}>Kısayollar ?</button><button onClick={exportPgn} disabled={!moves.length}>PGN dışa aktar</button></div>
  <section className="analysis-studio-grid">
   <div className="analysis-board-column">
    <div className="analysis-turn-label">{activeVariation?'VARYANT ÖNİZLEMESİ':(editMode?'POZİSYON DÜZENLEME':(board.turn()==='w'?'BEYAZ OYNAR':'SİYAH OYNAR'))}</div>
    <div className="analysis-board-with-eval"><div className="analysis-vertical-eval" style={{visibility:uiSettings.showEvaluationBar?'visible':'hidden'}} role="img" aria-label={'Beyaz değerlendirme çubuğu '+(candidates[0]?scoreText(candidates[0]):'henüz hesaplanmadı')}><span className="black" style={{height:(100-evaluationWhitePercent)+'%'}}/><span className="white" style={{height:evaluationWhitePercent+'%'}}/><b>{candidates[0]?scoreText(candidates[0]):'—'}</b></div><div className="analysis-board-wrap">
     <div className="analysis-board" role="grid" aria-label="Analiz tahtası" onWheel={event=>{if(Math.abs(event.deltaY)<2)return;event.preventDefault();if(activeVariation)setPreviewPly(value=>Math.max(0,Math.min(activeVariation.san.length,value+(event.deltaY>0?1:-1))));else showHistoryPosition(Math.max(0,Math.min(moves.length,(historyPreviewPly??moves.length)+(event.deltaY>0?1:-1))));}}>
      {Array.from({length:64},(_,index)=>{
       const square=parseSquare(flipped?63-index:index),boardIndex=(8-Number(square[1]))*8+FILES.indexOf(square[0]),piece=editMode?editorPieces[boardIndex]:(board.get(square)?(board.get(square)!.color==='w'?'':''):'');
       const actualPiece=editMode?null:board.get(square);
       const symbol=editMode?(editorPieces[boardIndex]==='.'?'':GLYPHS[editorPieces[boardIndex]]):(actualPiece?GLYPHS[(actualPiece.color==='w'?'':'')+actualPiece.type.toUpperCase()+(actualPiece.color==='b'?'_black':'')]: '');
       const glyph=editMode?(piece==='.'?'':GLYPHS[piece]):actualPiece?GLYPHS[actualPiece.color==='w'?actualPiece.type.toUpperCase():actualPiece.type]: '';
       const row=Math.floor(index/8),file=index%8,light=(row+file)%2===0;
       const last=activeVariation?false:(game.history({verbose:true}).at(-1)?.from===square||game.history({verbose:true}).at(-1)?.to===square);
       const chosen=selected===square;
       const bestUci=activeCandidate?.uci?.[0]??'';
       const engineFrom=uiSettings.showEngineArrows&&showBestMoveArrow&&historyPreviewPly===null&&bestUci.slice(0,2)===square;
       const engineTo=uiSettings.showEngineArrows&&showBestMoveArrow&&historyPreviewPly===null&&bestUci.slice(2,4)===square;
       const threatened=threatenedSquares.includes(square);
       const circled=annotations.some(mark=>mark.kind==='circle'&&mark.from===square);
       return <button key={square} type="button" draggable={!!actualPiece&&actualPiece.color===board.turn()&&!editMode&&!activeVariation&&historyPreviewPly===null} onDragStart={event=>{if(!actualPiece)return;event.dataTransfer.setData('text/plain',square);event.dataTransfer.effectAllowed='move';}} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const from=event.dataTransfer.getData('text/plain') as Square;if(from)handleDrop(from,square);}} className={'analysis-square '+(light?'light':'dark')+(chosen?' selected':'')+(last?' last':'')+(engineFrom?' engine-from':'')+(engineTo?' engine-to':'')+(threatened?' threatened':'')+(circled?' annotated-circle':'')} aria-label={square+(editMode?'':actualPiece?' '+actualPiece.color+' '+actualPiece.type:'')} onClick={event=>{if(event.shiftKey){setAnnotations(current=>current.some(mark=>mark.kind==='circle'&&mark.from===square)?current.filter(mark=>!(mark.kind==='circle'&&mark.from===square)):[...current,{kind:'circle',from:square,color:'#e8b35b'}]);return;}handleSquare(square);}} onContextMenu={event=>{event.preventDefault();if(annotationStart&&annotationStart!==square){setAnnotations(current=>[...current,{kind:'arrow',from:annotationStart,to:square,color:'#e8b35b'}]);setAnnotationStart(null);setNotice(annotationStart+' → '+square+' oku eklendi.');}else if(annotationStart===square){setAnnotationStart(null);}else{setAnnotationStart(square);setNotice('Ok çizmek için hedef kareye sağ tıkla.');}}}>
        {(flipped?file===7:file===0)&&<small className="analysis-coordinate rank">{square[1]}</small>}
        {(flipped?row===0:row===7)&&<small className="analysis-coordinate file">{square[0]}</small>}
        {glyph&&<span className={'analysis-piece '+(editMode?(piece===piece.toUpperCase()?'white':'black'):(actualPiece?.color==='w'?'white':'black'))}>{glyph}</span>}
        {!editMode&&targets.includes(square)&&<i className={actualPiece?'capture':'dot'}/>}
       </button>;
      })}
     </div>
     {((uiSettings.showEngineArrows&&(showBestMoveArrow||showAllCandidateArrows)&&arrowLines.length&&!editMode&&!activeVariation&&historyPreviewPly===null)||annotationLines.length>0)&&<svg className="analysis-engine-arrow" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{uiSettings.showEngineArrows&&arrowLines.map(line=><g key={line.rank}><defs><marker id={"analysis-arrow-head-"+line.rank} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill={['#b7ef74','#e8b35b','#72b8dc','#d98cb4','#b59be8'][line.rank-1]??'#b7ef74'}/></marker></defs><line x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} stroke={['#b7ef74','#e8b35b','#72b8dc','#d98cb4','#b59be8'][line.rank-1]??'#b7ef74'} strokeWidth={line.rank===1?1.9:1.3} opacity={line.rank===1?1:.72} markerEnd={"url(#analysis-arrow-head-"+line.rank+")"}/></g>)}{annotationLines.map((line,index)=><line key={'user-'+index} x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} stroke={line.color} strokeWidth="2.2" strokeLinecap="round" strokeDasharray="2 1" markerEnd="url(#analysis-user-arrow)"/>)}<defs><marker id="analysis-user-arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill="#e8b35b"/></marker></defs></svg>}
     {promotion&&<div className="analysis-promotion"><b>Piyon hangi taşa dönüşsün?</b>{(['q','r','b','n'] as const).map(piece=><button key={piece} onClick={()=>choosePromotion(piece)}>{GLYPHS[promotion.color==='w'?piece.toUpperCase():piece]}</button>)}</div>}
    </div></div>
    <div className="analysis-move-strip"><span>{annotationStart?"Ok başlangıcı: "+annotationStart+" · hedef kareye sağ tıkla":moves.length+" yarım hamle · "} {historyPreviewPly===null?'Canlı konum':historyPreviewPly===0?'Başlangıç konumu':historyPreviewPly+'. yarım hamle'}</span><div><button onClick={undo} disabled={!past.length||!!activeVariation||editMode}>Geri al</button><button onClick={()=>{setActiveVariation(null);setPreviewPly(0);setBranchOrigin(null);}}>Ana konum</button><button onClick={()=>{const uci=activeCandidate?.uci[0];if(!uci)return;const next=new Chess(game.fen());try{next.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,...(uci[4]?{promotion:uci[4]}:{})});updateGame(next);}catch{setNotice("Önerilen hamle uygulanamadı.");}}} disabled={!activeCandidate||!!activeVariation||historyPreviewPly!==null}>En iyi hamleyi oyna</button></div></div>
    {moves.length>0&&!activeVariation&&<div className="analysis-move-tree"><button className={'move-tree-start '+(historyPreviewPly===0?'active':'')} onClick={()=>showHistoryPosition(0)}>Başlangıç konumu</button>{Array.from({length:Math.ceil(moves.length/2)},(_,row)=>{const whiteIndex=row*2,blackIndex=whiteIndex+1;return <div className="analysis-move-pair" key={row}><span>{row+1}.</span><button className={historyPreviewPly===whiteIndex+1?'active':''} onClick={()=>showHistoryPosition(whiteIndex+1)}>{moves[whiteIndex]}</button>{moves[blackIndex]&&<button className={historyPreviewPly===blackIndex+1?'active':''} onClick={()=>showHistoryPosition(blackIndex+1)}>{moves[blackIndex]}</button>}</div>;})}<button className={'move-tree-live '+(historyPreviewPly===null?'active':'')} onClick={()=>showHistoryPosition(null)}>Canlı konum</button></div>}
    {activeVariation&&<div className="analysis-preview-controls"><b>{activeVariation.name}</b><span>{previewPly}/{activeVariation.san.length} hamle</span><button onClick={()=>setPreviewPly(value=>Math.max(0,value-1))} disabled={!previewPly}>←</button><button onClick={()=>setPreviewPly(value=>Math.min(activeVariation.san.length,value+1))} disabled={previewPly>=activeVariation.san.length}>→</button><button onClick={branchFromPreview}>Bu konumdan dal aç</button><button onClick={()=>{setActiveVariation(null);setBranchOrigin(null);}}>Varyantı kapat</button></div>}
    {editMode&&<div className="position-editor">
     <div className="editor-heading"><div><b>Taş yerleştir</b><small>Bir taş seç, ardından tahtada kareye dokun.</small></div><button onClick={clearEditor}>Tahtayı temizle</button></div>
     <div className="editor-palette">{PIECES.map(piece=><button key={piece} className={editorTool===piece?'active':''} onClick={()=>setEditorTool(piece)}>{GLYPHS[piece]}</button>)}<button className={editorTool==='erase'?'active':''} onClick={()=>setEditorTool('erase')}>⌫</button></div>
     <div className="editor-fields"><label>Hamle sırası<select value={editorTurn} onChange={event=>setEditorTurn(event.target.value as 'w'|'b')}><option value="w">Beyaz</option><option value="b">Siyah</option></select></label><label>Geçerken alma karesi<input value={editorEp} onChange={event=>setEditorEp(event.target.value)} placeholder="- veya e3"/></label></div>
     <div className="editor-castling"><b>Rok hakları</b>{(['K','Q','k','q'] as const).map(right=><label key={right}><input type="checkbox" checked={editorCastling.includes(right)} onChange={event=>setEditorCastling(current=>event.target.checked?[...current,right]:current.filter(item=>item!==right))}/>{right}</label>)}</div>
     <button className="study-primary" onClick={commitEditor}>Pozisyonu doğrula ve uygula</button>
    </div>}
   </div>
   <aside className="analysis-controls-panel">
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>STOCKFISH DEV / 19 LITE · YEREL WASM</small><h2>Motor analizi</h2></div><span className="analysis-local-badge">Yerel</span></div>
     <p className="analysis-engine-compat-note"><b>Stockfish Dev motor durumu:</b> Bu tarayıcıda cross-origin isolation: <strong>{crossOriginIsolationReady?'AKTİF':'AKTİF DEĞİL'}</strong>. İzolasyon etkinse Stockfish Dev ve eşleşen NNUE yüklenip SHA-256 doğrulamasından geçtikten sonra kullanılır; herhangi bir başlatma, ağ yükleme veya doğrulama hatasında Stockfish 19 Lite otomatik yedek olarak devreye girer. Cloudflare Pages dağıtımı henüz ayrıca doğrulanmalıdır. <a href="https://github.com/lichess-org/stockfish-web" target="_blank" rel="noreferrer">sf_dev teknik kaynağı</a>.</p>
     <div className="analysis-settings-grid">
      <label>Motor modeli<select value={engineMode} onChange={event=>changeEngineMode(event.target.value as 'auto'|'lite')}><option value="auto">Otomatik · Dev → Lite</option><option value="lite">Stockfish 19 Lite</option></select></label>
      <label>Derinlik<select value={depth} onChange={event=>updateAnalysisPreferences({analysisDepth:Number(event.target.value)})}>{[8,10,12,14,16,18,20,22,24].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
      <label>Süre<select value={seconds} onChange={event=>updateAnalysisPreferences({analysisSeconds:Number(event.target.value)})}>{[2,4,8,12,20,30].map(value=><option key={value} value={value}>{value} sn</option>)}</select></label>
      <label>Varyant sayısı<select value={multiPv} onChange={event=>updateAnalysisPreferences({multiPv:Number(event.target.value)})}>{[1,2,3,4,5].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
     </div>
     <div className="analysis-preference-toggles" aria-label="Analiz görünümü ayarları">
      <button className={uiSettings.showEvaluationBar?'active':''} aria-pressed={uiSettings.showEvaluationBar} onClick={()=>updateAnalysisPreferences({showEvaluationBar:!uiSettings.showEvaluationBar})}>Değerlendirme çubuğu {uiSettings.showEvaluationBar?'Açık':'Kapalı'}</button>
      <button className={uiSettings.showEngineArrows?'active':''} aria-pressed={uiSettings.showEngineArrows} onClick={()=>updateAnalysisPreferences({showEngineArrows:!uiSettings.showEngineArrows})}>Motor okları {uiSettings.showEngineArrows?'Açık':'Kapalı'}</button>
      <button className={showThreats?'active':''} aria-pressed={showThreats} onClick={()=>setShowThreats(value=>!value)}>Rakip saldırı alanı {showThreats?'Açık':'Kapalı'}</button>
     </div>
     <p className="analysis-engine-mode-note">{engineMode==='auto'?'Otomatik mod: izolasyon uygunsa Stockfish Dev + doğrulanmış NNUE; aksi durumda Stockfish 19 Lite.':'Lite modu: tek iş parçacıklı Stockfish 19 Lite kullanılır.'} Motor seçimi bu analiz ekranında saklanır.</p>
     <div className="analysis-run-row"><button className="study-primary" onClick={startAnalysis} disabled={analyzing||editMode||!!activeVariation||historyPreviewPly!==null}> {analyzing?'Analiz ediliyor…':'Analizi başlat'}</button><button className={autoAnalysis?'study-primary':'study-secondary'} onClick={()=>{if(autoAnalysis){setAutoAnalysis(false);autoAnalysisKeyRef.current='';stopAnalysis();setAnalysisStatus('Otomatik analiz kapatıldı.');}else{setAutoAnalysis(true);autoAnalysisKeyRef.current='';setAnalysisStatus('Otomatik analiz açık. Her hamlede ve analiz ayarı değiştiğinde yeni konum incelenecek.');}}} aria-pressed={autoAnalysis} disabled={editMode||!!activeVariation||historyPreviewPly!==null}>⟳ Otomatik analiz: {autoAnalysis?'Açık':'Kapalı'}</button><button className="study-secondary" onClick={()=>{stopAnalysis();setAnalysisStatus('Analiz durduruldu.');}} disabled={!analyzing}>Durdur</button></div>
     <div className="analysis-cloud-row"><button className="study-secondary" onClick={loadCloudEvaluation} disabled={cloudEvalLoading||editMode||!!activeVariation||historyPreviewPly!==null}>{cloudEvalLoading?'Bulut verisi aranıyor…':'☁ Lichess bulut değerlendirmesi'}</button><small>Önceden hesaplanmış konumlar · internet gerekir</small></div>
      {cloudEvalError&&<p className="analysis-status">{cloudEvalError}</p>}
      {cloudEvalResult&&<div className="analysis-cloud-results"><div className="analysis-cloud-heading"><b>Lichess bulut analizi</b><small>Derinlik {cloudEvalResult.depth} · {cloudEvalResult.knodes.toLocaleString('tr-TR')} kN</small></div>{cloudEvalResult.pvs.map((line,index)=><div className="analysis-cloud-line" key={index}><button onClick={()=>previewCloudLine(line,index)}>{line.moves.split(/\s+/).slice(0,8).join(' ')||'Varyantı aç'}</button><b>{cloudScoreText(line)}</b></div>)}</div>}
      <p className="analysis-status">{analysisStatus}</p><div className="analysis-position-facts"><span>{game.moves().length} yasal hamle</span><span>{game.isCheckmate()?'Mat':game.isStalemate()?'Pat':game.isCheck()?'Şah altında':game.isDraw()?'Berabere':'Şah güvenliği normal'}</span><span>{game.turn()==='w'?'Beyaz':'Siyah'} oynar</span></div>

     <div className="analysis-candidates">{candidates.map(candidate=><article key={candidate.rank} className={'analysis-candidate'+(selectedCandidateRank===candidate.rank?' selected':'')} onClick={()=>setSelectedCandidateRank(candidate.rank)}><div className="candidate-heading"><b>#{candidate.rank} · {scoreText(candidate)}</b><small>Derinlik {candidate.depth}</small></div><p>{candidate.pv.join(' ')}</p><div className="candidate-actions"><button onClick={event=>{event.stopPropagation();setSelectedCandidateRank(candidate.rank);const item:Variation={id:'preview-'+candidate.rank,name:'Aday '+candidate.rank,fen,san:candidate.pv,createdAt:new Date().toLocaleDateString('tr-TR')};setActiveVariation(item);setPreviewPly(0);setSelected(null);setTargets([]);}}>Tahtada incele</button><button onClick={event=>{event.stopPropagation();saveVariation(candidate);}}>Varyantı kaydet</button></div></article>)}</div>
    </section>
    <section className="analysis-card analysis-graph-card">
     <div className="analysis-card-title"><div><small>PARTİ DEĞERLENDİRMESİ</small><h2>Eval grafiği</h2></div><span>{gameGraph.length} konum</span></div>
     <p className="analysis-empty">{graphStatus}{graphLoading?' · '+graphProgress.done+'/'+graphProgress.total+' konum':''}</p>
     {gameGraph.length>0&&<><svg className="analysis-eval-graph" viewBox="0 0 100 60" preserveAspectRatio="none" role="button" tabIndex={0} aria-label="Hamleler boyunca beyaz değerlendirme grafiği; bir noktaya tıklayarak o konuma git" onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();const ratio=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));const point=gameGraph[Math.round(ratio*(gameGraph.length-1))];if(point)showHistoryPosition(point.ply);}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();showHistoryPosition(gameGraph[gameGraph.length-1]?.ply??null);}}}><line x1="0" y1="30" x2="100" y2="30" stroke="#718078" strokeDasharray="2 2" strokeWidth=".6"/><polyline points={graphPolyline} fill="none" stroke="#b7ef74" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"/>{gameGraph.filter(point=>point.score!==null).map(point=><circle key={point.ply} cx={gameGraph.length<=1?50:gameGraph.indexOf(point)/(gameGraph.length-1)*100} cy={30-Math.max(-800,Math.min(800,point.score??0))/800*27} r="1.25" fill="#d6b879"/>)}</svg><div className="analysis-graph-legend"><span>↑ Beyaz üstün</span><span>0 · Eşit</span><span>Siyah üstün ↓</span></div></>}
     <button className="study-secondary" onClick={startGameGraph} disabled={graphLoading||editMode||!!activeVariation||historyPreviewPly!==null}>{graphLoading?'Grafik hesaplanıyor…':'Grafiği yeniden hesapla'}</button>
    </section>
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>ÇALIŞMA AĞACI</small><h2>Kaydedilen varyantlar</h2></div><span>{variations.length}</span></div>
     {variations.length?<div className="analysis-variation-list">{variations.map(item=>{const parent=variations.find(value=>value.id===item.parentId);return <div key={item.id} className={item.parentId?'analysis-variation-child':''}><button onClick={()=>previewVariation(item)}><b>{item.parentId?'↳ ':''}{item.name}</b><small>{item.parentId?(parent?.name??'Önceki dal')+' · '+(item.branchPly??0)+'. hamlede ayrıldı · ': 'Ana dal · '}{item.san.slice(0,8).join(' ')}{item.san.length>8?' …':''}</small></button><button className="remove-variation" onClick={()=>removeVariation(item.id)}>×</button></div>;})}</div>:<p className="analysis-empty">Analizden bir çizgiyi kaydederek kendi çalışma ağacını oluştur.</p>}
     <input value={variationName} onChange={event=>setVariationName(event.target.value)} placeholder="Varyant adı (isteğe bağlı)"/>
    </section>
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>AÇILIŞ / OYUN SONU GEZGİNİ</small><h2>Veritabanı keşfi</h2></div><span className="analysis-local-badge">Lichess</span></div>
     <p className="analysis-empty">Usta oyunları veya Lichess oyuncularının dereceli oyun istatistiklerini karşılaştır. En fazla 7 taşlı oyunsonlarında Syzygy tablo tabanı da sorgulanır.</p>
     <label className="analysis-explorer-source">Veri kaynağı<select value={explorerSource} onChange={event=>{setExplorerSource(event.target.value as 'masters'|'lichess');setExplorerResult(null);setPositionDataError('');}}><option value="masters">Usta oyunları · Masters</option><option value="lichess">Lichess dereceli oyunları</option></select></label>
      <button className="study-secondary" onClick={loadPositionData} disabled={positionDataLoading||editMode}>{positionDataLoading?'Veriler yükleniyor…':explorerSource==='masters'?'Usta veritabanını sorgula':'Lichess oyunlarını sorgula'}</button>
     {positionDataError&&<p className="analysis-status">{positionDataError}</p>}
     {explorerResult&&<div className="analysis-explorer-results">
      <b>{explorerResult.opening?explorerResult.opening.eco+' · '+explorerResult.opening.name:'Adlandırılmış açılış bulunamadı'}</b>
      <small>{explorerSource==='masters'?'Usta oyunları':'Lichess dereceli oyunları'} · {explorerResult.white+explorerResult.draws+explorerResult.black} oyun</small>
      <div className="analysis-explorer-score"><span>Beyaz {explorerResult.white}</span><span>Berabere {explorerResult.draws}</span><span>Siyah {explorerResult.black}</span></div>
      {explorerResult.moves?.slice(0,10).map(move=><div className="analysis-explorer-move" key={move.uci}><button onClick={()=>playExplorerMove(move.uci)} disabled={editMode||!!activeVariation||historyPreviewPly!==null}>{move.san}</button><span>{move.white} / {move.draws} / {move.black}</span><small>{move.averageRating?('Ort. '+move.averageRating):''}</small></div>)}
      <small>Veri kaynağı: {explorerSource==='masters'?'Lichess Masters Opening Explorer':'Lichess Opening Explorer · dereceli oyunlar'}.</small>
     </div>}
     {tablebaseResult&&<div className="analysis-tablebase-results"><b>Syzygy tablo tabanı · {tablebaseResult.category}</b><small>{tablebaseResult.dtz!==undefined?'DTZ '+tablebaseResult.dtz:''} {tablebaseResult.dtm!==undefined?'· DTM '+tablebaseResult.dtm:''}</small>{tablebaseResult.moves?.slice(0,8).map(move=><div className="analysis-explorer-move" key={move.uci}><button onClick={()=>playExplorerMove(move.uci)} disabled={editMode||!!activeVariation||historyPreviewPly!==null}>{move.san}</button><span>{move.category}</span><small>{move.dtz!==undefined?'DTZ '+move.dtz:''}</small></div>)}</div>}
     {!tablebaseResult&&explorerResult&&board.board().flat().filter(Boolean).length>7&&<small>Tablo tabanı yalnızca 7 veya daha az taş bulunan konumlarda sorgulanır.</small>}
    </section>
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>POZİSYON NOTU</small><h2>Kendi yorumun</h2></div></div>
     <textarea value={note} onChange={event=>setNote(event.target.value)} placeholder="Bu konumdaki planını veya hesapladığın varyantı yaz…"/>
     <button className="study-secondary" onClick={saveNote}>Notu kaydet</button>
    </section>
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>FEN / PGN</small><h2>Pozisyon ve parti aktarımı</h2></div></div>
     <label className="analysis-import-label">FEN konumu<textarea className="fen-input" value={fenInput} onChange={event=>setFenInput(event.target.value)} aria-label="FEN kodu"/></label>
     <div className="analysis-run-row"><button className="study-secondary" onClick={loadFen}>FEN yükle</button><button className="study-secondary" onClick={()=>setFenInput(game.fen())}>Mevcut FEN</button></div>
     <label className="analysis-import-label">PGN parti<textarea value={pgnInput} onChange={event=>setPgnInput(event.target.value)} placeholder={'[Event "Friendly game"]\n\n1. e4 e5 2. Nf3 Nc6 *'} aria-label="PGN parti metni"/></label>
     <div className="analysis-run-row"><button className="study-secondary" onClick={loadPgn} disabled={!pgnInput.trim()}>PGN içe aktar</button><button className="study-secondary" onClick={exportPgn} disabled={!moves.length}>PGN indir</button></div>
    </section>
   </aside>
  </section>
  {showShortcutHelp&&<div className="analysis-shortcut-backdrop" role="presentation" onClick={()=>setShowShortcutHelp(false)}><section className="analysis-shortcut-dialog" role="dialog" aria-modal="true" aria-label="Analiz tahtası kısayolları" onClick={event=>event.stopPropagation()}><div><h2>Analiz tahtası kısayolları</h2><button onClick={()=>setShowShortcutHelp(false)}>Kapat ×</button></div><dl><dt>← / → · J / K</dt><dd>Bir önceki / sonraki hamle</dd><dt>↑ / ↓ · Home / End · 0 / $</dt><dd>Başlangıç / canlı konum</dd><dt>Shift + ← / →</dt><dd>Motor aday çizgileri arasında geçiş</dd><dt>F</dt><dd>Tahtayı çevir</dd><dt>X</dt><dd>Rakip saldırı alanını göster / gizle</dd><dt>A</dt><dd>En iyi hamle okunu aç / kapat</dd><dt>V</dt><dd>Aday varyant oklarını aç / kapat</dd><dt>E</dt><dd>Açılış gezginini ve tablo tabanını sorgula</dd><dt>B</dt><dd>Pozisyon düzenleyici</dd><dt>L</dt><dd>Otomatik yerel analizi aç / kapat</dd><dt>Z</dt><dd>Tüm bilgisayar analizini ve aday oklarını aç / kapat</dd><dt>Space</dt><dd>En iyi motor hamlesini uygula</dd><dt>Shift + Space</dt><dd>Açılış gezgininin ilk hamlesini oyna</dd><dt>Shift + tık</dt><dd>Kareye daire çiz</dd><dt>Sağ tık × 2</dt><dd>İki kare arasında ok çiz</dd><dt>Tahta üzerinde kaydırma</dt><dd>Hamleler arasında gezin</dd></dl></section></div>}<p className="analysis-notice">{notice}</p>
  <footer className="study-footer"><span>VEYRA CHESS ANALYSIS · 0.27.1</span><span>{engineMode==='auto'?'Stockfish Dev / Lite otomatik yedek':'Stockfish 19 Lite · Tek iş parçacıklı WASM'}</span></footer>
 </main>;
}
){event.preventDefault();if(activeVariation)setPreviewPly(activeVariation.san.length);else showHistoryPosition(null);}
   else if(key==='f')setFlipped(value=>!value);
    else if(key==='x')setShowThreats(value=>!value);
    else if(key==='a')setShowBestMoveArrow(value=>!value);
    else if(key==='v')setShowAllCandidateArrows(value=>!value);
    else if(key==='e'&&!editMode&&!activeVariation)void loadPositionData();
   else if(key==='b'&&!activeVariation)beginEdit();
   else if(key==='l'&&!editMode&&!activeVariation){setAutoAnalysis(value=>{if(value){stopAnalysis();setAnalysisStatus('Otomatik analiz kapatıldı.');autoAnalysisKeyRef.current='';return false;}setAnalysisStatus('Otomatik analiz açık.');autoAnalysisKeyRef.current='';return true;});}
   else if(key==='?'||key==='/')setShowShortcutHelp(value=>!value);
   else if(key===' '&&activeCandidate?.uci[0]&&!editMode&&!activeVariation&&historyPreviewPly===null){event.preventDefault();const uci=activeCandidate.uci[0],next=new Chess(game.fen());try{next.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,...(uci[4]?{promotion:uci[4]}:{})});updateGame(next);setNotice('Seçili Stockfish hamlesi tahtaya uygulandı.');}catch{setNotice('Motor hamlesi artık yasal değil.');}}
  };
  window.addEventListener('keydown',onKeyDown);return()=>window.removeEventListener('keydown',onKeyDown);
 },[activeVariation,previewPly,historyPreviewPly,moves.length,flipped,editMode,activeCandidate,game,explorerSource]);

 return <main className="app-shell analysis-shell">
  <header className="study-topbar"><button className="study-back" onClick={onBack}>← Ana sayfa</button><a className="brand" href="#analysis" onClick={event=>event.preventDefault()}><span className="brand-mark">♞</span><span>VEYRA<span className="brand-accent"> ANALYSIS</span></span></a><span className="study-version">STOCKFISH DEV · 19 LITE FALLBACK · WASM</span></header>
  <section className="study-hero"><div><p className="eyebrow">ANALİZ TAHTASI 2.1</p><h1>Konumunu <em>incele.</em></h1><p>Lichess tarzı analiz alanı: sürükle-bırak hamle, motor çizgileri, pozisyon gezgini ve analiz ekranına özel ayarlar.</p></div><div className="analysis-engine-status"><i className={analyzing?'busy':''}/><span>{analyzing?'Motor çalışıyor':engineStatus}</span></div></section>
  <div className="analysis-toolbar"><button className={!editMode?'active':''} onClick={()=>{setActiveVariation(null);setEditMode(false);}}>Tahta</button><button className={editMode?'active':''} onClick={beginEdit}>Pozisyon düzenle</button><button onClick={()=>setFlipped(value=>!value)} aria-pressed={flipped}>Tahtayı çevir</button><button onClick={reset}>Başlangıç konumu</button><button onClick={undo} disabled={!past.length||!!activeVariation||editMode}>↶ Geri al</button><button onClick={copyFen}>FEN kopyala</button><button onClick={()=>setShowThreats(value=>!value)} aria-pressed={showThreats}>Rakip saldırı alanı</button><button onClick={()=>setShowBestMoveArrow(value=>!value)} aria-pressed={showBestMoveArrow}>En iyi hamle oku</button><button onClick={()=>setShowAllCandidateArrows(value=>!value)} aria-pressed={showAllCandidateArrows}>Tüm aday okları</button><button onClick={startGameGraph} disabled={graphLoading||editMode||!!activeVariation||historyPreviewPly!==null}>{graphLoading?'Grafik hesaplanıyor…':'Parti grafiği'}</button><button onClick={()=>setAnnotations([])} disabled={!annotations.length}>İşaretleri temizle</button><button onClick={()=>setShowShortcutHelp(true)}>Kısayollar ?</button><button onClick={exportPgn} disabled={!moves.length}>PGN dışa aktar</button></div>
  <section className="analysis-studio-grid">
   <div className="analysis-board-column">
    <div className="analysis-turn-label">{activeVariation?'VARYANT ÖNİZLEMESİ':(editMode?'POZİSYON DÜZENLEME':(board.turn()==='w'?'BEYAZ OYNAR':'SİYAH OYNAR'))}</div>
    <div className="analysis-board-with-eval">{uiSettings.showEvaluationBar&&<div className="analysis-vertical-eval" role="img" aria-label={'Beyaz değerlendirme çubuğu '+(candidates[0]?scoreText(candidates[0]):'henüz hesaplanmadı')}><span className="black" style={{height:(100-evaluationWhitePercent)+'%'}}/><span className="white" style={{height:evaluationWhitePercent+'%'}}/><b>{candidates[0]?scoreText(candidates[0]):'—'}</b></div>}<div className="analysis-board-wrap">
     <div className="analysis-board" role="grid" aria-label="Analiz tahtası" onWheel={event=>{if(Math.abs(event.deltaY)<2)return;event.preventDefault();if(activeVariation)setPreviewPly(value=>Math.max(0,Math.min(activeVariation.san.length,value+(event.deltaY>0?1:-1))));else showHistoryPosition(Math.max(0,Math.min(moves.length,(historyPreviewPly??moves.length)+(event.deltaY>0?1:-1))));}}>
      {Array.from({length:64},(_,index)=>{
       const square=parseSquare(flipped?63-index:index),boardIndex=(8-Number(square[1]))*8+FILES.indexOf(square[0]),piece=editMode?editorPieces[boardIndex]:(board.get(square)?(board.get(square)!.color==='w'?'':''):'');
       const actualPiece=editMode?null:board.get(square);
       const symbol=editMode?(editorPieces[boardIndex]==='.'?'':GLYPHS[editorPieces[boardIndex]]):(actualPiece?GLYPHS[(actualPiece.color==='w'?'':'')+actualPiece.type.toUpperCase()+(actualPiece.color==='b'?'_black':'')]: '');
       const glyph=editMode?(piece==='.'?'':GLYPHS[piece]):actualPiece?GLYPHS[actualPiece.color==='w'?actualPiece.type.toUpperCase():actualPiece.type]: '';
       const row=Math.floor(index/8),file=index%8,light=(row+file)%2===0;
       const last=activeVariation?false:(game.history({verbose:true}).at(-1)?.from===square||game.history({verbose:true}).at(-1)?.to===square);
       const chosen=selected===square;
       const bestUci=activeCandidate?.uci?.[0]??'';
       const engineFrom=uiSettings.showEngineArrows&&showBestMoveArrow&&historyPreviewPly===null&&bestUci.slice(0,2)===square;
       const engineTo=uiSettings.showEngineArrows&&showBestMoveArrow&&historyPreviewPly===null&&bestUci.slice(2,4)===square;
       const threatened=threatenedSquares.includes(square);
       const circled=annotations.some(mark=>mark.kind==='circle'&&mark.from===square);
       return <button key={square} type="button" draggable={!!actualPiece&&actualPiece.color===board.turn()&&!editMode&&!activeVariation&&historyPreviewPly===null} onDragStart={event=>{if(!actualPiece)return;event.dataTransfer.setData('text/plain',square);event.dataTransfer.effectAllowed='move';}} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();const from=event.dataTransfer.getData('text/plain') as Square;if(from)handleDrop(from,square);}} className={'analysis-square '+(light?'light':'dark')+(chosen?' selected':'')+(last?' last':'')+(engineFrom?' engine-from':'')+(engineTo?' engine-to':'')+(threatened?' threatened':'')+(circled?' annotated-circle':'')} aria-label={square+(editMode?'':actualPiece?' '+actualPiece.color+' '+actualPiece.type:'')} onClick={event=>{if(event.shiftKey){setAnnotations(current=>current.some(mark=>mark.kind==='circle'&&mark.from===square)?current.filter(mark=>!(mark.kind==='circle'&&mark.from===square)):[...current,{kind:'circle',from:square,color:'#e8b35b'}]);return;}handleSquare(square);}} onContextMenu={event=>{event.preventDefault();if(annotationStart&&annotationStart!==square){setAnnotations(current=>[...current,{kind:'arrow',from:annotationStart,to:square,color:'#e8b35b'}]);setAnnotationStart(null);setNotice(annotationStart+' → '+square+' oku eklendi.');}else if(annotationStart===square){setAnnotationStart(null);}else{setAnnotationStart(square);setNotice('Ok çizmek için hedef kareye sağ tıkla.');}}}>
        {(flipped?file===7:file===0)&&<small className="analysis-coordinate rank">{square[1]}</small>}
        {(flipped?row===0:row===7)&&<small className="analysis-coordinate file">{square[0]}</small>}
        {glyph&&<span className={'analysis-piece '+(editMode?(piece===piece.toUpperCase()?'white':'black'):(actualPiece?.color==='w'?'white':'black'))}>{glyph}</span>}
        {!editMode&&targets.includes(square)&&<i className={actualPiece?'capture':'dot'}/>}
       </button>;
      })}
     </div>
     {((uiSettings.showEngineArrows&&(showBestMoveArrow||showAllCandidateArrows)&&arrowLines.length&&!editMode&&!activeVariation&&historyPreviewPly===null)||annotationLines.length>0)&&<svg className="analysis-engine-arrow" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{uiSettings.showEngineArrows&&arrowLines.map(line=><g key={line.rank}><defs><marker id={"analysis-arrow-head-"+line.rank} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill={['#b7ef74','#e8b35b','#72b8dc','#d98cb4','#b59be8'][line.rank-1]??'#b7ef74'}/></marker></defs><line x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} stroke={['#b7ef74','#e8b35b','#72b8dc','#d98cb4','#b59be8'][line.rank-1]??'#b7ef74'} strokeWidth={line.rank===1?1.9:1.3} opacity={line.rank===1?1:.72} markerEnd={"url(#analysis-arrow-head-"+line.rank+")"}/></g>)}{annotationLines.map((line,index)=><line key={'user-'+index} x1={line.from.x} y1={line.from.y} x2={line.to.x} y2={line.to.y} stroke={line.color} strokeWidth="2.2" strokeLinecap="round" strokeDasharray="2 1" markerEnd="url(#analysis-user-arrow)"/>)}<defs><marker id="analysis-user-arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill="#e8b35b"/></marker></defs></svg>}
     {promotion&&<div className="analysis-promotion"><b>Piyon hangi taşa dönüşsün?</b>{(['q','r','b','n'] as const).map(piece=><button key={piece} onClick={()=>choosePromotion(piece)}>{GLYPHS[promotion.color==='w'?piece.toUpperCase():piece]}</button>)}</div>}
    </div></div>
    <div className="analysis-move-strip"><span>{annotationStart?"Ok başlangıcı: "+annotationStart+" · hedef kareye sağ tıkla":moves.length+" yarım hamle · "} {historyPreviewPly===null?'Canlı konum':historyPreviewPly===0?'Başlangıç konumu':historyPreviewPly+'. yarım hamle'}</span><div><button onClick={undo} disabled={!past.length||!!activeVariation||editMode}>Geri al</button><button onClick={()=>{setActiveVariation(null);setPreviewPly(0);setBranchOrigin(null);}}>Ana konum</button><button onClick={()=>{const uci=activeCandidate?.uci[0];if(!uci)return;const next=new Chess(game.fen());try{next.move({from:uci.slice(0,2) as Square,to:uci.slice(2,4) as Square,...(uci[4]?{promotion:uci[4]}:{})});updateGame(next);}catch{setNotice("Önerilen hamle uygulanamadı.");}}} disabled={!activeCandidate||!!activeVariation||historyPreviewPly!==null}>En iyi hamleyi oyna</button></div></div>
    {moves.length>0&&!activeVariation&&<div className="analysis-move-tree"><button className={'move-tree-start '+(historyPreviewPly===0?'active':'')} onClick={()=>showHistoryPosition(0)}>Başlangıç konumu</button>{Array.from({length:Math.ceil(moves.length/2)},(_,row)=>{const whiteIndex=row*2,blackIndex=whiteIndex+1;return <div className="analysis-move-pair" key={row}><span>{row+1}.</span><button className={historyPreviewPly===whiteIndex+1?'active':''} onClick={()=>showHistoryPosition(whiteIndex+1)}>{moves[whiteIndex]}</button>{moves[blackIndex]&&<button className={historyPreviewPly===blackIndex+1?'active':''} onClick={()=>showHistoryPosition(blackIndex+1)}>{moves[blackIndex]}</button>}</div>;})}<button className={'move-tree-live '+(historyPreviewPly===null?'active':'')} onClick={()=>showHistoryPosition(null)}>Canlı konum</button></div>}
    {activeVariation&&<div className="analysis-preview-controls"><b>{activeVariation.name}</b><span>{previewPly}/{activeVariation.san.length} hamle</span><button onClick={()=>setPreviewPly(value=>Math.max(0,value-1))} disabled={!previewPly}>←</button><button onClick={()=>setPreviewPly(value=>Math.min(activeVariation.san.length,value+1))} disabled={previewPly>=activeVariation.san.length}>→</button><button onClick={branchFromPreview}>Bu konumdan dal aç</button><button onClick={()=>{setActiveVariation(null);setBranchOrigin(null);}}>Varyantı kapat</button></div>}
    {editMode&&<div className="position-editor">
     <div className="editor-heading"><div><b>Taş yerleştir</b><small>Bir taş seç, ardından tahtada kareye dokun.</small></div><button onClick={clearEditor}>Tahtayı temizle</button></div>
     <div className="editor-palette">{PIECES.map(piece=><button key={piece} className={editorTool===piece?'active':''} onClick={()=>setEditorTool(piece)}>{GLYPHS[piece]}</button>)}<button className={editorTool==='erase'?'active':''} onClick={()=>setEditorTool('erase')}>⌫</button></div>
     <div className="editor-fields"><label>Hamle sırası<select value={editorTurn} onChange={event=>setEditorTurn(event.target.value as 'w'|'b')}><option value="w">Beyaz</option><option value="b">Siyah</option></select></label><label>Geçerken alma karesi<input value={editorEp} onChange={event=>setEditorEp(event.target.value)} placeholder="- veya e3"/></label></div>
     <div className="editor-castling"><b>Rok hakları</b>{(['K','Q','k','q'] as const).map(right=><label key={right}><input type="checkbox" checked={editorCastling.includes(right)} onChange={event=>setEditorCastling(current=>event.target.checked?[...current,right]:current.filter(item=>item!==right))}/>{right}</label>)}</div>
     <button className="study-primary" onClick={commitEditor}>Pozisyonu doğrula ve uygula</button>
    </div>}
   </div>
   <aside className="analysis-controls-panel">
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>STOCKFISH DEV / 19 LITE · YEREL WASM</small><h2>Motor analizi</h2></div><span className="analysis-local-badge">Yerel</span></div>
     <p className="analysis-engine-compat-note"><b>Stockfish Dev motor durumu:</b> Bu tarayıcıda cross-origin isolation: <strong>{crossOriginIsolationReady?'AKTİF':'AKTİF DEĞİL'}</strong>. İzolasyon etkinse Stockfish Dev ve eşleşen NNUE yüklenip SHA-256 doğrulamasından geçtikten sonra kullanılır; herhangi bir başlatma, ağ yükleme veya doğrulama hatasında Stockfish 19 Lite otomatik yedek olarak devreye girer. Cloudflare Pages dağıtımı henüz ayrıca doğrulanmalıdır. <a href="https://github.com/lichess-org/stockfish-web" target="_blank" rel="noreferrer">sf_dev teknik kaynağı</a>.</p>
     <div className="analysis-settings-grid">
      <label>Motor modeli<select value={engineMode} onChange={event=>changeEngineMode(event.target.value as 'auto'|'lite')}><option value="auto">Otomatik · Dev → Lite</option><option value="lite">Stockfish 19 Lite</option></select></label>
      <label>Derinlik<select value={depth} onChange={event=>updateAnalysisPreferences({analysisDepth:Number(event.target.value)})}>{[8,10,12,14,16,18,20,22,24].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
      <label>Süre<select value={seconds} onChange={event=>updateAnalysisPreferences({analysisSeconds:Number(event.target.value)})}>{[2,4,8,12,20,30].map(value=><option key={value} value={value}>{value} sn</option>)}</select></label>
      <label>Varyant sayısı<select value={multiPv} onChange={event=>updateAnalysisPreferences({multiPv:Number(event.target.value)})}>{[1,2,3,4,5].map(value=><option key={value} value={value}>{value}</option>)}</select></label>
     </div>
     <div className="analysis-preference-toggles" aria-label="Analiz görünümü ayarları">
      <button className={uiSettings.showEvaluationBar?'active':''} aria-pressed={uiSettings.showEvaluationBar} onClick={()=>updateAnalysisPreferences({showEvaluationBar:!uiSettings.showEvaluationBar})}>Değerlendirme çubuğu {uiSettings.showEvaluationBar?'Açık':'Kapalı'}</button>
      <button className={uiSettings.showEngineArrows?'active':''} aria-pressed={uiSettings.showEngineArrows} onClick={()=>updateAnalysisPreferences({showEngineArrows:!uiSettings.showEngineArrows})}>Motor okları {uiSettings.showEngineArrows?'Açık':'Kapalı'}</button>
      <button className={showThreats?'active':''} aria-pressed={showThreats} onClick={()=>setShowThreats(value=>!value)}>Rakip saldırı alanı {showThreats?'Açık':'Kapalı'}</button>
     </div>
     <p className="analysis-engine-mode-note">{engineMode==='auto'?'Otomatik mod: izolasyon uygunsa Stockfish Dev + doğrulanmış NNUE; aksi durumda Stockfish 19 Lite.':'Lite modu: tek iş parçacıklı Stockfish 19 Lite kullanılır.'} Motor seçimi bu analiz ekranında saklanır.</p>
     <div className="analysis-run-row"><button className="study-primary" onClick={startAnalysis} disabled={analyzing||editMode||!!activeVariation||historyPreviewPly!==null}> {analyzing?'Analiz ediliyor…':'Analizi başlat'}</button><button className={autoAnalysis?'study-primary':'study-secondary'} onClick={()=>{if(autoAnalysis){setAutoAnalysis(false);autoAnalysisKeyRef.current='';stopAnalysis();setAnalysisStatus('Otomatik analiz kapatıldı.');}else{setAutoAnalysis(true);autoAnalysisKeyRef.current='';setAnalysisStatus('Otomatik analiz açık. Her hamlede ve analiz ayarı değiştiğinde yeni konum incelenecek.');}}} aria-pressed={autoAnalysis} disabled={editMode||!!activeVariation||historyPreviewPly!==null}>⟳ Otomatik analiz: {autoAnalysis?'Açık':'Kapalı'}</button><button className="study-secondary" onClick={()=>{stopAnalysis();setAnalysisStatus('Analiz durduruldu.');}} disabled={!analyzing}>Durdur</button></div>
     <div className="analysis-cloud-row"><button className="study-secondary" onClick={loadCloudEvaluation} disabled={cloudEvalLoading||editMode||!!activeVariation||historyPreviewPly!==null}>{cloudEvalLoading?'Bulut verisi aranıyor…':'☁ Lichess bulut değerlendirmesi'}</button><small>Önceden hesaplanmış konumlar · internet gerekir</small></div>
      {cloudEvalError&&<p className="analysis-status">{cloudEvalError}</p>}
      {cloudEvalResult&&<div className="analysis-cloud-results"><div className="analysis-cloud-heading"><b>Lichess bulut analizi</b><small>Derinlik {cloudEvalResult.depth} · {cloudEvalResult.knodes.toLocaleString('tr-TR')} kN</small></div>{cloudEvalResult.pvs.map((line,index)=><div className="analysis-cloud-line" key={index}><button onClick={()=>previewCloudLine(line,index)}>{line.moves.split(/\s+/).slice(0,8).join(' ')||'Varyantı aç'}</button><b>{cloudScoreText(line)}</b></div>)}</div>}
      <p className="analysis-status">{analysisStatus}</p><div className="analysis-position-facts"><span>{game.moves().length} yasal hamle</span><span>{game.isCheckmate()?'Mat':game.isStalemate()?'Pat':game.isCheck()?'Şah altında':game.isDraw()?'Berabere':'Şah güvenliği normal'}</span><span>{game.turn()==='w'?'Beyaz':'Siyah'} oynar</span></div>

     <div className="analysis-candidates">{candidates.map(candidate=><article key={candidate.rank} className={'analysis-candidate'+(selectedCandidateRank===candidate.rank?' selected':'')} onClick={()=>setSelectedCandidateRank(candidate.rank)}><div className="candidate-heading"><b>#{candidate.rank} · {scoreText(candidate)}</b><small>Derinlik {candidate.depth}</small></div><p>{candidate.pv.join(' ')}</p><div className="candidate-actions"><button onClick={event=>{event.stopPropagation();setSelectedCandidateRank(candidate.rank);const item:Variation={id:'preview-'+candidate.rank,name:'Aday '+candidate.rank,fen,san:candidate.pv,createdAt:new Date().toLocaleDateString('tr-TR')};setActiveVariation(item);setPreviewPly(0);setSelected(null);setTargets([]);}}>Tahtada incele</button><button onClick={event=>{event.stopPropagation();saveVariation(candidate);}}>Varyantı kaydet</button></div></article>)}</div>
    </section>
    <section className="analysis-card analysis-graph-card">
     <div className="analysis-card-title"><div><small>PARTİ DEĞERLENDİRMESİ</small><h2>Eval grafiği</h2></div><span>{gameGraph.length} konum</span></div>
     <p className="analysis-empty">{graphStatus}{graphLoading?' · '+graphProgress.done+'/'+graphProgress.total+' konum':''}</p>
     {gameGraph.length>0&&<><svg className="analysis-eval-graph" viewBox="0 0 100 60" preserveAspectRatio="none" role="button" tabIndex={0} aria-label="Hamleler boyunca beyaz değerlendirme grafiği; bir noktaya tıklayarak o konuma git" onClick={event=>{const rect=event.currentTarget.getBoundingClientRect();const ratio=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));const point=gameGraph[Math.round(ratio*(gameGraph.length-1))];if(point)showHistoryPosition(point.ply);}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();showHistoryPosition(gameGraph[gameGraph.length-1]?.ply??null);}}}><line x1="0" y1="30" x2="100" y2="30" stroke="#718078" strokeDasharray="2 2" strokeWidth=".6"/><polyline points={graphPolyline} fill="none" stroke="#b7ef74" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"/>{gameGraph.filter(point=>point.score!==null).map(point=><circle key={point.ply} cx={gameGraph.length<=1?50:gameGraph.indexOf(point)/(gameGraph.length-1)*100} cy={30-Math.max(-800,Math.min(800,point.score??0))/800*27} r="1.25" fill="#d6b879"/>)}</svg><div className="analysis-graph-legend"><span>↑ Beyaz üstün</span><span>0 · Eşit</span><span>Siyah üstün ↓</span></div></>}
     <button className="study-secondary" onClick={startGameGraph} disabled={graphLoading||editMode||!!activeVariation||historyPreviewPly!==null}>{graphLoading?'Grafik hesaplanıyor…':'Grafiği yeniden hesapla'}</button>
    </section>
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>ÇALIŞMA AĞACI</small><h2>Kaydedilen varyantlar</h2></div><span>{variations.length}</span></div>
     {variations.length?<div className="analysis-variation-list">{variations.map(item=>{const parent=variations.find(value=>value.id===item.parentId);return <div key={item.id} className={item.parentId?'analysis-variation-child':''}><button onClick={()=>previewVariation(item)}><b>{item.parentId?'↳ ':''}{item.name}</b><small>{item.parentId?(parent?.name??'Önceki dal')+' · '+(item.branchPly??0)+'. hamlede ayrıldı · ': 'Ana dal · '}{item.san.slice(0,8).join(' ')}{item.san.length>8?' …':''}</small></button><button className="remove-variation" onClick={()=>removeVariation(item.id)}>×</button></div>;})}</div>:<p className="analysis-empty">Analizden bir çizgiyi kaydederek kendi çalışma ağacını oluştur.</p>}
     <input value={variationName} onChange={event=>setVariationName(event.target.value)} placeholder="Varyant adı (isteğe bağlı)"/>
    </section>
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>AÇILIŞ / OYUN SONU GEZGİNİ</small><h2>Veritabanı keşfi</h2></div><span className="analysis-local-badge">Lichess</span></div>
     <p className="analysis-empty">Usta oyunları veya Lichess oyuncularının dereceli oyun istatistiklerini karşılaştır. En fazla 7 taşlı oyunsonlarında Syzygy tablo tabanı da sorgulanır.</p>
     <label className="analysis-explorer-source">Veri kaynağı<select value={explorerSource} onChange={event=>{setExplorerSource(event.target.value as 'masters'|'lichess');setExplorerResult(null);setPositionDataError('');}}><option value="masters">Usta oyunları · Masters</option><option value="lichess">Lichess dereceli oyunları</option></select></label>
      <button className="study-secondary" onClick={loadPositionData} disabled={positionDataLoading||editMode}>{positionDataLoading?'Veriler yükleniyor…':explorerSource==='masters'?'Usta veritabanını sorgula':'Lichess oyunlarını sorgula'}</button>
     {positionDataError&&<p className="analysis-status">{positionDataError}</p>}
     {explorerResult&&<div className="analysis-explorer-results">
      <b>{explorerResult.opening?explorerResult.opening.eco+' · '+explorerResult.opening.name:'Adlandırılmış açılış bulunamadı'}</b>
      <small>{explorerSource==='masters'?'Usta oyunları':'Lichess dereceli oyunları'} · {explorerResult.white+explorerResult.draws+explorerResult.black} oyun</small>
      <div className="analysis-explorer-score"><span>Beyaz {explorerResult.white}</span><span>Berabere {explorerResult.draws}</span><span>Siyah {explorerResult.black}</span></div>
      {explorerResult.moves?.slice(0,10).map(move=><div className="analysis-explorer-move" key={move.uci}><button onClick={()=>playExplorerMove(move.uci)} disabled={editMode||!!activeVariation||historyPreviewPly!==null}>{move.san}</button><span>{move.white} / {move.draws} / {move.black}</span><small>{move.averageRating?('Ort. '+move.averageRating):''}</small></div>)}
      <small>Veri kaynağı: {explorerSource==='masters'?'Lichess Masters Opening Explorer':'Lichess Opening Explorer · dereceli oyunlar'}.</small>
     </div>}
     {tablebaseResult&&<div className="analysis-tablebase-results"><b>Syzygy tablo tabanı · {tablebaseResult.category}</b><small>{tablebaseResult.dtz!==undefined?'DTZ '+tablebaseResult.dtz:''} {tablebaseResult.dtm!==undefined?'· DTM '+tablebaseResult.dtm:''}</small>{tablebaseResult.moves?.slice(0,8).map(move=><div className="analysis-explorer-move" key={move.uci}><button onClick={()=>playExplorerMove(move.uci)} disabled={editMode||!!activeVariation||historyPreviewPly!==null}>{move.san}</button><span>{move.category}</span><small>{move.dtz!==undefined?'DTZ '+move.dtz:''}</small></div>)}</div>}
     {!tablebaseResult&&explorerResult&&board.board().flat().filter(Boolean).length>7&&<small>Tablo tabanı yalnızca 7 veya daha az taş bulunan konumlarda sorgulanır.</small>}
    </section>
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>POZİSYON NOTU</small><h2>Kendi yorumun</h2></div></div>
     <textarea value={note} onChange={event=>setNote(event.target.value)} placeholder="Bu konumdaki planını veya hesapladığın varyantı yaz…"/>
     <button className="study-secondary" onClick={saveNote}>Notu kaydet</button>
    </section>
    <section className="analysis-card">
     <div className="analysis-card-title"><div><small>FEN / PGN</small><h2>Pozisyon ve parti aktarımı</h2></div></div>
     <label className="analysis-import-label">FEN konumu<textarea className="fen-input" value={fenInput} onChange={event=>setFenInput(event.target.value)} aria-label="FEN kodu"/></label>
     <div className="analysis-run-row"><button className="study-secondary" onClick={loadFen}>FEN yükle</button><button className="study-secondary" onClick={()=>setFenInput(game.fen())}>Mevcut FEN</button></div>
     <label className="analysis-import-label">PGN parti<textarea value={pgnInput} onChange={event=>setPgnInput(event.target.value)} placeholder={'[Event "Friendly game"]\n\n1. e4 e5 2. Nf3 Nc6 *'} aria-label="PGN parti metni"/></label>
     <div className="analysis-run-row"><button className="study-secondary" onClick={loadPgn} disabled={!pgnInput.trim()}>PGN içe aktar</button><button className="study-secondary" onClick={exportPgn} disabled={!moves.length}>PGN indir</button></div>
    </section>
   </aside>
  </section>
  {showShortcutHelp&&<div className="analysis-shortcut-backdrop" role="presentation" onClick={()=>setShowShortcutHelp(false)}><section className="analysis-shortcut-dialog" role="dialog" aria-modal="true" aria-label="Analiz tahtası kısayolları" onClick={event=>event.stopPropagation()}><div><h2>Analiz tahtası kısayolları</h2><button onClick={()=>setShowShortcutHelp(false)}>Kapat ×</button></div><dl><dt>← / →</dt><dd>Bir önceki / sonraki hamle</dd><dt>↑ / ↓</dt><dd>Başlangıç / canlı konum</dd><dt>F</dt><dd>Tahtayı çevir</dd><dt>X</dt><dd>Rakip saldırı alanını göster / gizle</dd><dt>A</dt><dd>En iyi hamle okunu aç / kapat</dd><dt>V</dt><dd>Aday varyant oklarını aç / kapat</dd><dt>E</dt><dd>Açılış gezginini ve tablo tabanını sorgula</dd><dt>B</dt><dd>Pozisyon düzenleyici</dd><dt>L</dt><dd>Otomatik analizi aç / kapat</dd><dt>Space</dt><dd>En iyi motor hamlesini uygula</dd><dt>Shift + tık</dt><dd>Kareye daire çiz</dd><dt>Sağ tık × 2</dt><dd>İki kare arasında ok çiz</dd><dt>Tahta üzerinde kaydırma</dt><dd>Hamleler arasında gezin</dd></dl></section></div>}<p className="analysis-notice">{notice}</p>
  <footer className="study-footer"><span>VEYRA CHESS ANALYSIS · 0.27.1</span><span>{engineMode==='auto'?'Stockfish Dev / Lite otomatik yedek':'Stockfish 19 Lite · Tek iş parçacıklı WASM'}</span></footer>
 </main>;
}
