import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import './tournament.css';
import FriendSpectator from './FriendSpectator';
import { auditTournamentSnapshot } from './tournamentIntegrity.mjs';

type Tournament = {id:string;name:string;description:string;host_id:string;status:'registration'|'active'|'completed'|'cancelled';time_control_seconds:number;increment_seconds:number;max_players:number;rounds_total:number;current_round:number;check_in_round:number;check_in_opened_at:string|null;check_in_closes_at:string|null;created_at:string};
type Player = {tournament_id:string;user_id:string;score:number;buchholz:number;rating_snapshot:number;wins:number;draws:number;losses:number;byes:number;sonneborn_berger:number;progressive_score:number;color_balance:number;checked_in_round:number;checked_in_at:string|null;withdrawn_at:string|null;withdrawal_reason?:'voluntary'|'checkin_no_show'|null};
type Profile = {id:string;username:string;display_name:string;avatar_url:string|null};
type Match = {id:string;round_number:number;white_player_id:string|null;black_player_id:string|null;game_id:string|null;result:string|null;game_status?:string|null;game_result?:string|null;adjudication?:{host_id:string;result:string;reason_code:string;created_at:string}|null};
type SeasonStanding = {user_id:string;points:number;events:number;championships:number;podiums:number;profile:Profile|null};
type HallEntry = {user_id:string;tournament_id:string;placement:number;score:number;award_points:number;trophy:string;completed_at:string;profile:Profile|null;tournament:{id:string;name:string}|null};
type TournamentResult = {placement:number;score:number;buchholz:number;award_points:number;trophy:string;completed_at:string;season_key:string};
const errorText=(e:unknown)=>e instanceof Error?e.message:'İşlem tamamlanamadı.';
const clockLabel=(seconds:number,increment=0)=>seconds>=3600?Math.floor(seconds/3600)+' saat · +'+increment:Math.floor(seconds/60)+'+'+increment;
const adjudicationReasonLabel=(reason:string)=>({opponent_no_show:'Rakip gelmedi',connection_lost:'Bağlantı sorunu',technical_issue:'Teknik sorun',other:'Diğer'})[reason]??'Organizatör kararı';
export default function TournamentCenter(){
 const [session,setSession]=useState<Session|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [tournaments,setTournaments]=useState<Tournament[]>([]),[selected,setSelected]=useState<Tournament|null>(null);
 const [players,setPlayers]=useState<Player[]>([]),[profiles,setProfiles]=useState<Profile[]>([]),[matches,setMatches]=useState<Match[]>([]);
 const [seasonKey,setSeasonKey]=useState(''),[seasonStandings,setSeasonStandings]=useState<SeasonStanding[]>([]),[hallOfFame,setHallOfFame]=useState<HallEntry[]>([]),[tournamentResults,setTournamentResults]=useState<TournamentResult[]>([]);
 const [myMatch,setMyMatch]=useState<{round_number:number;game_id:string;game?:{status:string;result:string|null}}|null>(null);
 const [spectatingGameId,setSpectatingGameId]=useState<string|null>(null);
  const [adjudicationMatchId,setAdjudicationMatchId]=useState<string|null>(null),[adjudicationResult,setAdjudicationResult]=useState('1-0'),[adjudicationReason,setAdjudicationReason]=useState('opponent_no_show');
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [name,setName]=useState('Veyra Swiss Cup'),[description,setDescription]=useState(''),[seconds,setSeconds]=useState(300),[increment,setIncrement]=useState(2),[maxPlayers,setMaxPlayers]=useState(32),[rounds,setRounds]=useState(5);
 const call=useCallback(async(action:string,extra:Record<string,unknown>={})=>{
   const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action,...extra}});
   if(invokeError)throw invokeError;
   if(data?.error)throw new Error(data.error);
   return data;
 },[]);
 const load=useCallback(async(id?:string,quiet=false)=>{
   if(!quiet)setLoading(true);setError('');
   try{
     const data=await call(session?.user.is_anonymous?'tournament_public_snapshot':'tournament_snapshot',id?{tournament_id:id}:{});
     setTournaments(data.tournaments??[]);
     setSeasonKey(data.season_key??'');setSeasonStandings(data.season_standings??[]);setHallOfFame(data.hall_of_fame??[]);
     if(id&&data.tournament){
       setSelected(data.tournament);setPlayers(data.players??[]);setProfiles(data.profiles??[]);setMatches(data.matches??[]);setTournamentResults(data.tournament_results??[]);
       if(session?.user.is_anonymous)setMyMatch(null);
       else {const mine=await call('tournament_my_match',{tournament_id:id});setMyMatch(mine.match??null);}
     }else{setSelected(null);setPlayers([]);setProfiles([]);setMatches([]);setMyMatch(null);setTournamentResults([]);}
   }catch(e){setError(errorText(e));}
   finally{if(!quiet)setLoading(false);}
 },[call,session?.user.id]);
 useEffect(()=>{let alive=true;const initialize=async()=>{const {data,error}=await supabase.auth.getSession();if(!alive)return;if(error){setError(error.message);setLoading(false);return;}if(data.session){setSession(data.session);setLoading(false);return;}const {data:guest,error:guestError}=await supabase.auth.signInAnonymously();if(!alive)return;if(guestError){setError('Turnuvaları görüntülemek için geçici misafir oturumu açılamadı.');setLoading(false);return;}setSession(guest.session);setLoading(false);};void initialize();const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>setSession(next));return()=>{alive=false;subscription.unsubscribe();};},[]);
 const isGuest=!!session?.user.is_anonymous;
 useEffect(()=>{if(session)void load();else{setTournaments([]);setLoading(false);}},[session,load]);
 useEffect(()=>{
   if(!session)return;
   const timer=window.setInterval(()=>{void load(selected?.id,true);},selected?.status==='active'?12000:30000);
   return()=>window.clearInterval(timer);
 },[session?.user.id,selected?.id,selected?.status,load]);
 const profileMap=useMemo(()=>new Map(profiles.map(p=>[p.id,p])),[profiles]);
 const registered=!!session&&players.some(p=>p.user_id===session.user.id);
 const myPlayer=players.find(p=>p.user_id===session?.user.id);
 const nextRound=(selected?.current_round??0)+1;
 const checkinOpen=!!selected?.check_in_opened_at&&selected.check_in_round===nextRound&&!!selected.check_in_closes_at&&Date.now()<Date.parse(selected.check_in_closes_at);
 const checkinExpired=!!selected?.check_in_opened_at&&selected.check_in_round===nextRound&&!!selected.check_in_closes_at&&Date.now()>=Date.parse(selected.check_in_closes_at);
 const checkedInCount=players.filter(p=>!p.withdrawn_at&&p.checked_in_round===nextRound&&!!p.checked_in_at).length;
 const myCheckedIn=!!myPlayer&&!myPlayer.withdrawn_at&&myPlayer.checked_in_round===nextRound&&!!myPlayer.checked_in_at;
 const host=!!session&&selected?.host_id===session.user.id;
 const integrityAudit=useMemo(()=>selected?auditTournamentSnapshot({tournament:selected,players,matches}):{valid:true,issues:[],warnings:[],standings:[]},[selected,players,matches]);
 async function act(action:string,extra:Record<string,unknown>,success:string,refreshId?:string):Promise<boolean>{
    setBusy(true);setError('');setNotice('');
    try{await call(action,extra);setNotice(success);await load(refreshId);return true;}
    catch(e){setError(errorText(e));return false;}
    finally{setBusy(false);}
  }
 async function create(event:FormEvent){
   event.preventDefault();setBusy(true);setError('');setNotice('');
   try{const result=await call('tournament_create',{name,description,time_control_seconds:seconds,increment_seconds:increment,max_players:maxPlayers,rounds_total:rounds});setNotice('Turnuva oluşturuldu. Oyuncular kaydolabilir.');await load(result.tournament.id);}
   catch(e){setError(errorText(e));}finally{setBusy(false);}
 }
 function openGame(gameId:string){window.location.hash='/online?game='+encodeURIComponent(gameId);}
 return <main className="tournament-shell">
  <header className="tournament-header"><div><p className="tournament-kicker">VEYRA CHESS · COMPETITIVE CIRCUIT</p><h1>Turnuvalar</h1><p>İsviçre sistemiyle eşleş, gerçek rakiplerle oyna ve puan tablosunda yüksel.</p></div><div className="tournament-emblem">♜</div></header>
  {error&&<div className="tournament-alert error" role="alert">{error}</div>}{notice&&<div className="tournament-alert" role="status">{notice}</div>}
  {!session?<section className="tournament-panel tournament-gate"><h2>Turnuva verisi yüklenemedi</h2><p>Turnuva listesini görüntülemek için çevrim içi misafir oturumu gerekir. Hesap oluşturman gerekmez.</p><a href="#/online">Misafir oturumunu başlat →</a></section>:<>
   {isGuest&&<section className="tournament-panel tournament-public-note"><p className="tournament-kicker">AÇIK İZLEYİCİ ERİŞİMİ</p><h2>Turnuvaları misafir olarak keşfet</h2><p>Turnuva listelerini, puan tablolarını ve devam eden maçları misafir olarak görüntüleyebilirsin. Kalıcı hesap sistemi kaldırıldığı için turnuvaya katılım ve turnuva oluşturma şu anda kapalıdır.</p></section>}
   {!isGuest&&<section className="tournament-create">
    <div><p className="tournament-kicker">KENDİ ORGANİZASYONUN</p><h2>Turnuva oluştur</h2><p>Bir turnuva sahibi ol; arkadaşlarını ve Veyra oyuncularını aynı tabloda buluştur.</p></div>
    <form onSubmit={create}>
     <label>Turnuva adı<input value={name} onChange={e=>setName(e.target.value)} minLength={4} maxLength={48} required/></label>
     <label>Açıklama<input value={description} onChange={e=>setDescription(e.target.value)} maxLength={240} placeholder="İsteğe bağlı turnuva açıklaması"/></label>
     <div className="tournament-fields">
      <label>Süre kontrolü<select value={seconds} onChange={e=>setSeconds(Number(e.target.value))}><option value={60}>1+0 · Bullet</option><option value={180}>3+2 · Blitz</option><option value={300}>5+2 · Blitz</option><option value={600}>10+0 · Rapid</option><option value={900}>15+10 · Rapid</option></select></label>
      <label>Hamle artışı<select value={increment} onChange={e=>setIncrement(Number(e.target.value))}><option value={0}>0 saniye</option><option value={2}>2 saniye</option><option value={3}>3 saniye</option><option value={5}>5 saniye</option><option value={10}>10 saniye</option></select></label>
      <label>Oyuncu sınırı<select value={maxPlayers} onChange={e=>setMaxPlayers(Number(e.target.value))}><option value={8}>8 oyuncu</option><option value={16}>16 oyuncu</option><option value={32}>32 oyuncu</option><option value={64}>64 oyuncu</option><option value={128}>128 oyuncu</option></select></label>
      <label>Tur sayısı<select value={rounds} onChange={e=>setRounds(Number(e.target.value))}><option value={3}>3 tur</option><option value={4}>4 tur</option><option value={5}>5 tur</option><option value={6}>6 tur</option><option value={7}>7 tur</option><option value={8}>8 tur</option><option value={9}>9 tur</option></select></label>
     </div>
     <button className="tournament-primary" disabled={busy}>{busy?'Oluşturuluyor…':'♜ Turnuvayı oluştur'}</button>
    </form>
   </section>}
   {selected?<section className="tournament-detail">
    <div className="tournament-detail-top"><button className="tournament-back" onClick={()=>{setSelected(null);void load();}}>← Turnuva listesi</button><span className={'tournament-status '+selected.status}>{selected.status==='registration'?'KAYIT AÇIK':selected.status==='active'?'DEVAM EDİYOR':selected.status==='completed'?'TAMAMLANDI':'İPTAL'}</span></div>
    {!integrityAudit.valid&&<div className="tournament-alert error" role="alert"><b>Turnuva bütünlüğü uyarısı</b><ul>{integrityAudit.issues.map((issue,index)=><li key={index}>{issue}</li>)}</ul><small>Bu kontrol yalnızca sunucu verisini denetler; maç veya puan kaydını otomatik değiştirmez.</small></div>}
    {integrityAudit.warnings.length>0&&<div className="tournament-alert" role="status"><b>Tur planı uyarısı</b><ul>{integrityAudit.warnings.map((warning,index)=><li key={index}>{warning}</li>)}</ul></div>}
    <div className="tournament-detail-heading"><div><p className="tournament-kicker">VEYRA SWISS · {clockLabel(selected.time_control_seconds,selected.increment_seconds)}</p><h2>{selected.name}</h2><p>{selected.description||'Açıklama eklenmemiş.'}</p></div><div className="tournament-round-card"><small>MEVCUT TUR</small><b>{selected.current_round}/{selected.rounds_total}</b></div></div>
    <div className="tournament-actions">
     {selected.status==='registration'&&!selected.check_in_opened_at&&!registered&&<button className="tournament-primary" disabled={busy||players.length>=selected.max_players} onClick={()=>void act('tournament_join',{tournament_id:selected.id},'Turnuvaya kaydoldun.',selected.id)}>Turnuvaya katıl</button>}
     {selected.status==='registration'&&registered&&!host&&!myPlayer?.withdrawn_at&&<button className="tournament-secondary" disabled={busy} onClick={()=>void act('tournament_leave',{tournament_id:selected.id},'Turnuvadan ayrıldın.',selected.id)}>Kaydı iptal et</button>}
     {selected.status==='active'&&registered&&!host&&!myPlayer?.withdrawn_at&&<button className="tournament-secondary" disabled={busy} onClick={()=>{if(window.confirm('Turnuvadan çekilmek istediğine emin misin? Önceki sonuçların ve devam eden turun eşleşmen korunur; sonraki turlara katılmazsın.'))void act('tournament_withdraw',{tournament_id:selected.id},'Turnuvadan çekildin. Mevcut turun eşleşmesi korunuyor; çekilme sonraki turdan itibaren geçerli.',selected.id);}}>Turnuvadan çekil</button>}
     {host&&['registration','active'].includes(selected.status)&&(!selected.check_in_opened_at||selected.check_in_round!==nextRound||(checkinExpired&&checkedInCount<4))&&<button className="tournament-primary" disabled={busy||players.filter(p=>!p.withdrawn_at).length<4} onClick={()=>void act('tournament_open_checkin',{tournament_id:selected.id},checkinExpired?'Yeni check-in penceresi açıldı.':'90 saniyelik check-in başladı.',selected.id)}>⏱ {checkinExpired?'Check-in’i yeniden aç':`Tur ${nextRound} check-in aç`}</button>}
     {checkinOpen&&registered&&!myPlayer?.withdrawn_at&&!myCheckedIn&&<button className="tournament-primary" disabled={busy} onClick={()=>void act('tournament_checkin',{tournament_id:selected.id},'Katılımın onaylandı.',selected.id)}>✓ Bu tur için katılımı onayla</button>}
     {checkinOpen&&myCheckedIn&&<span className="tournament-checkin-note">✓ Katılım onaylandı · {Math.max(0,Math.ceil((Date.parse(selected.check_in_closes_at!)-Date.now())/1000))} sn kaldı</span>}
     {checkinExpired&&host&&<button className="tournament-primary" disabled={busy||checkedInCount<4} onClick={()=>void act('tournament_start_round',{tournament_id:selected.id},'Check-in tamamlandı, eşleşmeler oluşturuldu.',selected.id)}>♜ {nextRound}. turu eşleştir ({checkedInCount} hazır)</button>}
     {myPlayer?.withdrawn_at&&<span className="tournament-checkin-note withdrawn">{myPlayer.withdrawal_reason==='checkin_no_show'?'Bu tur için check-in süresinde katılımını onaylamadığın için eşleştirmeden çıkarıldın. Önceki sonuçların korundu.':myPlayer.withdrawal_reason==='voluntary'?'Turnuvadan kendi isteğinle çekildin. Önceki sonuçların ve başlamış turun eşleşmen korunur; sonraki turlarda eşleştirilmezsin.':'Turnuva kaydın çekilmiş olarak işaretlendi. Önceki sonuçların korunur; sonraki turlarda eşleştirilmezsin.'}</span>}
     {registered&&myMatch?.game_id&&myMatch.game?.status==='in_progress'&&<button className="tournament-play" onClick={()=>openGame(myMatch.game_id)}>♟ Tur {myMatch.round_number} maçına git</button>}
    </div>
    <div className="tournament-columns"><section className="tournament-panel"><div className="tournament-section-title"><h3>PUAN TABLOSU</h3><span>{players.length}/{selected.max_players} oyuncu</span></div><div className="tournament-table-wrap"><table className="tournament-table"><thead><tr><th>#</th><th>Oyuncu</th><th>Puan</th><th>Buchholz</th><th>S-B</th><th>İlerleme</th><th>Renk</th><th>W-D-L</th><th>Durum</th></tr></thead><tbody>{players.map((p,index)=>{const player=profileMap.get(p.user_id);const ready=!p.withdrawn_at&&p.checked_in_round===nextRound&&!!p.checked_in_at;return <tr key={p.user_id} className={p.user_id===session.user.id?'mine':''}><td>{index+1}</td><td><b>{player?.display_name??'Veyra oyuncusu'}</b><small>@{player?.username??'oyuncu'}{p.user_id===selected.host_id?' · ORGANİZATÖR':''}</small></td><td className="tournament-score">{Number(p.score).toFixed(1)}</td><td>{Number(p.buchholz).toFixed(1)}</td><td>{Number(p.sonneborn_berger??0).toFixed(1)}</td><td>{Number(p.progressive_score??0).toFixed(1)}</td><td>{Number(p.color_balance??0)>0?'+':''}{Number(p.color_balance??0)}</td><td>{p.wins}-{p.draws}-{p.losses}</td><td><span className={p.withdrawn_at?'tournament-player-status withdrawn':ready?'tournament-player-status ready':'tournament-player-status'}>{p.withdrawn_at?'ÇEKİLDİ':ready?'HAZIR':'BEKLİYOR'}</span></td></tr>;})}</tbody></table>{!players.length&&<p className="tournament-empty">Henüz kayıtlı oyuncu yok.</p>}</div></section>
     <section className="tournament-panel"><div className="tournament-section-title"><h3>CANLI TUR VE EŞLEŞMELER</h3><span>{matches.filter(m=>m.game_status==='in_progress').length} canlı · {matches.length} toplam</span></div>{Array.from({length:selected.current_round},(_,i)=>i+1).map(round=><div className="tournament-round" key={round}><b>Tur {round}</b>{matches.filter(m=>m.round_number===round).map(m=>{const white=profileMap.get(m.white_player_id??'')?.display_name??'—';const black=profileMap.get(m.black_player_id??'')?.display_name??'BYE';return <div className="tournament-match" key={m.id}><span>{white} <i>vs</i> {black}</span><strong>{m.result==='bye'?'+1 BYE':m.game_status==='completed'?(m.game_result??'Tamamlandı'):m.game_status==='in_progress'?'Canlı maç':'Bekliyor'}</strong>{m.game_id&&(m.white_player_id===session.user.id||m.black_player_id===session.user.id)?<button onClick={()=>openGame(m.game_id!)}>Aç</button>:null}{(registered||host||isGuest)&&m.game_id&&m.game_status==='in_progress'&&m.white_player_id!==session.user.id&&m.black_player_id!==session.user.id?<button onClick={()=>setSpectatingGameId(m.game_id!)}>Canlı izle</button>:null}{m.adjudication?<small className="tournament-adjudication-record">Organizatör kararı · {adjudicationReasonLabel(m.adjudication.reason_code)} · {new Date(m.adjudication.created_at).toLocaleString('tr-TR')}</small>:null}{host&&m.game_id&&m.game_status==='in_progress'?<button className="tournament-adjudication-open" disabled={busy} onClick={()=>{setAdjudicationMatchId(adjudicationMatchId===m.id?null:m.id);setAdjudicationResult('1-0');setAdjudicationReason('opponent_no_show');}}>Sonuç kararı…</button>:null}{host&&adjudicationMatchId===m.id&&m.game_status==='in_progress'?<div className="tournament-adjudication-form"><label>Maç sonucu<select value={adjudicationResult} onChange={e=>setAdjudicationResult(e.target.value)} disabled={busy}><option value="1-0">Beyaz kazandı</option><option value="0-1">Siyah kazandı</option><option value="1/2-1/2">Berabere</option></select></label><label>Karar nedeni<select value={adjudicationReason} onChange={e=>setAdjudicationReason(e.target.value)} disabled={busy}><option value="opponent_no_show">Rakip gelmedi</option><option value="connection_lost">Bağlantı sorunu</option><option value="technical_issue">Teknik sorun</option><option value="other">Diğer</option></select></label><button disabled={busy} onClick={()=>void act('tournament_adjudicate_match',{match_id:m.id,result:adjudicationResult,reason_code:adjudicationReason},'Organizatör kararı ve gerekçesi kaydedildi.',selected.id).then(ok=>{if(ok)setAdjudicationMatchId(null);})}>Kararı kaydet</button><button type="button" className="tournament-adjudication-cancel" disabled={busy} onClick={()=>setAdjudicationMatchId(null)}>İptal</button></div>:null}</div>;})}</div>)}{!matches.length&&<p className="tournament-empty">Turnuva başlayınca eşleşmeler burada görünecek.</p>}</section></div>{spectatingGameId&&<FriendSpectator gameId={spectatingGameId} onBack={()=>setSpectatingGameId(null)} readOnly={isGuest}/>}
    {tournamentResults.length>0&&<section className="tournament-panel tournament-result-panel"><div className="tournament-section-title"><h3>RESMÎ TURNUVA SONUCU</h3><span>{tournamentResults[0].season_key} sezonu</span></div>{tournamentResults.map(result=><div className="tournament-result-row" key={result.placement}><b>#{result.placement}</b><span>{result.trophy==='champion'?'Şampiyon':result.trophy==='silver'?'İkincilik':result.trophy==='bronze'?'Üçüncülük':'Katılımcı'}</span><strong>{result.award_points} sezon puanı</strong></div>)}</section>}<p className="tournament-footnote">Her turdan önce organizatör 90 saniyelik check-in açar. Süre bitince yalnızca katılımını onaylayan oyuncular eşleşir; gelmeyenlerin kaydı silinmez, çekilmiş olarak işaretlenir ve önceki sonuçları korunur. Puanlama: galibiyet 1, beraberlik ½, mağlubiyet 0. Buchholz, rakiplerinin toplam puanıdır. Eşleştirme puan farkını, önceki rakipleri, renk dengesini ve BYE geçmişini birlikte değerlendirir. Yarım kalan maçlarda organizatör açıkça galibiyet veya beraberlik kararı verebilir; otomatik sonuç atanmaz. Sistem FIDE Dutch eşleştirme sertifikası iddiasında bulunmaz. Turnuva maçları derecesizdir; genel Blitz/Rapid puanını değiştirmez.</p>
   </section>:<section className="tournament-list-section"><section className="tournament-season-grid">
    <section className="tournament-panel"><div className="tournament-section-title"><div><p className="tournament-kicker">SEZON {seasonKey}</p><h3>SEZON LİDERLİĞİ</h3></div><span>Turnuva puanları</span></div>
     {seasonStandings.length?<div className="tournament-season-list">{seasonStandings.slice(0,10).map((entry,index)=><div className="tournament-season-row" key={entry.user_id}><b className="tournament-season-rank">{index+1}</b><span><strong>{entry.profile?.display_name??'Veyra oyuncusu'}</strong><small>{entry.championships} şampiyonluk · {entry.podiums} podyum · {entry.events} turnuva</small></span><b className="tournament-season-points">{entry.points} P</b></div>)}</div>:<p className="tournament-empty">Bu sezon henüz puan kazanan oyuncu yok. İlk turnuvayı başlat!</p>}
    </section>
    <section className="tournament-panel"><div className="tournament-section-title"><div><p className="tournament-kicker">VEYRA ONUR LİSTESİ</p><h3>ŞAMPİYONLAR</h3></div><span>Son kazananlar</span></div>
     {hallOfFame.length?<div className="tournament-season-list">{hallOfFame.slice(0,8).map(entry=><div className="tournament-season-row" key={entry.tournament_id+entry.user_id}><b className="tournament-season-medal">♛</b><span><strong>{entry.profile?.display_name??'Veyra şampiyonu'}</strong><small>{entry.tournament?.name??'Turnuva'} · {new Date(entry.completed_at).toLocaleDateString('tr-TR')}</small></span><b className="tournament-season-points">+{entry.award_points} P</b></div>)}</div>:<p className="tournament-empty">İlk turnuva şampiyonunu bekliyoruz.</p>}
    </section>
   </section><div className="tournament-section-title"><div><p className="tournament-kicker">AÇIK ORGANİZASYONLAR</p><h2>Turnuva keşfet</h2></div><button className="tournament-refresh" onClick={()=>void load()} disabled={loading}>↻ Yenile</button></div>
    {loading?<p className="tournament-empty">Turnuvalar yükleniyor…</p>:tournaments.length?<div className="tournament-list">{tournaments.map(t=><article className="tournament-card" key={t.id}><div className="tournament-card-icon">♜</div><div className="tournament-card-main"><span className={'tournament-status '+t.status}>{t.status==='registration'?'KAYIT AÇIK':t.status==='active'?'DEVAM EDİYOR':t.status==='completed'?'TAMAMLANDI':'İPTAL'}</span><h3>{t.name}</h3><p>{t.description||'Veyra Swiss turnuvası'} · {clockLabel(t.time_control_seconds,t.increment_seconds)} · {t.rounds_total} tur</p><small>Tur {t.current_round}/{t.rounds_total} · {t.max_players} kişilik kontenjan</small></div><button onClick={()=>void load(t.id)}>Detayları gör →</button></article>)}</div>:<div className="tournament-empty large"><span>♜</span><b>Henüz açık turnuva yok</b><p>İlk turnuvayı sen oluştur ve Veyra rekabet sezonunu başlat.</p></div>}
   </section>}
  </>}
 </main>;
}
