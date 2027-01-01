import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Chess } from 'chess.js';
import { buildPersonalExplorerMoves, deriveArchiveStats } from './archiveInsights.mjs';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import './features.css';
import { buildLichessTvEmbedUrl, LICHESS_TV_CHANNELS } from './lichessTv.mjs';
import type { LichessTvChannel } from './lichessTv.mjs';

export type VeyraFeaturePage = 'profile'|'statistics'|'messages'|'support'|'explorer'|'leaderboard'|'tv'|'vision';
type ArchiveGame = { id:number; pgn:string; result:string; date:string; moves:number; outcome?:'win'|'loss'|'draw'; mode?:'computer'|'local'|'external'; color?:'w'|'b'; provider?:'lichess'|'chesscom' };
type Profile = { id:string; username:string; display_name:string; avatar_url:string|null; bio:string|null; rating_bullet:number; rating_blitz:number; rating_rapid:number; rating_classical:number; games_played:number; wins:number; draws:number; losses:number; created_at:string };
type Friend = { id:string; username:string; display_name:string; rating_bullet:number; rating_blitz:number; rating_rapid:number; rating_classical:number };
type Message = { id:string; sender_id:string; recipient_id:string; body:string; created_at:string };
type ExplorerMove = { uci:string; san:string; white:number; draws:number; black:number; averageRating?:number; games?:number };
const DEFAULT_FEN = new Chess().fen();
const RATING_KEYS = { bullet:'rating_bullet', blitz:'rating_blitz', rapid:'rating_rapid', classical:'rating_classical' } as const;
const PIECES = ['♙','♘','♗','♖','♕','♔','♟','♞','♝','♜','♛','♚'];
const SQUARES = Array.from({length:64},(_,i)=>String.fromCharCode(97+i%8)+(8-Math.floor(i/8)));
const TV_SOURCES = [
 {name:'FIDE',kind:'Dünya satrancı',detail:'Dünya Şampiyonası ve resmî organizasyon duyuruları.',url:'https://www.youtube.com/@FIDE_chess'},
 {name:'Lichess Broadcast',kind:'Canlı maç tahtaları',detail:'Turnuva yayınları, canlı hamleler ve PGN akışı.',url:'https://lichess.org/broadcast'},
 {name:'Chess24',kind:'Turnuva yorumları',detail:'Büyük turnuvalar ve usta yorumları için yayın arşivi.',url:'https://www.youtube.com/@chess24'},
 {name:'Chess.com Events',kind:'Etkinlik merkezi',detail:'Önemli turnuvalar ve yayın programları.',url:'https://www.chess.com/events'}
];
function errorText(error:unknown){return error instanceof Error?error.message:'İşlem tamamlanamadı. Tekrar dene.';}
function ratingFor(profile:Profile|null,kind:keyof typeof RATING_KEYS){return profile?.[RATING_KEYS[kind]]??1200;}
function initials(name:string){return name.trim().slice(0,2).toLocaleUpperCase('tr-TR')||'♞';}

