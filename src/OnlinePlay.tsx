import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import GameReview from './GameReview';
import LiveGameSocial from './LiveGameSocial';
import PrivateRoomPanel from './PrivateRoomPanel';
import OnlineHistoryPanel from './OnlineHistoryPanel';
import LichessServerPlay from './LichessServerPlay';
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
 const [serverChoice,setServerChoice]=useState<'veyra'|'lichess'>(()=>{try{return sessionStorage.getItem('checkmate-arena-lichess-session-token-v1')?'lichess':'veyra';}catch{return 'veyra';}});
 const [session,setSession]=useState<Session|null>(null),[profile,setProfile]=useState<Profile|null>(null),[isGuest,setIsGuest]=useState(false);
 const quickLaunchRequested=new URLSearchParams(window.location.hash.split('?')[1]??'').get('quick')==='1';
 const quickLaunchStarted=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [timeIndex,setTimeIndex]=useState(1),[queueState,setQueueState]=useState<'idle'|'waiting'|'matched'>('idle'),[rated,setRated]=useState(true);
 const [customSettings,setCustomSettings]=useState(false),[ratingRange,setRatingRange]=useState(500),[customSeconds,setCustomSeconds]=useState(300),[customIncrement,setCustomIncrement]=useState(2);
 useEffect(()=>{if(isGuest)setRated(false);else if(session)setRated(true);},[isGuest,session?.user.id]);
 const [gameRow,setGameRow]=useState<GameRow|null>(null),[selected,setSelected]=useState<Square|null>(null),[targets,setTargets]=useState<Square[]>([]);
 const [opponentProfile,setOpponentProfile]=useState<Pick<Profile,'username'|'display_name'>|null>(null);
 const [now,setNow]=useState(Date.now()),[flipping,setFlipping]=useState(false);
 const [isOnline,setIsOnline]=useState(()=>typeof navigator==='undefined'?true:navigator.onLine);
 const [clockSync,setClockSync]=useState<{rttMs:number;offsetMs:number;sampledAt:number}|null>(null);
 const [focusMode,setFocusMode]=useState(false);
 const gameStageRef=useRef<HTMLElement|null>(null);
 const serverClockOffsetRef=useRef(0);
 const clockSyncInFlightRef=useRef(false);
 const [reporting,setReporting]=useState(false),[auditing,setAuditing]=useState(false);
 const [reviewMode,setReviewMode]=useState<'quick'|'full'|'guard'|null>(null);
 useEffect(()=>{
   const onOffline=()=>{reconnectPendingRef.current=true;setIsOnline(false);setNotice('İnternet bağlantısı kesildi. Tahta korunuyor; çevrim dışıyken hamle gönderemezsin.');};
   const onOnline=()=>{setIsOnline(true);setNotice('İnternet bağlantısı geri geldi. Maçın sunucudaki son durumu eşitleniyor…');};
   window.addEventListener('offline',onOffline);
   window.addEventListener('online',onOnline);
   return()=>{window.removeEventListener('offline',onOffline);window.removeEventListener('online',onOnline);};
 },[]);
 const timeoutClaimed=useRef<string|null>(null);
 const timeoutRetryAfter=useRef(0);
 const timeoutRetryGameId=useRef<string|null>(null);
 const previousFenRef=useRef<{id:string;fen:string}|null>(null);
 const reconnectPendingRef=useRef(false);
 const queueHeartbeatInFlightRef=useRef(false);
 const queueJoinInFlightRef=useRef(false);

 const syncClock=useCallback(async()=>{
   if(serverChoice!=='veyra'||!session||!navigator.onLine||clockSyncInFlightRef.current)return;
   clockSyncInFlightRef.current=true;
   const wallStart=Date.now();
   const performanceStart=performance.now();
   try{
     const {data,error:syncError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'clock_sync'}});
     if(syncError)throw syncError;
     const rttMs=Math.max(0,performance.now()-performanceStart);
     const serverNowMs=Number(data?.server_now_ms);
     if(!Number.isFinite(serverNowMs)||serverNowMs<=0)throw new Error('Sunucu saat bilgisi geçersiz.');
     const clientMidpoint=wallStart+rttMs/2;
     const offsetMs=serverNowMs-clientMidpoint;
     serverClockOffsetRef.current=offsetMs;
     setClockSync({rttMs:Math.round(rttMs),offsetMs:Math.round(offsetMs),sampledAt:Date.now()});
     setNow(Date.now()+offsetMs);
   }catch{
     // Keep the last valid offset; server-side move and timeout decisions remain authoritative.
   }finally{
     clockSyncInFlightRef.current=false;
   }
 },[session?.user.id,serverChoice]);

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
 const guestInitStarted=useRef(false);
 useEffect(()=>{
   if(serverChoice==='lichess')return;
   let alive=true;
   const startGuest=async()=>{
    if(guestInitStarted.current)return;
    guestInitStarted.current=true;setBusy(true);setError('');setNotice('Misafir oturumu hazırlanıyor…');
    const random=new Uint32Array(1);
    if(typeof crypto!=='undefined'&&typeof crypto.getRandomValues==='function')crypto.getRandomValues(random);
    else random[0]=Math.floor(Math.random()*0xffffffff);
    const guestName='Guest'+String((random[0]??0)%900000+100000);
    try{
     const {data,error:guestError}=await supabase.auth.signInAnonymously({options:{data:{username:guestName,display_name:guestName,is_guest:true}}});
     if(guestError)throw guestError;
     if(!data.session||!data.user)throw new Error('Misafir oturumu oluşturuldu ancak oturum bilgisi alınamadı.');
     if(!alive)return;
     setSession(data.session);setIsGuest(true);await refreshProfile(data.user.id);
     if(alive)setNotice(guestName+' olarak bağlandın. Çevrim içi maçların derecesizdir.');
    }catch(caught){
     const message=messageOf(caught);
     if(alive)setError(message.toLowerCase().includes('anonymous')?message+' Misafir oturumu için sunucuda anonim oturum izni açık olmalı.':message);
    }finally{if(alive)setBusy(false);}
   };
   void supabase.auth.getSession().then(async({data})=>{
    if(!alive)return;
    if(data.session){
     const guest=isGuestUser(data.session.user);
     setSession(data.session);setIsGuest(guest);
     try{await refreshProfile(data.session.user.id);if(alive)setNotice(guest?'Misafir oturumun hazır. Çevrim içi maçların derecesizdir.':'Veyra hesabınla bağlandın.');}catch(e){if(alive)setError(messageOf(e));}
    }else if(alive)void startGuest();
   }).catch(e=>{if(alive)setError(messageOf(e));});
   const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{
    setSession(next);setIsGuest(isGuestUser(next?.user));
    if(!next){setProfile(null);setGameRow(null);setQueueState('idle');setOpponentProfile(null);setIsGuest(false);}
    else window.setTimeout(()=>{void refreshProfile(next.user.id).catch(e=>setError(messageOf(e)));},0);
   });
   return()=>{alive=false;subscription.unsubscribe();};
  },[refreshProfile,serverChoice]);
 useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()+serverClockOffsetRef.current),250);return()=>window.clearInterval(timer);},[]);
 useEffect(()=>{
   if(!session||serverChoice!=='veyra'||!gameRow?.id||gameRow.status!=='in_progress')return;
   void syncClock();
   const timer=window.setInterval(()=>void syncClock(),15000);
   const onOnline=()=>void syncClock();
   window.addEventListener('online',onOnline);
   return()=>{window.clearInterval(timer);window.removeEventListener('online',onOnline);};
 },[session?.user.id,serverChoice,gameRow?.id,gameRow?.status,syncClock]);
 useEffect(()=>{
   const onFullscreenChange=()=>{if(!document.fullscreenElement)setFocusMode(false);};
   document.addEventListener('fullscreenchange',onFullscreenChange);
   return()=>document.removeEventListener('fullscreenchange',onFullscreenChange);
 },[]);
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
 // A FEN restores the current position but deliberately contains no move history.
 // Use the server-authored PGN for the move counter and last-move panel.
 const [moveHistory,setMoveHistory]=useState<string[]>([]);
 useEffect(()=>{
   const gameId=gameRow?.id;
   if(!gameId){setMoveHistory([]);return;}
   let active=true;
   const loadMoveHistory=async()=>{
     const {data,error:historyError}=await supabase.from('game_moves')
       .select('ply,san').eq('game_id',gameId).order('ply',{ascending:true});
     if(!active)return;
     const loggedMoves=!historyError&&data
       ?data.map(row=>String(row.san??'')).filter(Boolean)
       :[];
     // Guest RLS can return an empty move-log result without an error. Prefer a
     // server-authored PGN only when it replays to the authoritative current FEN;
     // this prevents a temporarily empty/lagging move log from showing 0 moves.
     if(gameRow?.pgn){
       try{
         const replay=new Chess();
         replay.loadPgn(gameRow.pgn);
         const pgnMoves=replay.history();
         if(replay.fen()===gameRow.current_fen&&pgnMoves.length>=loggedMoves.length){
           setMoveHistory(pgnMoves);
           return;
         }
       }catch{/* Keep the validated move-log rows below. */}
     }
     setMoveHistory(loggedMoves);
   };
   void loadMoveHistory();
   return()=>{active=false;};
 },[gameRow?.id,gameRow?.pgn]);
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
     try{
       await refreshGame(gameRow.id);
       if(active&&reconnectPendingRef.current&&navigator.onLine){
         reconnectPendingRef.current=false;
         setNotice('Bağlantı kuruldu. Maçın güncel durumu eşitlendi.');
       }
     }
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
   const onOnline=()=>{setIsOnline(true);setNotice('İnternet bağlantısı geri geldi. Maç durumu eşitleniyor…');void syncLatest();};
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
   let active=true,checking=false;
   const acceptGame=(row:unknown)=>{
     if(!active||!row||typeof row!=='object')return;
     const game=row as GameRow;
     if(game.status!=='in_progress'||(game.white_player_id!==session.user.id&&game.black_player_id!==session.user.id))return;
     setGameRow(game);setQueueState('matched');setError('');setNotice('Rakibin bulundu. İyi oyunlar!');
   };
   const check=async():Promise<boolean>=>{
     if(!active||checking||!navigator.onLine)return false;
     checking=true;
     try{
       const {data,error:lookupError}=await supabase.from('games').select('*').or('white_player_id.eq.'+session.user.id+',black_player_id.eq.'+session.user.id).eq('status','in_progress').order('started_at',{ascending:false}).limit(1).maybeSingle();
       if(!active)return false;
       if(lookupError){setNotice('Eşleşme bağlantısı yenileniyor; kuyrukta kalmaya devam ediyorsun.');return false;}
       if(data){acceptGame(data);return true;}
       return false;
     }catch{
       if(active)setNotice('Bağlantı geçici olarak kesildi. Eşleşme kuyruğu korunuyor; yeniden bağlanınca kontrol edilecek.');
       return false;
     }finally{checking=false;}
   };
   const heartbeat=async()=>{
     if(!active||!navigator.onLine||queueHeartbeatInFlightRef.current)return;
     queueHeartbeatInFlightRef.current=true;
     try{
       const {data,error:heartbeatError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'heartbeat_queue'}});
       if(heartbeatError)throw heartbeatError;
       if(data?.status==='not_waiting'&&active){
         const found=await check();
         if(!found&&active){
           setNotice('Eşleşme bağlantısı yenilendi. Kuyruğa otomatik olarak yeniden katılıyorsun…');
           await joinQueue(customSettings);
         }
       }
     }catch{
       if(active)setNotice('Kuyruk bağlantısı yenileniyor. Bağlantı geri geldiğinde otomatik toparlanacak.');
     }finally{
       queueHeartbeatInFlightRef.current=false;
     }
   };
   const channel=supabase.channel('veyra-matchmaking-'+session.user.id)
     .on('postgres_changes',{event:'INSERT',schema:'public',table:'games'},payload=>acceptGame(payload.new))
     .on('postgres_changes',{event:'UPDATE',schema:'public',table:'games'},payload=>acceptGame(payload.new))
     .subscribe(status=>{
       if(status==='SUBSCRIBED')void check();
       else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED')setNotice('Canlı eşleşme bildirimi yeniden bağlanıyor; güvenli yedek kontrol aktif.');
     });
   void check();void heartbeat();
   const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void check();},2500);
   const heartbeatTimer=window.setInterval(()=>void heartbeat(),20000);
   const onOnline=()=>{void check();void heartbeat();};
   const onVisible=()=>{if(document.visibilityState==='visible'){void check();void heartbeat();}};
   window.addEventListener('online',onOnline);
   document.addEventListener('visibilitychange',onVisible);
   return()=>{
     active=false;window.clearInterval(timer);window.clearInterval(heartbeatTimer);window.removeEventListener('online',onOnline);document.removeEventListener('visibilitychange',onVisible);
     void supabase.removeChannel(channel);
   };
 },[queueState,session,customSettings,customSeconds,customIncrement,timeIndex,ratingRange,rated,isGuest]);

 async function joinQueue(custom=false){
   if(!session||!profile||queueJoinInFlightRef.current)return;
   queueJoinInFlightRef.current=true;
   setBusy(true);setError('');setNotice('');
   try{
     const selectedTime=custom?{seconds:customSeconds,increment:customIncrement}:TIMES[timeIndex];
     const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'join_queue',time_control_seconds:selectedTime.seconds,increment_seconds:selectedTime.increment,rated:!isGuest&&rated,rating_range:ratingRange}});
     if(invokeError)throw invokeError;
     const result=data as QueueResult;
     if(result.status==='matched'||result.status==='already_playing'){
       if(!result.game_id)throw new Error('Sunucu maç kimliği döndürmedi.');
       await refreshGame(result.game_id);setQueueState('matched');setNotice('Rakibin bulundu. Maç başladı!');
     }else{setQueueState('waiting');setNotice('Rakip aranıyor. Bu ekranı açık tut; eşleşme otomatik kontrol ediliyor.');}
   }catch(e){setError(messageOf(e));}finally{setBusy(false);queueJoinInFlightRef.current=false;}
 }
 useEffect(()=>{
   if(serverChoice!=='veyra'||!quickLaunchRequested||quickLaunchStarted.current||!session||!profile||queueState!=='idle')return;
   quickLaunchStarted.current=true;
   window.history.replaceState(window.history.state,'',window.location.pathname+'#/online');
   void joinQueue(false);
 },[quickLaunchRequested,session,profile,queueState,serverChoice]);
 async function leaveQueue(){
   if(!session)return;
   setBusy(true);
   try{const {error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'leave_queue'}});if(invokeError)throw invokeError;setQueueState('idle');setNotice('Eşleştirme kuyruğundan ayrıldın.');}
   catch(e){setError(messageOf(e));}finally{setBusy(false);}
 }
 async function resignGame(){
   if(!gameRow||!window.confirm('Bu maçı terk etmek istediğine emin misin? Rakibin galip sayılacak.'))return;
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
 async function enterFocusMode(){
   setFocusMode(true);
 }
 async function exitFocusMode(){
   setFocusMode(false);
   if(document.fullscreenElement){
     try{await document.exitFullscreen();}catch{/* The focus layout still exits locally. */}
   }
 }
 async function enterFullscreen(){
   setFocusMode(true);
   try{
     if(gameStageRef.current?.requestFullscreen)await gameStageRef.current.requestFullscreen();
   }catch{
     setNotice('Tam ekran izni kullanılamadı; odak görünümü açık kaldı.');
   }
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
   if(!isOnline||!navigator.onLine){setNotice('İnternet bağlantısı yok. Hamlen sunucuya gönderilmedi; yeniden bağlanınca tekrar deneyebilirsin.');return;}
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
   if(!myTurn||busy||!isOnline)return;
   const piece=chess.get(square);
   if(selected&&targets.includes(square)){void playMove(selected,square);return;}
   if(piece&&piece.color===myColor){setSelected(square);setTargets(chess.moves({square,verbose:true}).map(m=>m.to));}
   else{setSelected(null);setTargets([]);}
 }
 const boardDrag=useBoardDrag<Square>((from,to)=>{void playMove(from,to);},from=>{const piece=chess.get(from);return Boolean(piece&&piece.color===myColor&&myTurn&&isOnline&&!busy);});
  const boardSquares=Array.from({length:8},(_,row)=>files.map(file=>file+(8-row) as Square)).flat();
 const orderedSquares=flipping?boardSquares.slice().reverse():boardSquares;
 const opponentColor=myColor==='w'?'b':'w';
 const topClock=opponentColor==='w'?whiteClock:blackClock;
 const bottomClock=myColor==='w'?whiteClock:blackClock;
 const statusLabel=gameRow?.status==='completed'?(gameRow.termination==='checkmate'?'ŞAH MAT · '+(gameRow.result==='1-0'?'Beyaz':'Siyah')+' kazandı':gameRow.termination==='stalemate'?'PAT · Berabere':gameRow.result==='1/2-1/2'?'Berabere':gameRow.result==='1-0'?'Beyaz kazandı':'Siyah kazandı'):gameRow?.status==='aborted'?'Oyun iptal edildi':myTurn?'Hamle sende':'Rakibin hamlesi';
 const reviewPgn=gameRow?.pgn?.trim()?gameRow.pgn.replace(/\*\s*$/,gameRow.result??'*'):'';
 const finishedMoveCount=useMemo(()=>{if(!reviewPgn)return 0;try{const completed=new Chess();completed.loadPgn(reviewPgn);return completed.history().length;}catch{return 0;}},[reviewPgn]);

 return <main className="online-shell">
  <header className="online-header"><div><p className="online-kicker">VEYRA CHESS · REALTIME ARENA</p><h1>Çevrim içi satranç</h1><p>Veyra'nın misafir eşleşmesi veya bağlı Lichess hesabınla Lichess sunucusunda maç.</p></div><span className="online-mark">♞</span></header>
  <div className="online-provider-switcher" role="tablist" aria-label="Çevrim içi oyun sunucusu"><button type="button" role="tab" aria-selected={serverChoice==='veyra'} className={serverChoice==='veyra'?'active':''} onClick={()=>setServerChoice('veyra')}><span>♟</span><b>Veyra Arena</b><small>Misafir · Veyra sunucusu</small></button><button type="button" role="tab" aria-selected={serverChoice==='lichess'} className={serverChoice==='lichess'?'active':''} onClick={()=>setServerChoice('lichess')}><span>♞</span><b>Lichess sunucusu</b><small>Bağlı Lichess hesabı</small></button></div>
  {serverChoice==='lichess'?<LichessServerPlay onBack={()=>setServerChoice('veyra')} autoSeek={quickLaunchRequested}/>:<>
  {error&&<div className="online-alert error" role="alert">{error}</div>}
  {notice&&<div className="online-alert" role="status">{notice}</div>}
  {!session?<section className="online-auth-card"><div className="online-card-heading"><span>♟</span><div><h2>Misafir oturumu hazırlanıyor</h2><p>Çevrim içi oyun için gereken teknik oturum arka planda oluşturuluyor. Hesap veya parola gerekmiyor.</p></div></div><p className="online-footnote">{error||'Bağlantı kurulunca rakip arama ekranı açılacak.'}</p>{error&&<button className="online-secondary" type="button" onClick={()=>window.location.reload()}>Yeniden dene</button>}</section>:<section ref={gameStageRef} className={"online-content"+(focusMode?" online-focus-mode":"")}>
   <div className="online-profile-bar"><div><small>{isGuest?'GEÇİCİ MİSAFİR OTURUMU':'VEYRA HESABI'}</small><b>{profile?.display_name??'Guest oyuncusu'}</b><span>{isGuest?'Bu cihazda otomatik oluşturuldu · Maçlar derecesiz':`Bağlı Veyra hesabı · Varsayılan: ${rated?'dereceli':'derecesiz'}`}</span></div><span className="online-verified-badge">{isGuest?'♟ Guest':'✓ Veyra hesabı'}</span></div>
   {!gameRow?<>{!isGuest&&<><PrivateRoomPanel session={session} onGameStarted={async(gameId,message)=>{await refreshGame(gameId);setQueueState('matched');setNotice(message);}}/><OnlineHistoryPanel session={session} onOpenGame={async(gameId)=>{await refreshGame(gameId);setQueueState('matched');setNotice('Geçmiş maçın açıldı.');}}/></>}<div className="online-match-card">
    <div><p className="online-kicker">HIZLI EŞLEŞTİRME · {isGuest||!rated?'DERECESİZ':'DERECELİ'}</p><h2>Rakibini bul</h2><p>{isGuest?'Guest oturumunla aynı süre kontrolünü seçen herhangi bir oyuncuyla derecesiz eşleş.':`Veyra hesabınla aynı süre kontrolünü seçen bir oyuncuyla ${rated?'dereceli':'derecesiz'} eşleş.`}</p></div>
    <div className="online-verified-badge">{isGuest?'♟ Guest · Geçici oturum':'✓ Veyra hesabı'}</div>
    <label>Süre kontrolü<select value={timeIndex} onChange={e=>setTimeIndex(Number(e.target.value))} disabled={queueState==='waiting'}>{TIMES.map((t,i)=><option key={t.label} value={i}>{t.label}</option>)}</select></label>
    {!isGuest&&<label className="online-rated-toggle"><input type="checkbox" checked={rated} onChange={e=>setRated(e.target.checked)} disabled={queueState==='waiting'}/> Dereceli maç · Veyra puanım etkilensin</label>}
    {queueState==='waiting'?<button className="online-secondary" onClick={()=>void leaveQueue()} disabled={busy}>Kuyruktan ayrıl</button>:<button className="online-primary" onClick={()=>void joinQueue(false)} disabled={busy||!profile}>{busy?'Bağlanıyor…':`⚡ Hızlı eşleştir · ${isGuest||!rated?'Derecesiz':'Dereceli'}`}</button>}
    <button className="online-text-button" onClick={()=>setCustomSettings(v=>!v)}>{customSettings?'Özel ayarları kapat':'⚙ Özel eşleştirme ayarları'}</button>
    {customSettings&&<div className="online-custom-settings">
      <p>Özel süre kontrolünü belirle. {isGuest||!rated?'Derecesiz maçlar puan farkına bakmadan eşleşir.':'Dereceli maçlarda puan aralığı bekleme süresince genişler.'}</p>
      <label>Başlangıç süresi (saniye)<input type="number" min="10" max="86400" value={customSeconds} onChange={e=>setCustomSeconds(Math.max(10,Math.min(86400,Number(e.target.value))))} disabled={queueState==='waiting'}/></label>
      <label>Hamle artışı (saniye)<input type="number" min="0" max="120" value={customIncrement} onChange={e=>setCustomIncrement(Math.max(0,Math.min(120,Number(e.target.value))))} disabled={queueState==='waiting'}/></label>
      {!isGuest&&rated&&<label>Puan aralığı · ±{ratingRange}<input type="range" min="100" max="2000" step="50" value={ratingRange} onChange={e=>setRatingRange(Number(e.target.value))} disabled={queueState==='waiting'}/></label>}
      {queueState!=='waiting'&&<button className="online-secondary" onClick={()=>void joinQueue(true)} disabled={busy||!profile}>{busy?'Bağlanıyor…':`Özel ayarlarla ${isGuest||!rated?'derecesiz':'dereceli'} eşleştir`}</button>}
    </div>}
   </div></>:gameRow.status==='in_progress'?<div className="online-game-card">
    <div className="online-game-top"><div><p className="online-kicker">CANLI MAÇ</p><h2>{statusLabel}</h2><small>{TIMES.find(t=>t.seconds===gameRow.time_control_seconds)?.label??gameRow.time_control_seconds+' sn'} · {gameRow.rated?'Dereceli':'Derecesiz'}</small></div><div className="online-game-top-actions"><span className="online-connection-pill" data-testid="online-connection-health" aria-live="polite"><b>{!isOnline?'Çevrim dışı':clockSync?'Bağlı · '+clockSync.rttMs+' ms':'Bağlantı ölçülüyor…'}</b><small data-testid="clock-offset">{clockSync?'Saat farkı '+(clockSync.offsetMs>0?'+':'')+clockSync.offsetMs+' ms':'Saat farkı ölçülüyor'}</small></span><button className="online-secondary" data-testid="focus-mode-toggle" onClick={()=>focusMode?void exitFocusMode():enterFocusMode()}>{focusMode?'Odak modundan çık':'◎ Odak modu'}</button><button className="online-secondary" data-testid="fullscreen-toggle" onClick={()=>void enterFullscreen()}>⛶ Tam ekran</button><button className="online-secondary" onClick={()=>{if(focusMode)void exitFocusMode();setGameRow(null);setQueueState('idle');}}>Maçı gizle</button></div></div>
    <div className="online-board-layout"><div className="online-board-column">
      <div className="online-player"><span>{opponentProfile?.display_name??'Rakip'} · {opponentColor==='w'?'Beyaz':'Siyah'}</span><b className={chess.turn()===opponentColor?'clock-active':''}>{formatClock(topClock)}</b></div>
      <div className="online-board">{orderedSquares.map(square=>{const piece=chess.get(square);const isLight=(files.indexOf(square[0])+Number(square[1]))%2===1;return <button key={square} className={'online-square '+(isLight?'light':'dark')+(selected===square?' selected':'')+(targets.includes(square)?' target':'')} disabled={!myTurn||!isOnline||busy} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;clickSquare(square);}} aria-label={square}>{piece&&<span {...boardDrag.pieceProps(square,piece.color===myColor&&myTurn&&!busy)} className={piece.color==='w'?'white-piece':'black-piece'}>{PIECES[piece.color+piece.type]}</span>}</button>;})}</div>
      <div className="online-player"><span>{profile?.display_name??'Sen'} · {myColor==='w'?'Beyaz':'Siyah'}</span><b className={chess.turn()===myColor?'clock-active':''}>{formatClock(bottomClock)}</b></div>
    </div><aside className="online-game-info"><div><small>OYUN DURUMU</small><b>{statusLabel}</b></div><div><small>HAMLE SAYISI</small><b>{moveHistory.length}</b></div><div><small>SON HAMLE</small><b>{moveHistory.slice(-1)[0]??'—'}</b></div>{gameRow.draw_offer_by===session?.user.id?<div className="online-draw-pending">Beraberlik teklifin rakibin yanıtını bekliyor.</div>:gameRow.draw_offer_by?<div className="online-draw-response"><b>Rakibin beraberlik teklif etti.</b><button className="online-primary" onClick={()=>void respondDraw(true)} disabled={busy}>Kabul et</button><button className="online-secondary" onClick={()=>void respondDraw(false)} disabled={busy}>Reddet</button></div>:<button className="online-secondary" onClick={()=>void offerDraw()} disabled={busy}>Beraberlik teklif et</button>}<button className="online-secondary" onClick={()=>void resignGame()} disabled={busy}>Maçı terk et</button><button className="online-secondary online-report-button" onClick={()=>void reportOpponent()} disabled={busy||reporting}>{reporting?'Gönderiliyor…':'⚑ Rakibi Fair Play’e bildir'}</button><button className="online-secondary" onClick={()=>setFlipping(v=>!v)}>Tahtayı çevir</button></aside></div>
    {!focusMode&&<LiveGameSocial gameId={gameRow.id}/>}
    {!focusMode&&<p className="online-footnote">Hamleler sunucuda chess.js ile doğrulanır. Misafir kimliği bu tarayıcıda saklanır; tarayıcı verilerini temizlersen aynı kimliğe dönemeyebilirsin.</p>}
   </div>:reviewMode&&reviewPgn?<GameReview archive={[]} initialPgn={reviewPgn} autoStartDepth={reviewMode==='quick'||reviewMode==='guard'?8:12} onEngineGuardReport={reviewMode==='guard'?submitEngineGuardReport:undefined} onBack={()=>setReviewMode(null)}/>:<div className="online-match-card online-result-card">
    <div><p className="online-kicker">MAÇ TAMAMLANDI · MAÇ SONU RAPORU</p><h2>{statusLabel}</h2><p>{gameRow.termination==='resignation'?'Oyunculardan biri maçı terk etti.':gameRow.termination==='agreement'?'İki oyuncu beraberlikte anlaştı.':gameRow.termination==='timeout'?'Süre doldu.':gameRow.termination==='checkmate'?'Şah mat.':gameRow.termination==='stalemate'?'Pat: yasal hamle yok ve şah çekilmiyor.':gameRow.termination==='draw'?'Satranç kurallarına göre beraberlik.':'Maç sonucu kaydedildi.'}</p><div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:12}}><span className="online-verified-badge">♟ {finishedMoveCount} yarım hamle</span><span className="online-verified-badge">{gameRow.rated?'Dereceli maç':'Derecesiz maç'}</span><span className="online-verified-badge">{gameRow.result??'Sonuç kaydedildi'}</span></div></div>
    <div className="online-result-actions"><button className="online-primary" onClick={()=>setReviewMode('quick')} disabled={!reviewPgn}>⚡ Hızlı Analiz</button><button className="online-primary" onClick={()=>setReviewMode('full')} disabled={!reviewPgn}>♟ Oyunu Analiz Et</button><button className="online-secondary" onClick={()=>void auditGameRecord()} disabled={auditing}>{auditing?'Denetleniyor…':'⚑ Güvenlik kaydını denetle'}</button><button className="online-secondary" onClick={()=>setReviewMode('guard')} disabled={!reviewPgn}>♜ Stockfish Fair Play taraması</button>{!isGuest&&<button className="online-secondary" onClick={()=>void requestRematch()} disabled={busy}>♜ Aynı rakiple rövanş iste</button>}<button className="online-secondary" onClick={()=>{setGameRow(null);setQueueState('idle');setNotice('Yeni maç için hazırsın.');}}>Yeni rakip bul</button><button className="online-text-button" onClick={()=>setGameRow(null)}>Maç sonucunu gizle</button></div>
    <p className="online-footnote">{reviewPgn?"Hızlı Analiz 8 derinlikte kısa bir motor incelemesi başlatır. Oyunu Analiz Et Standart 12 derinlikte Game Review açar. Stockfish Fair Play taraması ise MultiPV 3 ile iki oyuncunun hamle tercihlerini ön inceleme için karşılaştırır.":"Bu maç için kaydedilmiş PGN bulunamadı; analiz başlatılamıyor."} {isGuest?'Guest oturumunda rövanş daveti gönderilemez.':'Rövanş isteği aynı süre kontrolüyle rakibine özel maç daveti olarak gider.'}</p>
   </div>}
  </section>}
  </>}
 </main>;
}