import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { supabase } from './supabase';
import './live-game-social.css';

type Sender={username:string;display_name:string};
type ChatMessage={id:string;sender_id:string;body:string;created_at:string;sender?:Sender};
type Reaction={id:string;sender_id:string;reaction:string;created_at:string;sender?:Sender};
type Snapshot={messages:ChatMessage[];reactions:Reaction[];spectator_count:number;game_status:string};
const REACTIONS=['👏','🔥','✨','💚','♟️'];

function timeLabel(value:string){
  return new Date(value).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
}

export default function LiveGameSocial({gameId,isSpectator=false}:{gameId:string;isSpectator?:boolean}){
  const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
  const [draft,setDraft]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  const refresh=useCallback(async()=>{
    const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'game_social_snapshot',game_id:gameId}});
    if(invokeError)throw invokeError;
    if(data?.error)throw new Error(data.error);
    setSnapshot(data as Snapshot);
    setError('');
  },[gameId]);

  useEffect(()=>{
    let active=true;
    const load=async()=>{try{await refresh();}catch(e){if(active)setError(e instanceof Error?e.message:'Canlı alan yüklenemedi.');}};
    void load();
    const channel=supabase.channel('veyra-live-social-'+gameId)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'game_chat_messages',filter:'game_id=eq.'+gameId},()=>{if(active)void refresh().catch(e=>setError(e instanceof Error?e.message:'Sohbet güncellenemedi.'));})
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'game_live_reactions',filter:'game_id=eq.'+gameId},()=>{if(active)void refresh().catch(e=>setError(e instanceof Error?e.message:'Tepkiler güncellenemedi.'));})
      .subscribe();
    const poll=window.setInterval(()=>{if(active)void refresh().catch(()=>undefined);},20000);
    return()=>{active=false;window.clearInterval(poll);void supabase.removeChannel(channel);};
  },[gameId,refresh]);

  useEffect(()=>{
    if(!isSpectator)return;
    let active=true;
    const ping=async()=>{
      const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'spectator_ping',game_id:gameId}});
      if(!active)return;
      if(invokeError||data?.error){setError(invokeError?.message??data?.error??'İzleyici durumu güncellenemedi.');return;}
      setSnapshot(current=>current?{...current,spectator_count:Number(data.spectator_count??0)}:current);
    };
    void ping();
    const timer=window.setInterval(()=>void ping(),20000);
    return()=>{active=false;window.clearInterval(timer);void supabase.functions.invoke('veyra-game-api',{body:{action:'spectator_leave',game_id:gameId}});};
  },[gameId,isSpectator]);

  async function sendMessage(event:FormEvent){
    event.preventDefault();
    const body=draft.trim();
    if(!body||busy)return;
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'send_game_chat',game_id:gameId,body}});
      if(invokeError)throw invokeError;
      if(data?.error)throw new Error(data.error);
      setDraft('');
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:'Mesaj gönderilemedi.');}
    finally{setBusy(false);}
  }

  async function sendReaction(reaction:string){
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error:invokeError}=await supabase.functions.invoke('veyra-game-api',{body:{action:'send_game_reaction',game_id:gameId,reaction}});
      if(invokeError)throw invokeError;
      if(data?.error)throw new Error(data.error);
      setNotice('Tepkin gönderildi.');
      await refresh();
    }catch(e){setError(e instanceof Error?e.message:'Tepki gönderilemedi.');}
    finally{setBusy(false);}
  }

  const messages=snapshot?.messages??[];
  const reactions=snapshot?.reactions??[];
  const live=snapshot?.game_status==='in_progress';
  return <section className="live-game-social">
    <header className="live-game-social-header">
      <div><small>VEYRA LIVE ARENA</small><h3>Maç sohbeti</h3><p>Oyuncular ve kabul edilmiş arkadaş izleyiciler için.</p></div>
      <span className="live-spectator-count">◉ {snapshot?.spectator_count??0} izleyici</span>
    </header>
    <div className="live-reaction-strip" aria-label="Hızlı tepkiler">
      <span>Canlı tepki</span>
      {{REACTIONS.map(reaction=><button key={reaction} type="button" disabled={busy||!live} onClick={()=>void sendReaction(reaction)}>{reaction}</button>)}}
    </div>
    {reactions.length>0&&<div className="live-recent-reactions">{reactions.slice(-6).map(item=><span key={item.id} title={'@'+(item.sender?.username??'oyuncu')}>{item.reaction}</span>)}</div>}
    <div className="live-chat-messages" role="log" aria-live="polite">
      {messages.length===0?<p className="live-chat-empty">Henüz mesaj yok. İlk mesajı sen gönder!</p>:messages.map(item=><article key={item.id} className="live-chat-message"><div><b>{item.sender?.display_name??'Veyra oyuncusu'}</b><small>@{item.sender?.username??'oyuncu'} · {timeLabel(item.created_at)}</small></div><p>{item.body}</p></article>)}
    </div>
    {error&&<p className="live-social-error" role="alert">{error}</p>}
    {notice&&<p className="live-social-notice" role="status">{notice}</p>}
    {live?<form className="live-chat-form" onSubmit={sendMessage}><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={280} placeholder="Maç hakkında mesaj yaz…" aria-label="Sohbet mesajı" /><span>{draft.length}/280</span><button disabled={busy||!draft.trim()}>{busy?'…':'Gönder'}</button></form>:<p className="live-chat-closed">Maç tamamlandı. Sohbet salt okunur durumda.</p>}
  </section>;
}