export default function VeyraFeatures({page,archive=[]}:{page:VeyraFeaturePage;archive?:ArchiveGame[]}){
 const [session,setSession]=useState<Session|null>(null);
 const [profile,setProfile]=useState<Profile|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [search,setSearch]=useState('');
 const [profileResults,setProfileResults]=useState<Profile[]>([]);
 const [viewProfile,setViewProfile]=useState<Profile|null>(null);
 const [displayName,setDisplayName]=useState('');
 const [bio,setBio]=useState('');
 const [ratingKind,setRatingKind]=useState<keyof typeof RATING_KEYS>('rapid');
 const [leaders,setLeaders]=useState<Profile[]>([]);
 const [friends,setFriends]=useState<Friend[]>([]);
 const [selectedFriend,setSelectedFriend]=useState<Friend|null>(null);
 const [messages,setMessages]=useState<Message[]>([]);
 const [draft,setDraft]=useState('');
 const [supportCategory,setSupportCategory]=useState<'game'|'technical'|'suggestion'|'other'>('technical');
 const [supportSubject,setSupportSubject]=useState('');
 const [supportBody,setSupportBody]=useState('');
 const [fen,setFen]=useState(DEFAULT_FEN);
 const [explorerSource,setExplorerSource]=useState<'masters'|'archive'>('masters');
 const [explorerMoves,setExplorerMoves]=useState<ExplorerMove[]>([]);
 const [explorerGames,setExplorerGames]=useState(0);
 const [explorerLoading,setExplorerLoading]=useState(false);
 const [explorerError,setExplorerError]=useState('');
 const [targetSquare,setTargetSquare]=useState(()=>SQUARES[Math.floor(Math.random()*64)]);
 const [visionAnswer,setVisionAnswer]=useState('');
 const [visionCorrect,setVisionCorrect]=useState(0);
 const [visionTotal,setVisionTotal]=useState(0);
 const [visionStreak,setVisionStreak]=useState(0);
 const [tvUrl,setTvUrl]=useState('');
 const [tvChannel,setTvChannel]=useState<LichessTvChannel>('blitz');
 const [tvVideoId,setTvVideoId]=useState('');
 const [tvError,setTvError]=useState('');

 const refreshProfile=useCallback(async(userId:string)=>{
  const {data,error:loadError}=await supabase.from('profiles').select('*').eq('id',userId).maybeSingle();
  if(loadError)throw loadError;
  if(data){const next=data as Profile;setProfile(next);setDisplayName(next.display_name??'');setBio(next.bio??'');}
 },[]);
 useEffect(()=>{
  let alive=true;
  void supabase.auth.getSession().then(async({data})=>{
   if(!alive)return;setSession(data.session);
   if(data.session)try{await refreshProfile(data.session.user.id);}catch(e){setError(errorText(e));}
  });
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{
   setSession(next);
   if(!next){setProfile(null);setViewProfile(null);setFriends([]);setSelectedFriend(null);setMessages([]);}
   else window.setTimeout(()=>void refreshProfile(next.user.id).catch(e=>setError(errorText(e))),0);
  });
  return()=>{alive=false;subscription.unsubscribe();};
 },[refreshProfile]);

 useEffect(()=>{
  if(page!=='leaderboard')return;
  let active=true;
  void supabase.from('profiles').select('*').order(RATING_KEYS[ratingKind],{ascending:false}).limit(50).then(({data,error:e})=>{
   if(!active)return;if(e){setError(errorText(e));return;}setLeaders((data??[]) as Profile[]);
  });
  return()=>{active=false;};
 },[page,ratingKind]);

 useEffect(()=>{
  if(page!=='profile'||!session)return;
  void refreshProfile(session.user.id).catch(e=>setError(errorText(e)));
 },[page,session,refreshProfile]);

 useEffect(()=>{
  if(page!=='messages'||!session)return;
  let active=true;
  void supabase.functions.invoke('veyra-game-api',{body:{action:'social_snapshot'}}).then(({data,error:e})=>{
   if(!active)return;
   if(e||data?.error){setError(data?.error??errorText(e));return;}
   const accepted=(data?.relations??[]).filter((r:{status:string})=>r.status==='accepted');
   const ids=new Set<string>();
   accepted.forEach((r:{requester_id:string;addressee_id:string})=>{ids.add(r.requester_id);ids.add(r.addressee_id);});
   ids.delete(session.user.id);
   const found=(data?.profiles??[]).filter((p:Friend)=>ids.has(p.id)) as Friend[];
   setFriends(found);
   setSelectedFriend(current=>current&&found.some(f=>f.id===current.id)?current:found[0]??null);
  });
  return()=>{active=false;};
 },[page,session]);

 useEffect(()=>{
  if(page!=='messages'||!session||!selectedFriend)return;
  let active=true;
  const filter='and(sender_id.eq.'+session.user.id+',recipient_id.eq.'+selectedFriend.id+'),and(sender_id.eq.'+selectedFriend.id+',recipient_id.eq.'+session.user.id+')';
  const load=async()=>{
   const {data,error:e}=await supabase.from('messages').select('*').or(filter).order('created_at',{ascending:true}).limit(100);
   if(!active)return;if(e){setError(errorText(e));return;}setMessages((data??[]) as Message[]);
  };
  void load();
  const channel=supabase.channel('veyra-dm-'+session.user.id+'-'+selectedFriend.id)
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'recipient_id=eq.'+session.user.id},()=>void load())
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'sender_id=eq.'+session.user.id},()=>void load())
   .subscribe();
  return()=>{active=false;void supabase.removeChannel(channel);};
 },[page,session,selectedFriend]);

 const searchProfiles=async(event:FormEvent)=>{
  event.preventDefault();setError('');setProfileResults([]);
  if(search.trim().length<3){setError('Arama için en az 3 karakter yaz.');return;}
  const {data,error:e}=await supabase.from('profiles').select('*').ilike('username','%'+search.trim()+'%').limit(8);
  if(e){setError(errorText(e));return;}setProfileResults((data??[]) as Profile[]);
 };
 const saveProfile=async(event:FormEvent)=>{
  event.preventDefault();if(!session||!profile)return;
  setBusy(true);setError('');setNotice('');
  const cleanName=displayName.trim(),cleanBio=bio.trim();
  if(cleanName.length<2||cleanName.length>32){setError('Görünen ad 2–32 karakter olmalı.');setBusy(false);return;}
  if(cleanBio.length>240){setError('Biyografi en fazla 240 karakter olabilir.');setBusy(false);return;}
  const {error:e}=await supabase.from('profiles').update({display_name:cleanName,bio:cleanBio}).eq('id',session.user.id);
  if(e)setError(errorText(e));else{await refreshProfile(session.user.id);setNotice('Profilin kaydedildi.');}
  setBusy(false);
 };
 const sendMessage=async(event:FormEvent)=>{
  event.preventDefault();if(!session||!selectedFriend||!draft.trim())return;
  setBusy(true);setError('');
  const {error:e}=await supabase.from('messages').insert({sender_id:session.user.id,recipient_id:selectedFriend.id,body:draft.trim()}).select('id').single();
  if(e)setError(errorText(e));else{setDraft('');const {data}=await supabase.from('messages').select('*').or('and(sender_id.eq.'+session.user.id+',recipient_id.eq.'+selectedFriend.id+'),and(sender_id.eq.'+selectedFriend.id+',recipient_id.eq.'+session.user.id+')').order('created_at',{ascending:true}).limit(100);setMessages((data??[]) as Message[]);}
  setBusy(false);
 };
 const submitSupport=async(event:FormEvent)=>{
  event.preventDefault();if(!session){setError('Destek talebi göndermek için önce çevrim içi sayfasında misafir oturumunu başlat.');return;}
  setBusy(true);setError('');setNotice('');
  const {error:e}=await supabase.from('support_tickets').insert({user_id:session.user.id,category:supportCategory,subject:supportSubject.trim(),body:supportBody.trim()});
  if(e)setError(errorText(e));else{setSupportSubject('');setSupportBody('');setNotice('Destek talebin güvenli şekilde kaydedildi.');}
  setBusy(false);
 };
 const loadExplorer=async(event?:FormEvent,position?:string)=>{
  event?.preventDefault();setExplorerSource('masters');setExplorerLoading(true);setExplorerError('');
  try{
   const game=new Chess((position??fen).trim());
   const params=new URLSearchParams({fen:game.fen(),moves:'12',topGames:'0',recentGames:'0'});
   const response=await fetch('https://explorer.lichess.ovh/masters?'+params.toString(),{headers:{Accept:'application/json'}});
   if(!response.ok)throw new Error('Açılış verisi şu anda alınamadı. Biraz sonra tekrar dene.');
   const data=await response.json();
   setExplorerMoves((data.moves??[]) as ExplorerMove[]);
   setExplorerGames(Number(data.white??0)+Number(data.draws??0)+Number(data.black??0));
  }catch(e){setExplorerError(errorText(e));setExplorerMoves([]);setExplorerGames(0);}
  finally{setExplorerLoading(false);}
 };
 const loadArchiveExplorer=(position=fen)=>{
  setExplorerSource('archive');setExplorerLoading(true);setExplorerError('');
  try{
   const game=new Chess(position);
   const result=buildPersonalExplorerMoves(archive,game.fen(),150);
   setExplorerMoves(result.moves);setExplorerGames(result.gamesAtPosition);
   if(!result.scannedGames)setExplorerError('İncelenebilecek geçerli PGN kaydı bulunamadı.');
   else if(!result.gamesAtPosition)setExplorerError('Bu konumu içeren bir arşiv maçı bulunamadı. FEN konumunu değiştirip yeniden dene.');
  }catch(e){setExplorerMoves([]);setExplorerGames(0);setExplorerError('FEN konumu geçerli değil: '+errorText(e));}
  finally{setExplorerLoading(false);}
 };
 const chooseExplorerMove=(uci:string)=>{
  try{const game=new Chess(fen);game.move({from:uci.slice(0,2),to:uci.slice(2,4),...(uci.length>4?{promotion:uci[4]}:{})});const nextFen=game.fen();setFen(nextFen);if(explorerSource==='archive')loadArchiveExplorer(nextFen);else void loadExplorer(undefined,nextFen);}
  catch{setExplorerError('Bu devam hamlesi mevcut konumda uygulanamadı.');}
 };
 const playTvVideo=(event:FormEvent)=>{event.preventDefault();setTvError('');try{const url=new URL(tvUrl.trim());const id=url.hostname.includes('youtu.be')?url.pathname.split('/').filter(Boolean)[0]:url.searchParams.get('v')??url.pathname.split('/').filter(Boolean).at(-1);if(!id||!/^[a-zA-Z0-9_-]{11}$/.test(id))throw new Error('Geçerli bir YouTube yayın bağlantısı gir.');setTvVideoId(id);}catch(e){setTvError(errorText(e));}};
 const nextVision=()=>{setTargetSquare(SQUARES[Math.floor(Math.random()*64)]);setVisionAnswer('');};
 const answerVision=(square:string)=>{
  if(visionAnswer)return;
  setVisionTotal(n=>n+1);
  if(square===targetSquare){setVisionCorrect(n=>n+1);setVisionStreak(n=>n+1);setVisionAnswer('correct');}
  else{setVisionStreak(0);setVisionAnswer('wrong');}
 };

 const archiveStats=useMemo(()=>deriveArchiveStats(archive),[archive]);
 const localWins=archiveStats.wins;
 const localLosses=archiveStats.losses;
 const localDraws=archiveStats.draws;
 const winRate=archiveStats.decisiveWinRate??0;
 const pageTitles:Record<VeyraFeaturePage,string>={profile:'Oyuncu profili',statistics:'İstatistikler',messages:'Mesajlar',support:'Destek merkezi',explorer:'Konum gezgini',leaderboard:'Liderlik tablosu',tv:'Veyra TV',vision:'Görüş antrenmanı'};

 return <main className="app-shell veyra-feature-shell">
  <header className="study-topbar"><a className="brand" href="#/home"><span className="brand-mark">♞</span><span>VEYRA<span className="brand-accent"> CHESS</span></span></a><span className="study-version">OYUNCU MERKEZİ</span></header>
  <section className="study-hero"><div><p className="eyebrow">THINK. PLAY. MASTER.</p><h1>{pageTitles[page]}</h1><p>{page==='tv'?'Büyük turnuvalar, canlı yayınlar ve önemli maçlar için yayın merkezi.':page==='explorer'?'Usta oyunlarından açılış devamlarını ve hamle istatistiklerini keşfet.':page==='vision'?'Tahtayı hızlı tanı, kare koordinatlarını öğren ve görsel tepki süreni geliştir.':'Oyuncu profilinin ve satranç gelişiminin merkezi.'}</p></div><div className="account-shield" aria-hidden="true">♞</div></section>
  {(error||notice)&&<div className={'vf-alert '+(error?'error':'success')} role="status">{error||notice}<button type="button" onClick={()=>{setError('');setNotice('');}}>Kapat</button></div>}
  {!session&&['messages','support'].includes(page)&&<div className="vf-login"><b>Misafir oturumu gerekli</b><p>Bu bölüm için çevrim içi misafir oturumu kullanılır. Kalıcı hesap veya parola gerekmez.</p><a href="#/online">Misafir oturumu başlat →</a></div>}

  {page==='profile'&&<section className="vf-profile-grid">
   <article className="vf-card vf-profile-card"><div className="vf-avatar">{initials(profile?.display_name||profile?.username||'♞')}</div><div><small>VEYRA OYUNCUSU</small><h2>{profile?.display_name||profile?.username||'Profil yükleniyor'}</h2><span>@{profile?.username||'—'}</span></div><div className="vf-ratings"><div><small>Bullet</small><b>{profile?.rating_bullet??'—'}</b></div><div><small>Blitz</small><b>{profile?.rating_blitz??'—'}</b></div><div><small>Rapid</small><b>{profile?.rating_rapid??'—'}</b></div><div><small>Classical</small><b>{profile?.rating_classical??'—'}</b></div></div></article>
   <article className="vf-card"><p className="eyebrow">PROFİLİNİ DÜZENLE</p><form className="vf-form" onSubmit={saveProfile}><label>Görünen ad<input value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={32}/></label><label>Biyografi<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={240} rows={4} placeholder="Satranç hedeflerini ve oyun tarzını anlat…"/></label><button disabled={busy||!profile}>Değişiklikleri kaydet</button></form></article>
   <article className="vf-card vf-profile-stats"><div><small>MAÇ</small><b>{profile?.games_played??0}</b></div><div><small>GALİBİYET</small><b>{profile?.wins??0}</b></div><div><small>BERABERLİK</small><b>{profile?.draws??0}</b></div><div><small>MAĞLUBİYET</small><b>{profile?.losses??0}</b></div></article>
   <article className="vf-card"><p className="eyebrow">OYUNCU BUL</p><form className="vf-search" onSubmit={searchProfiles}><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Veyra kullanıcı adı…"/><button>Ara</button></form><div className="vf-search-results">{profileResults.map(p=><button key={p.id} onClick={()=>setViewProfile(p)}><span className="vf-avatar small">{initials(p.display_name||p.username)}</span><span><b>{p.display_name}</b><small>@{p.username} · Rapid {p.rating_rapid}</small></span></button>)}</div>{viewProfile&&<div className="vf-public-profile"><b>{viewProfile.display_name}</b><span>@{viewProfile.username}</span><p>{viewProfile.bio||'Bu oyuncu henüz biyografi eklememiş.'}</p><div>Bullet {viewProfile.rating_bullet} · Blitz {viewProfile.rating_blitz} · Rapid {viewProfile.rating_rapid} · Classical {viewProfile.rating_classical}</div></div>}</article>
  </section>}

  {page==='statistics'&&<><div className="vf-metric-grid"><article><small>ARŞİV GALİBİYETİ</small><b>{localWins}</b><span>Bu cihazdaki kayıtlı oyunlar</span></article><article><small>GALİBİYET ORANI</small><b>{archiveStats.decisiveWinRate===null?'—':winRate+'%'}</b><span>Beraberlikler hariç</span></article><article><small>TOPLAM HAMLE</small><b>{archive.reduce((n,g)=>n+g.moves,0)}</b><span>Yerel ve içe aktarılan arşiv</span></article><article><small>HESAP OYUNLARI</small><b>{profile?.games_played??0}</b><span>Sunucu kayıtlı maçlar</span></article><article><small>GÜNCEL GALİBİYET SERİSİ</small><b>{archiveStats.currentWinStreak}</b><span>Ardışık kayıtlı galibiyet</span></article><article><small>EN İYİ GALİBİYET SERİSİ</small><b>{archiveStats.bestWinStreak}</b><span>Arşivdeki en uzun seri</span></article></div><div className="vf-card"><p className="eyebrow">DERECELİ PUANLAR</p><div className="vf-rating-grid">{(['bullet','blitz','rapid','classical'] as const).map(k=><div key={k}><small>{k.toUpperCase()}</small><b>{profile?ratingFor(profile,k):'—'}</b></div>)}</div><p className="vf-muted">Veyra sunucusunda kaydedilen dereceler. Dış platform Elo puanları bu puanlara otomatik eklenmez.</p></div><div className="vf-card"><p className="eyebrow">ARŞİV SONUÇ DAĞILIMI</p><div className="vf-result-bars"><div><span>Galibiyet</span><b>{localWins}</b><i><em style={{width:(archive.length?localWins/archive.length*100:0)+'%'}}/></i></div><div><span>Beraberlik</span><b>{localDraws}</b><i><em style={{width:(archive.length?localDraws/archive.length*100:0)+'%'}}/></i></div><div><span>Mağlubiyet</span><b>{localLosses}</b><i><em style={{width:(archive.length?localLosses/archive.length*100:0)+'%'}}/></i></div></div><p className="vf-muted">Bu özet bu cihazdaki kayıtlı arşivin tamamına dayanır. Sunucu hesabı istatistikleri ayrı gösterilir.</p></div><div className="vf-card vf-form-card"><p className="eyebrow">SON MAÇ FORMU</p><div className="vf-form-strip">{archiveStats.recentForm.map((result,index)=><span key={index} className={'vf-form-chip '+result} title={result==='win'?'Galibiyet':result==='loss'?'Mağlubiyet':result==='draw'?'Beraberlik':'Sonuç etiketi yok'}>{result==='win'?'G':result==='loss'?'M':result==='draw'?'B':'?'}</span>)}</div><p className="vf-muted">En yeni 12 arşiv kaydı. G: galibiyet, M: mağlubiyet, B: beraberlik. Etiketi olmayan oyunlar puan hesabına katılmaz.</p></div></>}

  {page==='messages'&&<div className="vf-messages-layout"><aside className="vf-card vf-friend-list"><h2>Arkadaşların</h2>{friends.length?friends.map(f=><button className={selectedFriend?.id===f.id?'active':''} key={f.id} onClick={()=>{setSelectedFriend(f);setMessages([]);}}><span className="vf-avatar small">{initials(f.display_name||f.username)}</span><span><b>{f.display_name}</b><small>@{f.username}</small></span></button>):<p className="vf-muted">Henüz mesajlaşabileceğin Veyra arkadaşın yok. Arkadaşlar bölümünden arkadaş ekleyebilirsin.</p>}</aside><section className="vf-card vf-chat"><div className="vf-chat-head"><b>{selectedFriend?.display_name||'Bir arkadaş seç'}</b><small>{selectedFriend?'@'+selectedFriend.username:'Özel mesajlar'}</small></div><div className="vf-chat-messages">{messages.length?messages.map(m=><div key={m.id} className={'vf-message '+(m.sender_id===session?.user.id?'mine':'theirs')}><p>{m.body}</p><small>{new Date(m.created_at).toLocaleString('tr-TR',{dateStyle:'short',timeStyle:'short'})}</small></div>):<p className="vf-muted">Mesajların burada görünecek. Yalnızca karşılıklı arkadaşlar mesajlaşabilir.</p>}</div><form className="vf-chat-compose" onSubmit={sendMessage}><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={1000} placeholder={selectedFriend?'Mesaj yaz…':'Önce bir arkadaş seç'} disabled={!selectedFriend||busy}/><button disabled={!selectedFriend||busy||!draft.trim()}>Gönder</button></form></section></div>}

  {page==='support'&&<div className="vf-support-grid"><section className="vf-card"><p className="eyebrow">SIK SORULAN SORULAR</p><details open><summary>Veyra dereceli puanım nasıl değişir?</summary><p>Dereceli çevrim içi maçlar tamamlandığında sonuç ve rakip puanına göre güncellenir.</p></details><details><summary>Harici satranç hesapları bağlanabiliyor mu?</summary><p>Harici hesap bağlama kaldırıldı. Kendi oyunlarını PGN dosyasıyla arşive aktarabilirsin.</p></details><details><summary>Oyun arşivim nerede tutuluyor?</summary><p>Yerel maç arşivi bu tarayıcıda tutulur. Çevrim içi dereceler ve maçlar Veyra sunucusunda saklanır.</p></details><details><summary>Bir hata buldum, ne yapmalıyım?</summary><p>Aşağıdaki formdan sayfa, cihaz ve hatanın nasıl tekrarlandığını açıklayabilirsin. Parola veya erişim anahtarı gönderme.</p></details></section><section className="vf-card"><p className="eyebrow">DESTEK TALEBİ</p><form className="vf-form" onSubmit={submitSupport}><label>Kategori<select value={supportCategory} onChange={e=>setSupportCategory(e.target.value as typeof supportCategory)}><option value="technical">Teknik sorun</option><option value="game">Oyun</option><option value="suggestion">Öneri</option><option value="other">Diğer</option></select></label><label>Konu<input value={supportSubject} onChange={e=>setSupportSubject(e.target.value)} minLength={4} maxLength={120} required/></label><label>Açıklama<textarea value={supportBody} onChange={e=>setSupportBody(e.target.value)} minLength={10} maxLength={3000} rows={6} required/></label><button disabled={busy||!session}>Destek talebi gönder</button><p className="vf-muted">Talebin destek kuyruğuna kaydedilir. Şu an otomatik e-posta bildirimi veya destek yanıt paneli bağlı değildir.</p></form></section></div>}

  {page==='explorer'&&<div className="vf-explorer-layout">
   <section className="vf-card">
    <p className="eyebrow">KONUM VE VERİ KAYNAĞI</p>
    <div className="vf-tabs vf-explorer-source">
     <button type="button" className={explorerSource==='masters'?'active':''} onClick={()=>void loadExplorer(undefined,fen)}>Usta oyunları</button>
     <button type="button" className={explorerSource==='archive'?'active':''} onClick={()=>loadArchiveExplorer(fen)}>Kendi arşivim</button>
    </div>
    <form className="vf-form" onSubmit={event=>{if(explorerSource==='archive'){event.preventDefault();loadArchiveExplorer(fen);}else void loadExplorer(event);}}>
     <label>FEN konumu<textarea rows={4} value={fen} onChange={e=>setFen(e.target.value)}/></label>
     <div className="vf-actions">
      <button disabled={explorerLoading}>{explorerLoading?'Konum aranıyor…':explorerSource==='masters'?'Usta oyunlarını getir':'Arşivimde ara'}</button>
      <button type="button" className="secondary" onClick={()=>{setFen(DEFAULT_FEN);setExplorerMoves([]);setExplorerGames(0);setExplorerError('');}}>Başlangıç konumu</button>
     </div>
    </form>
    <p className="vf-muted">{explorerSource==='masters'?'Veri kaynağı: Lichess Masters. Usta oyunlarından hamle dağılımı ve ortalama Elo gösterilir.':'Veri kaynağı: bu cihazdaki son 150 geçerli PGN kaydı. Bu bölüm dış sunucuya veri göndermez.'}</p>
   </section>
   <section className="vf-card">
    <p className="eyebrow">{explorerSource==='masters'?'USTA VERİTABANI':'KENDİ OYUN ARŞİVİN'}</p>
    <h2>{explorerGames.toLocaleString('tr-TR')} oyun</h2>
    {explorerError&&<p className="vf-error">{explorerError}</p>}
    {explorerMoves.length?<div className="vf-move-list">{explorerMoves.map(m=>{const total=m.games??(m.white+m.draws+m.black);const whiteRate=total?Math.round(m.white/total*100):0;const drawRate=total?Math.round(m.draws/total*100):0;const blackRate=Math.max(0,100-whiteRate-drawRate);return <button key={m.uci} onClick={()=>chooseExplorerMove(m.uci)}><b>{m.san}</b><span>{total.toLocaleString('tr-TR')} maç</span><small>{explorerSource==='masters'?'Ort. Elo '+(m.averageRating||'—'):(m.white+' beyaz · '+m.draws+' beraberlik · '+m.black+' siyah')}</small><span className="vf-explorer-rates" aria-label={'Beyaz '+whiteRate+'%, beraberlik '+drawRate+'%, siyah '+blackRate+'%'}><i style={{width:whiteRate+'%'}}/><i style={{width:drawRate+'%'}}/><i style={{width:blackRate+'%'}}/></span><small className="vf-explorer-rate-labels">Beyaz %{whiteRate} · Beraberlik %{drawRate} · Siyah %{blackRate}</small></button>})}</div>:<p className="vf-muted">{explorerSource==='masters'?'Bir FEN konumu getirerek en sık oynanan usta devamlarını burada görebilirsin.':'Kendi arşivindeki maçlarda bu konumun geçmesi gerekiyor. En fazla 150 kayıt taranır.'}</p>}
   </section>
  </div>}

  {page==='leaderboard'&&<><div className="vf-card"><p className="eyebrow">VEYRA DERECELİ SIRALAMASI</p><div className="vf-tabs">{(['bullet','blitz','rapid','classical'] as const).map(k=><button className={ratingKind===k?'active':''} key={k} onClick={()=>setRatingKind(k)}>{k.toUpperCase()}</button>)}</div><div className="vf-leader-list">{leaders.map((p,i)=><div key={p.id} className="vf-leader-row"><strong>{i+1}</strong><span className="vf-avatar small">{initials(p.display_name||p.username)}</span><span className="vf-leader-name"><b>{p.display_name||p.username}</b><small>@{p.username}</small></span><b>{p[RATING_KEYS[ratingKind]]}</b></div>)}</div><p className="vf-muted">Sıralama yalnızca Veyra hesaplarının sunucuda kayıtlı puanlarına dayanır. Dış Chess.com/Lichess puanları karıştırılmaz.</p></div></>}

  {page==='tv'&&<><div className="vf-tv-feature"><div><span>VEYRA TV · TURNUVA MERKEZİ</span><h2>Satranç dünyasını takip et.</h2><p>Canlı usta maçlarını Veyra içinden izle; turnuva yayınlarını ve yorumları da keşfet.</p><a href="https://lichess.org/broadcast" target="_blank" rel="noreferrer">Tüm Lichess yayınlarını keşfet →</a></div><div className="vf-tv-mark">▶</div></div><section className="vf-tv-live vf-card"><p className="eyebrow">CANLI SATRANÇ TAHTASI · LICHESS TV</p><div className="vf-tv-channels" role="group" aria-label="Canlı yayın kategorisi">{LICHESS_TV_CHANNELS.map(channel=><button type="button" key={channel.key} className={tvChannel===channel.key?'active':''} aria-pressed={tvChannel===channel.key} onClick={()=>setTvChannel(channel.key)}>{channel.label}</button>)}</div><iframe src={buildLichessTvEmbedUrl(tvChannel)} title="Lichess TV canlı satranç maçı" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/><p className="vf-muted">Canlı tahta Lichess tarafından sağlanır. Seçilen kanalın mevcut maçı oynatılır; yayın kullanılabilirliği Lichess'e bağlıdır.</p></section><form className="vf-tv-player vf-card" onSubmit={playTvVideo}><p className="eyebrow">YAYINI VEYRA TV'DE İZLE</p><div><input value={tvUrl} onChange={e=>setTvUrl(e.target.value)} placeholder="YouTube canlı yayın bağlantısını yapıştır…"/><button>Yayını aç</button></div>{tvError&&<p className="vf-error">{tvError}</p>}{tvVideoId&&<iframe src={"https://www.youtube-nocookie.com/embed/"+tvVideoId} title="Veyra TV yayın oynatıcı" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>}</form><div className="vf-tv-grid">{TV_SOURCES.map(source=><a className="vf-card vf-tv-source" href={source.url} target="_blank" rel="noreferrer" key={source.name}><small>{source.kind}</small><h3>{source.name}</h3><p>{source.detail}</p><b>Yayını aç ↗</b></a>)}</div><p className="vf-muted">Yayınların canlı olup olmadığı ilgili yayın sağlayıcısına bağlıdır. Veyra TV şu anda bir yayın keşif merkezidir; henüz kendi canlı yayın sunucusu veya yayın hakları bulunmuyor.</p></>}

  {page==='vision'&&<><div className="vf-vision-head"><div><small>HEDEF KARE</small><b>{targetSquare.toUpperCase()}</b><span>{visionAnswer==='correct'?'Doğru!':visionAnswer==='wrong'?'Tekrar dene.':'Tahtada bu kareye dokun.'}</span></div><div className="vf-vision-score"><b>{visionCorrect}/{visionTotal}</b><small>DOĞRU CEVAP</small><b>{visionStreak}</b><small>GÜNCEL SERİ</small></div></div><div className="vf-vision-board">{SQUARES.map((square,i)=><button key={square} className={(Math.floor(i/8)+i%8)%2?'dark':'light'} onClick={()=>answerVision(square)} disabled={!!visionAnswer} aria-label={square}>{i%8===0&&<small className="vf-rank-label">{8-Math.floor(i/8)}</small>}{i>=56&&<small className="vf-file-label">{square[0]}</small>}{square===targetSquare&&visionAnswer==='correct'?'✓':''}</button>)}</div><div className="vf-actions"><button onClick={nextVision} disabled={!visionAnswer}>Sonraki kare</button><button className="secondary" onClick={()=>{setVisionCorrect(0);setVisionTotal(0);setVisionStreak(0);nextVision();}}>Sıfırla</button></div><p className="vf-muted">Bu alıştırma kare koordinatlarını hızlı tanıma ve tahta yönünü zihinde canlandırma becerisini çalıştırır. Hız ölçümü sonraki sürümde eklenecek.</p></>}

  <footer className="study-footer"><span>VEYRA CHESS · {pageTitles[page].toLocaleUpperCase('tr-TR')}</span><span>THINK. PLAY. MASTER.</span></footer>
 </main>;
}
