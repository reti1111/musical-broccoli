import { useEffect, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';

type ArchiveGame={id:number;pgn:string;result:string;date:string;moves:number;outcome?:string;mode?:string;provider?:string};
type Props={archive:ArchiveGame[];onBack:()=>void};
type MoveRecord={ply:number;san:string;color:'w'|'b';bestSan:string;loss:number;evalCp:number;label:string;phase:string};
const ENGINE_URL=import.meta.env.BASE_URL+'stockfish/stockfish-19-lite-single.js';
const labelFor=(loss:number)=>loss<=10?'En iyi':loss<=25?'Çok iyi':loss<=60?'İyi':loss<=110?'Hafif hata':loss<=180?'Hata':loss<=300?'Büyük hata':'Blunder';
const labelColor=(label:string)=>label==='En iyi'||label==='Çok iyi'?'#70c9a0':label==='İyi'?'#a8d5bd':label==='Hafif hata'?'#d6b879':'#e58b78';
const scoreText=(cp:number)=>{const pawns=cp/100;return (pawns>0?'+':'')+pawns.toFixed(2);};

export default function GameReview({archive,onBack}:Props){
 const [pgn,setPgn]=useState('');
 const [selectedId,setSelectedId]=useState('');
 const [depth,setDepth]=useState(12);
 const [running,setRunning]=useState(false);
 const [progress,setProgress]=useState(0);
 const [report,setReport]=useState<MoveRecord[]>([]);
 const [notice,setNotice]=useState('Arşivinden bir oyun seç veya PGN yapıştır.');
 const [activePly,setActivePly]=useState<number|null>(null);
 const workerRef=useRef<Worker|null>(null);
 const timeoutRef=useRef<number|null>(null);
 const cancelRef=useRef(false);
 useEffect(()=>()=>{cancelRef.current=true;if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);workerRef.current?.terminate();},[]);
 const loadArchive=(id:string)=>{
  setSelectedId(id);const item=archive.find(game=>String(game.id)===id);if(item){setPgn(item.pgn);setReport([]);setActivePly(null);setNotice('Oyun yüklendi. Gerçek Stockfish incelemesini başlatabilirsin.');}
 };
 const start=()=>{
  let game:Chess;
  try{game=new Chess();game.loadPgn(pgn.trim());}catch(error){setNotice('PGN okunamadı: '+String(error));return;}
  const verbose=game.history({verbose:true});
  if(!verbose.length){setNotice('Bu PGN içinde analiz edilecek hamle bulunamadı.');return;}
  const headers=game.getHeaders();const startFen=headers.FEN||new Chess().fen();
  const moves=verbose.map(m=>({from:m.from as Square,to:m.to as Square,...(m.promotion?{promotion:m.promotion}:{})}));
  const positions:string[]=[];const replay=new Chess(startFen);
  try{for(const m of moves){positions.push(replay.fen());replay.move(m);}}catch(error){setNotice('PGN hamleleri doğrulanamadı: '+String(error));return;}
  workerRef.current?.terminate();if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);
  cancelRef.current=false;setReport([]);setProgress(0);setActivePly(null);setRunning(true);setNotice('Stockfish 19 Lite başlatılıyor…');
  let worker:Worker;try{worker=new Worker(ENGINE_URL);}catch(error){setRunning(false);setNotice('Stockfish worker açılamadı: '+String(error));return;}
  workerRef.current=worker;
  let stage:'ready'|'before'|'after'='ready',index=0,bestMove='',beforeCp=0,lastCp=0;
  const entries:MoveRecord[]=[];
  const finish=(message:string)=>{if(timeoutRef.current!==null){window.clearTimeout(timeoutRef.current);timeoutRef.current=null;}if(workerRef.current===worker)workerRef.current=null;worker.terminate();setRunning(false);setNotice(message);};
  const fail=(message:string)=>{if(workerRef.current!==worker)return;finish(message);};
  timeoutRef.current=window.setTimeout(()=>fail('Analiz zaman aşımına uğradı. Daha düşük derinlikte tekrar deneyebilirsin.'),Math.max(120000,moves.length*depth*1600));
  const search=(fen:string,which:'before'|'after')=>{stage=which;worker.postMessage('position fen '+fen);worker.postMessage('go depth '+depth);};
  worker.onerror=()=>fail('Stockfish motoru yüklenemedi. Sayfayı yenileyip tekrar dene.');
  worker.onmessage=(event:MessageEvent<string>)=>{
   if(workerRef.current!==worker||cancelRef.current)return;
   const line=String(event.data??'').trim();
   if(line==='uciok'){worker.postMessage('setoption name Threads value 1');worker.postMessage('setoption name Hash value 64');worker.postMessage('isready');return;}
   if(line==='readyok'){setNotice('Stockfish gerçek motor analizi yapıyor…');search(positions[0],'before');return;}
   if(line.startsWith('info ')&&line.includes(' score ')){
    const match=line.match(/\bscore (cp|mate) (-?\d+)/);if(match){const raw=Number(match[2]);lastCp=match[1]==='mate'?(raw>0?30000:-30000):raw;}
    return;
   }
   if(line.startsWith('bestmove ')){
    const best=line.split(/\s+/)[1]||'';
    if(stage==='before'){
     beforeCp=lastCp;bestMove=best;
     const next=new Chess(positions[index]);const played=moves[index];next.move(played);
     lastCp=0;search(next.fen(),'after');return;
    }
    if(stage==='after'){
     const mover=verbose[index].color;const actualForMover=-lastCp;
     const bestForMover=beforeCp;
     const loss=Math.max(0,Math.min(5000,bestForMover-actualForMover));
     const bestPosition=new Chess(positions[index]);
     let bestSan='—';
     if(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestMove)){
      try{const result=bestPosition.move({from:bestMove.slice(0,2) as Square,to:bestMove.slice(2,4) as Square,...(bestMove[4]?{promotion:bestMove[4]}:{})});if(result)bestSan=result.san;}catch{/* keep fallback */}
     }
     const pieces=bestPosition.board().flat().filter(piece=>piece&&piece.type!=='p'&&piece.type!=='k').length;
     const phase=index<20?'Açılış':pieces<=6?'Oyun sonu':'Oyun ortası';
     entries.push({ply:index+1,san:verbose[index].san,color:mover,bestSan,loss,evalCp:actualForMover,label:labelFor(loss),phase});
     index++;setProgress(Math.round(index/moves.length*100));setReport([...entries]);
     if(index>=moves.length){finish('İnceleme tamamlandı. Tüm hamleler Stockfish 19 Lite ile değerlendirildi.');return;}
     lastCp=0;search(positions[index],'before');
    }
   }
  };
  try{worker.postMessage('uci');}catch(error){fail('Stockfish başlatılamadı: '+String(error));}
 };
 const cancel=()=>{cancelRef.current=true;workerRef.current?.terminate();workerRef.current=null;if(timeoutRef.current!==null)window.clearTimeout(timeoutRef.current);setRunning(false);setNotice('Analiz durduruldu.');};
 const selectedEntry=report.find(entry=>entry.ply===activePly);
 const average=report.length?Math.round(report.reduce((sum,item)=>sum+Math.max(0,100-item.loss/12),0)/report.length):0;
 const counts=report.reduce<Record<string,number>>((acc,item)=>{acc[item.label]=(acc[item.label]||0)+1;return acc;},{});
 return <main className="app-shell" style={{maxWidth:1180,margin:'0 auto',padding:'28px 20px 70px',color:'var(--text,#f3f5f0)'}}>
  <header style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:16,flexWrap:'wrap'}}><button className="study-back" onClick={onBack}>← Geri</button><span className="study-version">VEYRA · STOCKFISH 19 LITE</span></header>
  <section className="study-hero" style={{marginTop:24}}><div><p className="eyebrow">GERÇEK MOTOR İNCELEMESİ</p><h1>Veyra <em>Game Review.</em></h1><p>Her hamleyi Stockfish ile karşılaştır; hataları, kaçan fırsatları ve kritik kararları bul.</p></div><div className="training-mark">♞</div></section>
  <section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(260px,1fr))',gap:16,marginTop:22}}>
   <article className="training-course-card"><h3>Oyunu seç</h3><select value={selectedId} onChange={e=>loadArchive(e.target.value)} style={{width:'100%',padding:12,marginBottom:12}}><option value="">Arşivden oyun seç…</option>{archive.filter(item=>item.pgn).map(item=><option key={item.id} value={item.id}>{item.date} · {item.result} · {item.moves} yarım hamle</option>)}</select><label htmlFor="review-pgn">PGN içeriği</label><textarea id="review-pgn" value={pgn} onChange={e=>{setPgn(e.target.value);setSelectedId('');}} rows={9} placeholder={'[Event "Veyra game"]\n\n1. e4 e5 2. Nf3 Nc6…'} style={{width:'100%',marginTop:8,padding:12,resize:'vertical'}}/><div style={{display:'flex',alignItems:'center',gap:12,marginTop:12,flexWrap:'wrap'}}><label>Derinlik <select value={depth} onChange={e=>setDepth(Number(e.target.value))} disabled={running}><option value={8}>8 · Hızlı</option><option value={10}>10 · Dengeli</option><option value={12}>12 · Derin</option><option value={15}>15 · Çok derin</option></select></label><button onClick={start} disabled={running||!pgn.trim()}>♟ İncelemeyi başlat</button>{running&&<button onClick={cancel}>Durdur</button>}</div></article>
   <article className="training-course-card"><h3>İnceleme özeti</h3>{running?<><b>{progress}%</b><div style={{height:9,background:'var(--surface-2,#263a30)',borderRadius:9,overflow:'hidden',margin:'12px 0'}}><div style={{height:'100%',width:progress+'%',background:'#70c9a0',transition:'width .2s'}}/></div><p>Hamleler sırayla Stockfish'e soruluyor. Bu işlem cihazının hızına göre sürebilir.</p></>:report.length?<><div style={{fontSize:38,fontWeight:800}}>{average}%</div><p>Yaklaşık hamle kalitesi skoru · {report.length} hamle incelendi</p><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{Object.entries(counts).map(([label,count])=><span key={label} style={{padding:'5px 9px',borderRadius:20,background:'var(--surface-2,#263a30)'}}>{label}: {count}</span>)}</div></>:<p>PGN seçtikten sonra Stockfish analizi burada özetlenecek.</p>}</article>
  </section>
  <p role="status" style={{margin:'16px 0',color:'var(--muted,#a8b8ae)'}}>{notice}</p>
  {report.length>0&&<section style={{marginTop:24}}><div className="training-section-head"><div><p className="eyebrow">HAMLE HAMLE RAPOR</p><h2>Kritik anlar ve karar kalitesi</h2></div><span>{report.length} / PGN hamlesi</span></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(110px,1fr))',gap:10,margin:'16px 0'}}>{['En iyi','Çok iyi','İyi','Hafif hata','Hata','Büyük hata','Blunder'].map(label=><article key={label} style={{padding:12,borderRadius:12,background:'var(--surface-2,#263a30)'}}><small>{label}</small><b style={{display:'block',fontSize:24}}>{counts[label]||0}</b></article>)}</div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(240px,1fr))',gap:16}}><div style={{display:'grid',gap:8}}>{report.map(item=><button key={item.ply} onClick={()=>setActivePly(item.ply)} style={{display:'flex',justifyContent:'space-between',gap:12,padding:12,borderRadius:10,border:activePly===item.ply?'2px solid #70c9a0':'1px solid var(--border,#3b5145)',background:activePly===item.ply?'var(--surface-2,#263a30)':'transparent',color:'inherit',textAlign:'left'}}><span>{Math.ceil(item.ply/2)}{item.color==='w'?'.':'…'} {item.san}</span><b style={{color:labelColor(item.label)}}>{item.label}</b></button>)}</div><aside className="training-course-card">{selectedEntry?<><small>{selectedEntry.phase} · {selectedEntry.color==='w'?'Beyaz':'Siyah'}</small><h3>{selectedEntry.san} <span style={{color:labelColor(selectedEntry.label)}}>{selectedEntry.label}</span></h3><p>Stockfish'in en iyi hamlesi: <b>{selectedEntry.bestSan}</b></p><p>Hamle sonrası değerlendirme (oynayan taraf): <b>{scoreText(selectedEntry.evalCp)}</b></p><p>En iyi hamleyle karşılaştırılan kayıp: <b>{selectedEntry.loss} cp</b></p></>:<p>Detayını görmek için listeden bir hamle seç. Özellikle Hata, Büyük hata ve Blunder etiketlerini incele.</p>}</aside></div>
   <p className="training-note" style={{marginTop:16}}>Motor: Stockfish 19 Lite (WASM), cihazında yerel çalışır. Sonuçlar seçilen arama derinliğine bağlıdır; derinlik arttıkça analiz süresi uzar. Bu rapor resmî Elo veya turnuva hakem kararı değildir.</p>
  </section>}
 </main>;
}
