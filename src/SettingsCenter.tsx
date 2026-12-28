import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, loadSettings, normalizeSettings, saveSettings, type AppSettings } from './settingsStore';
import { playChessSound } from './chessAudio';
import { supabase } from './supabase';

type Props={onBack:()=>void};
type Section='general'|'board'|'game'|'sound'|'analysis'|'coach'|'accessibility'|'shortcuts'|'privacy'|'fairplay'|'advanced';
type BooleanSetting={ [K in keyof AppSettings]: AppSettings[K] extends boolean?K:never }[keyof AppSettings];
const SECTIONS:{id:Section;title:string;description:string;icon:string;keywords:string}[]=[
 {id:'general',title:'Genel ve görünüm',description:'Yazı tipi, ölçek ve arayüz yoğunluğu',icon:'Aa',keywords:'genel görünüm tema arka plan fon renk font yazı tipi boyut ölçek kompakt arayüz'},
 {id:'board',title:'Tahta ve taşlar',description:'Tahta teması, koordinatlar ve hamle girişi',icon:'♟',keywords:'tahta satranç taş kare renk koordinat hamle sürükle'},
 {id:'game',title:'Oyun ve süreler',description:'Yeni oyun, renk, zaman kontrolü ve onaylar',icon:'◷',keywords:'oyun süre saat zaman kontrol renk beyaz siyah yeni oyun onay'},
 {id:'sound',title:'Ses ve animasyon',description:'Hamle sesleri, ses düzeyi ve hareket',icon:'♫',keywords:'ses efekt ses düzeyi volume animasyon hareket'},
 {id:'analysis',title:'Motor ve analiz',description:'Stockfish arama derinliği ve değerlendirme',icon:'⌕',keywords:'stockfish motor analiz derinlik süre multipv varyant ok değerlendirme'},
 {id:'coach',title:'Eğitmen ve öğrenme',description:'İpuçları, geri bildirim ve ilerleme',icon:'✦',keywords:'eğitmen akademi ders ipucu geri bildirim öğrenme'},
 {id:'accessibility',title:'Erişilebilirlik',description:'Hareket, kontrast, odak ve okunabilirlik',icon:'◉',keywords:'erişilebilirlik kontrast odak hareket azalt yazı'},
 {id:'shortcuts',title:'Klavye kısayolları',description:'Hızlı kullanım ve klavye kontrolleri',icon:'⌨',keywords:'klavye kısayol tuş shortcut'},
 {id:'privacy',title:'Gizlilik ve veriler',description:'Yerel depolama, yedekleme ve silme',icon:'▣',keywords:'gizlilik veri depolama yedekleme dışa aktar içe aktar sil'},
 {id:'fairplay',title:'Fair Play ve güvenlik',description:'Hile bildirimleri, hesap kısıtlamaları ve çevrimiçi oyun güvenliği',icon:'⚑',keywords:'fair play anti cheat hile güvenlik rapor bildirim ceza'},
 {id:'advanced',title:'Gelişmiş ve tanılama',description:'Sistem bilgisi, destek ve sıfırlama',icon:'⚙',keywords:'gelişmiş tanılama sistem tarayıcı depolama hata sıfırla'}
];
const APP_PREFIX='checkmate-arena-';
function downloadJson(name:string,data:unknown){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export default function SettingsCenter({onBack}:Props){
 const [section,setSection]=useState<Section>('general');
 const [settings,setSettings]=useState<AppSettings>(()=>loadSettings());
 const [notice,setNotice]=useState('Değişiklikler bu cihazda otomatik kaydedilir.');
 const [fairPlay,setFairPlay]=useState<{sanction:any;reports:any[];audits:any[];engine_reviews:any[]}|null>(null);
 const [fairPlayLoading,setFairPlayLoading]=useState(false);
 const [search,setSearch]=useState('');
 const [storageBytes,setStorageBytes]=useState(()=>{let size=0;for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i)||'';if(key.startsWith(APP_PREFIX))size+=key.length+(localStorage.getItem(key)||'').length;}return size*2;});
 const importRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{
  if(section!=='fairplay')return;
  let alive=true;setFairPlayLoading(true);
  void supabase.functions.invoke('veyra-game-api',{body:{action:'anti_cheat_snapshot'}})
   .then(({data,error})=>{if(!alive)return;if(error)throw error;setFairPlay(data as {sanction:any;reports:any[];audits:any[];engine_reviews:any[]});})
   .catch(()=>{if(alive)setFairPlay(null);})
   .finally(()=>{if(alive)setFairPlayLoading(false);});
  return ()=>{alive=false;};
 },[section]);
 const update=<K extends keyof AppSettings>(key:K,value:AppSettings[K])=>{
  setSettings(current=>{const next=normalizeSettings({...current,[key]:value});saveSettings(next);return next;});
  setNotice('✓ Ayar kaydedildi ve uygulamaya uygulandı.');
 };
 const toggle=(key:BooleanSetting)=><button type="button" role="switch" aria-checked={Boolean(settings[key])} className={'setting-switch '+(settings[key]?'on':'')} onClick={()=>update(key,!settings[key])}><i/></button>;
 const row=(title:string,description:string,control:ReactNode)=><div className="setting-row"><div><b>{title}</b><small>{description}</small></div>{control}</div>;
 const select=(value:string,onChange:(value:string)=>void,options:{value:string;label:string}[])=> <select value={value} onChange={event=>onChange(event.target.value)}>{options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>;
 const reset=()=>{
  if(!window.confirm('Tüm ayarlar varsayılan değerlere döndürülsün mü? Oyun arşivin ve ders ilerlemen silinmez.'))return;
  setSettings(DEFAULT_SETTINGS);saveSettings(DEFAULT_SETTINGS);setNotice('Varsayılan tercihler geri yüklendi.');
 };
 const exportSettings=()=>{downloadJson('checkmate-arena-settings.json',{format:'checkmate-arena-settings-v2',createdAt:new Date().toISOString(),settings});setNotice('Ayar yedeği indirildi.');};
 const appData=()=>{
  const data:Record<string,string>={};
  for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(APP_PREFIX)){const value=localStorage.getItem(key);if(value!==null)data[key]=value;}}
  return data;
 };
 const exportAll=()=>{const data=appData();downloadJson('checkmate-arena-full-backup.json',{format:'checkmate-arena-full-backup-v1',createdAt:new Date().toISOString(),data});setNotice(Object.keys(data).length+' uygulama verisi yedeklendi. Oturum anahtarları ve tarayıcı verileri bu dosyaya dahil edilmedi.');};
 const importBackup=async(event:ChangeEvent<HTMLInputElement>)=>{
  const file=event.target.files?.[0];if(!file)return;
  try{
   const parsed=JSON.parse(await file.text());
   if(parsed?.format==='checkmate-arena-settings-v2'||parsed?.format==='checkmate-arena-settings-v1'||parsed?.settings){
    const next=normalizeSettings(parsed.settings??parsed);saveSettings(next);setSettings(next);setNotice('Ayar yedeği doğrulandı ve içe aktarıldı.');
   }else if(parsed?.format==='checkmate-arena-full-backup-v1'&&parsed.data&&typeof parsed.data==='object'&&!Array.isArray(parsed.data)){
    const entries=Object.entries(parsed.data as Record<string,unknown>);
    if(!entries.length||entries.some(([key,value])=>!key.startsWith(APP_PREFIX)||typeof value!=='string'))throw new Error('Yedek dosyasında geçersiz veya uygulama dışı kayıt var.');
    if(!window.confirm(entries.length+' VEYRA CHESS yerel verisi geri yüklenecek. Mevcut uygulama verileri bu yedekle değiştirilecek. Devam edilsin mi?'))return;
    for(const key of Object.keys(appData()))localStorage.removeItem(key);
    for(const [key,value] of entries)localStorage.setItem(key,value as string);
    window.location.reload();
   }else throw new Error('Bu dosya desteklenen bir VEYRA CHESS yedeği değil.');
  }catch(error){setNotice('Yedek içe aktarılamadı: '+(error instanceof Error?error.message:'Dosya okunamadı.'));}
  finally{event.target.value='';}
 };
 const clearStudy=()=>{
  if(!window.confirm('Ders ilerlemesi, açılış çalışmaları, analiz varyantları ve pozisyon notları silinsin mi? Oyun arşivin korunur.'))return;
  ['checkmate-arena-study-progress-v1','checkmate-arena-analysis-variations-v1','checkmate-arena-analysis-notes-v1'].forEach(key=>localStorage.removeItem(key));
  setNotice('Ders ve analiz çalışma verileri silindi.');refreshStorage();
 };
 const clearAll=()=>{
  if(!window.confirm('DİKKAT: Bu cihazdaki VEYRA CHESS ayarları, oyun arşivi, kayıtlı oyun, ders ilerlemesi, analiz notları ve bağlı profil bilgileri silinecek. Önce tam yedek alman önerilir. Devam edilsin mi?'))return;
  for(const key of Object.keys(appData()))localStorage.removeItem(key);
  window.location.reload();
 };
 const refreshStorage=()=>{let size=0;for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i)||'';if(key.startsWith(APP_PREFIX))size+=key.length+(localStorage.getItem(key)||'').length;}setStorageBytes(size*2);};
 const diagnostics=()=>{const report={app:'VEYRA CHESS',settingsVersion:'0.25.8',createdAt:new Date().toISOString(),browser:navigator.userAgent,language:navigator.language,online:navigator.onLine,screen:{width:window.screen.width,height:window.screen.height},storage:{estimatedBytes:storageBytes,appKeys:Object.keys(appData()).length},engine:'Stockfish 19 Lite · single-thread WASM',accountTokens:'Excluded from this report'};downloadJson('checkmate-arena-diagnostics.json',report);setNotice('Tanılama raporu indirildi. Kişisel oturum anahtarları rapora eklenmedi.');};
 const filtered=SECTIONS.filter(item=>(item.title+' '+item.description+' '+item.keywords).toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr').trim()));
 const panelHeading=(eyebrow:string,title:string,description:string)=><div className="settings-panel-heading"><small>{eyebrow}</small><h2>{title}</h2><p>{description}</p></div>;
 return <main className="app-shell settings-shell">
  <header className="study-topbar"><button className="study-back" onClick={onBack}>← Ana sayfa</button><a className="brand" href="#settings" onClick={event=>event.preventDefault()}><span className="brand-mark">♞</span><span>VEYRA<span className="brand-accent"> SETTINGS</span></span></a><span className="study-version">KONTROL MERKEZİ · 0.27.0</span></header>
  <section className="study-hero settings-hero"><div><p className="eyebrow">OYUN DENEYİMİNİ TAMAMEN KİŞİSELLEŞTİR</p><h1>Ayarlar <em>merkezi.</em></h1><p>Görünüşten oyun kurallarına, analiz motorundan gizlilik ve yedeklemeye kadar bütün tercihlerin tek yerde.</p></div><button className="settings-reset" onClick={reset}>↺ Tüm ayarları sıfırla</button></section>
  <div className="settings-quick-stats"><div><small>AKTİF TAHTA</small><b>{({forest:'Orman',classic:'Klasik',blue:'Okyanus',walnut:'Ceviz',marble:'Mermer',royal:'Kraliyet',dusk:'Alacakaranlık',tournament:'Turnuva',carbon:'Karbon',ice:'Buz',rose:'Gül'} as const)[settings.boardTheme]}</b></div><div><small>YAZI BOYUTU</small><b>{Math.round(settings.fontScale*100)}%</b></div><div><small>ANALİZ DERİNLİĞİ</small><b>{settings.analysisDepth}</b></div><div><small>YEREL VERİ</small><b>{(storageBytes/1024).toFixed(1)} KB</b></div></div>
  <div className="settings-search"><span>⌕</span><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Ayar ara: tahta, ses, Stockfish, gizlilik, yazı tipi…" aria-label="Ayar bölümlerinde ara"/>{search&&<button onClick={()=>setSearch('')}>Temizle</button>}</div>
  <div className="settings-layout">
   <nav className="settings-nav" aria-label="Ayar bölümleri">{filtered.map(item=><button key={item.id} className={section===item.id?'active':''} onClick={()=>setSection(item.id)}><span>{item.icon}</span><div><b>{item.title}</b><small>{item.description}</small></div><i>›</i></button>)}{!filtered.length&&<p className="settings-no-results">Bu aramayla eşleşen bölüm bulunamadı.</p>}</nav>
   <section className="settings-panel">
    {section==='general'&&<>
     {panelHeading('ARAYÜZ VE KİŞİSELLEŞTİRME','Genel görünüm','Okunabilirliği, metin yoğunluğunu ve temel arayüz tercihlerini düzenle.')}
     {row('Yazı tipi ailesi','Inter + Manrope veya cihazının sistem yazı tipi.',select(settings.fontFamily,v=>update('fontFamily',v as AppSettings['fontFamily']),[{value:'inter',label:'Inter + Manrope'},{value:'system',label:'Sistem yazı tipi'}]))}
     {row('Yazı boyutu','Tüm uygulama metinlerini ölçeklendir.',<div className="setting-range"><input type="range" min=".85" max="1.3" step=".05" value={settings.fontScale} onChange={event=>update('fontScale',Number(event.target.value))}/><b>{Math.round(settings.fontScale*100)}%</b></div>)}
     {row('Uygulama arka planı','Tahta karelerinden bağımsız olarak tüm sayfaların arka plan atmosferini değiştir.',select(settings.backgroundTheme,v=>update('backgroundTheme',v as AppSettings['backgroundTheme']),[{value:'forest',label:'Veyra Ormanı · zümrüt'},{value:'midnight',label:'Gece · lacivert'},{value:'graphite',label:'Grafit · kömür'},{value:'ocean',label:'Okyanus · mavi'},{value:'warm',label:'Sıcak · bronz'},{value:'aurora',label:'Aurora · kuzey ışıkları'},{value:'violet',label:'Menekşe · mor'},{value:'ember',label:'Kor · kızıl'},{value:'sandstone',label:'Kumtaşı · sıcak taş'}]))}
      <div className="background-theme-previews" aria-label="Arka plan teması önizlemeleri">{[{id:'forest',name:'Orman'},{id:'midnight',name:'Gece'},{id:'graphite',name:'Grafit'},{id:'ocean',name:'Okyanus'},{id:'warm',name:'Bronz'},{id:'aurora',name:'Aurora'},{id:'violet',name:'Menekşe'},{id:'ember',name:'Kor'},{id:'sandstone',name:'Kumtaşı'}].map(theme=><button key={theme.id} type="button" className={'background-theme-swatch '+theme.id+(settings.backgroundTheme===theme.id?' active':'')} onClick={()=>update('backgroundTheme',theme.id as AppSettings['backgroundTheme'])} aria-pressed={settings.backgroundTheme===theme.id}><i/><span>{theme.name}</span></button>)}</div>
     {row('Kompakt arayüz','Kart ve panel boşluklarını azaltarak daha fazla içerik göster.',toggle('compactMode'))}
     <div className="settings-info-note"><b>Canlı uygulama tercihi</b><span>Yaptığın değişiklikler kaydedilir ve desteklenen ekranlarda anında uygulanır. Bazı sayfalar yeni açıldığında tercihleri yeniden okur.</span></div>
    </>}
    {section==='board'&&<>
     {panelHeading('SATranç TAHTASI','Tahta ve taşlar','Tahta renklerini, kare bilgilerini ve hamle giriş şeklini belirle.')}
     {row('Tahta teması','Oyun tahtasının renk paleti.',select(settings.boardTheme,v=>update('boardTheme',v as AppSettings['boardTheme']),[{value:'forest',label:'Orman · yeşil'},{value:'classic',label:'Klasik · fildişi ve ahşap'},{value:'blue',label:'Okyanus · mavi'},{value:'walnut',label:'Ceviz · sıcak kahve'},{value:'marble',label:'Mermer · açık taş'},{value:'royal',label:'Kraliyet · zümrüt ve altın'},{value:'dusk',label:'Alacakaranlık · mor'},{value:'tournament',label:'Turnuva · canlı yeşil'},{value:'carbon',label:'Karbon · koyu arduvaz'},{value:'ice',label:'Buz · açık mavi'},{value:'rose',label:'Gül · yumuşak pembe'}]))}
     {row('Taş görünümü','Taş gliflerinin çizim biçimi.',select(settings.pieceStyle,v=>update('pieceStyle',v as AppSettings['pieceStyle']),[{value:'classic',label:'Classic · geleneksel'},{value:'minimal',label:'Minimal · sade'},{value:'neo',label:'Neo · modern'},{value:'merida',label:'Merida · turnuva stili'},{value:'pixel',label:'Pixel · retro'},{value:'alpha',label:'Alpha · kalın'}]))}
     <div className="board-theme-previews" aria-label="Tahta teması önizlemeleri">{[{id:'forest',name:'Orman'},{id:'classic',name:'Klasik'},{id:'blue',name:'Okyanus'},{id:'walnut',name:'Ceviz'},{id:'marble',name:'Mermer'},{id:'royal',name:'Kraliyet'},{id:'dusk',name:'Alacakaranlık'},{id:'tournament',name:'Turnuva'},{id:'carbon',name:'Karbon'},{id:'ice',name:'Buz'},{id:'rose',name:'Gül'}].map(theme=><button key={theme.id} type="button" className={'board-theme-swatch '+theme.id+(settings.boardTheme===theme.id?' active':'')} onClick={()=>update('boardTheme',theme.id as AppSettings['boardTheme'])} aria-pressed={settings.boardTheme===theme.id}><span className="board-theme-sample"><i/><i/><i/><i/></span><b>{theme.name}</b></button>)}</div>
     <div className="piece-style-previews" aria-label="Taş seti önizlemeleri">{[{id:'classic',name:'Classic',glyphs:'♔♕♖♘♗♙'},{id:'minimal',name:'Minimal',glyphs:'♔♕♖♘♗♙'},{id:'neo',name:'Neo',glyphs:'♔♕♖♘♗♙'},{id:'merida',name:'Merida',glyphs:'♔♕♖♘♗♙'},{id:'pixel',name:'Pixel',glyphs:'♔♕♖♘♗♙'},{id:'alpha',name:'Alpha',glyphs:'♔♕♖♘♗♙'}].map(style=><button key={style.id} type="button" className={'piece-style-swatch '+(settings.pieceStyle===style.id?'active':'')} onClick={()=>update('pieceStyle',style.id as AppSettings['pieceStyle'])} aria-pressed={settings.pieceStyle===style.id}><span className={'piece-style-sample style-'+style.id}>{style.glyphs}</span><b>{style.name}</b></button>)}</div>
     <div className="settings-info-note"><b>Tahta ve taş setleri</b><span>Önizlemeler uygulamanın kendi renk ve glif stilleridir. Tercihlerin oyun, analiz ve çevrim içi tahtalarda ortak kullanılır.</span></div>
     {row('Koordinatlar','Tahtanın kenarlarında a–h ve 1–8 koordinatlarını göster.',toggle('showCoordinates'))}
     {row('Yasal hamle hedefleri','Bir taş seçildiğinde gidebileceği kareleri işaretle.',toggle('showLegalMoves'))}
     {row('Son hamleyi vurgula','Son hamlenin başlangıç ve bitiş karelerini vurgula.',toggle('showLastMove'))}
     {row('Hamle girişi','Taşları dokunarak, sürükleyerek veya her iki yöntemle hareket ettir.',select(settings.movement,v=>update('movement',v as AppSettings['movement']),[{value:'both',label:'Dokunma + sürükleme'},{value:'click',label:'Yalnızca dokunma / tıklama'},{value:'drag',label:'Yalnızca sürükleme'}]))}
    </>}
    {section==='game'&&<>
     {panelHeading('MAÇ TERCİHLERİ','Oyun ve süreler','Yeni maçlarda kullanılacak başlangıç tercihlerini ve koruma onaylarını ayarla.')}
     {row('Varsayılan zaman kontrolü','Yeni oyun ekranında başlangıçta seçilecek süre.',select(String(settings.defaultClock),v=>update('defaultClock',Number(v)),[{value:'0',label:'Süresiz'},{value:'1',label:'1 + 0 · Bullet'},{value:'2',label:'3 + 2 · Blitz'},{value:'3',label:'5 + 3 · Blitz'},{value:'4',label:'10 + 0 · Rapid'},{value:'5',label:'15 + 10 · Rapid'}]))}
     {row('Varsayılan taş rengi','Bilgisayara karşı oyunda tercih edilen taraf.',select(settings.defaultColor,v=>update('defaultColor',v as 'w'|'b'),[{value:'w',label:'Beyaz'},{value:'b',label:'Siyah'}]))}
     {row('Yeni oyun öncesi onay','Devam eden maçta yeni oyun başlatırken onay iste.',toggle('confirmNewGame'))}
     {row('Premove / ön hamle','Botun sırası geldiğinde kendi hamleni önceden seç; sıra sana dönerse yasal ise otomatik oynansın.',toggle('premoves'))}
     {row('Otomatik vezir','Piyon son sıraya ulaştığında terfiyi nasıl yapacağını belirle.',select(settings.autoQueen,v=>update('autoQueen',v as AppSettings['autoQueen']),[{value:'never',label:'Asla · her zaman seçim yap'},{value:'when-premove',label:'Yalnızca ön hamlede'},{value:'always',label:'Her zaman vezir'}]))}
     {row('Mod değişikliği öncesi onay','Süre veya oyun modu değişirken mevcut maçı korumak için sor.',toggle('confirmModeChanges'))}
     <div className="settings-info-note"><b>Notasyon ve kurallar</b><span>Satranç kuralları, rok, geçerken alma, terfi, mat ve beraberlik hükümleri ayarlardan kapatılamaz; bunlar oyunun kural motorunun parçasıdır.</span></div>
    </>}
    {section==='sound'&&<>
     {panelHeading('İŞİTSEL DENEYİM','Ses ve animasyon','Hamle seslerini ve hareket efektlerini cihazına göre ayarla.')}
     {row('Hamle sesi','Normal hamlelerde kısa ses efekti çal.',toggle('moveSounds'))}
     {row('Taş alma sesi','Taş alındığında ayrı ses efekti kullan.',toggle('captureSounds'))}
     {row('Ses teması','Taş hareketleri için özgün Veyra ses karakterini seç.',select(settings.soundTheme,v=>update('soundTheme',v as AppSettings['soundTheme']),[{value:'default',label:'Veyra Default · kısa ve net'},{value:'wood',label:'Veyra Wood · tok ahşap'},{value:'classic',label:'Classic · net ve kısa'},{value:'soft',label:'Soft · yumuşak'}]))}
     {row('Ses düzeyi','Uygulamanın ürettiği hamle seslerinin seviyesini ayarla.',<div className="setting-range"><input type="range" min="0" max="100" step="5" value={settings.soundVolume} onChange={event=>update('soundVolume',Number(event.target.value))}/><b>{settings.soundVolume}%</b></div>)}
     <div className="settings-preview-row"><button type="button" className="setting-action" onClick={()=>playChessSound(false,settings.soundTheme,settings.soundVolume)}>▶ Hamle sesini dene</button><button type="button" className="setting-action" onClick={()=>playChessSound(true,settings.soundTheme,settings.soundVolume)}>♟ Taş alma sesini dene</button></div>
     {row('Tahta animasyonları','Taş hareketlerinde ve arayüz geçişlerinde animasyonları kullan.',toggle('animations'))}
      {row('Maç sonu kutlaması','Şah mat, pat ve beraberlik sonuçlarında özel maç sonu ekranı ve kutlama animasyonlarını göster.',toggle('resultAnimations'))}
     <div className="settings-info-note"><b>Ses tasarımı</b><span>Veyra Default, Chess.com'daki varsayılan kısa hamle hissini örnek alan özgün bir tarayıcı sesidir; Chess.com ses dosyalarını veya kayıtlarını kopyalamaz. İlk deneme için düğmeye dokunman gerekebilir.</span></div>
    </>}
    {section==='analysis'&&<>
     {panelHeading('STOCKFISH 19 LITE','Motor ve analiz','Analiz stüdyosunun başlangıç arama ayarlarını belirle. Daha yüksek değerler cihazı daha fazla zorlayabilir.')}
     {row('Varsayılan arama derinliği','Motorun hedefleyeceği başlangıç derinliği.',select(String(settings.analysisDepth),v=>update('analysisDepth',Number(v)),[8,10,12,14,16,18,20].map(v=>({value:String(v),label:'Derinlik '+v}))))}
     {row('Pozisyon başına süre','Tek konum analizinde kullanılacak başlangıç süresi.',select(String(settings.analysisSeconds),v=>update('analysisSeconds',Number(v)),[2,4,8,12,20].map(v=>({value:String(v),label:v+' saniye'}))))}
     {row('Aday varyant sayısı','Stockfish MultiPV ile aynı anda gösterilecek çizgi sayısı.',select(String(settings.multiPv),v=>update('multiPv',Number(v)),[1,2,3,4,5].map(v=>({value:String(v),label:v+' varyant'}))))}
     {row('Değerlendirme çubuğu','Analiz tahtasında beyaz/siyah avantaj göstergesini göster.',toggle('showEvaluationBar'))}
     {row('Motor okları','En iyi motor hamlesini tahta üzerinde okla göster.',toggle('showEngineArrows'))}
     <div className="settings-info-note"><b>Motor sınırları</b><span>Bu sürüm Stockfish 19 Lite tek iş parçacıklı WASM sürümünü kullanır. İş parçacığı sayısı ve motor türü değiştirilemez. Derinlik ve süre cihazın hızına göre değişen hedeflerdir.</span></div>
    </>}
    {section==='coach'&&<>
     {panelHeading('AKADEMİ VE GELİŞİM','Eğitmen ve öğrenme','Derslerde ipucu ve geri bildirimin nasıl sunulacağını seç.')}
     {row('Eğitmeni etkinleştir','Desteklenen öğrenme ekranlarında eğitmen alanını göster.',toggle('coachEnabled'))}
     {row('Aşamalı ipuçları','Çözümü hemen göstermek yerine kademeli ipucu sun.',toggle('coachHints'))}
     {row('Hata geri bildirimi','Yanlış cevaplarda kısa açıklama ve yönlendirme göster.',toggle('coachFeedback'))}
     {row('İlerlemeyi otomatik kaydet','Ders tamamlama durumunu bu cihazda sakla.',toggle('autoSaveStudy'))}
     <div className="settings-info-note"><b>Eğitmen kapsamı</b><span>Mevcut Coach yerel kurallara ve uygulamadaki Türkçe ders içeriğine dayanır. İnsan eğitmen, çevrimiçi sohbet veya kişiye özel bulut analizi değildir.</span></div>
    </>}
    {section==='accessibility'&&<>
     {panelHeading('ERİŞİLEBİLİRLİK','Okunabilirlik ve erişim','Hareket hassasiyeti, kontrast ve klavye odağı için tercihleri düzenle.')}
     {row('Azaltılmış hareket','Arayüz animasyonlarını azalt. Animasyonları kapatmak da bu tercihi etkinleştirir.',toggle('reducedMotion'))}
     {row('Yüksek kontrast','Arayüz metinleri ve kenarlıklar için daha belirgin kontrast kullan.',toggle('highContrast'))}
     {row('Belirgin klavye odağı','Tab ile gezinirken odaklanan düğme ve alanların çevresini belirginleştir.',toggle('focusIndicators'))}
     {row('Büyük metin','Metin ölçeğini erişilebilir bir seviyeye yükselt.',<button className="setting-action" onClick={()=>update('fontScale',Math.min(1.3,Math.round((settings.fontScale+.1)*100)/100))}>Metni büyüt +</button>)}
     {row('Metni varsayılan boyuta getir','Yazı ölçeğini %100 yap.',<button className="setting-action" onClick={()=>update('fontScale',1)}>%100 yap</button>)}
     <div className="settings-info-note"><b>Erişilebilirlik notu</b><span>Bu tercihler arayüzün desteklediği alanlara uygulanır. Ekran okuyucu uyumluluğu ve işletim sistemi erişilebilirlik ayarları ayrıca geçerlidir.</span></div>
    </>}
    {section==='shortcuts'&&<>
     {panelHeading('HIZLI KULLANIM','Klavye kısayolları','Oyun ekranında form alanına yazmıyorken kullanabileceğin kısayollar.')}
     <div className="settings-shortcut-list">{[['N','Yeni oyun'],['U','Son hamleyi geri al'],['F','Tahtayı çevir'],['H','Hamle ipucu iste'],['Space','Zamanlı oyunu duraklat / sürdür']].map(([key,label])=><div key={key}><kbd>{key==='Space'?'BOŞLUK':key}</kbd><span>{label}</span></div>)}</div>
     <div className="settings-info-note"><b>Kısayol güvenliği</b><span>Metin kutusu, arama alanı veya seçim menüsüne yazarken kısayollar çalışmaz. Tarayıcı ve işletim sistemi bazı tuşları kendi işlevleri için ayırabilir.</span></div>
    </>}
    {section==='privacy'&&<>
     {panelHeading('VERİLERİNİN KONTROLÜ','Gizlilik ve yedekleme','Uygulama verilerini indir, geri yükle veya istediğin çalışma verilerini temizle.')}
     <div className="settings-info-note"><b>Yerel depolama</b><span>Çevrim içi profiller ve tamamlanan çevrim içi maç kayıtları Supabase üzerinde tutulur. Çevrim dışı maç arşivi, çalışma ilerlemesi ve bazı analiz notları bu tarayıcıda yerel olarak saklanır. Yedeklere oturum anahtarları eklenmez; yerel cihaz yedeği bulut verilerini kapsamaz.</span></div>
     {row('Yalnızca ayarları yedekle','Tercihlerini JSON dosyası olarak indir.',<button className="setting-action" onClick={exportSettings}>Ayar yedeği indir</button>)}
     {row('Tüm uygulama verilerini yedekle','Bu tarayıcıdaki VEYRA CHESS yerel kayıtlarını indir; oturum anahtarları hariç.',<button className="setting-action" onClick={exportAll}>Tam yedek indir</button>)}
     {row('Yedekten geri yükle','Ayar yedeğini veya VEYRA CHESS tam yedeğini seç.',<button className="setting-action" onClick={()=>importRef.current?.click()}>Dosya seç</button>)}
     <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={importBackup}/>
     {row('Ders ve analiz verilerini temizle','Oyun arşivini ve ayarlarını koruyarak çalışma ilerlemesi, varyantlar ve notları sil.',<button className="setting-danger" onClick={clearStudy}>Çalışma verilerini sil</button>)}
     {row('Tüm uygulama verilerini sil','Ayarlar, oyun arşivi, yerel kayıtlar ve bağlı profil bilgilerini bu cihazdan kaldır.',<button className="setting-danger" onClick={clearAll}>Tüm verileri sil</button>)}
    </>}
    {section==='fairplay'&&<>
     {panelHeading('VEYRA FAIR PLAY','Adil oyun koruması','Çevrimiçi maçlarda hamleler sunucuda doğrulanır. Güvenlik sinyalleri kaydedilir; yaptırımlar kanıta ve incelemeye dayanır.')}
     <div className="settings-info-note"><b>Sunucu taraflı koruma</b><span>Hamlelerin satranç kurallarına uygunluğu sunucuda kontrol edilir. Hamle istekleri hız sınırına tabidir. Yetkisiz maç hamleleri, sıra ihlalleri ve geçersiz istekler güvenlik kayıtlarına eklenebilir.</span></div>
     <div className="settings-info-note"><b>Adil yaptırım ilkesi</b><span>Tek bir küçük anormallik veya güçlü oynama kalıcı ban sebebi değildir. Yanlış pozitifleri önlemek için otomatik kalıcı ban uygulanmaz. Kalıcı yaptırım, doğrulanmış kanıt ve yetkili incelemesi gerektirir; açık istek bombardımanı ise kısa süreli otomatik hız kısıtlaması alabilir.</span></div>
     <div className="settings-diagnostics-grid"><div><small>HESAP DURUMU</small><b>{fairPlayLoading?'Kontrol ediliyor…':fairPlay?.sanction?'Kısıtlama mevcut':'Aktif yaptırım görünmüyor'}</b></div><div><small>GÖNDERDİĞİN BİLDİRİMLER</small><b>{fairPlay?.reports?.length??'—'}</b></div></div>
     {fairPlay?.sanction&&<div className="settings-info-note"><b>Aktif kısıtlama</b><span>{fairPlay.sanction.reason} · {fairPlay.sanction.ends_at?new Date(fairPlay.sanction.ends_at).toLocaleString('tr-TR'):'Süresiz'}</span></div>}
     {fairPlay?.reports?.length? <div className="settings-shortcut-list">{fairPlay.reports.map(report=><div key={report.id}><kbd>{report.status==='pending'?'BEKLİYOR':report.status==='confirmed'?'DOĞRULANDI':'KAPANDI'}</kbd><span>{new Date(report.created_at).toLocaleDateString('tr-TR')} · Bildirim kaydı</span></div>)}</div>:<div className="settings-info-note"><b>Bildirim geçmişi</b><span>Henüz gönderilmiş bir Fair Play bildirimin bulunmuyor veya oturum bilgisi yüklenemedi.</span></div>}
     <div className="settings-info-note"><b>Veyra Engine Guard · maç kayıt denetimi</b><span>Sunucu, tamamlanan maçın PGN kaydını yeniden oynatır; hamle sayısını, son konumu ve kayıtlı sonucu karşılaştırır. Bu bütünlük kontrolü motor yardımı tespit ettiği anlamına gelmez; Stockfish taraması artık mevcut; tarayıcıda üretilen motor verileri bağımsız sunucu motoruyla doğrulanmadığı için yalnızca ön inceleme sinyalidir.</span></div>
     {fairPlay?.audits?.length?<div className="settings-shortcut-list">{fairPlay.audits.map(audit=><div key={audit.game_id}><kbd>{audit.audit_status==='verified_record'?'KAYIT DOĞRULANDI':audit.audit_status==='integrity_warning'?'UYUŞMAZLIK':'KAYIT YOK'}</kbd><span>{audit.move_count} yarım hamle · hamle günlüğü: {audit.move_log_matches===true?'uyumlu':audit.move_log_matches===false?'uyuşmazlık':'yok'} · 150 ms altı kayıt: {audit.fast_move_count??0} · {new Date(audit.audited_at).toLocaleString('tr-TR')} · Motor analizi: {audit.engine_analysis_status==='completed'?'tamamlandı':'henüz çalıştırılmadı'}{audit.issues?.length?' · '+audit.issues.join(' '):''}</span></div>)}</div>:<div className="settings-info-note"><b>Maç denetimleri</b><span>Henüz bir tamamlanmış maç için güvenlik denetimi çalıştırmadın. Maç bitiş ekranındaki “Güvenlik kaydını denetle” düğmesini kullanabilirsin.</span></div>}
     <div className="settings-info-note"><b>Stockfish motor karşılaştırması</b><span>Tamamlanmış çevrim içi maçta maç sonu ekranından “Stockfish Fair Play taraması” başlat. MultiPV 3 ile en iyi hamle, ilk üç aday, zorunlu hamleler ve centipawn kaybı hesaplanır. Zorunlu konumlar başarı oranından çıkarılır.</span></div>
     {fairPlay?.engine_reviews?.length?<div className="settings-shortcut-list">{fairPlay.engine_reviews.map((review:any)=><div key={review.game_id+'-'+review.analyzed_player_id}><kbd>ÖN İNCELEME</kbd><span>{review.analyzed_move_count} hamle · İlk tercih {Number(review.match_rate_percent).toFixed(1)}% · İlk 3 aday {Number(review.top3_match_rate_percent).toFixed(1)}% · Ortalama kayıp {Number(review.average_centipawn_loss).toFixed(0)} cp · En uzun seri {review.longest_top1_streak} · Derinlik {review.engine_depth} · {new Date(review.created_at).toLocaleString('tr-TR')} · Sunucu tarafından bağımsız doğrulanmadı.</span></div>)}</div>:<div className="settings-info-note"><b>Motor raporları</b><span>Henüz Stockfish Fair Play taraması kaydetmedin. Raporlar yalnızca ön inceleme amacıyla saklanır.</span></div>}
     <div className="settings-preview-row"><button className="setting-action" onClick={()=>{setSection('fairplay');setFairPlayLoading(true);void supabase.functions.invoke('veyra-game-api',{body:{action:'anti_cheat_snapshot'}}).then(({data,error})=>{if(error)throw error;setFairPlay(data);}).catch(()=>setNotice('Fair Play durumu şu anda alınamadı.')).finally(()=>setFairPlayLoading(false));}}>↻ Durumu yenile</button></div>
    </>}
    {section==='advanced'&&<>
     {panelHeading('SİSTEM VE DESTEK','Gelişmiş tanılama','Tarayıcı ve uygulama depolama durumunu incele.')}
     <div className="settings-diagnostics-grid"><div><small>UYGULAMA</small><b>VEYRA CHESS 0.25.8</b></div><div><small>ANALİZ MOTORU</small><b>Stockfish 19 Lite · WASM</b></div><div><small>YEREL VERİ</small><b>{(storageBytes/1024).toFixed(1)} KB (yaklaşık)</b></div><div><small>BAĞLANTI</small><b>{navigator.onLine?'Çevrimiçi':'Çevrimdışı'}</b></div><div><small>TARAYICI DİLİ</small><b>{navigator.language}</b></div><div><small>EKRAN</small><b>{window.screen.width} × {window.screen.height}</b></div></div>
     {row('Depolama miktarını yenile','Uygulamanın kullandığı yerel depolama için yaklaşık değer hesapla.',<button className="setting-action" onClick={()=>{refreshStorage();setNotice('Yerel depolama bilgisi yenilendi.');}}>Yenile</button>)}
     {row('Tanılama raporu indir','Sorun bildirmek için tarayıcı ve sürüm bilgilerini dışa aktar. Hesap oturum anahtarları eklenmez.',<button className="setting-action" onClick={diagnostics}>Rapor indir</button>)}
     <div className="settings-info-note"><b>Deneysel ve sunucu gerektiren özellikler</b><span>Çevrim içi eşleştirme otomatik misafir oturumuyla kullanılabilir. Tüm maçlar derecesizdir; tarayıcı verileri silinirse misafir kimliği geri yüklenemez. Push bildirimleri ve arka planda maç bildirimi bu sürümde desteklenmez.</span></div>
     {row('Tüm ayarları varsayılana döndür','Yalnızca tercihleri sıfırlar; oyun kayıtlarını silmez.',<button className="setting-danger" onClick={reset}>Ayarları sıfırla</button>)}
    </>}
    <div className="settings-save-state" role="status"><span>●</span>{notice}</div>
   </section>
  </div>
  <footer className="study-footer"><span>VEYRA CHESS · AYARLAR MERKEZİ</span><span>Tercihler otomatik kaydedilir · Yerel depolama</span></footer>
 </main>;
}
