import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import './social.css';

type Player={id:string;username:string;display_name:string;rating_bullet:number;rating_blitz:number;rating_rapid:number;rating_classical:number};
type Relation={id:string;requester_id:string;addressee_id:string;status:'pending'|'accepted'|'declined'|'blocked';created_at:string};
type Challenge={id:string;challenger_id:string;opponent_id:string;status:string;time_control_seconds:number;increment_seconds:number;rated:boolean;created_at:string};
const TIMES=[{label:'1 + 0',seconds:60,increment:0},{label:'3 + 2',seconds:180,increment:2},{label:'5 + 3',seconds:300,increment:3},{label:'10 + 0',seconds:600,increment:0},{label:'15 + 10',seconds:900,increment:10}];
function errorText(error:unknown){return error instanceof Error?error.message:'İşlem tamamlanamadı.';}
export default function FriendsCenter({onBack}:{onBack:()=>void}){
 const [session,setSession]=useState<Session|null>(null),[verified,setVerified]=useState(false),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [relations,setRelations]=useState<Relation[]>([]),[challenges,setChallenges]=useState<Challenge[]>([]),[players,setPlayers]=useState<Player[]>([]);
 const [username,setUsername]=useState(''),[timeIndex,setTimeIndex]=useState(1),[increment,setIncrement]=useState(2),[customSeconds,setCustomSeconds]=useState(300),[customMode,setCustomMode]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const refresh=useCallback(async()=>{
  const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'social_snapshot'}});
  if(invokeError)throw invokeError;
  setRelations(data.relations??[]);setChallenges(data.challenges??[]);setPlayers(data.profiles??[]);
 },[]);
 useEffect(()=>{let active=true;void supabase.auth.getSession().then(async({data})=>{if(!active)return;setSession(data.session);if(data.session){const {data:status,error:statusError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'get_linked_status'}});if(statusError){setError(errorText(statusError));setLoading(false);return;}setVerified(!!status.verified);if(status.verified){try{await refresh();}catch(e){setError(errorText(e));}}}setLoading(false);});return()=>{active=false;};},[refresh]);
 useEffect(()=>{if(!session||!verified)return;const timer=window.setInterval(()=>{void refresh().catch(e=>setError(errorText(e)));},10000);return()=>window.clearInterval(timer);},[session,verified,refresh]);
 async function act(action:string,payload:Record<string,unknown>={}){setBusy(true);setError('');setNotice('');try{const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action,...payload}});if(invokeError)throw invokeError;if(action==='send_friend_request')setNotice('@'+String(data.username??username)+' için arkadaşlık isteği gönderildi.');else if(action==='send_challenge')setNotice('Dereceli özel maç daveti gönderildi.');else if(action==='respond_challenge'&&data.game_id){sessionStorage.setItem('veyra-open-game-id',data.game_id);window.location.hash='#/online';setNotice('Maç açılıyor…');}else setNotice('İşlem tamamlandı.');await refresh();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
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
  {loading?<div className="social-panel">Bağlantı kontrol ediliyor…</div>:!session?<div className="social-gate"><h2>Veyra hesabına giriş yap</h2><p>Arkadaşlar ve davetler çevrim içi Veyra hesabında saklanır.</p><a href="#/online">Çevrim içi girişine git →</a></div>:!verified?<div className="social-gate"><h2>Doğrulanmış hesap gerekli</h2><p>Arkadaş ekleme ve özel maç davetleri, Lichess OAuth veya Chess.com sahipliği doğrulanmış Veyra hesaplarında açılır.</p><a href="#/accounts">Hesaplarını doğrula →</a></div>:<>
   {error&&<div className="social-alert error">{error}</div>}{notice&&<div className="social-alert">{notice}</div>}
   <section className="social-add-panel"><div><small>OYUNCU ARA</small><h2>Arkadaş ekle</h2><p>Veyra kullanıcı adını yaz. İstek karşı tarafça kabul edilmelidir.</p></div><form onSubmit={e=>{e.preventDefault();void act('send_friend_request',{username:username.trim()});}}><input value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={24} placeholder="Veyra kullanıcı adı" required/><button disabled={busy||!username.trim()}>İstek gönder</button></form></section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>GELEN İSTEKLER</small><h2>Arkadaşlık istekleri <span>{incoming.length}</span></h2></div></div>{incoming.length?incoming.map(r=>{const p=profileMap.get(r.requester_id);return <div className="social-player-row" key={r.id}><div className="social-avatar">♞</div><div className="social-player-name"><b>{p?.display_name??'Veyra oyuncusu'}</b><small>@{p?.username??'oyuncu'}</small></div><button disabled={busy} onClick={()=>void act('respond_friend_request',{request_id:r.id,accept:true})}>Kabul et</button><button className="quiet" disabled={busy} onClick={()=>void act('respond_friend_request',{request_id:r.id,accept:false})}>Reddet</button></div>;}):<p className="social-empty">Bekleyen istek yok.</p>}</section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>GÖNDERİLEN İSTEKLER</small><h2>Yanıt bekleyenler <span>{outgoing.length}</span></h2></div></div>{outgoing.length?outgoing.map(r=>{const p=profileMap.get(r.addressee_id);return <div className="social-player-row" key={r.id}><div className="social-player-name"><b>@{p?.username??'oyuncu'}</b><small>Arkadaşlık isteği gönderildi</small></div><span className="social-pending">Bekliyor</span></div>;}):<p className="social-empty">Gönderilmiş bekleyen istek yok.</p>}</section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>ARKADAŞ LİSTEN</small><h2>Arkadaşlar <span>{friends.length}</span></h2></div></div>{friends.length?friends.map(r=>{const id=r.requester_id===me?r.addressee_id:r.requester_id;const p=profileMap.get(id);return <div className="social-player-row" key={r.id}><div className="social-avatar">♟</div><div className="social-player-name"><b>{p?.display_name??'Veyra oyuncusu'}</b><small>@{p?.username??'oyuncu'} · Blitz {p?.rating_blitz??1200}</small></div><button disabled={busy||!p} onClick={()=>p&&challenge(p)}>Dereceli davet</button></div>;}):<p className="social-empty">Henüz arkadaş eklemedin.</p>}</section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>ÖZEL MAÇ AYARLARI</small><h2>Daveti kişiselleştir</h2><p>Arkadaşına gönderilecek maç puanlıdır.</p></div><button className="quiet" onClick={()=>setCustomMode(v=>!v)}>{customMode?'Hazır süreler':'Özel süre gir'}</button></div>
    {customMode?<div className="social-custom-fields"><label>Başlangıç süresi (saniye)<input type="number" min="10" max="86400" value={customSeconds} onChange={e=>setCustomSeconds(Math.max(10,Math.min(86400,Number(e.target.value))))}/></label><label>Hamle artışı (saniye)<input type="number" min="0" max="120" value={increment} onChange={e=>setIncrement(Math.max(0,Math.min(120,Number(e.target.value))))}/></label></div>:<div className="social-time-grid">{TIMES.map((t,i)=><button key={t.label} className={timeIndex===i?'active':''} onClick={()=>setTimeIndex(i)}>{t.label}</button>)}</div>}
   </section>
   <section className="social-panel"><div className="social-panel-heading"><div><small>MAÇ DAVETLERİ</small><h2>Bekleyen davetler</h2></div></div>
    {incomingChallenges.map(c=>{const p=profileMap.get(c.challenger_id);return <div className="social-player-row" key={c.id}><div className="social-player-name"><b>@{p?.username??'oyuncu'} seni maça çağırıyor</b><small>{c.time_control_seconds}s + {c.increment_seconds}s · Dereceli</small></div><button disabled={busy} onClick={()=>void act('respond_challenge',{challenge_id:c.id,accept:true})}>Kabul et</button><button className="quiet" disabled={busy} onClick={()=>void act('respond_challenge',{challenge_id:c.id,accept:false})}>Reddet</button></div>;})}
    {outgoingChallenges.map(c=>{const p=profileMap.get(c.opponent_id);return <div className="social-player-row" key={c.id}><div className="social-player-name"><b>@{p?.username??'oyuncu'} daveti bekliyor</b><small>{c.time_control_seconds}s + {c.increment_seconds}s · Dereceli</small></div><span className="social-pending">Bekliyor</span></div>;})}
    {!challenges.length&&<p className="social-empty">Bekleyen davet yok.</p>}
   </section>
  </>}
  <p className="social-footnote">Arkadaşlık ve özel maç özellikleri yalnızca Veyra hesabına sunucuda kaydedilmiş doğrulanmış Lichess veya Chess.com bağlantısı olan oyunculara açıktır. Harici hesap parolası istenmez.</p>
 </main>;
}
