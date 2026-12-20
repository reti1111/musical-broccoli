import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import './opponent-companion.css';

type Profile={id:string;name:string;rating:number;group:string;style:string;description:string;avatar:string};
type Message={id:string;role:'user'|'opponent';text:string;at:number};
type Props={mode:'bot'|'coach';profile:Profile;fen:string;wins:number;crowns:number};

function replyTo(question:string,profile:Profile,fen:string,mode:'bot'|'coach'){
 const q=question.toLocaleLowerCase('tr-TR');
 let game:Chess;try{game=new Chess(fen);}catch{game=new Chess();}
 const turn=game.turn()==='w'?'Beyaz':'Siyah';
 const pieces=game.board().flat().filter(Boolean) as NonNullable<ReturnType<Chess['board']>[number][number]>[];
 const material=pieces.reduce((sum,p)=>sum+({p:1,n:3,b:3,r:5,q:9,k:0}[p.type]),0);
 const white=pieces.filter(p=>p.color==='w').reduce((sum,p)=>sum+({p:1,n:3,b:3,r:5,q:9,k:0}[p.type]),0);
 const black=pieces.filter(p=>p.color==='b').reduce((sum,p)=>sum+({p:1,n:3,b:3,r:5,q:9,k:0}[p.type]),0);
 const balance=white-black;
 if(/selam|merhaba|hey|naber/.test(q))return mode==='coach'?'Merhaba! Bugün bir satranç fikrini birlikte çalışalım. Önce konumdaki tehditleri, sonra aday hamleleri değerlendireceğiz.':'Selam! Hazırım. İstersen oyun tarzımı konuşalım, istersen bu konumu değerlendirelim.';
 if(/neden|niçin|sebep/.test(q))return 'Bir hamlenin nedenini değerlendirirken üç soruya bak: Rakibin tehdidi ne, hamlem hangi taşı geliştiriyor ve hamleden sonra hangi kareler zayıflıyor? Son konumda '+turn+' oynayacak. Bu, tek başına hamlenin iyi olduğunu göstermez; yasal hamleler ve somut varyantlar kontrol edilmeli.';
 if(/açılış|opening/.test(q))return 'Açılışta merkez kontrolü, hafif taşların gelişimi ve şah güvenliği önceliklidir. Aynı taşı gereksiz yere tekrar oynatmamaya ve veziri erken çıkarmamaya çalış. Açılış repertuvarını Akademi bölümünde de çalışabilirsin.';
 if(/plan|ne yap|öner|hamle/.test(q))return 'Önce rakibinin son tehdidini belirle. Ardından şah çekişleri, taş alışları ve doğrudan tehditleri sırayla incele. Sonra en az iki aday hamle seçip rakibin en güçlü cevabını hesapla. Bu sohbet motorun en iyi hamle hesabı değildir; kesin hamle için Analiz masası ve Stockfish kullan.';
 if(/mat|şah/.test(q))return game.isCheck()?'Şu anda şah çekilmiş. Öncelik şahı güvene almak: şahı kaçır, saldıran taşı al veya araya taş koy. Yalnızca kuralların izin verdiği savunmaları düşün.':'Şu an şah çekilmiş görünmüyor. Mat tehdidi ararken kaçış karelerini, savunucu taşları ve rakibin zorlayıcı şahlarını kontrol et.';
 if(/puan|elo|rating/.test(q))return 'Profilimdeki '+profile.rating+' puan etiketi bot/eğitmen zorluk seviyesini ifade eder; ölçülmüş bir çevrim içi Elo değildir.';
 return mode==='coach'
  ? 'Güzel soru. Bu konumda '+turn+' hamle yapacak. Önce rakibin tehditlerini, sonra taşlarının aktifliğini ve şah güvenliğini değerlendir. Taş sayısı '+pieces.length+'; materyal farkı '+(balance>0?'Beyaz lehine '+balance:balance<0?'Siyah lehine '+Math.abs(balance):'eşit')+' puan. Bu temel bir konum özeti; derin motor analizi değildir. Sence en güçlü iki aday hamle hangileri?'
  : 'Benim oyun tarzım '+profile.style+'. Bu konumda '+turn+' oynayacak; tahtada '+pieces.length+' taş var. Bana açılış, taktik veya oyun planı sorabilirsin. Kesin en iyi hamle için Stockfish analizini kullan.';
}

