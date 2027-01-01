import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { MASTER_GAMES } from './masterGames.mjs';

type MasterGame = (typeof MASTER_GAMES)[number];
const SAVED_KEY = 'veyra:study-library:saved-master-games:v1';
const NOTES_KEY = 'veyra:study-library:master-game-notes:v1';
function readSaved(): string[] { try { const value=JSON.parse(localStorage.getItem(SAVED_KEY)||'[]');return Array.isArray(value)?value.filter((id):id is string=>typeof id==='string'):[]; } catch { return []; } }
function readNotes(): Record<string,string> { try { const value=JSON.parse(localStorage.getItem(NOTES_KEY)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,string>:{}; } catch { return {}; } }

export default function MasterGamesCenter() {
  const [id,setId] = useState(MASTER_GAMES[0].id);
  const [ply,setPly] = useState(0);
  const [saved,setSaved] = useState<string[]>(readSaved);
  const [notes,setNotes] = useState<Record<string,string>>(readNotes);
  const [noteDraft,setNoteDraft] = useState('');
  const selected: MasterGame = MASTER_GAMES.find(item=>item.id===id) ?? MASTER_GAMES[0];
  const replay = useMemo(()=>{
    const game=new Chess();game.loadPgn(selected.pgn);
    const moves=game.history({verbose:true});
    const position=new Chess();
    for(const move of moves.slice(0,ply)) position.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})});
    return {game:position,moves,headers:game.header()};
  },[selected,ply]);
  const board=replay.game.board().flat();
  const toggleSaved=()=>{
    const next=saved.includes(id)?saved.filter(value=>value!==id):[...saved,id];
    setSaved(next);try{localStorage.setItem(SAVED_KEY,JSON.stringify(next));}catch{/* Keep the in-memory library usable. */}
  };
  const saveNote=()=>{
    const next={...notes,[id]:noteDraft.trim()};setNotes(next);
    try{localStorage.setItem(NOTES_KEY,JSON.stringify(next));}catch{/* Keep the current note visible for this session. */}
  };
  const download=()=>{
    const url=URL.createObjectURL(new Blob([selected.pgn+'\n'],{type:'application/x-chess-pgn;charset=utf-8'}));
    const anchor=document.createElement('a');anchor.href=url;anchor.download=selected.id+'.pgn';document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1200);
  };
  const files='abcdefgh';
  return <section className="master-games-center">
    <header><div><span>VEYRA CHESS · TARİHİ PARTİLER</span><h2>Büyükusta oyunları</h2><p>İki klasik partiyi hamle hamle incele, kritik fikirleri oku ve kendi çalışma kütüphanene kaydet.</p></div><b>{MASTER_GAMES.length} parti</b></header>
    <div className="master-games-layout">
      <nav aria-label="Tarihi satranç partileri">{MASTER_GAMES.map(item=><button type="button" key={item.id} className={id===item.id?'active':''} onClick={()=>{setId(item.id);setPly(0);setNoteDraft(notes[item.id]??'');}}><small>{item.year} · {item.event}</small><b>{item.title}</b><span>{item.white} – {item.black}</span></button>)}</nav>
      <div className="master-game-view">
        <div className="master-game-meta"><span>{selected.year} · {selected.event}</span><b>{selected.white} – {selected.black}</b><small>Sonuç: {selected.result}</small></div>
        <div className="master-game-board" role="grid" aria-label={selected.title+' tahtası'}>{board.map((piece,index)=>{const row=Math.floor(index/8),file=index%8,square=files[file]+(8-row);return <div role="gridcell" aria-label={square} key={square} className={(row+file)%2?'dark':'light'}>{piece&&<span className={piece.color==='w'?'white-piece':'black-piece'}>{({wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'} as Record<string,string>)[piece.color+piece.type]}</span>}</div>;})}</div>
        <div className="master-game-controls"><button type="button" onClick={()=>setPly(0)} disabled={!ply}>Başa dön</button><button type="button" onClick={()=>setPly(value=>Math.max(0,value-1))} disabled={!ply}>← Önceki</button><span>{ply}/{replay.moves.length} yarım hamle</span><button type="button" onClick={()=>setPly(value=>Math.min(replay.moves.length,value+1))} disabled={ply>=replay.moves.length}>Sonraki →</button></div>
        <div className="master-game-moves">{replay.moves.map((move,index)=><button type="button" key={index} className={index===ply-1?'active':''} onClick={()=>setPly(index+1)}>{Math.floor(index/2)+1}{index%2===0?'.':'…'} {move.san}</button>)}</div>
        <div className="master-game-annotation"><small>OYUN NOTU</small><b>{selected.annotations.filter(item=>ply>=item.ply).at(-1)?.title??'Açılış ve gelişim'}</b><p>{selected.annotations.filter(item=>ply>=item.ply).at(-1)?.text??'Hamleleri ilerlet. Taş gelişimini, merkez kontrolünü ve şah güvenliğini birlikte değerlendir.'}</p></div>
        <div className="master-game-library"><button type="button" onClick={toggleSaved}>{saved.includes(id)?'★ Kütüphanemden çıkar':'☆ Çalışma kütüphaneme kaydet'}</button><button type="button" onClick={download}>PGN indir</button><label>Bu parti için notun<textarea rows={3} maxLength={1600} value={noteDraft} onChange={event=>setNoteDraft(event.target.value)} placeholder="Kritik hamle, plan veya tekrar etmek istediğin fikir…"/></label><button type="button" onClick={saveNote}>Notu kaydet</button><small>{saved.length} kayıtlı klasik parti · Notlar bu cihazda saklanır.</small></div>
      </div>
    </div>
  </section>;
}
