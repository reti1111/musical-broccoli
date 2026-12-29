import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { supabase } from './supabase';
import LiveGameSocial from './LiveGameSocial';
import './friend-spectator.css';

type Player={id:string;username:string;display_name:string;rating_blitz:number};
type Game={id:string;white_player_id:string;black_player_id:string;status:string;current_fen:string;time_control_seconds:number;increment_seconds:number;white_clock_ms:number|null;black_clock_ms:number|null;started_at:string;last_move_at:string|null;rated:boolean;result:string|null;termination:string|null;finished_at:string|null};
type Snapshot={game:Game;players:Player[]};
const PIECES:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
function fmt(ms:number){const seconds=Math.max(0,Math.ceil(ms/1000));return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
export default function FriendSpectator({gameId,onBack,readOnly=false}:{gameId:string;onBack:()=>void;readOnly?:boolean}){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[now,setNow]=useState(Date.now());
 const refresh=useCallback(async()=>{const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'spectator_snapshot',game_id:gameId}});if(invokeError)throw invokeError;if(data?.error)throw new Error(data.error);setSnapshot(data as Snapshot);setError('');},[gameId]);
 useEffect(()=>{let active=true;const load=async()=>{try{await refresh();}catch(e){if(active)setError(e instanceof Error?e.message:'Maç yüklenemedi.');}finally{if(active)setLoading(false);}};void load();const poll=window.setInterval(()=>{if(active)void refresh().catch(e=>setError(e instanceof Error?e.message:'Maç güncellenemedi.'));},2500);const tick=window.setInterval(()=>setNow(Date.now()),1000);return()=>{active=false;window.clearInterval(poll);window.clearInterval(tick);};},[refresh]);
 const chess=useMemo(()=>{try{return new Chess(snapshot?.game.current_fen);}catch{return new Chess();}},[snapshot?.game.current_fen]);
 const game=snapshot?.game;
 const whiteClock=game?Math.max(0,(game.white_clock_ms??game.time_control_seconds*1000)-(chess.turn()==='w'&&game.status==='in_progress'?now-new Date(game.last_move_at??game.started_at).getTime():0)):0;
 const blackClock=game?Math.max(0,(game.black_clock_ms??game.time_control_seconds*1000)-(chess.turn()==='b'&&game.status==='in_progress'?now-new Date(game.last_move_at??game.started_at).getTime():0)):0;
 const players=snapshot?.players??[];
 const white=players.find(p=>p.id===game?.white_player_id),black=players.find(p=>p.id===game?.black_player_id);
 return <section className="friend-spectator"><header><div><small>VEYRA LIVE · İZLEYİCİ MODU</small><h2>Arkadaş maçını izle</h2><p>Salt okunur yayın · Hamle yapamazsın</p></div><button onClick={onBack}>← Geri</button></header>
 {loading?<p>Canlı maç yükleniyor…</p>:error?<div className="social-alert error">{error}</div>:game&&<><div className="spectator-players"><div><b>♔ {white?.display_name??'Beyaz'}</b><small>@{white?.username??'oyuncu'} · Blitz {white?.rating_blitz??'—'}</small><strong>{fmt(whiteClock)}</strong></div><div><b>♚ {black?.display_name??'Siyah'}</b><small>@{black?.username??'oyuncu'} · Blitz {black?.rating_blitz??'—'}</small><strong>{fmt(blackClock)}</strong></div></div><div className="spectator-board" role="img" aria-label="Canlı satranç tahtası">{chess.board().map((row,r)=>row.map((piece,c)=>{const light=(r+c)%2===1;return <div key={r+'-'+c} className={'spectator-square '+(light?'light':'dark')}>{piece&&<span className={piece.color==='w'?'white-piece':'black-piece'}>{PIECES[piece.color+piece.type]}</span>}</div>;}))}</div><div className="spectator-status"><b>{game.status==='completed'?'MAÇ TAMAMLANDI':chess.isCheck()?'ŞAH!':chess.turn()==='w'?'BEYAZIN HAMLESİ':'SİYAHIN HAMLESİ'}</b><span>{game.status==='completed'?(game.result==='1/2-1/2'?'Berabere':game.result==='1-0'?'Beyaz kazandı':'Siyah kazandı'):(game.rated?'Dereceli':'Derecesiz')+' · '+Math.floor(game.time_control_seconds/60)+' dk + '+game.increment_seconds+' sn'}</span></div>{!readOnly&&<LiveGameSocial gameId={gameId} isSpectator/>}<p className="spectator-note">Tahta sunucudaki son konumdan 2,5 saniyede bir güncellenir. Turnuva katılımcıları ve kabul edilmiş arkadaşlar bu maçı izleyebilir.</p></>}
 </section>;
}
