import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Chess, type Square } from 'chess.js';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import GameReview from './GameReview';
import LiveGameSocial from './LiveGameSocial';
import PrivateRoomPanel from './PrivateRoomPanel';
import OnlineHistoryPanel from './OnlineHistoryPanel';
import './online.css';

type Profile = { id: string; username: string; display_name: string; rating_bullet: number; rating_blitz: number; rating_rapid: number; rating_classical: number };
type GameRow = { id: string; white_player_id: string; black_player_id: string; status: string; current_fen: string; pgn: string | null; result: string | null; termination: string | null; draw_offer_by?: string | null; rated: boolean; time_control_seconds: number; increment_seconds: number; white_clock_ms: number | null; black_clock_ms: number | null; started_at: string; last_move_at: string | null };
type QueueResult = { status: 'waiting' | 'matched' | 'already_playing' | 'left'; game_id?: string; color?: string };
const TIMES = [{label:'1 + 0',seconds:60,increment:0},{label:'3 + 2',seconds:180,increment:2},{label:'5 + 3',seconds:300,increment:3},{label:'10 + 0',seconds:600,increment:0},{label:'15 + 10',seconds:900,increment:10}];
const PIECES: Record<string,string> = {wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const files = ['a','b','c','d','e','f','g','h'];
function formatClock(ms:number){const safe=Math.max(0,ms);return Math.floor(safe/60000)+':'+String(Math.floor(safe/1000)%60).padStart(2,'0');}
function messageOf(error:unknown){return error instanceof Error?error.message:'İşlem tamamlanamadı. Tekrar dene.';}
function isGuestUser(user:Session['user']|null|undefined){return Boolean(user&&((user as unknown as {is_anonymous?:boolean}).is_anonymous===true||user.app_metadata?.provider==='anonymous'));}

export default function OnlinePlay(){
 const [session,setSession]=useState<Session|null>(null),[profile,setProfile]=useState<Profile|null>(null),[isGuest,setIsGuest]=useState(false);
 const quickLaunchRequested=new URLSearchParams(window.location.hash.split('?')[1]??'').get('quick')==='1';
 const quickLaunchStarted=useRef(false);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[username,setUsername]=useState('');
 const [authMode,setAuthMode]=useState<'signin'|'signup'>('signup'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [timeIndex,setTimeIndex]=useState(1),[queueState,setQueueState]=useState<'idle'|'waiting'|'matched'>('idle');
 const [customSettings,setCustomSettings]=useState(false),[ratingRange,setRatingRange]=useState(500),[customSeconds,setCustomSeconds]=useState(300),[customIncrement,setCustomIncrement]=useState(2);
 const [gameRow,setGameRow]=useState<GameRow|null>(null),[selected,setSelected]=useState<Square|null>(null),[targets,setTargets]=useState<Square[]>([]);
 const [opponentProfile,setOpponentProfile]=useState<Pick<Profile,'username'|'display_name'>|null>(null);
 const [now,setNow]=useState(Date.now()),[flipping,setFlipping]=useState(false);
 const [reporting,setReporting]=useState(false),[auditing,setAuditing]=useState(false);
 const [reviewMode,setReviewMode]=useState<'quick'|'full'|'guard'|null>(null);
 const timeoutClaimed=useRef<string|null>(null);
 const timeoutRetryAfter=useRef(0);
 const timeoutRetryGameId=useRef<string|null>(null);
 const previousFenRef=useRef<{id:string;fen:string}|null>(null);

 const refreshProfile=useCallback(async(userId:string)=>{
   const {data,error:profileError}=await supabase.from('profiles').select('*').eq('id',userId).maybeSingle();
   if(profileError)throw profileError;
   if(!data)throw new Error('Oyuncu profili henüz oluşmadı. Biraz bekleyip yeniden giriş yap.');
   setProfile(data as Profile);
 },[]);
 const refreshGame=useCallback(async(gameId:string)=>{
   const {data,error:gameError}=await supabase.from('games').select('*').eq('id',gameId).maybeSingle();
   if(gameError)throw gameError;
   if(data)setGameRow(data as GameRow);
 },[]);
 useEffect(()=>{
   let alive=true;
   void supabase.auth.getSession().then(async({data})=>{
     if(!alive)return;setSession(data.session);setIsGuest(isGuestUser(data.session?.user));
     if(data.session){try{await refreshProfile(data.session.user.id);}catch(e){setError(messageOf(e));}}
   });
   const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{
     setSession(next);setIsGuest(isGuestUser(next?.user));
     if(!next){setProfile(null);setGameRow(null);setQueueState('idle');setOpponentProfile(null);setIsGuest(false);}
     else window.setTimeout(()=>{void refreshProfile(next.user.id).catch(e=>setError(messageOf(e)));},0);
   });
   return()=>{alive=false;subscription.unsubscribe();};
 },[refreshProfile]);
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),250);return()=>window.clearInterval(timer);},[]);
 useEffect(()=>{
   if(!gameRow||!session){setOpponentProfile(null);return;}
   const opponentId=gameRow.white_player_id===session.user.id?gameRow.black_player_id:gameRow.white_player_id;
   let active=true;
   void supabase.from('profiles').select('username,display_name').eq('id',opponentId).maybeSingle()
     .then(({data,error:lookupError})=>{if(!active)return;setOpponentProfile(!lookupError&&data?data as Pick<Profile,'username'|'display_name'>:null);});
   return()=>{active=false;};
  },[gameRow?.id,gameRow?.white_player_id,gameRow?.black_player_id,session?.user.id]);
  useEffect(()=>{
   if(!session)return;
   let active=true;
   const restoreActiveGame=async()=>{
     const requestedGameId=new URLSearchParams(window.location.hash.split('?')[1]??'').get('game');
     let lookup=supabase.from('games').select('*')
       .or('white_player_id.eq.'+session.user.id+',black_player_id.eq.'+session.user.id)
       .eq('status','in_progress');
     if(requestedGameId)lookup=lookup.eq('id',requestedGameId);
     const {data,error:lookupError}=await lookup.order('started_at',{ascending:false}).limit(1).maybeSingle();
     if(lookupError)throw lookupError;
     if(active&&data){
       setGameRow(data as GameRow);
       setQueueState('matched');
       setNotice('Aktif maçın geri yüklendi. Kaldığın yerden devam edebilirsin.');
     }
   };
   void restoreActiveGame().catch(e=>{if(active)setError(messageOf(e));});
   return()=>{active=false;};
 },[session?.user.id]);


 const chess=useMemo(()=>{try{return new Chess(gameRow?.current_fen);}catch{return new Chess();}},[gameRow?.current_fen]);
 const myColor=gameRow&&session?(gameRow.white_player_id===session.user.id?'w':'b'):null;
 const myTurn=!!gameRow&&!!myColor&&chess.turn()===myColor&&gameRow.status==='in_progress';
 const whiteClock=gameRow?Math.max(0,(gameRow.white_clock_ms??gameRow.time_control_seconds*1000)-(chess.turn()==='w'&&gameRow.status==='in_progress'?now-new Date(gameRow.last_move_at??gameRow.started_at).getTime():0)):0;
 const blackClock=gameRow?Math.max(0,(gameRow.black_clock_ms??gameRow.time_control_seconds*1000)-(chess.turn()==='b'&&gameRow.status==='in_progress'?now-new Date(gameRow.last_move_at??gameRow.started_at).getTime():0)):0;
 const myClock=myColor==='w'?whiteClock:blackClock;

 useEffect(()=>{
   if(!gameRow||!session||!myTurn||myClock>0)return;
   const gameId=gameRow.id;
   if(timeoutRetryGameId.current!==gameId){timeoutRetryGameId.current=gameId;timeoutRetryAfter.current=0;}
   if(timeoutClaimed.current===gameId||Date.now()<timeoutRetryAfter.current)return;
   timeoutClaimed.current=gameId;
   void (async()=>{
     const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'claim_timeout',game_id:gameId}});
     if(invokeError)throw invokeError;
     if(data?.status==='active'){
       timeoutClaimed.current=null;
       const serverRemaining=Number(data.remaining_ms??500);
       timeoutRetryAfter.current=Date.now()+Math.max(500,Math.min(3000,serverRemaining+150));
       window.setTimeout(()=>setNow(Date.now()),500);
       return;
     }
     await refreshGame(gameId);
   })().catch(e=>{
     setError(messageOf(e));
     timeoutClaimed.current=null;
     timeoutRetryAfter.current=Date.now()+2000;
   });
 },[gameRow?.id,gameRow?.status,session?.user.id,myTurn,myClock,now,refreshGame]);

 useEffect(()=>{
   if(!gameRow?.id||gameRow.status!=='in_progress')return;
   let active=true,syncing=false;
   const syncLatest=async()=>{
     if(!active||syncing||!navigator.onLine)return;
     syncing=true;
     try{await refreshGame(gameRow.id);}
     catch(e){if(active)setNotice('Canlı bağlantı yenileniyor. Son maç durumu güvenli aralıklarla tekrar eşitlenecek.');}
     finally{syncing=false;}
   };
   previousFenRef.current={id:gameRow.id,fen:gameRow.current_fen};
   const channel=supabase.channel('veyra-game-'+gameRow.id).on('postgres_changes',{event:'*',schema:'public',table:'games',filter:'id=eq.'+gameRow.id},payload=>{
     if(payload.new && 'id' in payload.new){
       const next=payload.new as GameRow;
       const previous=previousFenRef.current;
       if(previous?.id===next.id&&previous.fen!==next.current_fen&&session){
         const updatedPosition=new Chess(next.current_fen);
         const mySide=next.white_player_id===session.user.id?'w':'b';
         if(updatedPosition.turn()===mySide){
           const lastSan=updatedPosition.history().slice(-1)[0];
           setNotice('Rakibin '+(lastSan??'hamle')+' oynadı.');
         }
       }
       previousFenRef.current={id:next.id,fen:next.current_fen};
       setGameRow(next);
       if(next.status==='completed'){setNotice(next.result==='1/2-1/2'?'Maç berabere bitti.':next.result==='1-0'?'Maçı beyaz kazandı.':'Maçı siyah kazandı.');if(session)void refreshProfile(session.user.id).catch(e=>setError(messageOf(e)));}
     }
   }).subscribe(status=>{
     if(status==='SUBSCRIBED'){void syncLatest();}
     else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){setNotice('Canlı maç bağlantısı yenileniyor. Otomatik durum kontrolü devrede.');}
   });
   const poll=window.setInterval(()=>{if(document.visibilityState==='visible')void syncLatest();},5000);
   const onOnline=()=>{setNotice('İnternet bağlantısı geri geldi. Maç durumu eşitleniyor…');void syncLatest();};
   const onVisible=()=>{if(document.visibilityState==='visible')void syncLatest();};
   window.addEventListener('online',onOnline);
   document.addEventListener('visibilitychange',onVisible);
   return()=>{
     active=false;window.clearInterval(poll);window.removeEventListener('online',onOnline);document.removeEventListener('visibilitychange',onVisible);
     void supabase.removeChannel(channel);
   };
 },[gameRow?.id,gameRow?.status,session?.user.id,refreshProfile,refreshGame]);

 useEffect(()=>{
   if(queueState!=='waiting'||!session)return;
   let active=true;
   const check=async()=>{
     const {data,error:lookupError}=await supabase.from('games').select('*').or('white_player_id.eq.'+session.user.id+',black_player_id.eq.'+session.user.id).eq('status','in_progress').limit(1).maybeSingle();
     if(!active)return;
     if(lookupError){setError(lookupError.message);return;}
     if(data){setGameRow(data as GameRow);setQueueState('matched');setNotice('Rakibin bulundu. İyi oyunlar!');}
   };
   void check();
   const timer=window.setInterval(()=>void check(),2500);
   return()=>{active=false;window.clearInterval(timer);};
 },[queueState,session]);

 async function enterAsGuest(){
    setBusy(true);setError('');setNotice('');
    const random=new Uint32Array(1);
    if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function')crypto.getRandomValues(random);
    else random[0]=Math.floor(Math.random()*0xffffffff);
    const guestName='Guest'+String((random[0]??0)%900000+100000);
    try{
      const {data,error:guestError}=await supabase.auth.signInAnonymously({options:{data:{username:guestName,display_name:guestName,is_guest:true}}});
      if(guestError)throw guestError;
      if(!data.session||!data.user)throw new Error('Guest oturumu oluşturuldu ancak oturum bilgisi alınamadı.');
      setSession(data.session);setIsGuest(true);
      await refreshProfile(data.user.id);
      setNotice(guestName+' olarak giriş yaptın. Guest maçları derecesizdir.');
    }catch(caught){
      const message=messageOf(caught);
      setError(message.toLowerCase().includes('anonymous')?message+' Guest girişi için Supabase Dashboard > Authentication > Sign In / Providers > Allow anonymous sign-ins ayarı açık olmalı.':message);
    }finally{setBusy(false);}
  }

  async function submitAuth(event:FormEvent){
   event.preventDefault();setBusy(true);setError('');setNotice('');
   try{
     if(authMode==='signup'){
       if(username.trim().length<3)throw new Error('Kullanıcı adı en az 3 karakter olmalı.');
       const {data,error:signUpError}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{username:username.trim(),display_name:username.trim()}}});
       if(signUpError)throw signUpError;
       if(!data.session)setNotice('Hesap isteği alındı. Supabase e-posta onayı açıksa gelen kutunu kontrol et; yalnızca parola ile anında giriş için proje yöneticisinin Confirm Email ayarını kapatması gerekir.');
       else setIsGuest(false);setNotice('Veyra hesabın oluşturuldu. Çevrim içi oyuna hazırsın!');
     }else{
       const {error:signInError}=await supabase.auth.signInWithPassword({email:email.trim(),password});
       if(signInError)throw signInError;
       setIsGuest(false);setNotice('Giriş başarılı. İyi oyunlar!');
     }
   }catch(e){setError(messageOf(e));}finally{setBusy(false);}
 }
 async function joinQueue(custom=false){
   if(!session||!profile)return;
   setBusy(true);setError('');setNotice('');
   try{
     const selectedTime=custom?{seconds:customSeconds,increment:customIncrement}:TIMES[timeIndex];
     const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'join_queue',time_control_seconds:selectedTime.seconds,increment_seconds:selectedTime.increment,rated:!isGuest,rating_range:ratingRange}});
     if(invokeError)throw invokeError;
     const result=data as QueueResult;
     if(result.status==='matched'||result.status==='already_playing'){
       if(!result.game_id)throw new Error('Sunucu maç kimliği döndürmedi.');
       await refreshGame(result.game_id);setQueueState('matched');setNotice('Rakibin bulundu. Maç başladı!');
     }else{setQueueState('waiting');setNotice('Rakip aranıyor. Bu ekranı açık tut; eşleşme otomatik kontrol ediliyor.');}
   }catch(e){setError(messageOf(e));}finally{setBusy(false);}
 }
 useEffect(()=>{
   if(!quickLaunchRequested||quickLaunchStarted.current||!session||!profile||queueState!=='idle')return;
   quickLaunchStarted.current=true;
   window.history.replaceState(window.history.state,'',window.location.pathname+'#/online');
   void joinQueue(false);
 },[quickLaunchRequested,session,profile,queueState]);
 async function leaveQueue(){
   if(!session)return;
   setBusy(true);
   try{const {error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'leave_queue'}});if(invokeError)throw invokeError;setQueueState('idle');setNotice('Eşleştirme kuyruğundan ayrıldın.');}
   catch(e){setError(messageOf(e));}finally{setBusy(false);}
 }
 async function resignGame(){
   if(!gameRow||!window.confirm('Bu maçı terk etmek istediğine emin misin? Rakibin galip sayılacak ve dereceli puanlar güncellenecek.'))return;
   setBusy(true);setError('');
   try{
     const {error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'resign_game',game_id:gameRow.id}});
     if(invokeError)throw invokeError;
     await refreshGame(gameRow.id);
     setNotice('Maç terk edildi. Sonuç ve puanlar sunucuda kaydedildi.');
   }catch(e){setError(messageOf(e));await refreshGame(gameRow.id).catch(()=>undefined);}
   finally{setBusy(false);}
 }
 async function auditGameRecord(){
   if(!gameRow||!session||gameRow.status!=='completed'||auditing)return;
   setAuditing(true);setError('');
   try{
     const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'audit_completed_game',game_id:gameRow.id}});
     if(invokeError)throw invokeError;
     const audit=data?.audit;
     if(!audit)throw new Error('Sunucu denetim raporu döndürmedi.');
     setNotice(audit.audit_status==='verified_record'
       ?'Veyra Engine Guard: Sunucudaki PGN kaydı ve son konum tutarlı. Bu sonuç motor yardımı bulunmadığını kanıtlamaz.'
       :audit.audit_status==='integrity_warning'
         ?'Veyra Engine Guard: Maç kaydında tutarsızlık bulundu. Kayıt inceleme için işaretlendi; otomatik ceza uygulanmadı.'
         :'Veyra Engine Guard: Denetlenecek PGN kaydı bulunamadı.');
   }catch(e){setError(messageOf(e));}
   finally{setAuditing(false);}
 }
 async function submitEngineGuardReport(entries:Array<{ply:number;color:'w'|'b';bestUci:string;topCandidates:string[];lossCp:number;legalMoveCount:number}>){
   if(!gameRow||!session||gameRow.status!=='completed')return;
   setError('');setNotice('Stockfish analizi sunucuya gönderiliyor…');
   try{
     const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'engine_guard_submit',game_id:gameRow.id,engine_depth:8,moves:entries}});
     if(invokeError)throw invokeError;
     if(!data?.submitted)throw new Error(data?.error??'Motor raporu kaydedilemedi.');
     const summary=(data.reviews??[]).map((review:any)=>review.analyzed_player_id===session.user.id?'Senin': 'Rakibin').map((label:string,index:number)=>label+' top-1 '+Number(data.reviews[index]?.match_rate_percent??0).toFixed(1)+'%').join(' · ');
     setNotice('Veyra Engine Guard taraması kaydedildi. '+summary+'. Bu, tarayıcı Stockfish raporudur ve doğrulanmamış ön inceleme sinyalidir; otomatik yaptırım uygulanmadı.');
     setReviewMode(null);
   }catch(e){setError(messageOf(e));setNotice('Stockfish raporu sunucuya kaydedilemedi.');}
 }
 async function reportOpponent(){
   if(!gameRow||!session||reporting)return;
   const choice=window.prompt('Fair Play bildirimi nedeni:\n1 — Motor yardımı şüphesi\n2 — Maç dışı yardım\n3 — Hesap paylaşımı\n4 — Diğer şüpheli davranış','1');
   if(!choice)return;
   const reasons:Record<string,string>={'1':'engine_assistance','2':'outside_assistance','3':'account_sharing','4':'suspicious_behavior'};
   const reason=reasons[choice.trim()];
   if(!reason){setError('Geçerli bir bildirim nedeni seçilmedi.');return;}
   const details=window.prompt('İsteğe bağlı kısa açıklama (en fazla 500 karakter):','')??'';
   setReporting(true);setError('');
   try{
     const {error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'report_player',game_id:gameRow.id,reason,details}});
     if(invokeError)throw invokeError;
     setNotice('Fair Play bildirimin alındı. Tek başına bildirim otomatik ceza oluşturmaz; kayıt inceleme için saklandı.');
   }catch(e){setError(messageOf(e));}
   finally{setReporting(false);}
 }
 async function offerDraw(){
   if(!gameRow)return;
   setBusy(true);setError('');
   try{
     const {error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'offer_draw',game_id:gameRow.id}});
     if(invokeError)throw invokeError;
     await refreshGame(gameRow.id);
     setNotice('Beraberlik teklifin rakibe gönderildi.');
   }catch(e){setError(messageOf(e));await refreshGame(gameRow.id).catch(()=>undefined);}
   finally{setBusy(false);}
 }
 async function respondDraw(accept:boolean){
   if(!gameRow)return;
   setBusy(true);setError('');
   try{
     const {error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'respond_draw',game_id:gameRow.id,accept}});
     if(invokeError)throw invokeError;
     await refreshGame(gameRow.id);
     setNotice(accept?'Beraberlik kabul edildi.':'Beraberlik teklifi reddedildi.');
   }catch(e){setError(messageOf(e));await refreshGame(gameRow.id).catch(()=>undefined);}
   finally{setBusy(false);}
 }
 async function requestRematch(){
   if(!gameRow)return;
   setBusy(true);setError('');
   try{
     const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'request_rematch',game_id:gameRow.id}});
     if(invokeError)throw invokeError;
     setNotice(data?.already_pending?'Bu rakibe gönderilmiş bekleyen bir rövanş davetin zaten var.':'Rövanş daveti gönderildi. Rakibin Arkadaşlar sayfasındaki Bekleyen davetler bölümünden kabul edebilir.');
   }catch(e){setError(messageOf(e));}
   finally{setBusy(false);}
 }
 async function playMove(from:Square,to:Square){
   if(!gameRow||!myTurn)return;
   const trial=new Chess(gameRow.current_fen);
   let move;
   try{move=trial.move({from,to,promotion:'q'});}catch{return;}
   if(!move)return;
   setSelected(null);setTargets([]);setBusy(true);setError('');
   try{
     const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'submit_move',game_id:gameRow.id,uci:move.from+move.to+(move.promotion??'')}});
     if(invokeError)throw invokeError;
     await refreshGame(gameRow.id);
   }catch(e){setError(messageOf(e));await refreshGame(gameRow.id).catch(()=>undefined);}finally{setBusy(false);}
 }
 function clickSquare(square:Square){
   if(!myTurn||busy)return;
   const piece=chess.get(square);
   if(selected&&targets.includes(square)){void playMove(selected,square);return;}
   if(piece&&piece.color===myColor){setSelected(square);setTargets(chess.moves({square,verbose:true}).map(m=>m.to));}
   else{setSelected(null);setTargets([]);}
 }
 async function signOut(){await leaveQueue().catch(()=>undefined);await supabase.auth.signOut();setNotice('Veyra hesabından çıkış yapıldı.');}
 const boardSquares=Array.from({length:8},(_,row)=>files.map(file=>file+(8-row) as Square)).flat();
 const orderedSquares=flipping?boardSquares.slice().reverse():boardSquares;
 const opponentColor=myColor==='w'?'b':'w';
 const topClock=opponentColor==='w'?whiteClock:blackClock;
 const bottomClock=myColor==='w'?whiteClock:blackClock;
 const statusLabel=gameRow?.status==='completed'?(gameRow.termination==='checkmate'?'ŞAH MAT · '+(gameRow.result==='1-0'?'Beyaz':'Siyah')+' kazandı':gameRow.termination==='stalemate'?'PAT · Berabere':gameRow.result==='1/2-1/2'?'Berabere':gameRow.result==='1-0'?'Beyaz kazandı':'Siyah kazandı'):gameRow?.status==='aborted'?'Oyun iptal edildi':myTurn?'Hamle sende':'Rakibin hamlesi';
 const reviewPgn=gameRow?.pgn?.trim()?gameRow.pgn.replace(/\*\s*$/,gameRow.result??'*'):'';
 const finishedMoveCount=useMemo(()=>{if(!reviewPgn)return 0;try{const completed=new Chess();completed.loadPgn(reviewPgn);return completed.history().length;}catch{return 0;}},[reviewPgn]);

 return <main className="online-shell">
  <header className="online-header"><div><p className="online-kicker">VEYRA CHESS · REALTIME ARENA</p><h1>Çevrim içi satranç</h1><p>Yerel oyun, botlar veya hesap açmadan Guest olarak çevrim içi maç. Seçim senin.</p></div><span className="online-mark">♞</span></header>
  {error&&<div className="online-alert error" role="alert">{error}</div>}
  {notice&&<div className="online-alert" role="status">{notice}</div>}
  {!session?<section className="online-auth-card">
   <div className="online-card-heading"><span>◎</span><div><h2>{authMode==='signup'?'Veyra hesabı oluştur':'Hesabına giriş yap'}</h2><p>Çevrim içi rakip bulmak ve maçlarını bulutta saklamak için.</p></div></div>
   <form onSubmit={submitAuth} className="online-form">
    {authMode==='signup'&&<label>Oyuncu adı<input value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={24} autoComplete="nickname" required placeholder="Örn. VeyraKnight"/></label>}
    <label>E-posta<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required placeholder="ornek@email.com"/></label>
    <label>Parola<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} autoComplete={authMode==='signup'?'new-password':'current-password'} required placeholder="En az 8 karakter"/></label>
    <button className="online-primary" disabled={busy}>{busy?'İşleniyor…':authMode==='signup'?'Hesap oluştur':'Giriş yap'}</button>
   </form>
   <div className="online-guest-entry"><div><b>Hesapsız oyna</b><small>Sana Guest + 6 rastgele rakamlı bir ad verilir. Guest maçları derecesizdir.</small></div><button className="online-secondary" type="button" onClick={()=>void enterAsGuest()} disabled={busy}>♟ Guest olarak devam et</button></div>
    <button className="online-text-button" onClick={()=>{setAuthMode(v=>v==='signup'?'signin':'signup');setError('');setNotice('');}}>{authMode==='signup'?'Zaten hesabın var mı? Giriş yap':'Hesabın yok mu? Kayıt ol'}</button>
   <p className="online-footnote">E-posta hesabı kalıcıdır. Guest oturumu geçicidir; tarayıcı verileri silinirse aynı Guest kimliğine geri dönemezsin. Guest maçları derecesizdir. Guest girişi için Supabase'de Allow anonymous sign-ins etkin olmalıdır.</p>
  </section>:<section className="online-content">
   <div className="online-profile-bar"><div><small>{isGuest?'GEÇİCİ MİSAFİR OTURUMU':'VEYRA OYUNCUSU'}</small><b>{profile?.display_name??session.user.email}</b><span>{isGuest?'Guest maçları derecesiz · geçici oturum':'@'+(profile?.username??'yükleniyor')+' · Bullet '+(profile?.rating_bullet??1200)+' · Blitz '+(profile?.rating_blitz??1200)+' · Rapid '+(profile?.rating_rapid??1200)}</span></div><button className="online-text-button" onClick={()=>void signOut()}>Çıkış yap</button></div>
   {!gameRow?<>{!isGuest&&<><PrivateRoomPanel session={session} onGameStarted={async(gameId,message)=>{await refreshGame(gameId);setQueueState('matched');setNotice(message);}}/><OnlineHistoryPanel session={session} onOpenGame={async(gameId)=>{await refreshGame(gameId);setQueueState('matched');setNotice('Geçmiş maçın açıldı.');}}/></>}<div className="online-match-card">
    <div><p className="online-kicker">HIZLI EŞLEŞTİRME · {isGuest?'DERECESİZ':'PUANLI'}</p><h2>Rakibini bul</h2><p>{isGuest?'Guest oturumunla aynı süre kontrolünü seçen başka bir misafirle derecesiz eşleş.':'Veyra hesabınla aynı süre kontrolünü seçen ve yakın puandaki rakiple eşleş.'}</p></div>
    <div className="online-verified-badge">{isGuest?'♟ Guest · Geçici oturum':'✓ Veyra hesabı hazır'}</div>
    <label>Süre kontrolü<select value={timeIndex} onChange={e=>setTimeIndex(Number(e.target.value))} disabled={queueState==='waiting'}>{TIMES.map((t,i)=><option key={t.label} value={i}>{t.label}</option>)}</select></label>
    {queueState==='waiting'?<button className="online-secondary" onClick={()=>void leaveQueue()} disabled={busy}>Kuyruktan ayrıl</button>:<button className="online-primary" onClick={()=>void joinQueue(false)} disabled={busy||!profile}>{busy?'Bağlanıyor…':isGuest?'⚡ Hızlı eşleştir · Derecesiz':'⚡ Hızlı eşleştir · Dereceli'}</button>}
    <button className="online-text-button" onClick={()=>setCustomSettings(v=>!v)}>{customSettings?'Özel ayarları kapat':'⚙ Özel eşleştirme ayarları'}</button>
    {customSettings&&<div className="online-custom-settings">
      <p>{isGuest?'Özel maç aralığını belirle. Bu maç derecesizdir.':'Özel maç aralığını belirle. Bu seçenek de derecelidir.'}</p>
      <label>Başlangıç süresi (saniye)<input type="number" min="10" max="86400" value={customSeconds} onChange={e=>setCustomSeconds(Math.max(10,Math.min(86400,Number(e.target.value))))} disabled={queueState==='waiting'}/></label>
      <label>Hamle artışı (saniye)<input type="number" min="0" max="120" value={customIncrement} onChange={e=>setCustomIncrement(Math.max(0,Math.min(120,Number(e.target.value))))} disabled={queueState==='waiting'}/></label>
      <label>Puan aralığı · ±{ratingRange}<input type="range" min="100" max="2000" step="50" value={ratingRange} onChange={e=>setRatingRange(Number(e.target.value))} disabled={queueState==='waiting'}/></label>
      {queueState!=='waiting'&&<button className="online-secondary" onClick={()=>void joinQueue(true)} disabled={busy||!profile}>{busy?'Bağlanıyor…':isGuest?'Özel ayarlarla derecesiz eşleştir':'Özel ayarlarla dereceli eşleştir'}</button>}
    </div>}
   </div></>:gameRow.status==='in_progress'?<div className="online-game-card">
    <div className="online-game-top"><div><p className="online-kicker">CANLI MAÇ</p><h2>{statusLabel}</h2><small>{TIMES.find(t=>t.seconds===gameRow.time_control_seconds)?.label??gameRow.time_control_seconds+' sn'} · {gameRow.rated?'Dereceli':'Derecesiz'}</small></div><button className="online-secondary" onClick={()=>{setGameRow(null);setQueueState('idle');}}>Maçı gizle</button></div>
    <div className="online-board-layout"><div className="online-board-column">
      <div className="online-player"><span>{opponentProfile?.display_name??'Rakip'} · {opponentColor==='w'?'Beyaz':'Siyah'}</span><b className={chess.turn()===opponentColor?'clock-active':''}>{formatClock(topClock)}</b></div>
      <div className="online-board">{orderedSquares.map(square=>{const piece=chess.get(square);const isLight=(files.indexOf(square[0])+Number(square[1]))%2===1;return <button key={square} className={'online-square '+(isLight?'light':'dark')+(selected===square?' selected':'')+(targets.includes(square)?' target':'')} onClick={()=>clickSquare(square)} aria-label={square}>{piece&&<span className={piece.color==='w'?'white-piece':'black-piece'}>{PIECES[piece.color+piece.type]}</span>}</button>;})}</div>
      <div className="online-player"><span>{profile?.display_name??'Sen'} · {myColor==='w'?'Beyaz':'Siyah'}</span><b className={chess.turn()===myColor?'clock-active':''}>{formatClock(bottomClock)}</b></div>
    </div><aside className="online-game-info"><div><small>OYUN DURUMU</small><b>{statusLabel}</b></div><div><small>HAMLE SAYISI</small><b>{chess.history().length}</b></div><div><small>SON HAMLE</small><b>{chess.history().slice(-1)[0]??'—'}</b></div>{gameRow.draw_offer_by===session?.user.id?<div className="online-draw-pending">Beraberlik teklifin rakibin yanıtını bekliyor.</div>:gameRow.draw_offer_by?<div className="online-draw-response"><b>Rakibin beraberlik teklif etti.</b><button className="online-primary" onClick={()=>void respondDraw(true)} disabled={busy}>Kabul et</button><button className="online-secondary" onClick={()=>void respondDraw(false)} disabled={busy}>Reddet</button></div>:<button className="online-secondary" onClick={()=>void offerDraw()} disabled={busy}>Beraberlik teklif et</button>}<button className="online-secondary" onClick={()=>void resignGame()} disabled={busy}>Maçı terk et</button><button className="online-secondary" onClick={()=>void reportOpponent()} disabled={busy||reporting}>{reporting?'Gönderiliyor…':'⚑ Rakibi Fair Play’e bildir'}</button><button className="online-secondary" onClick={()=>setFlipping(v=>!v)}>Tahtayı çevir</button></aside></div>
    <LiveGameSocial gameId={gameRow.id}/>
    <p className="online-footnote">Hamleler sunucuda chess.js ile doğrulanır. Tarayıcı bağlantısı kesilirse aynı hesaptan tekrar açıp aktif maçı yeniden yükleyebilirsin.</p>
   </div>:reviewMode&&reviewPgn?<GameReview archive={[]} initialPgn={reviewPgn} autoStartDepth={reviewMode==='quick'||reviewMode==='guard'?8:12} onEngineGuardReport={reviewMode==='guard'?submitEngineGuardReport:undefined} onBack={()=>setReviewMode(null)}/>:<div className="online-match-card online-result-card">
    <div><p className="online-kicker">MAÇ TAMAMLANDI · MAÇ SONU RAPORU</p><h2>{statusLabel}</h2><p>{gameRow.termination==='resignation'?'Oyunculardan biri maçı terk etti.':gameRow.termination==='agreement'?'İki oyuncu beraberlikte anlaştı.':gameRow.termination==='timeout'?'Süre doldu.':gameRow.termination==='checkmate'?'Şah mat.':gameRow.termination==='stalemate'?'Pat: yasal hamle yok ve şah çekilmiyor.':gameRow.termination==='draw'?'Satranç kurallarına göre beraberlik.':'Maç sonucu kaydedildi.'}</p><div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:12}}><span className="online-verified-badge">♟ {finishedMoveCount} yarım hamle</span><span className="online-verified-badge">{gameRow.rated?'Dereceli maç':'Derecesiz maç'}</span><span className="online-verified-badge">{gameRow.result??'Sonuç kaydedildi'}</span></div></div>
    <div className="online-result-actions"><button className="online-primary" onClick={()=>setReviewMode('quick')} disabled={!reviewPgn}>⚡ Hızlı Analiz</button><button className="online-primary" onClick={()=>setReviewMode('full')} disabled={!reviewPgn}>♟ Oyunu Analiz Et</button><button className="online-secondary" onClick={()=>void auditGameRecord()} disabled={auditing}>{auditing?'Denetleniyor…':'⚑ Güvenlik kaydını denetle'}</button><button className="online-secondary" onClick={()=>setReviewMode('guard')} disabled={!reviewPgn}>♜ Stockfish Fair Play taraması</button>{!isGuest&&<button className="online-secondary" onClick={()=>void requestRematch()} disabled={busy}>♜ Aynı rakiple rövanş iste</button>}<button className="online-secondary" onClick={()=>{setGameRow(null);setQueueState('idle');setNotice('Yeni maç için hazırsın.');}}>Yeni rakip bul</button><button className="online-text-button" onClick={()=>setGameRow(null)}>Maç sonucunu gizle</button></div>
    <p className="online-footnote">{reviewPgn?"Hızlı Analiz 8 derinlikte kısa bir motor incelemesi başlatır. Oyunu Analiz Et Standart 12 derinlikte Game Review açar. Stockfish Fair Play taraması ise MultiPV 3 ile iki oyuncunun hamle tercihlerini ön inceleme için karşılaştırır.":"Bu maç için kaydedilmiş PGN bulunamadı; analiz başlatılamıyor."} {isGuest?'Guest oturumunda rövanş daveti gönderilemez.':'Rövanş isteği aynı süre kontrolüyle rakibine özel maç daveti olarak gider.'}</p>
   </div>}
  </section>}
 </main>;
}
