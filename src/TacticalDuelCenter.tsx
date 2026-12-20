import { useCallback, useEffect, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

type Player={id:string;username:string;display_name:string};
type Duel={id:string;challenger_id:string;opponent_id:string;puzzle_id:string;status:'pending'|'active'|'completed'|'declined'|'expired';winner_id:string|null;created_at:string;expires_at:string;puzzle?:{title:string;fen:string;goal:string}};
const FILES='abcdefgh';
const PIECES:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const errorText=(error:unknown)=>error instanceof Error?error.message:'İşlem tamamlanamadı.';

export default function TacticalDuelCenter(){
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [friends,setFriends]=useState<Player[]>([]),[duels,setDuels]=useState<Duel[]>([]);
 const [username,setUsername]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [selected,setSelected]=useState<Square|null>(null),[targets,setTargets]=useState<Square[]>([]),[attemptMessage,setAttemptMessage]=useState('');
 const [boardFen,setBoardFen]=useState('');
 const refresh=useCallback(async()=>{
  const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'tactics_duel_snapshot'}});
  if(invokeError)throw invokeError;
  setFriends(data.friends??[]);setDuels(data.duels??[]);
  const active=(data.duels??[]).find((duel:Duel)=>duel.status==='active');
  if(active?.puzzle?.fen)setBoardFen(active.puzzle.fen);
  else setBoardFen('');
 },[]);
 useEffect(()=>{let live=true;void supabase.auth.getSession().then(async({data})=>{if(!live)return;setSession(data.session);if(data.session){try{await refresh();}catch(e){setError(errorText(e));}}setLoading(false);});return()=>{live=false;};},[refresh]);
 useEffect(()=>{if(!session)return;const timer=window.setInterval(()=>{void refresh().catch(e=>setError(errorText(e)));},5000);return()=>window.clearInterval(timer);},[session,refresh]);
 const act=async(action:string,payload:Record<string,unknown>={})=>{
  setBusy(true);setError('');setNotice('');
  try{const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action,...payload}});if(invokeError)throw invokeError;
   if(action==='create_tactics_duel')setNotice('@'+data.username+' oyuncusuna taktik düellosu gönderildi.');
   else if(action==='respond_tactics_duel')setNotice(payload.accept?'Düello başladı! Aynı soruyu ilk çözen kazanır.':'Düello daveti reddedildi.');
   else if(action==='solve_tactics_duel')setAttemptMessage(data.correct?(data.won?'Doğru! Düelloyu kazandın.':'Doğru hamle, ancak rakibin önce çözdü.'):'Bu hamle çözüm değil. Yeniden dene.');
   await refresh();
  }catch(e){setError(errorText(e));}finally{setBusy(false);}
 };
 const me=session?.user.id;
 const incoming=duels.filter(d=>d.status==='pending'&&d.opponent_id===me);
 const outgoing=duels.filter(d=>d.status==='pending'&&d.challenger_id===me);
 const active=duels.find(d=>d.status==='active');
 const finished=duels.filter(d=>['completed','declined','expired'].includes(d.status)).slice(0,8);
 const playerName=(id:string)=>friends.find(p=>p.id===id)?.username??'Veyra oyuncusu';
 const game=active?.puzzle?.fen?new Chess(active.puzzle.fen):null;
 const squares=Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square);
 const clickSquare=(square:Square)=>{
  if(!game||busy)return;
  if(selected&&targets.includes(square)){
   const probe=new Chess(game.fen());
   try{const move=probe.move({from:selected,to:square,promotion:'q'});if(move){setSelected(null);setTargets([]);void act('solve_tactics_duel',{duel_id:active!.id,uci:move.from+move.to+(move.promotion??'')});return;}}catch{/* Ignore illegal move. */}
  }
  const piece=game.get(square);
  if(piece&&piece.color===game.turn()){setSelected(square);setTargets(game.moves({square,verbose:true}).map(m=>m.to as Square));}
  else{setSelected(null);setTargets([]);}
 };
 if(loading)return <section className="tactics-duels"><p>Hesap kontrol ediliyor…</p></section>;
 if(!session)return <section className="tactics-duels"><div className="tactics-duel-hero"><small>VEYRA · ARKADAŞ DÜELLOLARI</small><h2>Arkadaşınla taktik kapışması</h2><p>Arkadaşlık hesabınla giriş yaparak özel düello gönderebilirsin.</p><a href="#/online">Veyra hesabına giriş yap →</a></div></section>;
 return <section className="tactics-duels">
  <div className="tactics-duel-hero"><div><small>VEYRA · ARKADAŞ DÜELLOLARI</small><h2>Aynı konum. İlk doğru hamle. 🏆</h2><p>Bir arkadaşına taktik sorusu gönder. İkiniz de aynı konumu çözün; doğru hamleyi ilk bulan düelloyu kazanır.</p></div><span>♞</span></div>
  {error&&<div className="tactics-duel-alert error">{error}</div>}{notice&&<div className="tactics-duel-alert">{notice}</div>}
  <div className="tactics-duel-create"><div><small>YENİ MÜCADELE</small><h3>Arkadaşına meydan oku</h3><p>Yalnızca kabul edilmiş Veyra arkadaşlarına gönderilebilir.</p></div><form onSubmit={e=>{e.preventDefault();void act('create_tactics_duel',{username:username.trim()});}}><input value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={24} placeholder="Arkadaşının kullanıcı adı" required/><button disabled={busy||!username.trim()}>Düello gönder</button></form></div>
  <div className="tactics-duel-columns">
   <article className="tactics-duel-panel"><div className="tactics-duel-heading"><div><small>GELEN DÜELLOLAR</small><h3>Yanıt bekleyenler</h3></div><b>{incoming.length}</b></div>
    {incoming.length?incoming.map(d=><div className="tactics-duel-row" key={d.id}><div><b>@{playerName(d.challenger_id)}</b><small>Bir taktik sorusunda seni bekliyor.</small></div><button disabled={busy} onClick={()=>void act('respond_tactics_duel',{duel_id:d.id,accept:true})}>Kabul et</button><button className="secondary" disabled={busy} onClick={()=>void act('respond_tactics_duel',{duel_id:d.id,accept:false})}>Reddet</button></div>):<p className="tactics-duel-empty">Yeni düello davetin yok.</p>}
   </article>
   <article className="tactics-duel-panel"><div className="tactics-duel-heading"><div><small>GÖNDERİLEN DÜELLOLAR</small><h3>Yanıt bekleyenler</h3></div><b>{outgoing.length}</b></div>
    {outgoing.length?outgoing.map(d=><div className="tactics-duel-row" key={d.id}><div><b>@{playerName(d.opponent_id)}</b><small>Davet gönderildi · 24 saat geçerli</small></div><span className="tactics-duel-status">Bekliyor</span></div>):<p className="tactics-duel-empty">Bekleyen gönderin yok.</p>}
   </article>
  </div>
  {active&&active.puzzle&&<article className="tactics-duel-live"><div className="tactics-duel-heading"><div><small>CANLI DÜELLO</small><h3>{playerName(active.challenger_id===me?active.opponent_id:active.challenger_id)} ile karşılaşma</h3><p>{active.puzzle.title} · {active.puzzle.goal}</p></div><span className="tactics-duel-status live">AKTİF</span></div>
   <div className="tactics-duel-board-wrap"><div className="tactics-duel-board">{squares.map((square,index)=>{const piece=game?.get(square);return <button type="button" key={square} aria-label={square} className={`tactics-square ${(Math.floor(index/8)+index%8)%2?'dark':'light'} ${selected===square?'selected':''} ${targets.includes(square)?'target':''}`} onClick={()=>clickSquare(square)}><span>{piece?PIECES[piece.color+piece.type]:''}</span></button>;})}</div><div className="tactics-duel-instructions"><b>Hamle sende!</b><p>Tahtada doğru mat hamlesini bul. Hamlen sunucuda doğrulanır; ilk doğru cevap kazanır.</p><p className="tactics-duel-feedback" aria-live="polite">{attemptMessage||'Bir taş seç, ardından hedef kareye dokun.'}</p><button className="secondary" disabled={busy} onClick={()=>{setSelected(null);setTargets([]);setAttemptMessage('');}}>Seçimi temizle</button></div></div>
  </article>}
  {finished.length>0&&<article className="tactics-duel-panel"><div className="tactics-duel-heading"><div><small>SONUÇLAR</small><h3>Son düellolar</h3></div></div>{finished.map(d=><div className="tactics-duel-row" key={d.id}><div><b>@{playerName(d.challenger_id===me?d.opponent_id:d.challenger_id)}</b><small>{d.status==='completed'?(d.winner_id===me?'Kazandın':'Rakibin kazandı'):d.status==='declined'?'Davet reddedildi':'Süresi doldu'}</small></div><span className="tactics-duel-status">{d.status==='completed'?(d.winner_id===me?'Galibiyet':'Mağlubiyet'):d.status==='declined'?'Reddedildi':'Sona erdi'}</span></div>)}</article>}
  <p className="tactics-duel-footnote">Düello puanları bu aşamada ayrı bir sıralamaya eklenmez. Sonuçlar Veyra hesabında saklanır; aynı anda tek aktif düello oynanabilir.</p>
 </section>;
}
