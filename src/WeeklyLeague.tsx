import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

type Standing={user_id:string;username:string;display_name:string;games:number;wins:number;draws:number;losses:number;points:number;rank:number};
type Snapshot={standings:Standing[];my_standing:Standing|null;total_players:number;games_counted:number};
function weekRange(){
 const start=new Date();start.setHours(0,0,0,0);start.setDate(start.getDate()-((start.getDay()+6)%7));
 const end=new Date(start);end.setDate(end.getDate()+7);
 return {start:start.toISOString(),end:end.toISOString(),label:start.toLocaleDateString('tr-TR',{day:'numeric',month:'long'})+' – '+new Date(end.getTime()-1).toLocaleDateString('tr-TR',{day:'numeric',month:'long'})};
}
function message(error:unknown){return error instanceof Error?error.message:'Lig tablosu şu anda yüklenemedi.';}
export default function WeeklyLeague(){
 const [session,setSession]=useState<Session|null>(null);
 const [authReady,setAuthReady]=useState(false);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const range=weekRange();
 useEffect(()=>{
  let active=true;
  void supabase.auth.getSession().then(({data})=>{if(active){setSession(data.session);setAuthReady(true);}});
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,next)=>{setSession(next);setSnapshot(null);setError('');});
  return()=>{active=false;subscription.unsubscribe();};
 },[]);
 const load=useCallback(async()=>{
  if(!session)return;
  setLoading(true);setError('');
  try{
   const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'weekly_league_snapshot',week_start:range.start,week_end:range.end}});
   if(invokeError)throw invokeError;
   if(data?.error)throw new Error(data.error);
   setSnapshot(data as Snapshot);
  }catch(cause){setError(message(cause));}
  finally{setLoading(false);}
 },[session,range.start,range.end]);
 useEffect(()=>{if(session)void load();},[session,load]);
 if(!authReady)return <section className="weekly-league"><p className="weekly-league-muted">Haftalık lig kontrol ediliyor…</p></section>;
 return <section className="weekly-league">
  <div className="weekly-league-head"><div><span className="weekly-kicker">VEYRA CHESS · TOPLULUK</span><h2>Haftalık Lig</h2><p>{range.label} · Yalnızca tamamlanan dereceli çevrim içi maçlar</p></div><div className="weekly-league-emblem">♜</div></div>
  {!session?<div className="weekly-league-gate"><p>Gerçek oyuncuların haftalık sıralamasını görmek ve lige katılmak için Veyra hesabınla giriş yapmalısın.</p><a href="#/online">Veyra hesabına giriş yap →</a></div>:<>
   <div className="weekly-league-rules"><span><b>3 puan</b> galibiyet</span><span><b>1 puan</b> beraberlik</span><span><b>0 puan</b> mağlubiyet</span></div>
   {error&&<p className="weekly-league-error">{error}</p>}
   <div className="weekly-league-toolbar"><span>{snapshot? snapshot.total_players+' oyuncu · '+snapshot.games_counted+' maç': 'Sıralama yükleniyor'}</span><button onClick={()=>void load()} disabled={loading}>{loading?'Yükleniyor…':'↻ Yenile'}</button></div>
   {snapshot?.standings.length?<div className="weekly-league-table"><div className="weekly-league-row weekly-league-labels"><span>#</span><span>Oyuncu</span><span>O</span><span>G</span><span>P</span></div>{snapshot.standings.slice(0,10).map(row=><div className={'weekly-league-row'+(row.user_id===session.user.id?' mine':'')} key={row.user_id}><span className="weekly-league-rank">{row.rank===1?'♛':row.rank}</span><span className="weekly-league-player"><b>{row.display_name}</b><small>@{row.username}</small></span><span>{row.games}</span><span>{row.wins}</span><strong>{row.points}</strong></div>)}</div>:!loading?<p className="weekly-league-empty">Bu hafta henüz tamamlanmış dereceli maç yok. İlk puanları sen kazan!</p>:null}
   {snapshot?.my_standing&&snapshot.my_standing.rank>10&&<div className="weekly-league-my-rank"><span>Senin sıran</span><b>#{snapshot.my_standing.rank} · {snapshot.my_standing.points} puan</b></div>}
   {snapshot&&!snapshot.my_standing&&<p className="weekly-league-muted">Henüz bu haftaki lig tablosunda puanın yok. Dereceli çevrim içi bir maç tamamlayarak katıl.</p>}
  </>}
  <p className="weekly-league-footnote">Puanlar Veyra sunucusunda kaydedilmiş tamamlanmış dereceli maçlardan hesaplanır. Bot ve antrenman maçları sayılmaz.</p>
 </section>;
}
