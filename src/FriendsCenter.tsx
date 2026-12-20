import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import FriendSpectator from './FriendSpectator';
import './social.css';

type Player={id:string;username:string;display_name:string;rating_bullet:number;rating_blitz:number;rating_rapid:number;rating_classical:number;last_seen_at?:string|null};
type Relation={id:string;requester_id:string;addressee_id:string;status:'pending'|'accepted'|'declined'|'blocked';created_at:string};
type Challenge={id:string;challenger_id:string;opponent_id:string;status:string;time_control_seconds:number;increment_seconds:number;rated:boolean;created_at:string};
type FriendProfile={id:string;username:string;display_name:string;avatar_url:string|null;bio:string|null;rating_bullet:number;rating_blitz:number;rating_rapid:number;rating_classical:number;games_played:number;wins:number;draws:number;losses:number;created_at:string};
type FriendGame={id:string;my_result:'win'|'loss'|'draw';my_color:'white'|'black';result:string|null;termination:string|null;time_control_seconds:number;increment_seconds:number;rated:boolean;finished_at:string|null};
type TacticalHistory={id:string;puzzle_id:string;status:string;winner_id:string|null;created_at:string;finished_at:string|null;my_result:string};
type ProfileSnapshot={profile:FriendProfile;games:FriendGame[];tacticalHistory:TacticalHistory[]};
type LiveGame={id:string;white_player_id:string;black_player_id:string;status:string;current_fen:string;time_control_seconds:number;increment_seconds:number;white_clock_ms:number|null;black_clock_ms:number|null;started_at:string;last_move_at:string|null;rated:boolean};
type PrivateRoom={id:string;host_id:string;status:string;expires_at:string;time_control_seconds:number;increment_seconds:number;invite_code:string;invite_token:string;game_id?:string|null};
const TIMES=[{label:'1 + 0',seconds:60,increment:0},{label:'3 + 2',seconds:180,increment:2},{label:'5 + 3',seconds:300,increment:3},{label:'10 + 0',seconds:600,increment:0},{label:'15 + 10',seconds:900,increment:10}];
function errorText(error:unknown){return error instanceof Error?error.message:'İşlem tamamlanamadı.';}
export default function FriendsCenter({onBack}:{onBack:()=>void}){
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [relations,setRelations]=useState<Relation[]>([]),[challenges,setChallenges]=useState<Challenge[]>([]),[players,setPlayers]=useState<Player[]>([]),[liveGames,setLiveGames]=useState<LiveGame[]>([]);
 const [spectatorGameId,setSpectatorGameId]=useState<string|null>(null);
 const [privateRoom,setPrivateRoom]=useState<PrivateRoom|null>(null),[roomCodeInput,setRoomCodeInput]=useState(''),[roomActionBusy,setRoomActionBusy]=useState(false);
 const processedInvite=useRef(false),roomLaunched=useRef(false);
 const [username,setUsername]=useState(''),[timeIndex,setTimeIndex]=useState(1),[increment,setIncrement]=useState(2),[customSeconds,setCustomSeconds]=useState(300),[customMode,setCustomMode]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [selectedProfile,setSelectedProfile]=useState<ProfileSnapshot|null>(null),[profileLoading,setProfileLoading]=useState(false);
 const refresh=useCallback(async()=>{
  const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'social_snapshot'}});
  if(invokeError)throw invokeError;
  setRelations(data.relations??[]);setChallenges(data.challenges??[]);setPlayers(data.profiles??[]);setLiveGames(data.liveGames??[]);
 },[]);
 useEffect(()=>{let active=true;void supabase.auth.getSession().then(async({data})=>{if(!active)return;setSession(data.session);if(data.session){try{await refresh();}catch(e){setError(errorText(e));}}setLoading(false);});return()=>{active=false;};},[refresh]);
 useEffect(()=>{if(!session)return;try{const raw=sessionStorage.getItem('veyra:private-room');if(raw){const room=JSON.parse(raw) as PrivateRoom;if(room.host_id===session.user.id&&room.status==='waiting'&&Date.parse(room.expires_at)>Date.now())setPrivateRoom(room);else if(room.host_id!==session.user.id)sessionStorage.removeItem('veyra:private-room');}}catch{sessionStorage.removeItem('veyra:private-room');}},[session?.user.id]);

 useEffect(()=>{if(!session)return;const timer=window.setInterval(()=>{void refresh().catch(e=>setError(errorText(e)));},10000);return()=>window.clearInterval(timer);},[session,refresh]);
 useEffect(()=>{
  if(!session||processedInvite.current)return;
  const params=new URLSearchParams(window.location.hash.split('?')[1]??'');
  const token=params.get('room')??sessionStorage.getItem('veyra:pending-room-invite');
  if(!token)return;
  processedInvite.current=true;
  void joinPrivateRoom({invite_token:token});
 },[session?.user.id]);
 useEffect(()=>{
  if(!session||!privateRoom||privateRoom.status!=='waiting'||roomLaunched.current)return;
  let active=true;
  const check=async()=>{
   const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'private_room_snapshot',room_id:privateRoom.id}});
   if(!active)return;
   if(invokeError||data?.error){setError(errorText(invokeError??new Error(data?.error)));return;}
   const room=data.room as PrivateRoom;setPrivateRoom(current=>current?.id===room.id?{...current,...room}:current);
   if(room.status==='active'&&room.game_id){roomLaunched.current=true;sessionStorage.removeItem('veyra:private-room');sessionStorage.setItem('veyra-open-game-id',room.game_id);window.location.hash='#/online';}
  };
  void check();const timer=window.setInterval(()=>void check(),3000);
  return()=>{active=false;window.clearInterval(timer);};
 },[session?.user.id,privateRoom?.id,privateRoom?.status]);

 useEffect(()=>{if(!session)return;let active=true;const ping=()=>void supabase.functions.invoke('veyra-game-api',{body:{action:'presence_ping'}}).then(({error:invokeError})=>{if(active&&invokeError)setError(errorText(invokeError));}).catch(e=>{if(active)setError(errorText(e));});ping();const timer=window.setInterval(ping,20000);return()=>{active=false;window.clearInterval(timer);};},[session?.user.id]);
 async function act(action:string,payload:Record<string,unknown>={}){setBusy(true);setError('');setNotice('');try{const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action,...payload}});if(invokeError)throw invokeError;if(action==='send_friend_request')setNotice('@'+String(data.username??username)+' için arkadaşlık isteği gönderildi.');else if(action==='send_challenge')setNotice('Dereceli özel maç daveti gönderildi.');else if(action==='request_rematch')setNotice(data.already_pending?'Bu arkadaş için zaten bekleyen bir rövanş davetin var.':'Rövanş daveti gönderildi!');else if(action==='create_tactics_duel')setNotice(data.rematch?'Taktik rövanşı gönderildi!':'Taktik düellosu gönderildi.');else if(action==='respond_challenge'&&data.game_id){sessionStorage.setItem('veyra-open-game-id',data.game_id);window.location.hash='#/online';setNotice('Maç açılıyor…');}else setNotice('İşlem tamamlandı.');await refresh();if(selectedProfile)await openProfile(selectedProfile.profile.id);}catch(e){setError(errorText(e));}finally{setBusy(false);}}

 function roomInviteUrl(token:string){return window.location.origin+window.location.pathname+'#/friends?room='+encodeURIComponent(token);}
 async function createPrivateRoom(){
  const selected=customMode?{seconds:customSeconds,increment}:{seconds:TIMES[timeIndex].seconds,increment:TIMES[timeIndex].increment};
  setRoomActionBusy(true);setError('');setNotice('');
  try{
   const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'create_private_room',time_control_seconds:selected.seconds,increment_seconds:selected.increment}});
   if(invokeError)throw invokeError;if(data?.error)throw new Error(data.error);
   setPrivateRoom(data.room as PrivateRoom);try{sessionStorage.setItem('veyra:private-room',JSON.stringify(data.room));}catch{}setNotice('Özel oda oluşturuldu. Davet kodunu veya bağlantıyı arkadaşınla paylaş. Oda 30 dakika açık kalır.');
  }catch(e){setError(errorText(e));}finally{setRoomActionBusy(false);}
 }
 async function joinPrivateRoom(payload:{invite_code?:string;invite_token?:string}){
  setRoomActionBusy(true);setError('');setNotice('');
  try{
   const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'join_private_room',...payload}});
   if(invokeError)throw invokeError;if(data?.error)throw new Error(data.error);
   if(!data?.game_id)throw new Error('Sunucu maç kimliği döndürmedi.');
   sessionStorage.removeItem('veyra:pending-room-invite');
   sessionStorage.setItem('veyra-open-game-id',data.game_id);
   setNotice('Odaya katıldın. Maç açılıyor…');roomLaunched.current=true;window.location.hash='#/online';
  }catch(e){setError(errorText(e));}finally{setRoomActionBusy(false);}
 }
 async function copyRoomValue(value:string,label:string){
  try{await navigator.clipboard.writeText(value);setNotice(label+' panoya kopyalandı.');}
  catch{setError('Pano erişimi kullanılamadı. Metni seçip elle kopyalayabilirsin: '+value);}
 }
 async function cancelPrivateRoom(){
  if(!privateRoom)return;setRoomActionBusy(true);setError('');
  try{const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'cancel_private_room',room_id:privateRoom.id}});if(invokeError)throw invokeError;if(data?.error)throw new Error(data.error);setPrivateRoom(null);try{sessionStorage.removeItem('veyra:private-room');}catch{}setNotice('Özel oda iptal edildi.');}
  catch(e){setError(errorText(e));}finally{setRoomActionBusy(false);}
 }
 async function openProfile(userId:string){setProfileLoading(true);setError('');try{const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'social_profile_snapshot',user_id:userId}});if(invokeError)throw invokeError;setSelectedProfile(data as ProfileSnapshot);}catch(e){setError(errorText(e));setSelectedProfile(null);}finally{setProfileLoading(false);}}
 const me=session?.user.id;
 const profileMap=new Map(players.map(p=>[p.id,p]));
 const friends=relations.filter(r=>r.status==='accepted');
 const incoming=relations.filter(r=>r.status==='pending'&&r.addressee_id===me);
 const outgoing=relations.filter(r=>r.status==='pending'&&r.requester_id===me);
 const incomingChallenges=challenges.filter(c=>c.opponent_id===me);
 const outgoingChallenges=challenges.filter(c=>c.challenger_id===me);
 function challenge(player:Player){const selected=customMode?{seconds:customSeconds,increment}:{seconds:TIMES[timeIndex].seconds,increment:TIMES[timeIndex].increment};void act('send_challenge',{username:player.username,time_control_seconds:selected.seconds,increment_seconds:selected.increment});}
 return <main className="social-shell">
  <header className="social-header"><div><p className="social-kicker">VEYRA CHESS · TOPLULUK</p><h1>Arkadaşlar</h1><p>Oyuncu bul, arkadaşlık isteği gönder ve özel dereceli maç daveti oluştur.</p></div><button onClick={onBack}>← Geri</button></header>
  {loading?<div className="social-panel">Bağlantı kontrol ediliyor…</div>:!session?<div className="social-gate"><h2>Veyra hesabına giriş yap</h2><p>Özel oda davetine katılmak için hesabınla giriş yapmalısın. Davet bağlantın girişten sonra korunur.</p><button onClick={()=>{const token=new URLSearchParams(window.location.hash.split('?')[1]??'').get('room');if(token)sessionStorage.setItem('veyra:pending-room-invite',token);window.location.hash='#/online';}}>Giriş yapıp daveti aç →</button></div>:<>
   {error&&<div className="social-alert error">{error}</div>}{notice&&<div className="social-alert">{notice}</div>}
   {spectatorGameId&&<FriendSpectator gameId={spectatorGameId} onBack={()=>setSpectatorGameId(null)}/>}
   {profileLoading&&<section className="social-panel">Arkadaş profili yükleniyor…</section>}
   {selectedProfile&&<section className="social-profile-card">
    <div className="social-profile-top"><div className="social-avatar large">{selectedProfile.profile.display_name.slice(0,1).toUpperCase()}</div><div className="social-profile-identity"><small>VEYRA OYUNCU PROFİLİ</small><h2>{selectedProfile.profile.display_name}</h2><span>@{selectedProfile.profile.username}</span>{selectedProfile.profile.bio&&<p>{selectedProfile.profile.bio}</p>}</div><button className="quiet" onClick={()=>setSelectedProfile(null)}>Kapat</button></div>
    <div className="social-profile-ratings">
     <article><small>BULLET</small><b>{selectedProfile.profile.rating_bullet}</b></article>
     <article><small>BLITZ</small><b>{selectedProfile.profile.rating_blitz}</b></article>
     <article><small>RAPID</small><b>{selectedProfile.profile.rating_rapid}</b></article>
     <article><small>KLASİK</small><b>{selectedProfile.profile.rating_classical}</b></article>
    </div>
    <div className="social-profile-record">
     <article><small>OYUN</small><b>{selectedProfile.profile.games_played}</b></article>
     <article><small>GALİBİYET</small><b>{selectedProfile.profile.wins}</b></article>
     <article><small>BERABERLİK</small><b>{selectedProfile.profile.draws}</b></article>
     <article><small>MAĞLUBİYET</small><b>{selectedProfile.profile.losses}</b></article>
    </div>
    <div className="social-profile-history">
     <article className="social-profile-history-panel"><div className="social-panel-heading"><div><small>İKİLİ MAÇ GEÇMİŞİ</small><h3>Son karşılaşmalar</h3></div><span>{selectedProfile.games.length}</span></div>
      {selectedProfile.games.length?selectedProfile.games.map(game=><div className="social-history-row" key={game.id}><div><b>{game.time_control_seconds/60} dk + {game.increment_seconds} sn · {game.rated?'Dereceli':'Derecesiz'}</b><small>{game.finished_at?new Date(game.finished_at).toLocaleDateString('tr-TR'):'Tamamlandı'} · {game.my_color==='white'?'Beyaz':'Siyah'} · {game.termination??'Normal sonuç'}</small></div><strong className={game.my_result}>{game.my_result==='win'?'Galibiyet':game.my_result==='draw'?'Beraberlik':'Mağlubiyet'}</strong><button className="quiet" disabled={busy} onClick={()=>void act('request_rematch',{game_id:game.id})}>Rövanş</button></div>):<p className="social-empty">Henüz birlikte tamamlanmış maçınız yok.</p>}
     </article>
     <article className="social-profile-history-panel"><div className="social-panel-heading"><div><small>TAKTİK DÜELLOLARI</small><h3>Son düellolar</h3></div><span>{selectedProfile.tacticalHistory.length}</span></div>
      {selectedProfile.tacticalHistory.length?selectedProfile.tacticalHistory.map(duel=><div className="social-history-row" key={duel.id}><div><b>{duel.puzzle_id==='rook-mate'?'Kale matı':'Vezir matı'}</b><small>{new Date(duel.created_at).toLocaleDateString('tr-TR')}</small></div><strong className={duel.my_result==='win'?'win':duel.my_result==='loss'?'loss':''}>{duel.my_result==='win'?'Galibiyet':duel.my_result==='loss'?'Mağlubiyet':duel.my_result==='declined'?'Reddedildi':duel.my_result==='expired'?'Süresi doldu':'Bekliyor'}</strong>{duel.status==='completed'&&<button className="quiet" disabled={busy} onClick={()=>void act('create_tactics_duel',{source_duel_id:duel.id})}>Taktik rövanşı</button>}</div>):<p className="social-empty">Henüz taktik düellosu geçmişi yok.</p>}
     </article>
    </div>
   </section>}
   <section className="social-add-panel"><div><small>OYUNCU ARA</small><h2>Arkadaş ekle</h2><p>Veyra kullanıcı adını yaz. İstek karşı tarafça kabul edilmelidir.</p></div><form onSubmit={e=>{e.preventDefault();void act('send_friend_request',{username:username.trim()});}}><input value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={24} placeholder="Veyra kullanıcı adı" required/><button disabled={busy||!username.trim()}>İstek gönder</button></form></section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>GELEN İSTEKLER</small><h2>Arkadaşlık istekleri <span>{incoming.length}</span></h2></div></div>{incoming.length?incoming.map(r=>{const p=profileMap.get(r.requester_id);return <div className="social-player-row" key={r.id}><div className="social-avatar">♞</div><div className="social-player-name"><b>{p?.display_name??'Veyra oyuncusu'}</b><small>@{p?.username??'oyuncu'}</small></div><button disabled={busy} onClick={()=>void act('respond_friend_request',{request_id:r.id,accept:true})}>Kabul et</button><button className="quiet" disabled={busy} onClick={()=>void act('respond_friend_request',{request_id:r.id,accept:false})}>Reddet</button></div>;}):<p className="social-empty">Bekleyen istek yok.</p>}</section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>GÖNDERİLEN İSTEKLER</small><h2>Yanıt bekleyenler <span>{outgoing.length}</span></h2></div></div>{outgoing.length?outgoing.map(r=>{const p=profileMap.get(r.addressee_id);return <div className="social-player-row" key={r.id}><div className="social-player-name"><b>@{p?.username??'oyuncu'}</b><small>Arkadaşlık isteği gönderildi</small></div><span className="social-pending">Bekliyor</span></div>;}):<p className="social-empty">Gönderilmiş bekleyen istek yok.</p>}</section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>ARKADAŞ LİSTEN</small><h2>Arkadaşlar <span>{friends.length}</span></h2></div></div>{friends.length?friends.map(r=>{const id=r.requester_id===me?r.addressee_id:r.requester_id;const p=profileMap.get(id);const live=liveGames.find(g=>g.white_player_id===id||g.black_player_id===id);const online=!!p?.last_seen_at&&Date.now()-Date.parse(p.last_seen_at)<45000;return <div className="social-player-row" key={r.id}><div className="social-avatar">♟</div><div className="social-player-name"><b>{p?.display_name??'Veyra oyuncusu'}</b><small>@{p?.username??'oyuncu'} · Blitz {p?.rating_blitz??1200} · <span className={online?'friend-online':'friend-offline'}>{online?'● Çevrimiçi':'○ Çevrimdışı'}</span></small></div>{live&&<button className="friend-watch-button" onClick={()=>setSpectatorGameId(live.id)}>▶ Maçı izle</button>}<button className="quiet" disabled={busy||!p} onClick={()=>p&&void openProfile(p.id)}>Profili gör</button><button disabled={busy||!p} onClick={()=>p&&challenge(p)}>Dereceli davet</button></div>;}):<p className="social-empty">Henüz arkadaş eklemedin.</p>}</section>

   <section className="social-panel private-room-panel">
    <div className="social-panel-heading"><div><small>VEYRA PRIVATE ROOMS</small><h2>Özel oda oluştur</h2><p>Kod veya davet bağlantısıyla bir arkadaşını çağır. Bu maç derecesizdir.</p></div></div>
    {!privateRoom?<button className="private-room-create" disabled={roomActionBusy||busy} onClick={()=>void createPrivateRoom()}>{roomActionBusy?'Oda hazırlanıyor…':'＋ Özel oda oluştur'}</button>:<div className="private-room-invite">
      <div className="private-room-status"><b>{privateRoom.status==='active'?'Maç başladı':'Rakip bekleniyor'}</b><span>{privateRoom.status==='waiting'?'30 dakikalık davet süresi':'Oda aktif'}</span></div>
      <div className="private-room-code"><small>10 KARAKTERLİ ODA KODU</small><strong>{privateRoom.invite_code}</strong><button onClick={()=>void copyRoomValue(privateRoom.invite_code,'Oda kodu')}>Kodu kopyala</button></div>
      <div className="private-room-link"><small>PAYLAŞILABİLİR DAVET BAĞLANTISI</small><input readOnly value={roomInviteUrl(privateRoom.invite_token)} onFocus={e=>e.currentTarget.select()}/><button onClick={()=>void copyRoomValue(roomInviteUrl(privateRoom.invite_token),'Davet bağlantısı')}>Davet bağlantısını kopyala</button></div>
      <small className="private-room-expiry">Süre: {new Date(privateRoom.expires_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})} · Bağlantı tek kullanımlıktır.</small>
      {privateRoom.status==='waiting'&&<button className="quiet" disabled={roomActionBusy} onClick={()=>void cancelPrivateRoom()}>Odayı iptal et</button>}
    </div>}
    <div className="private-room-join"><label htmlFor="private-room-code">Oda koduyla katıl</label><div><input id="private-room-code" value={roomCodeInput} onChange={e=>setRoomCodeInput(e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g,'').slice(0,10))} maxLength={10} placeholder="Örn. 8KQ4M2X9AB"/><button disabled={roomActionBusy||roomCodeInput.length!==10} onClick={()=>void joinPrivateRoom({invite_code:roomCodeInput})}>Katıl →</button></div></div>
   </section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>CANLI MAÇLAR</small><h2>Arkadaşlarının maçları <span>{liveGames.length}</span></h2></div></div>{liveGames.length?liveGames.map(game=>{const white=profileMap.get(game.white_player_id),black=profileMap.get(game.black_player_id);return <div className="social-player-row" key={game.id}><div className="social-player-name"><b>{white?.display_name??'Beyaz'} vs {black?.display_name??'Siyah'}</b><small>{Math.floor(game.time_control_seconds/60)} dk + {game.increment_seconds} sn · {game.rated?'Dereceli':'Derecesiz'}</small></div><span className="friend-live-pill">● CANLI</span><button className="friend-watch-button" onClick={()=>setSpectatorGameId(game.id)}>Maçı izle →</button></div>;}):<p className="social-empty">Şu anda izlenebilecek arkadaş maçı yok.</p>}</section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>ÖZEL MAÇ AYARLARI</small><h2>Daveti kişiselleştir</h2><p>Arkadaşına gönderilecek maç puanlıdır.</p></div><button className="quiet" onClick={()=>setCustomMode(v=>!v)}>{customMode?'Hazır süreler':'Özel süre gir'}</button></div>
    {customMode?<div className="social-custom-fields"><label>Başlangıç süresi (saniye)<input type="number" min="10" max="86400" value={customSeconds} onChange={e=>setCustomSeconds(Math.max(10,Math.min(86400,Number(e.target.value))))}/></label><label>Hamle artışı (saniye)<input type="number" min="0" max="120" value={increment} onChange={e=>setIncrement(Math.max(0,Math.min(120,Number(e.target.value))))}/></label></div>:<div className="social-time-grid">{TIMES.map((t,i)=><button key={t.label} className={timeIndex===i?'active':''} onClick={()=>setTimeIndex(i)}>{t.label}</button>)}</div>}
   </section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>MAÇ DAVETLERİ</small><h2>Bekleyen davetler</h2></div></div>
    {incomingChallenges.map(c=>{const p=profileMap.get(c.challenger_id);return <div className="social-player-row" key={c.id}><div className="social-player-name"><b>@{p?.username??'oyuncu'} seni maça çağırıyor</b><small>{c.time_control_seconds}s + {c.increment_seconds}s · Dereceli</small></div><button disabled={busy} onClick={()=>void act('respond_challenge',{challenge_id:c.id,accept:true})}>Kabul et</button><button className="quiet" disabled={busy} onClick={()=>void act('respond_challenge',{challenge_id:c.id,accept:false})}>Reddet</button></div>;})}
    {outgoingChallenges.map(c=>{const p=profileMap.get(c.opponent_id);return <div className="social-player-row" key={c.id}><div className="social-player-name"><b>@{p?.username??'oyuncu'} daveti bekliyor</b><small>{c.time_control_seconds}s + {c.increment_seconds}s · Dereceli</small></div><span className="social-pending">Bekliyor</span></div>;})}
    {!challenges.length&&<p className="social-empty">Bekleyen davet yok.</p>}
   </section>
  </>}
  <p className="social-footnote">Arkadaşlık ve özel maç davetleri Veyra hesabıyla çalışır. Lichess ve Chess.com bağlantıları isteğe bağlıdır; harici hesap parolası istenmez.</p>
 </main>;
}