export default function OpponentCompanion({mode,profile,fen,wins,crowns}:Props){
 const storageKey='veyra:companion-chat:'+mode+':'+profile.id;
 const [tab,setTab]=useState<'profile'|'chat'>('profile');
 const [messages,setMessages]=useState<Message[]>([]);
 const [draft,setDraft]=useState('');
 const [speaking,setSpeaking]=useState(false);
 const [listening,setListening]=useState(false);
 const [voiceError,setVoiceError]=useState('');
 const supportedVoice=typeof window!=='undefined'&&'speechSynthesis' in window;
 const recognitionSupported=typeof window!=='undefined'&&('SpeechRecognition' in window||'webkitSpeechRecognition' in window);
 const gameSummary=useMemo(()=>{try{const g=new Chess(fen);return {turn:g.turn()==='w'?'Beyaz':'Siyah',check:g.isCheck(),moves:g.moves().length};}catch{return {turn:'Beyaz',check:false,moves:20};}},[fen]);
 useEffect(()=>{try{const raw=localStorage.getItem(storageKey);setMessages(raw?JSON.parse(raw):[]);}catch{setMessages([]);}},[storageKey]);
 useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(messages.slice(-60)));}catch{/* local chat is optional */}},[messages,storageKey]);
 useEffect(()=>()=>{if('speechSynthesis' in window)window.speechSynthesis.cancel();},[]);
 function send(text=draft){
  const value=text.trim();if(!value)return;
  const user:Message={id:crypto.randomUUID(),role:'user',text:value,at:Date.now()};
  const answer:Message={id:crypto.randomUUID(),role:'opponent',text:replyTo(value,profile,fen,mode),at:Date.now()+1};
  setMessages(current=>[...current,user,answer].slice(-60));setDraft('');
 }
 function speak(text:string){
  if(!supportedVoice){setVoiceError('Bu tarayıcı sesli yanıtı desteklemiyor.');return;}
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);utterance.lang='tr-TR';utterance.rate=0.96;
  utterance.onstart=()=>setSpeaking(true);utterance.onend=()=>setSpeaking(false);utterance.onerror=()=>setSpeaking(false);
  window.speechSynthesis.speak(utterance);
 }
 function startListening(){
  const SpeechRecognitionCtor=(window as unknown as {SpeechRecognition?:new()=>any;webkitSpeechRecognition?:new()=>any}).SpeechRecognition||(window as unknown as {webkitSpeechRecognition?:new()=>any}).webkitSpeechRecognition;
  if(!SpeechRecognitionCtor){setVoiceError('Bu tarayıcı konuşmayı yazıya çevirmeyi desteklemiyor.');return;}
  const recognition=new SpeechRecognitionCtor();recognition.lang='tr-TR';recognition.interimResults=false;recognition.maxAlternatives=1;
  recognition.onresult=(event:any)=>{const transcript=event.results?.[0]?.[0]?.transcript??'';if(transcript)send(transcript);setListening(false);};
  recognition.onerror=()=>{setVoiceError('Ses algılanamadı. Mikrofon iznini ve tarayıcı desteğini kontrol et.');setListening(false);};
  recognition.onend=()=>setListening(false);setVoiceError('');setListening(true);recognition.start();
 }
 return <section className="opponent-companion">
  <div className="companion-heading"><div><small>{mode==='coach'?'VEYRA COACHES':'BOT ARENASI'}</small><b>{mode==='coach'?'Eğitmeninle iletişim':'Rakibinle iletişim'}</b></div><div className="companion-tabs"><button className={tab==='profile'?'active':''} onClick={()=>setTab('profile')}>Profil</button><button className={tab==='chat'?'active':''} onClick={()=>setTab('chat')}>Sohbet</button></div></div>
  {tab==='profile'?<div className="companion-profile"><div className="companion-avatar">{profile.avatar}</div><div className="companion-identity"><b>{profile.name}</b><span>≈{profile.rating} · {profile.group}</span><small>{profile.style}</small></div><p>{profile.description}</p><div className="companion-stats"><div><b>{wins}</b><small>{mode==='coach'?'Çalışma galibiyeti':'Galibiyet'}</small></div><div><b>{crowns}/3</b><small>Taç</small></div><div><b>{gameSummary.moves}</b><small>Yasal hamle</small></div></div><div className="companion-note">{mode==='coach'?'Eğitmen profili · Yazılı ve sesli iletişim açık.':'Bot profili · Yazılı sohbet açık, ses özelliği bulunmaz.'}</div><button className="companion-primary" onClick={()=>setTab('chat')}>Sohbete başla →</button></div>
  :<div className="companion-chat"><div className="companion-context">Konum: {gameSummary.turn} oynayacak{gameSummary.check?' · Şah var':''}. Sohbet yanıtları yerel kurallı rehberdir; motor değerlendirmesi değildir.</div><div className="companion-messages">{!messages.length&&<p className="companion-empty">Sohbeti başlat: “Bu konumda nasıl plan kurmalıyım?”</p>}{messages.map(message=><div key={message.id} className={'companion-message '+message.role}><span>{message.role==='user'?'Sen':profile.name}</span><p>{message.text}</p>{message.role==='opponent'&&mode==='coach'&&<button onClick={()=>speak(message.text)} aria-label="Yanıtı seslendir">🔊 Dinle</button>}</div>)}</div><form onSubmit={e=>{e.preventDefault();send();}}><input value={draft} onChange={e=>setDraft(e.target.value)} maxLength={400} placeholder="Satranç hakkında soru sor…" /><button disabled={!draft.trim()}>Gönder</button></form>{mode==='coach'&&<div className="companion-voice"><button onClick={()=>startListening()} disabled={!recognitionSupported||listening}>🎙 {listening?'Dinleniyor…':'Konuşarak sor'}</button><button onClick={()=>{window.speechSynthesis.cancel();setSpeaking(false);}} disabled={!speaking}>Sesli yanıtı durdur</button><small>{supportedVoice?'Türkçe sesli yanıt cihazının tarayıcı sesini kullanır.':'Sesli yanıt bu tarayıcıda desteklenmiyor.'}</small></div>}{voiceError&&<small className="companion-error">{voiceError}</small>}</div>}
 </section>;
}
