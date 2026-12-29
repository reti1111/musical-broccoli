import { useMemo, useState } from 'react';
import { useBoardDrag } from './boardDrag';
import { defaultPosition, setupPosition } from 'chessops/variant';
import type { Position } from 'chessops/chess';
import { parseFen } from 'chessops/fen';
import { makeSanAndPlay } from 'chessops/san';
import { makeSquare } from 'chessops/util';
import type { Move, Role } from 'chessops/types';

type VariantId='chess960'|'crazyhouse'|'kingofthehill'|'3check'|'atomic'|'antichess'|'horde'|'racingkings';
const VARIANTS:Record<VariantId,{name:string;subtitle:string;rules:string;goal:string}> = {
 chess960:{name:'Chess960',subtitle:'Rastgele başlangıç dizilimi',rules:'Taşların arka sıradaki dizilişi her oyunda değişir. Rok, şah ve kalenin başlangıç karelerine göre yapılır.',goal:'Rakibin şahını mat et.'},
 crazyhouse:{name:'Crazyhouse',subtitle:'Taşları tekrar oyuna sok',rules:'Aldığın taşlar senin renginde yedek taş olur. Sıran geldiğinde boş bir kareye bırakabilirsin.',goal:'Rakibin şahını mat et.'},
 kingofthehill:{name:'King of the Hill',subtitle:'Merkezi ele geçir',rules:'Şahını d4, e4, d5 veya e5 karelerinden birine ulaştırarak kazanabilirsin.',goal:'Merkezdeki dört kareden birine şahını getir.'},
 '3check':{name:'3-Check',subtitle:'Üç kez şah çek',rules:'Rakip şahı üç kez şah altında bırakan oyuncu kazanır. Normal mat kuralları da geçerlidir.',goal:'Rakip şahı üçüncü kez şah altında bırak.'},
 atomic:{name:'Atomic',subtitle:'Taş alma patlaması',rules:'Taş alma hamlesi çevresindeki taşları da etkiler. Şahın güvenliğini farklı hesaplamalısın.',goal:'Rakibin şahını oyundan çıkar.'},
 antichess:{name:'Antichess',subtitle:'Taşlarını kaybet',rules:'Taş almak zorunludur. Tüm taşlarını ilk bitiren veya hamle yapamayan oyuncu kazanır.',goal:'Tüm taşlarını kaybet.'},
 horde:{name:'Horde',subtitle:'Piyon ordusuna karşı',rules:'Bir taraf büyük bir piyon ordusuyla, diğer taraf klasik taş takımıyla mücadele eder.',goal:'Klasik taşlarla orduyu durdur veya piyon ordusuyla şahı sıkıştır.'},
 racingkings:{name:'Racing Kings',subtitle:'Şahını hedefe ulaştır',rules:'Şahını sekizinci sıraya rakibinden önce ulaştır. Şah çekmek yasaktır.',goal:'Şahını rakibinden önce son sıraya ulaştır.'}
};
const GLYPHS:Record<string,string>={white_king:'♔',white_queen:'♕',white_rook:'♖',white_bishop:'♗',white_knight:'♘',white_pawn:'♙',black_king:'♚',black_queen:'♛',black_rook:'♜',black_bishop:'♝',black_knight:'♞',black_pawn:'♟'};
const ROLE_ORDER:Role[]=['queen','rook','bishop','knight','pawn'];
const FILES='abcdefgh';
function chess960Position():Position{
 let n=Math.floor(Math.random()*960),rank=Array(8).fill('');
 const light=(n%4)*2+1;n=Math.floor(n/4);const dark=(n%4)*2;n=Math.floor(n/4);
 rank[light]='B';rank[dark]='B';
 const empty=()=>rank.map((v,i)=>v? -1:i).filter(i=>i>=0);
 let slots=empty();rank[slots[n%6]]='Q';n=Math.floor(n/6);
 slots=empty();const pairs=[[0,1],[0,2],[0,3],[0,4],[1,2],[1,3],[1,4],[2,3],[2,4],[3,4]];
 const pair=pairs[n%10];rank[slots[pair[0]]]='N';rank[slots[pair[1]]]='N';
 slots=empty();rank[slots[0]]='R';rank[slots[1]]='K';rank[slots[2]]='R';
 const left=slots[0],right=slots[2];
 const rights=String.fromCharCode(65+right)+String.fromCharCode(65+left)+String.fromCharCode(97+right)+String.fromCharCode(97+left);
 const back=rank.join(''),fen=back.toLowerCase()+'/pppppppp/8/8/8/8/PPPPPPPP/'+back+' w '+rights+' - 0 1';
 return setupPosition('chess',parseFen(fen).unwrap()).unwrap();
}
function initialPosition(variant:VariantId):Position{
 if(variant==='chess960')return chess960Position();
 return defaultPosition(variant==='3check'?'3check':variant);
}
function squareName(square:number){return makeSquare(square);}
export default function VariantBoard({variant,onExit}:{variant:VariantId;onExit:()=>void}){
 const [position,setPosition]=useState<Position>(()=>initialPosition(variant));
 const [past,setPast]=useState<Position[]>([]);
 const [history,setHistory]=useState<string[]>([]);
 const [selected,setSelected]=useState<number|null>(null);
 const [selectedPocket,setSelectedPocket]=useState<Role|null>(null);
 const [promotion,setPromotion]=useState<{from:number;to:number;color:'white'|'black'}|null>(null);
 const [targets,setTargets]=useState<number[]>([]);
 const [notice,setNotice]=useState('Beyaz başlar. Bir taş seç ve hedef kareye dokun.');
 const [orientation,setOrientation]=useState<'white'|'black'>('white');
 const [gameKey,setGameKey]=useState(0);
 const info=VARIANTS[variant];
 const outcome=position.outcome();
 const finished=Boolean(outcome);
 const boardSquares=useMemo(()=>{const rows=orientation==='white'?[7,6,5,4,3,2,1,0]:[0,1,2,3,4,5,6,7];const cols=orientation==='white'?[0,1,2,3,4,5,6,7]:[7,6,5,4,3,2,1,0];return rows.flatMap(rank=>cols.map(file=>rank*8+file));},[orientation]);
 const dropTargets=useMemo(()=>selectedPocket?Array.from(position.dropDests()):[],[position,selectedPocket]);
 const status=outcome?(outcome.winner?(outcome.winner==='white'?'Beyaz':'Siyah')+' kazandı!':'Berabere.'):(position.isCheck()?'Şah! ':'')+(position.turn==='white'?'Beyaz oynuyor':'Siyah oynuyor');
 const commitMove=(move:Move)=>{
  if(finished||!position.isLegal(move)){setNotice('Bu hamle seçilen varyantta yasal değil.');return;}
  const next=position.clone();
  const san=makeSanAndPlay(next,move);
  setPast(current=>[...current,position.clone()]);
  setPosition(next);setHistory(current=>[...current,san]);setSelected(null);setSelectedPocket(null);setPromotion(null);setTargets([]);
  setNotice(next.outcome()?(next.outcome()?.winner?(next.outcome()?.winner==='white'?'Beyaz':'Siyah')+' kazandı!':'Oyun berabere bitti.'):(next.isCheck()?'Şah! Hamle tamamlandı.':'Hamle tamamlandı.'));
 };
 const chooseSquare=(square:number)=>{
  if(finished)return;
  if(selectedPocket){
   if(position.dropDests().has(square)){commitMove({role:selectedPocket,to:square});return;}
   setSelectedPocket(null);setTargets([]);
  }
  if(selected!==null&&targets.includes(square)){
   const piece=position.board.get(selected);
   const promotes=piece?.role==='pawn'&&(square<8||square>=56);
   if(promotes&&piece){setPromotion({from:selected,to:square,color:piece.color});setSelected(null);setTargets([]);setNotice('Piyon terfi ettiğinde hangi taşı istediğini seç.');return;}
   commitMove({from:selected,to:square});return;
  }
  const piece=position.board.get(square);
  if(piece&&piece.color===position.turn){
   const legal=Array.from(position.dests(square));
   setSelected(square);setSelectedPocket(null);setTargets(legal);
   setNotice(squareName(square).toUpperCase()+' · '+legal.length+' yasal hedef');return;
  }
  setSelected(null);setTargets([]);
 };
 const boardDrag=useBoardDrag<number>((from,to)=>{if(finished||!position.dests(from).has(to))return;const piece=position.board.get(from);const promotes=piece?.role==='pawn'&&(to<8||to>=56);if(promotes&&piece){setPromotion({from,to,color:piece.color});setNotice('Piyon terfi ettiğinde hangi taşı istediğini seç.');return;}commitMove({from,to});},from=>{const piece=position.board.get(from);return Boolean(piece&&piece.color===position.turn&&!finished);});
 const choosePocket=(role:Role)=>{
  if(finished||!position.pockets||position.pockets[position.turn][role]<=0)return;
  setSelected(null);setSelectedPocket(role);setTargets(Array.from(position.dropDests()));setNotice(role+' taşı bırakılacak kareyi seç.');
 };
 const undo=()=>{
  const previous=past[past.length-1];if(!previous)return;
  setPosition(previous);setPast(current=>current.slice(0,-1));setHistory(current=>current.slice(0,-1));setSelected(null);setSelectedPocket(null);setTargets([]);setNotice('Son hamle geri alındı.');
 };
 const reset=()=>{
  setPosition(initialPosition(variant));setPast([]);setHistory([]);setSelected(null);setSelectedPocket(null);setPromotion(null);setTargets([]);setGameKey(k=>k+1);setNotice(variant==='chess960'?'Yeni rastgele Chess960 dizilimi hazır.':'Yeni varyant maçı hazır.');
 };
 const pocket=position.pockets?.[position.turn];
 const pieceSymbol=(role:Role,color:'white'|'black')=>GLYPHS[color+'_'+role];
 const completePromotion=(role:Role)=>{if(!promotion)return;commitMove({from:promotion.from,to:promotion.to,promotion:role});};
 return <main className="variant-page">
  <header className="variant-topbar"><button onClick={onExit} className="variant-back">← Ana sayfaya dön</button><div className="variant-brand">♞ CHECKMATE <em>ARENA</em></div><span className="variant-mode-label">VARYANT MODU</span></header>
  <div className="variant-content">
   <div className="variant-intro"><div><p className="eyebrow">YENİ KURALLAR · YENİ PLANLAR</p><h1>{info.name}</h1><p>{info.subtitle}</p></div><button onClick={()=>setOrientation(v=>v==='white'?'black':'white')} className="variant-secondary">⇅ Tahtayı çevir</button></div>
   <div className="variant-game-grid">
    <section className="variant-board-column">
     <div className="variant-player-row"><span className="variant-player-avatar">♚</span><div><b>Siyah</b><small>{position.turn==='black'?'Hamle sırası':'Yerel oyuncu'}</small></div><strong>{position.turn==='black'?'SIRA SİYAHDA':''}</strong></div>
     {variant==='crazyhouse'&&<div className="variant-pocket"><span>SIYAH YEDEKLER</span>{ROLE_ORDER.map(role=><button key={role} disabled={!position.pockets||position.pockets.black[role]===0||position.turn!=='black'} onClick={()=>choosePocket(role)} className={selectedPocket===role&&position.turn==='black'?'pocket-selected':''}>{pieceSymbol(role,'black')} <small>{position.pockets?.black[role]??0}</small></button>)}</div>}
     <div className="variant-board-frame"><div className="variant-board" key={gameKey}>{boardSquares.map(square=>{const piece=position.board.get(square),file=square%8,rank=Math.floor(square/8),light=(file+rank)%2===1;return <button key={square} className={'variant-square '+(light?'light':'dark')+(selected===square?' selected':'')+(targets.includes(square)||dropTargets.includes(square)?' target':'')} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;chooseSquare(square);}} aria-label={squareName(square)+(piece?' '+piece.color+' '+piece.role:'')}>{((orientation==='white'&&file===0)||(orientation==='black'&&file===7))&&<small className="variant-rank">{rank+1}</small>}{((orientation==='white'&&rank===0)||(orientation==='black'&&rank===7))&&<small className="variant-file">{FILES[file]}</small>}{piece&&<span {...boardDrag.pieceProps(square,piece.color===position.turn&&!finished)} className="variant-piece">{pieceSymbol(piece.role,piece.color)}</span>}{(targets.includes(square)||dropTargets.includes(square))&&!piece&&<i/>}</button>;})}</div>{promotion&&<div className="variant-promotion-overlay" role="dialog" aria-modal="true" aria-label="Terfi taşı seçimi"><div className="variant-promotion-card"><b>Piyon hangi taşa dönüşsün?</b><div className="variant-promotion-options">{(['queen','rook','bishop','knight'] as Role[]).map(role=><button key={role} type="button" aria-label={role==='queen'?'Vezir':role==='rook'?'Kale':role==='bishop'?'Fil':'At'} onClick={()=>completePromotion(role)}>{pieceSymbol(role,promotion.color)}</button>)}</div><button type="button" className="variant-promotion-cancel" onClick={()=>setPromotion(null)}>Vazgeç</button></div></div>}</div>
     {variant==='crazyhouse'&&<div className="variant-pocket"><span>BEYAZ YEDEKLER</span>{ROLE_ORDER.map(role=><button key={role} disabled={!position.pockets||position.pockets.white[role]===0||position.turn!=='white'} onClick={()=>choosePocket(role)} className={selectedPocket===role&&position.turn==='white'?'pocket-selected':''}>{pieceSymbol(role,'white')} <small>{position.pockets?.white[role]??0}</small></button>)}</div>}
     <div className="variant-player-row bottom"><span className="variant-player-avatar">♔</span><div><b>Beyaz</b><small>{position.turn==='white'?'Hamle sırası':'Yerel oyuncu'}</small></div><strong>{position.turn==='white'?'SIRA BEYAZDA':''}</strong></div>
    </section>
    <aside className="variant-info-panel"><div className="variant-status"><small>OYUN DURUMU</small><b>{status}</b></div><div className="variant-rules"><small>NASIL OYNANIR?</small><p>{info.rules}</p><b>HEDEF</b><p>{info.goal}</p>{variant==='3check'&&position.remainingChecks&&<p className="variant-counter">Kalan şah: Beyaz {position.remainingChecks.white} · Siyah {position.remainingChecks.black}</p>}</div><div className="variant-actions"><button onClick={reset} className="variant-primary">＋ Yeni oyun</button><button onClick={undo} disabled={!past.length} className="variant-secondary">↶ Geri al</button></div><div className="variant-move-history"><div><b>HAMLELER</b><small>{history.length} yarım hamle</small></div>{history.length?<ol>{history.map((san,index)=><li key={index}><span>{Math.floor(index/2)+1}{index%2===0?'.':'…'}</span>{san}</li>)}</ol>:<p>İlk hamle burada görünecek.</p>}</div><div className="variant-note">{notice}</div><p className="variant-disclaimer">Varyantlar bu cihazda iki kişi oynanır. Bu sürümde varyantlara karşı bilgisayar botu ve çevrimiçi eşleşme bulunmaz.</p></aside>
   </div>
  </div>
 </main>;
}
