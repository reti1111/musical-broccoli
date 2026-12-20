import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { readPersonalMistakePuzzles, type StoredMistake } from './mistakeInsights';

const FILES='abcdefgh';
const PIECES:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
type Puzzle=StoredMistake&{gameKey:string};
function uciKey(move:{from:string;to:string;promotion?:string}){return move.from+move.to+(move.promotion??'');}
function isPlayable(item:StoredMistake&{gameKey:string}){
 try{
  const game=new Chess(item.fen);
  const move=game.moves({verbose:true}).find(candidate=>uciKey(candidate)===item.bestUci);
  return !!move;
 }catch{return false;}
}
export default function PersonalMistakeTrainer(){
 const [items,setItems]=useState<Puzzle[]>(()=>readPersonalMistakePuzzles().filter(isPlayable));
 const [activeKey,setActiveKey]=useState('');
 const [position,setPosition]=useState('');
 const [selected,setSelected]=useState<Square|null>(null);
 const [targets,setTargets]=useState<Square[]>([]);
 const [solved,setSolved]=useState(false);
 const [notice,setNotice]=useState('Bir konum seç. Hamleyi yapmadan önce rakibin şahlarını, almalarını ve tehditlerini hesapla.');
 const active=useMemo(()=>items.find(item=>item.gameKey+':'+item.ply===activeKey)??null,[items,activeKey]);
 const game=useMemo(()=>{try{return new Chess(position||active?.fen||new Chess().fen())}catch{return new Chess()}},[position,active]);
 const squares=Array.from({length:64},(_,index)=>(FILES[index%8]+String(8-Math.floor(index/8))) as Square);
 const refresh=()=>{const next=readPersonalMistakePuzzles().filter(isPlayable);setItems(next);setActiveKey('');setPosition('');setSelected(null);setTargets([]);setSolved(false);setNotice(next.length?'Yeni kişisel konumlar yüklendi.':'Henüz çözülebilir kişisel konum bulunamadı.');};
 const choose=(item:Puzzle)=>{setActiveKey(item.gameKey+':'+item.ply);setPosition(item.fen||'');setSelected(null);setTargets([]);setSolved(false);setNotice('Sıra '+(new Chess(item.fen||'').turn()==='w'?'beyazda':'siyahta')+'. Stockfish’in en iyi hamlesini tahtada bul.');};
 const click=(square:Square)=>{
  if(!active||solved)return;
  if(selected&&targets.includes(square)){
   const next=new Chess(game.fen());
   try{
    const move=next.move({from:selected,to:square,promotion:active.bestUci?.[4]||'q'});
    if(uciKey(move)===active.bestUci){
     setPosition(next.fen());setSolved(true);setNotice('Doğru! '+move.san+' Stockfish’in bu konumdaki en iyi hamlesi. '+(active.bestLine?.slice(1).join(' ')||'Devam varyantı kaydedilmemiş.'));
    }else{setNotice('Yasal hamle; ancak bu, analizdeki en iyi hamle değil. Rakibin zorlayıcı cevaplarını yeniden hesapla.');}
   }catch{setNotice('Bu hamle yasal değil. Başka bir hedef kare dene.');}
   setSelected(null);setTargets([]);return;
  }
  const piece=game.get(square);
  if(piece&&piece.color===game.turn()){setSelected(square);setTargets(game.moves({square,verbose:true}).map(move=>move.to as Square));}
  else{setSelected(null);setTargets([]);}
 };
 const reset=()=>{if(!active)return;setPosition(active.fen||'');setSelected(null);setTargets([]);setSolved(false);setNotice('Konum sıfırlandı. En iyi hamleyi yeniden bul.');};
 return <section className="training-course-card" style={{marginTop:20}}>
  <div className="training-section-head"><div><p className="eyebrow">KENDİ MAÇLARINDAN</p><h2>Hata arşivinden kişisel bulmacalar</h2><p>Game Review’de 60 cp üzeri kayıp görülen ve Stockfish’in en iyi hamlesi kaydedilmiş konumlar.</p></div><button onClick={refresh}>Yenile</button></div>
  {!items.length?<p>Henüz kişisel bulmaca yok. Bir oyunu Game Review’de tamamıyla analiz et; yeni analizlerde konum, doğru hamle ve devam varyantı birlikte kaydedilecek.</p>:<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10}}>
   <div style={{display:'grid',gap:8,alignContent:'start',maxHeight:380,overflowY:'auto'}}>{items.map(item=>{const key=item.gameKey+':'+item.ply;return <button key={key} onClick={()=>choose(item)} style={{textAlign:'left',padding:12,borderRadius:10,border:activeKey===key?'2px solid #70c9a0':'1px solid var(--border,#3b5145)',background:activeKey===key?'var(--surface-2,#263a30)':'transparent',color:'inherit'}}><b>{item.san} → ?</b><span style={{display:'block',fontSize:12,opacity:.78,marginTop:4}}>{item.phase} · {item.loss} cp kayıp · {item.category}</span></button>})}</div>
   <div style={{minWidth:0,display:'grid',gap:10,alignContent:'start'}}>{active?<><div style={{display:'flex',justifyContent:'space-between',gap:8,flexWrap:'wrap'}}><b>{active.color==='w'?'Beyaz':'Siyah'} oynuyor · {active.phase}</b><span>{active.loss} cp kayıp</span></div><div style={{display:'grid',gridTemplateColumns:'repeat(8,minmax(0,1fr))',width:'100%',maxWidth:420,aspectRatio:'1',border:'4px solid #263a30',borderRadius:8,overflow:'hidden'}}>{squares.map((square,index)=>{const piece=game.get(square),row=Math.floor(index/8),file=index%8;const legal=targets.includes(square);return <button key={square} onClick={()=>click(square)} aria-label={square} style={{position:'relative',border:0,padding:0,aspectRatio:'1',background:selected===square?'#b7c96b':legal?'#93b86d':(row+file)%2?'#77956f':'#e8e8d7',color:piece?.color==='w'?'#fff':'#18251e',textShadow:piece?.color==='w'?'0 1px 3px #222':'0 1px 1px #ddd',fontSize:'clamp(20px,4.6vw,40px)',lineHeight:1}}>{piece?PIECES[piece.color+piece.type]:''}{legal&&!piece?<span style={{position:'absolute',width:'27%',height:'27%',borderRadius:'50%',background:'#263a3066',left:'36%',top:'36%'}}/>:null}</button>})}</div><div style={{padding:12,borderRadius:10,background:'var(--surface-2,#263a30)'}}>{notice}</div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button onClick={reset}>Konumu sıfırla</button>{solved&&<span style={{alignSelf:'center',color:'#70c9a0',fontWeight:800}}>✓ Çözüldü</span>}</div>{solved&&<div style={{padding:12,borderRadius:10,border:'1px solid #70c9a0'}}><b>Stockfish devam varyantı</b><p style={{marginBottom:0}}>{active.bestLine?.join(' ')||active.bestSan}</p><small>Partideki hamle: {active.san} · En iyi hamle: {active.bestSan}</small></div>}</>:<p>Soldan bir konum seçerek kendi hatanı yeniden çöz.</p>}</div>
  </div>}
  <small style={{display:'block',marginTop:12,opacity:.75}}>Yalnızca kaydedilmiş motor konumları kullanılır. Aynı FEN ve en iyi hamle tekrarları tek bulmacada birleştirilir; eski kayıtlar geriye dönük FEN içermeyebilir.</small>
 </section>;
}
