import { useState } from 'react';
import { applySettings, DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from './settingsStore';

type Props={onBack:()=>void};
type Section='appearance'|'board'|'game'|'analysis'|'coach'|'data';
const SECTIONS:{id:Section;title:string;description:string;icon:string}[]=[
 {id:'appearance',title:'Görünüm',description:'Yazı tipi, boyut ve arayüz',icon:'Aa'},
 {id:'board',title:'Tahta ve taşlar',description:'Tahta teması, koordinatlar ve hamle girişi',icon:'♟'},
 {id:'game',title:'Oyun',description:'Ses, süre ve oyun davranışı',icon:'◷'},
 {id:'analysis',title:'Analiz motoru',description:'Stockfish ve değerlendirme görünümü',icon:'⌕'},
 {id:'coach',title:'Eğitmen',description:'Ders, ipucu ve çalışma tercihleri',icon:'✦'},
 {id:'data',title:'Veri ve gizlilik',description:'Yerel kayıtlar ve yedekleme',icon:'▣'}
];
export default function SettingsCenter({onBack}:Props){
 const [section,setSection]=useState<Section>('appearance');
 const [settings,setSettings]=useState<AppSettings>(()=>loadSettings());
 const [notice,setNotice]=useState('Değişiklikler bu cihazda otomatik kaydedilir.');
 const update=<K extends keyof AppSettings>(key:K,value:AppSettings[K])=>{
  setSettings(current=>{const next={...current,[key]:value};saveSettings(next);return next;});
  setNotice('Ayar kaydedildi.');
 };
 const reset=()=>{
  if(!window.confirm('Tüm tercihler varsayılan değerlere döndürülsün mü?'))return;
  setSettings(DEFAULT_SETTINGS);saveSettings(DEFAULT_SETTINGS);setNotice('Varsayılan ayarlar yüklendi.');
 };
 const exportBackup=()=>{
  const data={format:'checkmate-arena-settings-v1',createdAt:new Date().toISOString(),settings};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='checkmate-arena-settings.json';document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
  setNotice('Ayar yedeği indirildi.');
 };
 const clearStudy=()=>{
  if(!window.confirm('Yerel ders ilerlemesi, açılış çalışmaları ve analiz varyantları silinsin mi? Oyun arşivin korunur.'))return;
  localStorage.removeItem('checkmate-arena-study-progress-v1');
  localStorage.removeItem('checkmate-arena-analysis-variations-v1');
  localStorage.removeItem('checkmate-arena-analysis-notes-v1');
  setNotice('Ders ilerlemesi ve analiz çalışma verileri silindi. Sayfayı yenilediğinde temiz başlayacak.');
 };
 const toggle=(key:'compactMode'|'reducedMotion'|'showCoordinates'|'showLegalMoves'|'showLastMove'|'moveSounds'|'captureSounds'|'animations'|'confirmNewGame'|'confirmModeChanges'|'showEvaluationBar'|'showEngineArrows'|'coachEnabled'|'coachHints'|'coachFeedback'|'autoSaveStudy')=><button type="button" role="switch" aria-checked={settings[key]} className={'setting-switch '+(settings[key]?'on':'')} onClick={()=>update(key,!settings[key])}><i/></button>;
 const row=(title:string,description:string,control:React.ReactNode)=><div className="setting-row"><div><b>{title}</b><small>{description}</small></div>{control}</div>;
 return <main className="app-shell settings-shell">
  <header className="study-topbar"><button className="study-back" onClick={onBack}>← Ana sayfa</button><a className="brand" href="#settings" onClick={event=>event.preventDefault()}><span className="brand-mark">♞</span><span>CHECKMATE<span className="brand-accent"> SETTINGS</span></span></a><span className="study-version">KİŞİSEL TERCİHLER</span></header>
  <section className="study-hero"><div><p className="eyebrow">OYUN DENEYİMİNİ KİŞİSELLEŞTİR</p><h1>Ayarlar <em>merkezi.</em></h1><p>Görünümden motora, tahtadan eğitmene kadar tercihlerini düzenle.</p></div><button className="settings-reset" onClick={reset}>↺ Varsayılanlar</button></section>
  <div className="settings-layout">
   <nav className="settings-nav" aria-label="Ayar bölümleri">{SECTIONS.map(item=><button key={item.id} className={section===item.id?'active':''} onClick={()=>setSection(item.id)}><span>{item.icon}</span><div><b>{item.title}</b><small>{item.description}</small></div><i>›</i></button>)}</nav>
   <section className="settings-panel">
    {section==='appearance'&&<>
     <div className="settings-panel-heading"><small>ARAYÜZ</small><h2>Görünüm ve tipografi</h2><p>Okunabilirliği ve ekran yoğunluğunu ayarla.</p></div>
     {row('Yazı tipi','Inter gövde metni ve Manrope başlıklar; sistem yazı tipine de geçebilirsin.',<select value={settings.fontFamily} onChange={event=>update('fontFamily',event.target.value as AppSettings['fontFamily'])}><option value="inter">Inter + Manrope</option><option value="system">Sistem yazı tipi</option></select>)}
     {row('Yazı boyutu','Arayüz metinlerini küçükten büyüğe ayarla.',<div className="setting-range"><input type="range" min=".9" max="1.2" step=".05" value={settings.fontScale} onChange={event=>update('fontScale',Number(event.target.value))}/><b>{Math.round(settings.fontScale*100)}%</b></div>)}
     {row('Sıkı arayüz','Daha fazla içerik göstermek için kart boşluklarını azalt.',toggle('compactMode'))}
     {row('Azaltılmış hareket','Animasyonları azalt; hareket hassasiyetine duyarlı görünüm.',toggle('reducedMotion'))}
    </>}
    {section==='board'&&<>
     <div className="settings-panel-heading"><small>TAHTA</small><h2>Tahta ve taşlar</h2><p>Kontrastı, kare bilgilerini ve taş hareketini seç.</p></div>
     {row('Tahta teması','Orman, klasik veya mavi tahta.',<select value={settings.boardTheme} onChange={event=>update('boardTheme',event.target.value as AppSettings['boardTheme'])}><option value="forest">Orman</option><option value="classic">Klasik</option><option value="blue">Okyanus</option></select>)}
     {row('Taş görünümü','Unicode taş glifleri için alternatif yazı tipi.',<select value={settings.pieceStyle} onChange={event=>update('pieceStyle',event.target.value as AppSettings['pieceStyle'])}><option value="classic">Klasik</option><option value="minimal">Minimal / sistem</option></select>)}
     {row('Koordinatlar','Tahtada a–h ve 1–8 kare etiketlerini göster.',toggle('showCoordinates'))}
     {row('Yasal hedefler','Taş seçildiğinde gidebileceği kareleri göster.',toggle('showLegalMoves'))}
     {row('Son hamle vurgusu','Bir önceki hamlenin başlangıç ve bitiş karelerini vurgula.',toggle('showLastMove'))}
     {row('Hamle girişi','Dokunma, sürükleme veya ikisi birden.',<select value={settings.movement} onChange={event=>update('movement',event.target.value as AppSettings['movement'])}><option value="both">Dokunma + sürükle</option><option value="click">Yalnızca dokunma / tıklama</option><option value="drag">Öncelik sürükle</option></select>)}
    </>}
    {section==='game'&&<>
     <div className="settings-panel-heading"><small>OYUN</small><h2>Oyun davranışı</h2><p>Ses, başlangıç tercihleri ve koruma onayları.</p></div>
     {row('Hamle sesleri','Hamle yapıldığında ses efekti kullan.',toggle('moveSounds'))}
     {row('Taş alma sesleri','Taş alındığında ayrı ses efekti kullan.',toggle('captureSounds'))}
     {row('Tahta animasyonları','Taş hareketleri ve geçiş animasyonları.',toggle('animations'))}
     {row('Varsayılan süre','Yeni oyunda seçili gelecek zaman kontrolü.',<select value={settings.defaultClock} onChange={event=>update('defaultClock',Number(event.target.value))}><option value={0}>Süresiz</option><option value={1}>1 + 0</option><option value={2}>3 + 2</option><option value={3}>5 + 3</option><option value={4}>10 + 0</option><option value={5}>15 + 10</option></select>)}
     {row('Varsayılan renk','Bilgisayara karşı yeni oyunda tercih edilen renk.',<select value={settings.defaultColor} onChange={event=>update('defaultColor',event.target.value as 'w'|'b')}><option value="w">Beyaz</option><option value="b">Siyah</option></select>)}
     {row('Yeni oyun onayı','Devam eden oyunu yeni oyunla değiştirmeden önce sor.',toggle('confirmNewGame'))}
     {row('Mod değişikliği onayı','Süre, renk veya oyun modu değişince onay iste.',toggle('confirmModeChanges'))}
    </>}
    {section==='analysis'&&<>
     <div className="settings-panel-heading"><small>STOCKFISH</small><h2>Analiz motoru</h2><p>Analiz stüdyosunda kullanılacak başlangıç değerleri.</p></div>
     {row('Varsayılan derinlik','Daha derin aramalar daha fazla süre ve işlem gücü ister.',<select value={settings.analysisDepth} onChange={event=>update('analysisDepth',Number(event.target.value))}>{[8,10,12,14,16,18,20].map(v=><option key={v} value={v}>{v}</option>)}</select>)}
     {row('Varsayılan analiz süresi','Her pozisyon için başlangıç arama süresi.',<select value={settings.analysisSeconds} onChange={event=>update('analysisSeconds',Number(event.target.value))}>{[2,4,8,12,20].map(v=><option key={v} value={v}>{v} saniye</option>)}</select>)}
     {row('Varyant sayısı','Motorun göstereceği aday çizgi sayısı.',<select value={settings.multiPv} onChange={event=>update('multiPv',Number(event.target.value))}>{[1,2,3,4,5].map(v=><option key={v} value={v}>{v}</option>)}</select>)}
     {row('Değerlendirme çubuğu','Analiz tahtasında avantaj göstergesi.',toggle('showEvaluationBar'))}
     {row('Motor okları','Önerilen hamleleri tahta üzerinde oklarla göster.',toggle('showEngineArrows'))}
    </>}
    {section==='coach'&&<>
     <div className="settings-panel-heading"><small>CHECKMATE COACH</small><h2>Eğitmen tercihleri</h2><p>Öğrenme ekranının sana nasıl rehberlik edeceğini seç.</p></div>
     {row('Eğitmeni etkinleştir','Akademi ve açılış ekranlarında eğitmen paneli göster.',toggle('coachEnabled'))}
     {row('Aşamalı ipuçları','Çözümü hemen vermek yerine kademeli ipucu sun.',toggle('coachHints'))}
     {row('Hata geri bildirimi','Yanlış cevaplarda kısa açıklama göster.',toggle('coachFeedback'))}
     {row('Çalışma ilerlemesini kaydet','Ders tamamlamalarını bu cihazda sakla.',toggle('autoSaveStudy'))}
     <div className="settings-info-note">Eğitmen bu sürümde uygulamaya gömülü Türkçe içerikle çalışan yerel bir rehberdir. İnsan eğitmen veya bulut tabanlı sohbet hizmeti değildir.</div>
    </>}
    {section==='data'&&<>
     <div className="settings-panel-heading"><small>GİZLİLİK VE DEPOLAMA</small><h2>Veri yönetimi</h2><p>Oyun, ders ve analiz verileri bu tarayıcıda saklanır.</p></div>
     <div className="settings-info-note"><b>Yerel çalışma modu</b><span>Oyun arşivi, ayarlar, ders ilerlemesi ve kayıtlı varyantlar bu cihazın tarayıcı depolamasındadır. Hesap veya bulut eşitlemesi bu sürümde yoktur.</span></div>
     {row('Ayar yedeği','Tercihlerini JSON dosyası olarak indir.',<button className="setting-action" onClick={exportBackup}>Yedeği indir</button>)}
     {row('Ders ve analiz verilerini temizle','Oyun arşivini korur; yalnızca ders ilerlemesi, varyantlar ve notlar silinir.',<button className="setting-danger" onClick={clearStudy}>Çalışma verilerini sil</button>)}
     <div className="settings-info-note">Oyun arşivini ayrıca dışa aktarmadan tarayıcı verilerini temizleme. Tarayıcı geçmişi/uygulama verisi silinirse yerel kayıtlar kaybolabilir.</div>
    </>}
    <div className="settings-save-state"><span>●</span>{notice}</div>
   </section>
  </div>
  <footer className="study-footer"><span>CHECKMATE ARENA · AYARLAR</span><span>Tercihler otomatik olarak kaydedilir.</span></footer>
 </main>;
}
