import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { getTrainingStats, getWeeklyTrainingStats, readTrainingProgress } from './personalTrainingProgress';
import { deriveAdvancedArchiveStats } from './archiveInsights.mjs';
import type { AppPage } from './PageTabs';
import './player-center.css';
type ArchiveGame = { id:number; pgn:string; result:string; date:string; moves:number; outcome?:'win'|'loss'|'draw'; mode?:'computer'|'local'|'external' };
type LocalPlayer = { name:string; avatar:string };
const PROFILE_KEY = 'checkmate-arena-player-profile-v1';
const AVATARS = ['♞','♟','♜','♝','♛','♚','⚔','✦','🏆','🦉','🐺','🦊'];
const LEVELS = [{name:'Acemi',min:0,icon:'♟'},{name:'Taktikçi',min:100,icon:'⚔'},{name:'Stratejist',min:300,icon:'♞'},{name:'Usta adayı',min:700,icon:'♜'},{name:'Veyra ustası',min:1400,icon:'♛'}];
function readPlayer():LocalPlayer {
 try { const value=JSON.parse(localStorage.getItem(PROFILE_KEY)||'null') as Partial<LocalPlayer>|null; return {name:typeof value?.name==='string'?value.name:'Veyra Oyuncusu',avatar:AVATARS.includes(value?.avatar??'')?value!.avatar!:'♞'}; }
 catch { return {name:'Veyra Oyuncusu',avatar:'♞'}; }
}
export default function PlayerCenter({archive,onNavigate}:{archive:ArchiveGame[];onNavigate:(page:AppPage)=>void}) {
 const [player,setPlayer]=useState<LocalPlayer>(()=>readPlayer());
 const [nameDraft,setNameDraft]=useState(()=>readPlayer().name);
 const [avatarDraft,setAvatarDraft]=useState(()=>readPlayer().avatar);
 const [notice,setNotice]=useState('');
 const [progress,setProgress]=useState(()=>readTrainingProgress());
 useEffect(()=>{const refresh=()=>setProgress(readTrainingProgress());window.addEventListener('veyra:training-progress',refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener('veyra:training-progress',refresh);window.removeEventListener('storage',refresh);};},[]);
 const games=useMemo(()=>({total:archive.length,wins:archive.filter(game=>game.outcome==='win').length,losses:archive.filter(game=>game.outcome==='loss').length,draws:archive.filter(game=>game.outcome==='draw').length,moves:archive.reduce((sum,game)=>sum+game.moves,0),botGames:archive.filter(game=>game.mode==='computer').length}),[archive]);
 const training=getTrainingStats(progress);const weekly=getWeeklyTrainingStats(progress);
 const advanced=useMemo(()=>deriveAdvancedArchiveStats(archive),[archive]);
 const level=[...LEVELS].reverse().find(item=>weekly.lifetimeXp>=item.min)??LEVELS[0];const next=LEVELS.find(item=>item.min>weekly.lifetimeXp);
 const levelProgress=next?Math.min(100,Math.round((weekly.lifetimeXp-level.min)/(next.min-level.min)*100)):100;
 const saveProfile=(event:FormEvent)=>{event.preventDefault();const clean=nameDraft.trim();if(clean.length<2||clean.length>24){setNotice('Takma ad 2–24 karakter arasında olmalı.');return;}const nextProfile={name:clean,avatar:avatarDraft};try{localStorage.setItem(PROFILE_KEY,JSON.stringify(nextProfile));}catch{setNotice('Tarayıcı profili kaydedemedi. Depolama alanını kontrol et.');return;}setPlayer(nextProfile);setNotice('Oyuncu kartın bu cihazda kaydedildi.');};
 const shortcuts:{title:string;description:string;icon:string;page:AppPage}[]=[{title:'Günlük görevler',description:'Taktiklerini çalış ve XP kazan.',icon:'✦',page:'training'},{title:'Oyun arşivi',description:'Tamamladığın maçları incele.',icon:'◷',page:'records'},{title:'Ödüller',description:'Satranç yolculuğundaki başarıların.',icon:'🏆',page:'awards'},{title:'Kişiselleştirme',description:'Tahta, taş ve arayüz tercihleri.',icon:'⚙',page:'settings'}];
 return <main className="app-shell player-center-shell">
  <header className="study-topbar"><button className="study-back" type="button" onClick={()=>onNavigate('home')}>← Ana sayfa</button><a className="brand" href="#/profile" onClick={event=>event.preventDefault()}><span className="brand-mark">♞</span><span>VEYRA<span className="brand-accent"> CHESS</span></span></a><span className="study-version">OYUNCU MERKEZİ · YEREL PROFİL</span></header>
  <section className="study-hero player-center-hero"><div><p className="eyebrow">THINK. PLAY. MASTER.</p><h1>Oyuncu <em>merkezi.</em></h1><p>Hesap açmadan kendi satranç yolculuğunu takip et. Profilin, istatistiklerin ve çalışma ilerlemen bu cihazda saklanır.</p></div><div className="player-hero-avatar">{player.avatar}</div></section>
  <section className="player-overview"><article className="player-identity-card"><div className="player-avatar-large">{player.avatar}</div><div className="player-identity-copy"><small>VEYRA OYUNCUSU</small><h2>{player.name}</h2><span>{level.icon} {level.name} · {weekly.lifetimeXp} XP</span></div><div className="player-local-tag"><i/> Cihazında kayıtlı</div></article>
   <div className="player-stat-grid"><article><small>TAMAMLANAN OYUN</small><b>{games.total}</b></article><article><small>GALİBİYET</small><b>{games.wins}</b></article><article><small>BERABERLİK</small><b>{games.draws}</b></article><article><small>MAĞLUBİYET</small><b>{games.losses}</b></article></div>
  </section>
  <section className="player-advanced-panel">
   <div className="player-panel-heading"><div><small>DETAYLI PERFORMANS</small><h2>Oyun alışkanlıkların</h2></div><span>▥</span></div>
   <div className="player-advanced-sides">
    <article><b>♔ Beyaz</b><strong>{advanced.colors.white.games} oyun</strong><span>{advanced.colors.white.wins}G · {advanced.colors.white.draws}B · {advanced.colors.white.losses}M</span><small>{advanced.colors.white.decisiveWinRate===null?'Yeterli sonuç yok':advanced.colors.white.decisiveWinRate+'% karar verilen maçlarda galibiyet'}</small></article>
    <article><b>♚ Siyah</b><strong>{advanced.colors.black.games} oyun</strong><span>{advanced.colors.black.wins}G · {advanced.colors.black.draws}B · {advanced.colors.black.losses}M</span><small>{advanced.colors.black.decisiveWinRate===null?'Yeterli sonuç yok':advanced.colors.black.decisiveWinRate+'% karar verilen maçlarda galibiyet'}</small></article>
   </div>
   <div className="player-advanced-openings"><b>En sık karşılaştığın açılışlar</b>{advanced.openings.length?advanced.openings.slice(0,5).map(item=><div key={item.name}><span>{item.name}</span><strong>{item.games} oyun</strong><small>{item.wins}G · {item.draws}B · {item.losses}M</small></div>):<p>PGN arşivinde henüz yeterli açılış verisi yok.</p>}</div>
   <small className="player-advanced-note">{advanced.parsedGames} PGN kaydı çözümlendi. Sonuç ve renk bilgisi bulunmayan oyunlar ilgili oranlara eklenmez; bu rapor motor doğruluğu veya Elo tahmini değildir.</small>
  </section>
  <div className="player-center-grid"><section className="player-panel"><div className="player-panel-heading"><div><small>OYUNCU KARTI</small><h2>Kendini tanıt</h2></div><span>♞</span></div>
   <form className="player-profile-form" onSubmit={saveProfile}><label>Takma ad<input value={nameDraft} maxLength={24} onChange={event=>setNameDraft(event.target.value)} placeholder="Satranç oyuncusu"/></label><div className="player-avatar-picker"><span>Avatarını seç</span><div>{AVATARS.map(avatar=><button type="button" key={avatar} className={avatarDraft===avatar?'selected':''} aria-pressed={avatarDraft===avatar} onClick={()=>setAvatarDraft(avatar)}>{avatar}</button>)}</div></div><button className="player-save-button" type="submit">Oyuncu kartını kaydet</button>{notice&&<p className="player-notice" role="status">{notice}</p>}</form>
  </section>
  <section className="player-panel player-progress-panel"><div className="player-panel-heading"><div><small>LİG VE GELİŞİM</small><h2>{level.name}</h2></div><span>{level.icon}</span></div>
   <div className="player-xp-line"><b>{weekly.lifetimeXp} XP</b><span>{next?'Sonraki seviye: '+next.name:'En üst seviyedesin'}</span></div><div className="player-progress-track"><i style={{width:levelProgress+'%'}}/></div>
   <div className="player-training-metrics"><div><b>{training.streak}</b><small>Günlük seri</small></div><div><b>{training.totalSolved}</b><small>Çözülen taktik</small></div><div><b>{weekly.xp}</b><small>Bu hafta XP</small></div></div>
   <div className="player-daily-row"><span><b>Bugünün görevi</b><small>{training.today.solved.length}/{training.today.goal||3} taktik tamamlandı</small></span><button type="button" onClick={()=>onNavigate('training')}>Göreve git →</button></div>
  </section></div>
  <section className="player-shortcuts-section"><div className="player-panel-heading"><div><small>HIZLI ERİŞİM</small><h2>Satranç araçların</h2></div></div><div className="player-shortcuts">{shortcuts.map(item=><button type="button" key={item.page} onClick={()=>onNavigate(item.page)}><span>{item.icon}</span><b>{item.title}</b><small>{item.description}</small><i>→</i></button>)}</div></section>
  <p className="player-privacy-note">Bu profil için e-posta, parola veya sosyal hesap gerekmez. Takma adın, avatarın ve antrenman ilerlemen yalnızca bu tarayıcıda tutulur. Tarayıcı verilerini temizlersen önce uygulama yedeği al.</p>
 </main>;
}
