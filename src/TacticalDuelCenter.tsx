import { useCallback, useEffect, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

type Player={id:string;username:string;display_name:string};
type Duel={id:string;challenger_id:string;opponent_id:string;puzzle_id:string;status:'pending'|'active'|'completed'|'declined'|'expired';winner_id:string|null;created_at:string;expires_at:string;puzzle?:{title:string;fen:string;goal:string}};
type DuelAward={award_key:string;period_key:string;earned_at:string};
type WeeklySnapshot={weekStart:string;leaderboard:{rank:number;user_id:string;username:string;display_name:string;points:number;wins:number;current_streak:number;best_streak:number}[];me:{weekly:{points:number;wins:number;current_streak:number;best_streak:number};allTime:{total_wins:number;current_streak:number;best_streak:number;total_points:number};awards:DuelAward[]}};
const AWARD_META:Record<string,{title:string;description:string;icon:string}>={first_win:{title:'İlk Zafer',description:'İlk düello galibiyetin.',icon:'♜'},wins_10:{title:'10 Zafer Kulübü',description:'Toplam 10 düello kazandın.',icon:'🏅'},wins_25:{title:'Usta Düellocu',description:'Toplam 25 düello kazandın.',icon:'♛'},wins_50:{title:'Düello Şampiyonu',description:'Toplam 50 düello kazandın.',icon:'👑'},streak_3:{title:'Alev Aldı',description:'Üst üste 3 galibiyet.',icon:'🔥'},streak_5:{title:'Durdurulamaz',description:'Üst üste 5 galibiyet.',icon:'⚡'},streak_10:{title:'Taktik Efsanesi',description:'Üst üste 10 galibiyet.',icon:'💎'},weekly_30:{title:'Haftanın Avcısı',description:'Bir haftada 30 puan.',icon:'🌟'},weekly_60:{title:'Hafta Ustası',description:'Bir haftada 60 puan.',icon:'🏆'}};
const FILES='abcdefgh';
const PIECES:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const errorText=(error:unknown)=>error instanceof Error?error.message:'İşlem tamamlanamadı.';

export default function TacticalDuelCenter(){
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [friends,setFriends]=useState<Player[]>([]),[duels,setDuels]=useState<Duel[]>([]);
 const [weekly,setWeekly]=useState<WeeklySnapshot|null>(null);
 const [username,setUsername]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [selected,setSelected]=useState<Square|null>(null),[targets,setTargets]=useState<Square[]>([]),[attemptMessage,setAttemptMessage]=useState('');
 const refresh=useCallback(async()=>{
  const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'tactics_duel_snapshot'}});
  if(invokeError)throw invokeError;
  setFriends(data.friends??[]);setDuels(data.duels??[]);setWeekly(data.weekly??null);
  const active=(data.duels??[]).find((duel:Duel)=>duel.status==='active');
 },[]);
 useEffect(()=>{let live=true;void supabase.auth.getSession().then(async({data})=>{if(!live)return;setSession(data.session);if(data.session){try{await refresh();}catch(e){setError(errorText(e));}}setLoading(false);});return()=>{live=false;};},[refresh]);
 useEffect(()=>{if(!session)return;const timer=window.setInterval(()=>{void refresh().catch(e=>setError(errorText(e)));},5000);return()=>window.clearInterval(timer);},[session,refresh]);
 const act=async(action:string,payload:Record<string,unknown>={})=>{
  setBusy(true);setError('');setNotice('');
  try{const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action,...payload}});if(invokeError)throw invokeError;
   if(action==='create_tactics_duel')setNotice('@'+data.username+' oyuncusuna taktik düellosu gönderildi.');
   else if(action==='respond_tactics_duel')setNotice(payload.accept?'Düello başladı! Aynı soruyu ilk çözen kazanır.':'Düello daveti reddedildi.');
   else if(action==='solve_tactics_duel')setAttemptMessage(data.correct?(data.won?'Doğru! Düelloyu kazandın: +3 puan ve seri galibiyetin güncellendi.':'Doğru hamle, ancak rakibin önce çözdü.'):'Bu hamle çözüm değil. Yeniden dene.');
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
 const boardDrag=useBoardDrag<Square>((from,to)=>{
  if(!game||busy||!active)return;
  const probe=new Chess(game.fen());
  try{const move=probe.move({from,to,promotion:'q'});if(move){setSelected(null);setTargets([]);void act('solve_tactics_duel',{duel_id:active.id,uci:move.from+move.to+(move.promotion??'')});}}catch{/* Ignore illegal drag moves. */}
 },from=>{const piece=game?.get(from);return Boolean(game&&piece&&piece.color===game.turn()&&!busy&&!!active);});
 if(loading)return <section className="tactics-duels"><p>Hesap kontrol ediliyor…</p></section>;
 if(!session)return <section className="tactics-duels"><div className="tactics-duel-hero"><small>VEYRA · ARKADAŞ DÜELLOLARI</small><h2>Arkadaşınla taktik kapışması</h2><p>Arkadaşlık hesabınla giriş yaparak özel düello gönderebilirsin.</p><a href="#/online">Veyra hesabına giriş yap →</a></div></section>;
 return <section className="tactics-duels">
  <div className="tactics-duel-hero"><div><small>VEYRA · ARKADAŞ DÜELLOLARI</small><h2>Aynı konum. İlk doğru hamle. 🏆</h2><p>Bir arkadaşına taktik sorusu gönder. İkiniz de aynı konumu çözün; doğru hamleyi ilk bulan düelloyu kazanır.</p></div><span>♞</span></div>
  {error&&<div className="tactics-duel-alert error">{error}</div>}{notice&&<div className="tactics-duel-alert">{notice}</div>}
  {weekly&&<section className="tactics-duel-scoreboard">
   <div className="tactics-duel-score-head"><div><small>HAFTALIK ARENA · {weekly.weekStart}</small><h3>Veyra Taktik Ligi</h3><p>Her galibiyet 3 puan kazandırır. Mağlubiyet seriyi sıfırlar.</p></div><span>🏆</span></div>
   <div className="tactics-duel-stats">
    <article><small>BU HAFTA</small><b>{weekly.me.weekly.points} <i>puan</i></b><span>{weekly.me.weekly.wins} galibiyet</span></article>
    <article><small>GÜNCEL SERİ</small><b>{weekly.me.allTime.current_streak} <i>♛</i></b><span>En iyi: {weekly.me.allTime.best_streak}</span></article>
    <article><small>TOPLAM GALİBİYET</small><b>{weekly.me.allTime.total_wins}</b><span>{weekly.me.allTime.total_points} toplam puan</span></article>
   </div>
   <div className="tactics-duel-score-columns">
    <article className="tactics-duel-panel"><div className="tactics-duel-heading"><div><small>BU HAFTANIN SIRALAMASI</small><h3>İlk 10 oyuncu</h3></div></div>
     {weekly.leaderboard.length?weekly.leaderboard.map(row=><div className={`tactics-duel-rank-row ${row.user_id===me?'mine':''}`} key={row.user_id}><b>{row.rank}</b><div><strong>@{row.username}</strong><small>{row.wins} galibiyet · {row.current_streak} seri</small></div><span>{row.points} puan</span></div>):<p className="tactics-duel-empty">Bu hafta henüz puan kazanan yok. İlk sırayı sen al!</p>}
    </article>
    <article className="tactics-duel-panel"><div className="tactics-duel-heading"><div><small>BAŞARIM KOLEKSİYONU</small><h3>Kazandığın ödüller</h3></div><b>{weekly.me.awards.length}</b></div>
     {weekly.me.awards.length?weekly.me.awards.map((award,index)=>{const meta=AWARD_META[award.award_key];return meta?<div className="tactics-duel-award" key={award.award_key+award.period_key}><span>{meta.icon}</span><div><strong>{meta.title}</strong><small>{meta.description}{award.period_key!=='all-time'?' · '+award.period_key:''}</small></div></div>:null;}):<p className="tactics-duel-empty">İlk ödülünü kazanmak için bir düello galibiyeti al!</p>}
    </article>
   </div>
  </section>}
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
   <div className="tactics-duel-board-wrap"><div className="tactics-duel-board">{squares.map((square,index)=>{const piece=game?.get(square);return <button type="button" key={square} aria-label={square} className={`tactics-square ${(Math.floor(index/8)+index%8)%2?'dark':'light'} ${selected===square?'selected':''} ${targets.includes(square)?'target':''}`} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;clickSquare(square);}}><span {...(piece?boardDrag.pieceProps(square,piece.color===game?.turn()&&!busy):{})}>{piece?PIECES[piece.color+piece.type]:''}</span></button>;})}</div><div className="tactics-duel-instructions"><b>Hamle sende!</b><p>Tahtada doğru mat hamlesini bul. Hamlen sunucuda doğrulanır; ilk doğru cevap kazanır.</p><p className="tactics-duel-feedback" aria-live="polite">{attemptMessage||'Bir taş seç, ardından hedef kareye dokun.'}</p><button className="secondary" disabled={busy} onClick={()=>{setSelected(null);setTargets([]);setAttemptMessage('');}}>Seçimi temizle</button></div></div>
  </article>}
  {finished.length>0&&<article className="tactics-duel-panel"><div className="tactics-duel-heading"><div><small>SONUÇLAR</small><h3>Son düellolar</h3></div></div>{finished.map(d=><div className="tactics-duel-row" key={d.id}><div><b>@{playerName(d.challenger_id===me?d.opponent_id:d.challenger_id)}</b><small>{d.status==='completed'?(d.winner_id===me?'Kazandın':'Rakibin kazandı'):d.status==='declined'?'Davet reddedildi':'Süresi doldu'}</small></div><span className="tactics-duel-status">{d.status==='completed'?(d.winner_id===me?'Galibiyet':'Mağlubiyet'):d.status==='declined'?'Reddedildi':'Sona erdi'}</span></div>)}</article>}
  <p className="tactics-duel-footnote">Haftalık puanlar pazartesi 00.00 UTC'de yenilenir. Galibiyet +3 puan, mağlubiyet 0 puan. Seri galibiyetler ve başarımlar hesabında saklanır. Aynı anda tek aktif düello oynanabilir.</p>
 </section>;
}
