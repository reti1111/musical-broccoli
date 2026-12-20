import { useState, type FormEvent } from 'react';
import './fide-profile.css';
type FidePlayer={id:number;name:string;title?:string;federation:string;year?:number|null;inactive?:number;standard?:number;rapid?:number;blitz?:number};
const STORAGE_KEY='veyra-fide-public-profile-v1';
function readSaved():FidePlayer|null{try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||'null') as FidePlayer|null;}catch{return null;}}
function rating(value?:number){return typeof value==='number'&&value>0?value.toLocaleString('tr-TR'):'—';}
export default function FideProfilePanel(){
 const [query,setQuery]=useState(''),[saved,setSaved]=useState<FidePlayer|null>(()=>readSaved()),[results,setResults]=useState<FidePlayer[]>([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function search(event:FormEvent){
  event.preventDefault();const value=query.trim();if(value.length<2){setError('En az iki karakter veya FIDE ID gir.');return;}
  setBusy(true);setError('');setNotice('');setResults([]);
  try{const response=await fetch('https://lichess.org/api/fide/player?q='+encodeURIComponent(value),{headers:{Accept:'application/json'}});
   if(response.status===429)throw new Error('FIDE arama sınırına ulaşıldı. Bir dakika bekleyip yeniden dene.');
   if(!response.ok)throw new Error('FIDE oyuncu verisi alınamadı ('+response.status+').');
   const data=await response.json() as FidePlayer[];setResults(Array.isArray(data)?data.slice(0,8):[]);
   if(!Array.isArray(data)||!data.length)setNotice('Bu aramayla eşleşen herkese açık FIDE profili bulunamadı.');
  }catch(cause){setError(cause instanceof Error?cause.message:'FIDE araması tamamlanamadı.');}finally{setBusy(false);}
 }
 function select(player:FidePlayer){setSaved(player);try{localStorage.setItem(STORAGE_KEY,JSON.stringify(player));}catch{/* keep current view */}setResults([]);setNotice('FIDE oyuncu kartı bu cihazda kaydedildi. Sahiplik doğrulaması yapılmadı.');}
 function remove(){setSaved(null);try{localStorage.removeItem(STORAGE_KEY);}catch{/* ignore */}setNotice('FIDE oyuncu kartı bu cihazdan kaldırıldı.');}
 return <section className="account-fide-card">
  <div className="account-fide-heading"><div><small>RESMÎ FIDE VERİSİ · SALT OKUNUR</small><h2>FIDE oyuncu profili</h2><p>Ad, soyad veya FIDE ID ile oyuncu ara; standart, rapid ve blitz puanlarını görüntüle.</p></div><span aria-hidden="true">♔</span></div>
  <form className="account-fide-search" onSubmit={search}><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Oyuncu adı veya FIDE ID" maxLength={80} aria-label="FIDE oyuncu adı veya numarası"/><button type="submit" disabled={busy||query.trim().length<2}>{busy?'Aranıyor…':'FIDE’de ara'}</button></form>
  {error&&<p className="account-fide-message error" role="alert">{error}</p>}{notice&&<p className="account-fide-message" role="status">{notice}</p>}
  {results.length>0&&<div className="account-fide-results">{results.map(player=><button type="button" key={player.id} onClick={()=>select(player)}><span><b>{player.title?player.title+' · ':''}{player.name}</b><small>FIDE ID {player.id} · {player.federation}</small></span><strong>{rating(player.standard)}</strong></button>)}</div>}
  {saved&&<div className="account-fide-profile"><div><small>KAYITLI KAMUYA AÇIK PROFİL</small><h3>{saved.title?saved.title+' · ':''}{saved.name}</h3><p>FIDE ID {saved.id} · {saved.federation}{saved.year?' · '+saved.year:''}</p></div>
   <div className="account-fide-ratings"><div><small>KLASİK</small><b>{rating(saved.standard)}</b></div><div><small>RAPID</small><b>{rating(saved.rapid)}</b></div><div><small>BLITZ</small><b>{rating(saved.blitz)}</b></div></div>
   <div className="account-fide-actions"><a href={'https://lichess.org/fide/'+saved.id} target="_blank" rel="noreferrer">FIDE profilini aç ↗</a><button type="button" onClick={remove}>Profili kaldır</button></div>
  </div>}
  <p className="account-fide-footnote">Veri kaynağı: Lichess FIDE API. Profil eklemek, hesabın sana ait olduğunu kanıtlamaz ve çevrim içi maç erişimi için kullanılmaz.</p>
 </section>;
}