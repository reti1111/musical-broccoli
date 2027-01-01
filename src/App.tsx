import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Chess, type Square, type PieceSymbol, type Color } from 'chess.js';
const VariantBoard=lazy(()=>import('./VariantBoard'));
const AdventureMode=lazy(()=>import('./AdventureMode'));
const VeyraRift=lazy(()=>import('./VeyraRift'));
const RivalLeague=lazy(()=>import('./RivalLeague'));
const StudyCenter=lazy(()=>import('./StudyCenter'));
const AnalysisStudio=lazy(()=>import('./AnalysisStudio'));
const SettingsCenter=lazy(()=>import('./SettingsCenter'));
const AccountsCenter=lazy(()=>import('./AccountsCenter'));
const PlayerCenter=lazy(()=>import('./PlayerCenter'));
const OnlinePlay=lazy(()=>import('./OnlinePlay'));
const TournamentCenter=lazy(()=>import('./TournamentCenter'));
const AwardsCenter=lazy(()=>import('./AwardsCenter'));
const FriendsCenter=lazy(()=>import('./FriendsCenter'));
const ClubsCenter=lazy(()=>import('./ClubsCenter'));
const VeyraFeatures=lazy(()=>import('./VeyraFeatures'));
import type { VeyraFeaturePage } from './VeyraFeatures';
const TrainingHub=lazy(()=>import('./TrainingHub'));
const GameReview=lazy(()=>import('./GameReview'));
import PageTabs, { type AppPage } from './PageTabs';
const VariantCenter=lazy(()=>import('./VariantCenter'));
const RecordsCenter=lazy(()=>import('./RecordsCenter'));
const OpponentCompanion=lazy(()=>import('./OpponentCompanion'));
const VeyraCoach=lazy(()=>import('./VeyraCoach'));
import { applySettings, loadSettings, saveSettings, type AppSettings } from './settingsStore';
import { playChessSound } from './chessAudio';
import { classifyMoveLoss, moveFeedbackSummary, isBrilliantSacrifice, normalizeMoveLossForBestMove } from './moveFeedback.mjs';
import { calculateMoveLoss, scoreToCentipawns } from './liveMoveFeedback.mjs';
import { chooseBotStyleMove, parseUciBestMove } from './botStyleSelection.mjs';
import { chooseHumanLikeMove } from './humanOpponent.mjs';
import { getBotEngineBudget } from './botEngineBudget.mjs';
import GameEndOverlay from './GameEndOverlay';
import { readArchive } from './archiveStorage.mjs';
import { dedupeArchiveEntries } from './archiveIdentity.mjs';
import { createArchiveRepository } from './archiveDatabase.mjs';
type Piece={type:PieceSymbol;color:Color}|null;
const pageFallback=<div className="page-loading" role="status">Veyra Chess yükleniyor…</div>;
function getPageFromLocation():AppPage{
 const query=new URLSearchParams(window.location.search);
 if(query.has('code')||query.has('error'))return 'accounts';
 const page=window.location.hash.replace(/^#\/?/,'').split('?')[0] as AppPage;
 if(localStorage.getItem('veyra-lichess-live-game-id')&&page!=='accounts')return 'online';
 return ['home','play','online','variants','adventure','rift','rivals','academy','openings','coach','analysis','records','awards','friends','clubs','settings','profile','statistics','messages','support','explorer','leaderboard','tv','vision','training','game-review','tournaments','accounts'].includes(page)?page:'home';
}
type Clocks={w:number;b:number};
const glyphs:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const files=['a','b','c','d','e','f','g','h'];
function collectThreatArrows(position:Chess,defendedColor:Color):Array<{from:Square;to:Square}>{
 const attackingColor:Color=defendedColor==='w'?'b':'w';
 const arrows:Array<{from:Square;to:Square;priority:number}>=[];
 for(let rank=1;rank<=8;rank++)for(const file of files){
  const target=(file+rank) as Square,piece=position.get(target);
  if(!piece||piece.color!==defendedColor||piece.type==='k')continue;
  let attackers:Square[]=[];
  try{attackers=position.attackers(target,attackingColor) as Square[];}catch{continue;}
  for(const from of attackers){
   const attacker=position.get(from);
   if(!attacker)continue;
   const priority=({q:5,r:4,n:3,b:3,p:1,k:0} as Record<string,number>)[piece.type]??0;
   arrows.push({from,to:target,priority});
  }
 }
 return arrows.sort((a,b)=>b.priority-a.priority).slice(0,5).map(({from,to})=>({from,to}));
}

const presets=[{label:'Süresiz',minutes:0,increment:0},{label:'1 + 0',minutes:1,increment:0},{label:'3 + 2',minutes:3,increment:2},{label:'5 + 3',minutes:5,increment:3},{label:'10 + 0',minutes:10,increment:0},{label:'15 + 10',minutes:15,increment:10}];

type BotProfile={id:string;name:string;rating:number;group:string;style:string;description:string;skill:number;depth:number;avatar:string};
const BOT_PROFILES:BotProfile[]=[
 {id:'efe-250',name:'Efe',rating:250,group:'Yeni başlayanlar',style:'Sakin başlangıç',description:'Basit taş gelişimi ve temel taktiklerle oynar. İlk bot maçları için tasarlandı.',skill:0,depth:7,avatar:'♟'},
 {id:'lina-400',name:'Lina',rating:400,group:'Yeni başlayanlar',style:'Temkinli',description:'Taşlarını korumaya çalışır; fırsat bulduğunda basit değişimlere girer.',skill:1,depth:7,avatar:'♙'},
 {id:'mert-550',name:'Mert',rating:550,group:'Yeni başlayanlar',style:'Merkez odaklı',description:'Merkez piyonlarını sürmeyi ve taşlarını geliştirmeyi tercih eder.',skill:2,depth:8,avatar:'♟'},
 {id:'ada-700',name:'Ada',rating:700,group:'Yeni başlayanlar',style:'Fırsatçı',description:'Açıkta kalan taşları yakalamaya çalışan giriş seviyesi rakip.',skill:3,depth:8,avatar:'♙'},
 {id:'kaan-850',name:'Kaan',rating:850,group:'Yeni başlayanlar',style:'Aktif oyun',description:'Daha hızlı gelişir ve taktik fırsatları arar.',skill:4,depth:8,avatar:'♟'},
 {id:'deniz-950',name:'Deniz',rating:950,group:'Yeni başlayanlar',style:'Dengeli',description:'Savunma ve saldırı arasında dengeli bir oyun hedefler.',skill:5,depth:9,avatar:'♙'},
 {id:'atlas-1050',name:'Atlas',rating:1050,group:'Kulüp oyuncuları',style:'Açık oyun',description:'Açık merkezlerde taş aktivitesini önemser.',skill:6,depth:9,avatar:'♞'},
 {id:'selin-1150',name:'Selin',rating:1150,group:'Kulüp oyuncuları',style:'Sağlam savunma',description:'Riskli hamlelerden kaçınır, sağlam konumlar kurar.',skill:7,depth:9,avatar:'♝'},
 {id:'baran-1250',name:'Baran',rating:1250,group:'Kulüp oyuncuları',style:'Taktikçi',description:'Çatal, açmaz ve çift saldırı fırsatlarına odaklanır.',skill:8,depth:10,avatar:'♞'},
 {id:'irem-1350',name:'İrem',rating:1350,group:'Kulüp oyuncuları',style:'Gambitçi',description:'Aktif taş oyunu ve inisiyatif arayan daha keskin rakip.',skill:9,depth:10,avatar:'♛'},
 {id:'emir-1450',name:'Emir',rating:1450,group:'Kulüp oyuncuları',style:'Konumsal',description:'Piyon yapısı, zayıf kareler ve taş koordinasyonunu önemser.',skill:10,depth:10,avatar:'♜'},
 {id:'defne-1550',name:'Defne',rating:1550,group:'Kulüp oyuncuları',style:'Karşı saldırı',description:'Rakibin planına göre karşı oyun arayan dengeli rakip.',skill:11,depth:11,avatar:'♝'},
 {id:'nova-1650',name:'Nova',rating:1650,group:'Usta adayları',style:'Hesapçı',description:'Daha derin varyantlar arayan ve taktik hataları cezalandıran bot.',skill:12,depth:11,avatar:'✦'},
 {id:'kaan-1750',name:'Aras',rating:1750,group:'Usta adayları',style:'Saldırgan',description:'Şah kanadında inisiyatif ve aktif taş yerleşimi arar.',skill:13,depth:12,avatar:'♛'},
 {id:'mira-1850',name:'Mira',rating:1850,group:'Usta adayları',style:'Teknik',description:'Avantajı korumaya ve oyun sonlarını hassas oynamaya odaklanır.',skill:14,depth:12,avatar:'♚'},
 {id:'kaan-1950',name:'Bora',rating:1950,group:'Usta adayları',style:'Esnek repertuvar',description:'Farklı merkez yapılarında uyumlu ve dikkatli oynar.',skill:15,depth:13,avatar:'♞'},
 {id:'arya-2050',name:'Arya',rating:2050,group:'Usta adayları',style:'Dinamik',description:'Aktif taşlar ve somut tehditlerle konumun dengesini değiştirmeye çalışır.',skill:16,depth:13,avatar:'♛'},
 {id:'orion-2150',name:'Orion',rating:2150,group:'Usta adayları',style:'Hassas savunma',description:'Tehditleri önceden görmeye ve zor konumlarda direnmeye odaklanır.',skill:17,depth:13,avatar:'♜'},
 {id:'vesta-2250',name:'Vesta',rating:2250,group:'Usta seviyesi',style:'Stratejik baskı',description:'Uzun vadeli planlar ve taşların uyumuyla baskı kurar.',skill:17,depth:14,avatar:'♝'},
 {id:'zenith-2350',name:'Zenith',rating:2350,group:'Usta seviyesi',style:'Keskin hesap',description:'Karmaşık taktik konumlarda daha güçlü hesaplama yapar.',skill:18,depth:14,avatar:'♞'},
 {id:'rook-2450',name:'Rook',rating:2450,group:'Usta seviyesi',style:'Oyun sonu tekniği',description:'Basitleştirmeleri ve teknik oyun sonlarını tercih eder.',skill:18,depth:14,avatar:'♜'},
 {id:'lyra-2550',name:'Lyra',rating:2550,group:'Usta seviyesi',style:'Çok yönlü',description:'Açılış, taktik ve konumsal oyun arasında dengeli üst seviye rakip.',skill:19,depth:15,avatar:'♛'},
 {id:'titan-2650',name:'Titan',rating:2650,group:'Usta seviyesi',style:'Maksimum direnç',description:'Bu katalogdaki en güçlü ayarlardan biriyle oynar.',skill:20,depth:15,avatar:'♚'},
 {id:'eclipse-2750',name:'Eclipse',rating:2750,group:'Usta seviyesi',style:'Zorlayıcı',description:'En yüksek motor ayarlarına yakın, ciddi bir antrenman rakibi.',skill:20,depth:16,avatar:'✦'}
,
 {id:'narin-300',name:'Narin',rating:300,group:'Yeni başlayanlar',style:'Gelişim odaklı',description:'Taşlarını hızlıca geliştirir, merkezde güvenli alan arar.',skill:0,depth:7,avatar:'♙'},
 {id:'poyraz-450',name:'Poyraz',rating:450,group:'Yeni başlayanlar',style:'Piyon zinciri',description:'Piyon zincirini kurup taşlarını zincirin arkasında konumlandırmayı dener.',skill:1,depth:7,avatar:'♟'},
 {id:'ekin-650',name:'Ekin',rating:650,group:'Yeni başlayanlar',style:'Kral güvenliği',description:'Erken rok ve taş korumasına öncelik verir.',skill:2,depth:8,avatar:'♙'},
 {id:'kuzey-750',name:'Kuzey',rating:750,group:'Yeni başlayanlar',style:'Açık hat',description:'Açık merkez ve yarı açık hatlarda aktif taş oyunu arar.',skill:3,depth:8,avatar:'♞'},
 {id:'selma-900',name:'Selma',rating:900,group:'Yeni başlayanlar',style:'At manevrası',description:'Atlarını merkezî karelere yönlendirmeyi tercih eder.',skill:4,depth:8,avatar:'♘'},
 {id:'doruk-1000',name:'Doruk',rating:1000,group:'Kulüp oyuncuları',style:'Fil çifti',description:'Fil çiftini korumaya ve uzun çaprazlardan baskı kurmaya çalışır.',skill:5,depth:9,avatar:'♝'},
 {id:'arya-1100b',name:'Arya II',rating:1100,group:'Kulüp oyuncuları',style:'Piyon fırtınası',description:'Uygun konumlarda kanat piyonlarını ilerleterek alan kazanmaya çalışır.',skill:6,depth:9,avatar:'♙'},
 {id:'barış-1200',name:'Barış',rating:1200,group:'Kulüp oyuncuları',style:'Taş değişimi',description:'Avantajlı materyal durumlarında sadeleştirmeleri tercih eder.',skill:7,depth:9,avatar:'♜'},
 {id:'lale-1300',name:'Lale',rating:1300,group:'Kulüp oyuncuları',style:'Fianchetto',description:'Filini uzun çapraza yerleştirip merkez üzerindeki baskıyı artırır.',skill:8,depth:10,avatar:'♗'},
 {id:'tuna-1400',name:'Tuna',rating:1400,group:'Kulüp oyuncuları',style:'Karşı oyun',description:'Rakibin planına doğrudan karşılık veren aktif hamleler arar.',skill:9,depth:10,avatar:'♞'},
 {id:'sarp-1500',name:'Sarp',rating:1500,group:'Kulüp oyuncuları',style:'İnisiyatif',description:'Tempo kazanmayı ve rakibi savunmaya zorlamayı hedefler.',skill:10,depth:10,avatar:'♛'},
 {id:'defne-1600b',name:'Defne II',rating:1600,group:'Usta adayları',style:'Kapalı merkez',description:'Kapalı merkezlerde manevra ve kanat genişlemesi arar.',skill:11,depth:11,avatar:'♝'},
 {id:'kaan-1700b',name:'Kaan II',rating:1700,group:'Usta adayları',style:'İzole piyon',description:'İzole vezir piyonu yapılarında taş aktivitesi arar.',skill:12,depth:11,avatar:'♟'},
 {id:'vera-1800',name:'Vera',rating:1800,group:'Usta adayları',style:'Zayıf kareler',description:'Rakip piyon yapısındaki zayıf kareleri hedef alır.',skill:13,depth:12,avatar:'♘'},
 {id:'alaz-1900',name:'Alaz',rating:1900,group:'Usta adayları',style:'Mat avcısı',description:'Şah çevresindeki zayıflıkları ve zorlayıcı devamları arar.',skill:14,depth:12,avatar:'♛'},
 {id:'nehir-2000',name:'Nehir',rating:2000,group:'Usta adayları',style:'Uzun rok',description:'Uygun açılışlarda uzun rok ve karşı kanat saldırısı fikirlerine yönelir.',skill:15,depth:13,avatar:'♔'},
 {id:'mavi-2100',name:'Mavi',rating:2100,group:'Usta adayları',style:'Sıkıştırma',description:'Rakibin hareket alanını azaltan uzun vadeli hamleleri tercih eder.',skill:16,depth:13,avatar:'♜'},
 {id:'atlas-2200b',name:'Atlas II',rating:2200,group:'Usta seviyesi',style:'Aktif kale',description:'Kaleleri açık hatlara ve yedinci yataya taşımayı hedefler.',skill:17,depth:14,avatar:'♖'},
 {id:'safir-2300',name:'Safir',rating:2300,group:'Usta seviyesi',style:'Taktik savunma',description:'Önce tehditleri karşılar, sonra taktik karşılık arar.',skill:17,depth:14,avatar:'♝'},
 {id:'koral-2400',name:'Koral',rating:2400,group:'Usta seviyesi',style:'Merkez kırışı',description:'Doğru zamanda merkez piyon kırışlarıyla konumu açar.',skill:18,depth:14,avatar:'♞'},
 {id:'ilgaz-2500',name:'Ilgaz',rating:2500,group:'Usta seviyesi',style:'Sade teknik',description:'Avantajlı oyunsonlarına geçip küçük üstünlükleri dönüştürür.',skill:18,depth:15,avatar:'♜'},
 {id:'lodos-2600',name:'Lodos',rating:2600,group:'Usta seviyesi',style:'Keskin karşı saldırı',description:'Rakibin aşırı genişlemesini karşı saldırıyla cezalandırır.',skill:19,depth:15,avatar:'♛'},
 {id:'yade-2700',name:'Yade',rating:2700,group:'Usta seviyesi',style:'Çok aşamalı plan',description:'Açılış, oyun ortası ve oyunsonu planları arasında geçiş yapar.',skill:19,depth:15,avatar:'♚'},
 {id:'kiragi-2800',name:'Kırağı',rating:2800,group:'Usta seviyesi',style:'Savunma tekniği',description:'Zor konumlarda en dirençli savunma kaynaklarını arar.',skill:20,depth:16,avatar:'♜'},
 {id:'kuzgun-2900',name:'Kuzgun',rating:2900,group:'Usta seviyesi',style:'Taktik baskı',description:'Hesaplamaya dayalı zorlayıcı hamlelerle rakibin koordinasyonunu bozar.',skill:20,depth:16,avatar:'♞'},
 {id:'veyra-3000',name:'Veyra',rating:3000,group:'Usta seviyesi',style:'Tam repertuvar',description:'Bu listedeki en yüksek motor ayarlarını ve dengeli oyun tercihlerini kullanır.',skill:20,depth:16,avatar:'✦'}
];
const EXTRA_BOTS:BotProfile[]=[
 {id:'alev-600',name:'Alev',rating:600,group:'Özel rakipler',style:'Keskin taktikler',description:'Fırsat bulduğunda aktif taş oyunu ve basit taktikler arar.',skill:2,depth:8,avatar:'♞'},
 {id:'poyraz-750',name:'Poyraz',rating:750,group:'Özel rakipler',style:'Hızlı gelişim',description:'Merkezi ele geçirip taşlarını hızlıca oyuna sokmaya çalışır.',skill:3,depth:8,avatar:'♟'},
 {id:'nil-900',name:'Nil',rating:900,group:'Özel rakipler',style:'Sağlam yapı',description:'Piyon yapısını korur ve gereksiz risklerden kaçınır.',skill:4,depth:9,avatar:'♙'},
 {id:'kuzey-1050',name:'Kuzey',rating:1050,group:'Özel rakipler',style:'Kontra atak',description:'Rakibin tehditlerine karşı aktif karşı oyun arar.',skill:5,depth:9,avatar:'♜'},
 {id:'lodos-1150',name:'Lodos',rating:1150,group:'Özel rakipler',style:'Açık hatlar',description:'Açık merkezleri ve kale aktivitesini tercih eder.',skill:6,depth:9,avatar:'♖'},
 {id:'defne-1250x',name:'Defne II',rating:1250,group:'Özel rakipler',style:'Pozisyonel',description:'Zayıf karelere ve uzun vadeli piyon hedeflerine odaklanır.',skill:7,depth:10,avatar:'♗'},
 {id:'atlas-1350x',name:'Atlas II',rating:1350,group:'Özel rakipler',style:'Taktik baskı',description:'Çift saldırı ve taş koordinasyonu arar.',skill:8,depth:10,avatar:'♘'},
 {id:'nehir-1450',name:'Nehir',rating:1450,group:'Özel rakipler',style:'Esnek savunma',description:'Rakibin planına göre savunma düzenini değiştirir.',skill:9,depth:10,avatar:'♝'},
 {id:'koral-1550',name:'Koral',rating:1550,group:'Özel rakipler',style:'Gambit oyunu',description:'İnisiyatif ve gelişim avantajı için keskin devam yolları arar.',skill:10,depth:11,avatar:'♛'},
 {id:'safir-1650',name:'Safir',rating:1650,group:'Özel rakipler',style:'Teknik oyun',description:'Avantajlı oyun sonlarını dikkatle dönüştürmeye çalışır.',skill:11,depth:11,avatar:'♚'},
 {id:'mercan-1750',name:'Mercan',rating:1750,group:'Özel rakipler',style:'Merkez baskısı',description:'Merkez piyonları ve aktif hafif taşlarla alan kazanır.',skill:12,depth:11,avatar:'♞'},
 {id:'doruk-1850',name:'Doruk',rating:1850,group:'Özel rakipler',style:'Hesapçı',description:'Zorlayıcı hamleleri ve somut varyantları önceler.',skill:13,depth:12,avatar:'♜'},
 {id:'sarp-1950',name:'Sarp',rating:1950,group:'Özel rakipler',style:'Saldırı',description:'Şah güvenliğini ve saldırı fırsatlarını birlikte değerlendirir.',skill:14,depth:12,avatar:'♛'},
 {id:'lalin-2050',name:'Lalin',rating:2050,group:'Özel rakipler',style:'Çok yönlü',description:'Açılış, oyun ortası ve oyun sonunda dengeli kararlar arar.',skill:15,depth:12,avatar:'♕'},
 {id:'barlas-2150',name:'Barlas',rating:2150,group:'Özel rakipler',style:'Savunma uzmanı',description:'Tehditleri önceden karşılamaya ve zayıflıkları azaltmaya çalışır.',skill:16,depth:13,avatar:'♖'},
 {id:'yaman-2250',name:'Yaman',rating:2250,group:'Özel rakipler',style:'Dinamik',description:'Taş aktivitesi ve inisiyatif karşılığında yapısal risk alabilir.',skill:17,depth:13,avatar:'♘'},
 {id:'alara-2350',name:'Alara',rating:2350,group:'Özel rakipler',style:'Hassas hesap',description:'Taktik ve konumsal değerlendirmeyi birlikte kullanır.',skill:18,depth:13,avatar:'♗'},
 {id:'evren-2450',name:'Evren',rating:2450,group:'Özel rakipler',style:'Oyun sonu',description:'Sadeleştirme ve şah aktivitesini önemser.',skill:18,depth:14,avatar:'♔'},
 {id:'barin-2550',name:'Barın',rating:2550,group:'Özel rakipler',style:'Baskı kuran',description:'Uzun süreli baskı ve taşların uyumuyla rakibi zorlar.',skill:19,depth:14,avatar:'♜'},
 {id:'leyla-2650',name:'Leyla',rating:2650,group:'Özel rakipler',style:'Keskin varyantlar',description:'Karmaşık pozisyonlarda hesaplama gücünü kullanır.',skill:19,depth:14,avatar:'♛'},
 {id:'kaanx-2750',name:'Kaan X',rating:2750,group:'Özel rakipler',style:'Üst seviye denge',description:'Hata payını azaltan güçlü ve dengeli bir rakip.',skill:20,depth:15,avatar:'♚'},
 {id:'orionx-2850',name:'Orion X',rating:2850,group:'Özel rakipler',style:'Derin analiz',description:'Daha uzun hesaplama süresiyle güçlü devam yolları arar.',skill:20,depth:15,avatar:'✦'},
 {id:'vega-2950',name:'Vega',rating:2950,group:'Özel rakipler',style:'Maksimum güç',description:'Bu katalogdaki en yüksek motor ayarlarından birini kullanır.',skill:20,depth:16,avatar:'♞'},
 {id:'nova-x-3000',name:'Nova X',rating:3000,group:'Özel rakipler',style:'Hassas taktik',description:'Zorlayıcı konumlarda güçlü motor hesaplaması sunar.',skill:20,depth:16,avatar:'✦'},
 {id:'zenit-3100',name:'Zenit',rating:3100,group:'Özel rakipler',style:'Elit rakip',description:'Yüksek zorlukta, ciddi antrenman için tasarlanmış profil.',skill:20,depth:16,avatar:'♛'},
 {id:'zirve-3200',name:'Zirve',rating:3200,group:'Özel rakipler',style:'En yüksek ayar',description:'Stockfish Lite için mevcut en yüksek profil ayarlarını kullanır.',skill:20,depth:16,avatar:'♚'}
];
const ALL_BOTS=[...BOT_PROFILES,...EXTRA_BOTS];
const COACH_PROFILES:BotProfile[]=[
 {id:'coach-ada',name:'Ada · Temel Eğitmen',rating:900,group:'Veyra Coaches',style:'Adım adım öğretim',description:'Temel planları, taş güvenliğini ve basit taktikleri sakin bir tempoda çalıştırır.',skill:5,depth:9,avatar:'♙'},
 {id:'coach-kaan',name:'Kaan · Strateji Eğitmeni',rating:1500,group:'Veyra Coaches',style:'Konumsal rehberlik',description:'Merkez, gelişim, zayıf kareler ve uzun vadeli planlara odaklanır.',skill:10,depth:11,avatar:'♘'},
 {id:'coach-mira',name:'Mira · Taktik Eğitmeni',rating:2000,group:'Veyra Coaches',style:'Hesaplama ve taktik',description:'Aday hamleler, zorlayıcı devam yolları ve taktik motifleriyle çalıştırır.',skill:15,depth:13,avatar:'♕'},
 {id:'coach-orion',name:'Orion · Usta Eğitmen',rating:2400,group:'Veyra Coaches',style:'İleri seviye analiz',description:'Karmaşık pozisyonlarda savunma, hesaplama ve oyun sonu tekniğini çalıştırır.',skill:18,depth:14,avatar:'♚'}
];
const BOT_GROUPS=['Yeni başlayanlar','Kulüp oyuncuları','Usta adayları','Usta seviyesi','Özel rakipler'];
function createStockfishWorker(){return new Worker(`${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`);}
type VariantId='chess960'|'crazyhouse'|'kingofthehill'|'3check'|'atomic'|'antichess'|'horde'|'racingkings';
const VARIANT_CARDS:{id:VariantId;name:string;tag:string;description:string;icon:string}[]=[
 {id:'chess960',name:'Chess960',tag:'Rastgele başlangıç',description:'Arka sıradaki taşların dizilişi her oyunda değişir.',icon:'🎲'},
 {id:'crazyhouse',name:'Crazyhouse',tag:'Taş bırakma',description:'Aldığın taşlar renk değiştirir ve tekrar tahtaya bırakılabilir.',icon:'♜'},
 {id:'kingofthehill',name:'King of the Hill',tag:'Merkezi ele geçir',description:'Şahını dört merkez karesinden birine ulaştırarak kazan.',icon:'♔'},
 {id:'3check',name:'3-Check',tag:'Üç şah',description:'Rakip şahı üçüncü kez şah çekerek oyunu kazan.',icon:'＋'},
 {id:'atomic',name:'Atomic',tag:'Patlayan taşlar',description:'Taş alma hamleleri çevresindeki taşları da etkiler.',icon:'✹'},
 {id:'antichess',name:'Antichess',tag:'Taşlarını kaybet',description:'Taş almak zorunludur; tüm taşlarını ilk bitiren kazanır.',icon:'♟'},
 {id:'horde',name:'Horde',tag:'Piyon ordusu',description:'Bir taraf büyük bir piyon ordusuyla diğer tarafa karşı oynar.',icon:'♟'},
 {id:'racingkings',name:'Racing Kings',tag:'Yarış',description:'Şahını rakibinden önce son sıraya ulaştır.',icon:'♚'}
];

const STORAGE_KEY='checkmate-arena-saved-game-v1';
const PUZZLES=[
 {title:'Vezirle mat',theme:'Şah mat · 1 hamle',difficulty:'Başlangıç',rating:600,tags:['Mat','Vezir'],fen:'7k/8/5KQ1/8/8/8/8/8 w - - 0 1',from:'g6' as Square,to:'g7' as Square,explanation:'Veziri g7’ye getir. Beyaz şah veziri korur; siyah şahın kaçış kareleri kapanır.'},
 {title:'Son yatay',theme:'Kale matı · 1 hamle',difficulty:'Başlangıç',rating:650,tags:['Mat','Kale'],fen:'6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1',from:'e1' as Square,to:'e8' as Square,explanation:'Kaleyi e8’e çıkar. Siyah şah kendi piyonları tarafından sıkıştırılmıştır; kale sekizinci yatayda mat eder.'}
];
const OPENINGS=[
 {eco:'C50',name:'İtalyan Açılışı',moves:['e4','e5','Nf3','Nc6','Bc4'],next:['Bc5','Nf6','Be7'],idea:'Hızlı gelişim, merkez kontrolü ve f7 karesine baskı.'},
 {eco:'C60',name:'İspanyol Açılışı',moves:['e4','e5','Nf3','Nc6','Bb5'],next:['a6','Nf6','Bc5'],idea:'Atı savunma ve uzun vadeli merkez baskısı.'},
 {eco:'C45',name:'İskoç Açılışı',moves:['e4','e5','Nf3','Nc6','d4'],next:['exd4','Nxd4'],idea:'Merkezi erken açarak aktif taş oyunu.'},
 {eco:'B20',name:'Sicilya Savunması',moves:['e4','c5'],next:['Nf3','d4','Nc3'],idea:'Asimetrik merkez ve siyah için karşı oyun.'},
 {eco:'C00',name:'Fransız Savunması',moves:['e4','e6'],next:['d4','d5','Nc3'],idea:'Sağlam piyon zinciri ve merkez karşı saldırısı.'},
 {eco:'B10',name:'Caro-Kann Savunması',moves:['e4','c6'],next:['d4','d5','Nc3'],idea:'Sağlam merkez ve sağlıklı piyon yapısı.'},
 {eco:'B01',name:'İskandinav Savunması',moves:['e4','d5'],next:['exd5','Qxd5','Nc3'],idea:'Merkezi hemen sorgulayan doğrudan savunma.'},
 {eco:'B02',name:'Alekhine Savunması',moves:['e4','Nf6'],next:['e5','Nd5','d4'],idea:'Beyazı piyonlarını ilerletmeye teşvik edip hedeflemek.'},
 {eco:'B07',name:'Pirc Savunması',moves:['e4','d6'],next:['d4','Nf6','Nc3'],idea:'Esnek gelişim ve merkez üzerinde gecikmeli baskı.'},
 {eco:'A40',name:'Modern Savunma',moves:['d4','g6'],next:['c4','Bg7','Nc3'],idea:'Filin uzun çaprazdan merkez kontrolü.'},
 {eco:'D06',name:'Vezir Gambiti',moves:['d4','d5','c4'],next:['e6','Nc3','Nf6'],idea:'Merkezde alan kazanmak ve d5 piyonuna baskı.'},
 {eco:'D10',name:'Slav Savunması',moves:['d4','d5','c4','c6'],next:['Nf3','Nf6','Nc3'],idea:'d5 piyonunu sağlam biçimde desteklemek.'},
 {eco:'E60',name:'Kral Hint Savunması',moves:['d4','Nf6','c4','g6','Nc3','Bg7'],next:['e4','d6','Nf3'],idea:'Esnek gelişim ve uygun anda merkez kırışı.'},
 {eco:'E20',name:'Nimzo-Hint Savunması',moves:['d4','Nf6','c4','e6','Nc3','Bb4'],next:['e3','Nf3','O-O'],idea:'Atı sabitleyip piyon yapısını etkilemek.'},
 {eco:'A10',name:'İngiliz Açılışı',moves:['c4'],next:['Nf6','Nc3','g3'],idea:'Kanattan merkez kontrolü ve esnek taş gelişimi.'},
 {eco:'A04',name:'Réti Açılışı',moves:['Nf3','d5','c4'],next:['e6','g3','Nf6'],idea:'Merkezi uzaktan kontrol edip esnek yapı kurmak.'},
 {eco:'D00',name:'Londra Sistemi',moves:['d4','d5','Bf4'],next:['Nf6','e3','c5'],idea:'Fil gelişimini erken tamamlayıp sağlam yapı kurmak.'},
 {eco:'C30',name:'Kral Gambiti',moves:['e4','e5','f4'],next:['exf4','Nf3','g5'],idea:'Gelişim ve saldırı karşılığında piyon fedası.'}
];
export default function App(){
 const [game,setGame]=useState(()=>new Chess()),[gameVersion,setGameVersion]=useState(0),[selected,setSelected]=useState<Square|null>(null),[targets,setTargets]=useState<Square[]>([]);
 const [orientation,setOrientation]=useState<Color>(()=>loadSettings().defaultColor),[history,setHistory]=useState<string[]>([]),[notice,setNotice]=useState('Bir taş seç ve hedef kareye dokun.');
 const [promotion,setPromotion]=useState<{from:Square;to:Square;color:Color}|null>(null),[lastMove,setLastMove]=useState<{from:Square;to:Square}|null>(null);
 const [premove,setPremove]=useState<{from:Square;to:Square;promotion?:string}|null>(null);
 const [timePreset,setTimePreset]=useState(()=>loadSettings().defaultClock),[clocks,setClocks]=useState<Clocks>(()=>{const minutes=presets[loadSettings().defaultClock]?.minutes??0;return {w:minutes*60000,b:minutes*60000};}),[paused,setPaused]=useState(false),[flagged,setFlagged]=useState<Color|null>(null);
 const [pgnText,setPgnText]=useState(''),[showImport,setShowImport]=useState(false),[hydrated,setHydrated]=useState(false);
 const [vsComputer,setVsComputer]=useState(false),[coachMode,setCoachMode]=useState(false),[selectedCoachId,setSelectedCoachId]=useState('coach-ada'),[coachFeedback,setCoachFeedback]=useState('Bir hamle yap; eğitmenin konum fikrini açıklasın.'),[coachSettingsOpen,setCoachSettingsOpen]=useState(false),[showCoachFeedback,setShowCoachFeedback]=useState(true),[humanColor,setHumanColor]=useState<Color>(()=>loadSettings().defaultColor),[aiDepth,setAiDepth]=useState(2),[selectedBotId,setSelectedBotId]=useState('efe-250'),[humanStyleMode,setHumanStyleMode]=useState(()=>{try{return localStorage.getItem('veyra-human-style-mode-v1')==='true';}catch{return false;}}),[activeVariant,setActiveVariant]=useState<VariantId|null>(null),[thinking,setThinking]=useState(false),[soundEnabled,setSoundEnabled]=useState(()=>loadSettings().moveSounds);
 const [boardTheme,setBoardTheme]=useState<AppSettings['boardTheme']>(()=>loadSettings().boardTheme);
 const [userSettings,setUserSettings]=useState<AppSettings>(()=>loadSettings());
 const [boardArrows,setBoardArrows]=useState<Array<{from:Square;to:Square}>>([]),[assistedGame,setAssistedGame]=useState(false);
 const gameStartFenRef=useRef(new Chess().fen());
 const touchDragRef=useRef<Square|null>(null);
 const [arrowGesture,setArrowGesture]=useState<{pointerId:number;from:Square;to:Square}|null>(null);
 const [evalBarEnabled,setEvalBarEnabled]=useState(false);
 const [evalBarPaid,setEvalBarPaid]=useState(()=>{try{return localStorage.getItem('veyra-eval-bar-paid-v1')==='true';}catch{return false;}});
 const evalAnalyzedFenRef=useRef('');
 const [activePage,setActivePage]=useState<AppPage>(()=>getPageFromLocation());
 const [pendingAnalysisBotFen,setPendingAnalysisBotFen]=useState<string|null>(null);
 const navigateToPage=(page:AppPage)=>{if(page!=='online'&&page!=='accounts'&&localStorage.getItem('veyra-lichess-live-game-id')){window.alert('Lichess maçın devam ediyor. Fair Play için maç bitmeden Veyra analiz ve yardım ekranlarına geçiş kapalı. Önce Lichess maçını tamamla veya terk et.');if(window.location.hash!=='#/online')window.history.pushState({page:'online'},'','#/online');setActivePage('online');return;}if(page!=='play')setActiveVariant(null);if(window.location.hash!==`#/${page}`)window.history.pushState({page},'',`#/${page}`);setActivePage(page);window.scrollTo({top:0,left:0,behavior:'auto'});};
 const navigateToQuickMatch=()=>{window.history.pushState({page:'online',quick:true},'','#/online?quick=1');setActivePage('online');window.scrollTo({top:0,left:0,behavior:'auto'});};
 useEffect(()=>{
  if(activePage!=='play'||!pendingAnalysisBotFen)return;
  try{
   const position=new Chess(pendingAnalysisBotFen),side=position.turn(),minutes=presets[timePreset]?.minutes??0;position.setHeader('SetUp','1');position.setHeader('FEN',pendingAnalysisBotFen);gameStartFenRef.current=pendingAnalysisBotFen;
   cancelAnalysisWorkers();stopLiveFeedback();setGame(position);setHistory([]);setVsComputer(true);setCoachMode(false);setHumanColor(side);setOrientation(side);setActiveVariant(null);setSelected(null);setTargets([]);setLastMove(null);setPromotion(null);setPremove(null);setThinking(false);setPaused(false);setFlagged(null);setReviewPly(null);setReviewMoves([]);setReviewBaseFen('');setReviewReport(null);setAnalysis(null);setAnalyzing(false);setLiveFeedback(null);setBoardArrows([]);setClocks({w:minutes*60000,b:minutes*60000});setNotice('Analiz konumu bot maçına aktarıldı. '+(side==='w'?'Beyaz':'Siyah')+' olarak sen başlıyorsun.');setPendingAnalysisBotFen(null);
  }catch(error){setNotice('Analiz konumu bot maçına aktarılamadı: '+String(error));setPendingAnalysisBotFen(null);}
 },[activePage,pendingAnalysisBotFen,timePreset]);
 const [hinting,setHinting]=useState(false),[hintSquares,setHintSquares]=useState<Square[]>([]);
 const [analysis,setAnalysis]=useState<{engine:'stockfish';depth:number;nodes:number;score:number;mate?:number;candidates:{from:Square;to:Square;promotion?:string;san:string;score:number;pv:string[]}[]} | null>(null),[analyzing,setAnalyzing]=useState(false);
  type LiveFeedbackState={status:'waiting'|'analyzing'|'ready'|'provisional'|'error';san:string;bestSan:string;label:string;summary:string;lossCp:number|null;depth:number;from?:Square;to?:Square;};
  const [liveFeedbackEnabled,setLiveFeedbackEnabled]=useState(()=>{try{return localStorage.getItem('veyra-live-move-feedback-v1')!=='false';}catch{return true;}});
  const [liveFeedback,setLiveFeedback]=useState<LiveFeedbackState|null>(null);
  const liveFeedbackWorkerRef=useRef<Worker|null>(null),liveFeedbackTimeoutRef=useRef<number|null>(null),liveFeedbackStartTimerRef=useRef<number|null>(null);
  const pendingLiveFeedbackRef=useRef<{beforeFen:string;afterFen:string;mover:Color;san:string;playedUci:string}|null>(null);
  useEffect(()=>{if(vsComputer&&liveFeedbackEnabled){setLiveFeedbackEnabled(false);try{localStorage.setItem('veyra-live-move-feedback-v1','false');}catch{}stopLiveFeedback();pendingLiveFeedbackRef.current=null;setLiveFeedback(null);}},[vsComputer,liveFeedbackEnabled]);
 const [reviewReport,setReviewReport]=useState<{entries:{ply:number;san:string;color:Color;bestSan:string;loss:number;evalWhite:number;accuracy:number;label:string;phase:'Açılış'|'Oyun ortası'|'Oyun sonu'}[];nodes:number}|null>(null),[reviewProgress,setReviewProgress]=useState(0),[reviewRunning,setReviewRunning]=useState(false);
 const [reviewBaseFen,setReviewBaseFen]=useState(''),[reviewMoves,setReviewMoves]=useState<Array<{from:Square;to:Square;promotion?:string}>>([]),[reviewPly,setReviewPly]=useState<number|null>(null);
 const [puzzleMode,setPuzzleMode]=useState(false),[puzzleIndex,setPuzzleIndex]=useState(0),[puzzleSolved,setPuzzleSolved]=useState(false);
 const [archive,setArchive]=useState<Array<{id:number;pgn:string;result:string;date:string;moves:number;outcome?:'win'|'loss'|'draw';mode?:'computer'|'local'|'external';color?:Color;flagged?:Color;botId?:string;assisted?:boolean;provider?:'lichess'|'chesscom';externalKey?:string;rivalLeague?:boolean;opponent?:string;timeControl?:string;opening?:string}>>(()=>{try{return readArchive(window.localStorage,'checkmate-arena-archive-v1');}catch{return [];}});
 const [archiveStorageMode,setArchiveStorageMode]=useState<'loading'|'indexedDB'|'localStorage'>('loading');
 const [reviewInitialPgn,setReviewInitialPgn]=useState('');
 const clearReviewInitialPgn=useCallback(()=>setReviewInitialPgn(''),[]);
 const archiveRepositoryRef=useRef<ReturnType<typeof createArchiveRepository>|null>(null);
 if(!archiveRepositoryRef.current)archiveRepositoryRef.current=createArchiveRepository({indexedDBFactory:typeof window!=='undefined'?window.indexedDB:undefined,storage:typeof window!=='undefined'?window.localStorage:undefined,key:'checkmate-arena-archive-v1'});
 useEffect(()=>{let active=true;const repository=archiveRepositoryRef.current;if(!repository)return;void repository.load().then(({entries,mode})=>{if(!active)return;setArchive(current=>dedupeArchiveEntries([...current,...entries]).sort((a,b)=>b.id-a.id).slice(0,5000));setArchiveStorageMode(mode);}).catch(()=>{if(active)setArchiveStorageMode('localStorage');});return()=>{active=false;};},[]);

 const [rivalLeagueMatch,setRivalLeagueMatch]=useState(false);
 const [crownsSpent,setCrownsSpent]=useState(()=>{try{return Math.max(0,Number(window.localStorage.getItem('veyra-crowns-spent-v1'))||0);}catch{return 0;}});
 const crownsSpentRef=useRef(crownsSpent);

 function importExternalGames(games:Array<{id:string;pgn:string;result:string;date:string;provider:'lichess'|'chesscom';outcome?:'win'|'loss'|'draw';userColor?:'w'|'b'}>){
  const known=new Set(archive.filter(item=>item.externalKey&&item.provider).map(item=>item.provider+':'+item.externalKey));
  const fresh=games.filter(item=>item.pgn.trim()&&!known.has(item.provider+':'+item.id)).map((item,index)=>{
   const parsed=new Chess();try{parsed.loadPgn(item.pgn);}catch{/* Keep the external PGN; archive review can report malformed data. */}
   return {id:Date.now()+index,pgn:item.pgn,result:item.result,date:item.date,moves:parsed.history().length,outcome:item.outcome,mode:'external' as const,provider:item.provider,externalKey:item.id,color:item.userColor};
  });
  const currentKeys=new Set(archive.filter(item=>item.externalKey&&item.provider).map(item=>item.provider+':'+item.externalKey));
  const uniqueFresh=fresh.filter(item=>!currentKeys.has(item.provider+':'+item.externalKey));
  const merged=dedupeArchiveEntries([...uniqueFresh,...archive]).sort((a,b)=>b.id-a.id).slice(0,5000);
  const added=Math.max(0,merged.length-archive.length);
  if(added)setArchive(persistArchiveEntries(merged));
  return {added,duplicates:games.length-added};
 }

 function persistArchiveEntries(entries:typeof archive){
  const safe=dedupeArchiveEntries(entries).sort((a,b)=>b.id-a.id).slice(0,5000);
  try{
   const repository=archiveRepositoryRef.current;
   if(repository)void repository.save(safe).then(saved=>{
    setArchiveStorageMode(saved.mode);
    if(!saved.persisted)setNotice('Tarayıcı arşivi kaydedemedi. PGN dışa aktarımını kullan.');
    else if(saved.truncated)setNotice('Arşiv sınırına ulaşıldı; en eski bazı kayıtlar çıkarıldı. Önemli oyunlarını PGN olarak dışa aktar.');
    else if(saved.mode==='localStorage'&&safe.length>1000)setNotice('IndexedDB kullanılamıyor; yerel yedek 1.000 oyunla sınırlı.');
   }).catch(()=>setNotice('Arşiv depolaması başarısız. Oyunlarını PGN olarak dışa aktar.'));
   return safe;
  }catch{
   setNotice('Tarayıcı depolamasına erişilemiyor. Bu oturumdaki maçlar sayfayı kapatınca kaybolabilir.');
   return safe.slice(0,1000);
  }
 }
   const selectedBot=ALL_BOTS.find(bot=>bot.id===selectedBotId)??BOT_PROFILES[0];
 const selectedCoach=COACH_PROFILES.find(coach=>coach.id===selectedCoachId)??COACH_PROFILES[0];
 const activeOpponent=coachMode?selectedCoach:selectedBot;
 const selectedBotWins=archive.filter(item=>item.botId===selectedBotId&&item.outcome==='win').length;
 const totalBotWins=archive.filter(item=>item.mode==='computer'&&!!item.botId&&item.outcome==='win'&&!item.assisted).length;
 const crownBalance=Math.max(0,3+totalBotWins-crownsSpent);
 const selectedBotCrowns=assistedGame||userSettings.showEngineArrows||userSettings.showThreatArrows?0:Math.min(3,crownBalance);
 const lastTick=useRef(Date.now()),preset=presets[timePreset];
 const autoReviewPgnRef=useRef('');
 const gameLayoutRef=useRef<HTMLElement|null>(null);
 const hintWorkerRef=useRef<Worker|null>(null);
 const analysisWorkerRef=useRef<Worker|null>(null);
 const reviewWorkerRef=useRef<Worker|null>(null);
 const hintTimeoutRef=useRef<number|null>(null);
 const analysisTimeoutRef=useRef<number|null>(null);
 const reviewTimeoutRef=useRef<number|null>(null);
 const [fullscreen,setFullscreen]=useState(false);
 const [resultDismissed,setResultDismissed]=useState(false);
 const board=useMemo(()=>{const ranks=orientation==='w'?['8','7','6','5','4','3','2','1']:['1','2','3','4','5','6','7','8'];const cols=orientation==='w'?files:[...files].reverse();return ranks.flatMap(rank=>cols.map(file=>(file+rank) as Square));},[orientation]);
 const displayGame=useMemo(()=>{if(reviewPly===null)return game;const preview=new Chess(reviewBaseFen||undefined);for(const move of reviewMoves.slice(0,reviewPly)){try{preview.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})});}catch{break;}}return preview;},[game,gameVersion,reviewPly,reviewBaseFen,reviewMoves]);
 const threatArrows=useMemo(()=>vsComputer&&userSettings.showThreatArrows&&game.turn()===humanColor&&reviewPly===null?collectThreatArrows(displayGame,humanColor):[],[vsComputer,userSettings.showThreatArrows,game,displayGame,humanColor,reviewPly]);
 const engineSuggestionArrow=vsComputer&&userSettings.showEngineArrows&&analysis?.candidates[0]?{from:analysis.candidates[0].from,to:analysis.candidates[0].to}:null;
 const turnName=displayGame.turn()==='w'?'Beyaz':'Siyah',finished=game.isGameOver()||!!flagged;
 const premoveInput=userSettings.premoves&&vsComputer&&thinking&&game.turn()!==humanColor&&!paused&&!finished&&reviewPly===null&&!puzzleMode;
 const status=thinking?'BİLGİSAYAR DÜŞÜNÜYOR…':reviewPly!==null?'OYUN İNCELEMESİ · '+(reviewPly===0?'Başlangıç konumu':reviewPly+'. yarım hamle'):flagged?(game.isInsufficientMaterial()?'Süre doldu · yetersiz materyal nedeniyle berabere':(flagged==='w'?'Beyaz':'Siyah')+' süresi doldu · '+(flagged==='w'?'Siyah':'Beyaz')+' kazandı'):displayGame.isCheckmate()?'ŞAH MAT · '+(displayGame.turn()==='w'?'Siyah':'Beyaz')+' kazandı':displayGame.isStalemate()?'PAT · Berabere':displayGame.isDraw()?'BERABERE':displayGame.isCheck()?turnName+' şah altında':turnName+' oynuyor';
  const terminalReason=game.isCheckmate()?'checkmate':game.isStalemate()?'stalemate':flagged?'timeout':game.isDraw()?'draw':null;
  const timedOutDraw=Boolean(flagged&&game.isInsufficientMaterial());
  const resultWinner:Color|null=game.isCheckmate()?(game.turn()==='w'?'b':'w') as Color:flagged&&!timedOutDraw?(flagged==='w'?'b':'w') as Color:null;
  const gameResultKind:'win'|'loss'|'draw'=resultWinner===null?'draw':vsComputer?(resultWinner===humanColor?'win':'loss'):'win';
  const winningSide=resultWinner==='w'?'Beyaz':'Siyah';
  const gameResultTitle=terminalReason==='checkmate'?(vsComputer?(gameResultKind==='win'?'ŞAH MAT · KAZANDIN':'ŞAH MAT · RAKİBİN KAZANDI'):'ŞAH MAT!'):terminalReason==='stalemate'?'PAT · BERABERE':terminalReason==='timeout'?(timedOutDraw?'SÜRE DOLDU · BERABERE':gameResultKind==='win'&&vsComputer?'SÜREDE KAZANDIN':'SÜRE DOLDU'):terminalReason==='draw'?'BERABERE':'';
  const gameResultDescription=terminalReason==='checkmate'?'Şah mat. '+winningSide+' kazandı.':terminalReason==='stalemate'?'Pat: sırası gelen oyuncunun yasal hamlesi yok ve şahı tehdit altında değil.':terminalReason==='timeout'?(timedOutDraw?'Süre doldu ancak rakip tek başına mat edebilecek materyale sahip olmadığı için maç berabere bitti.':(flagged==='w'?'Beyaz':'Siyah')+' süresini doldurdu. '+winningSide+' kazandı.'):game.isInsufficientMaterial()?'Yetersiz materyal nedeniyle beraberlik.':'Satranç kurallarına göre beraberlik.';
  const showGameResult=Boolean(terminalReason&&history.length&&!puzzleMode&&reviewPly===null&&!resultDismissed);
 useEffect(()=>{const target=gameLayoutRef.current;const syncFullscreen=()=>{const fallback=!!target?.classList.contains('is-fullscreen');setFullscreen(document.fullscreenElement===target||fallback);document.body.classList.toggle('game-fallback-fullscreen',fallback);};const escapeFallback=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.fullscreenElement&&target?.classList.contains('is-fullscreen')){target.classList.remove('is-fullscreen');document.body.classList.remove('game-fallback-fullscreen');setFullscreen(false);}};document.addEventListener('fullscreenchange',syncFullscreen);window.addEventListener('keydown',escapeFallback);return()=>{document.removeEventListener('fullscreenchange',syncFullscreen);window.removeEventListener('keydown',escapeFallback);document.body.classList.remove('game-fallback-fullscreen');};},[]);
 useEffect(()=>{const syncPage=()=>{const page=getPageFromLocation();if(page!=='play')setActiveVariant(null);setActivePage(page);};window.addEventListener('popstate',syncPage);window.addEventListener('hashchange',syncPage);return()=>{window.removeEventListener('popstate',syncPage);window.removeEventListener('hashchange',syncPage);};},[]);
 useEffect(()=>{applySettings(userSettings);setSoundEnabled(userSettings.moveSounds);setBoardTheme(userSettings.boardTheme);},[userSettings]);
 useEffect(()=>{if(vsComputer&&(userSettings.showEngineArrows||userSettings.showThreatArrows))setAssistedGame(true);},[vsComputer,userSettings.showEngineArrows,userSettings.showThreatArrows]);
 useEffect(()=>{const refreshSettings=()=>setUserSettings(loadSettings());window.addEventListener('checkmate-settings-change',refreshSettings);return()=>window.removeEventListener('checkmate-settings-change',refreshSettings);},[]);
 useEffect(()=>()=>{hintWorkerRef.current?.terminate();hintWorkerRef.current=null;analysisWorkerRef.current?.terminate();analysisWorkerRef.current=null;reviewWorkerRef.current?.terminate();reviewWorkerRef.current=null;if(hintTimeoutRef.current!==null)window.clearTimeout(hintTimeoutRef.current);if(analysisTimeoutRef.current!==null)window.clearTimeout(analysisTimeoutRef.current);if(reviewTimeoutRef.current!==null)window.clearTimeout(reviewTimeoutRef.current);},[game]);
 useEffect(()=>{try{const raw=localStorage.getItem(STORAGE_KEY);if(raw){const data=JSON.parse(raw),restored=new Chess();if(data.pgn)restored.loadPgn(data.pgn);gameStartFenRef.current=restored.getHeaders().FEN||new Chess().fen();setGame(restored);setHistory(restored.history());const restoredPreset=Number.isInteger(data.timePreset)&&data.timePreset>=0&&data.timePreset<presets.length?data.timePreset:0;setTimePreset(restoredPreset);setClocks(data.clocks&&typeof data.clocks.w==='number'&&typeof data.clocks.b==='number'?data.clocks:{w:presets[restoredPreset].minutes*60000,b:presets[restoredPreset].minutes*60000});setOrientation(data.orientation==='b'?'b':'w');setFlagged(data.flagged==='w'||data.flagged==='b'?data.flagged:null);setPaused(Boolean(data.paused)||presets[restoredPreset].minutes>0);setVsComputer(Boolean(data.vsComputer));setCoachMode(Boolean(data.coachMode));setSelectedCoachId(COACH_PROFILES.some(coach=>coach.id===data.selectedCoachId)?data.selectedCoachId:'coach-ada');setHumanColor(data.humanColor==='b'?'b':'w');setAiDepth([1,2,3].includes(data.aiDepth)?data.aiDepth:2);setSelectedBotId(ALL_BOTS.some(bot=>bot.id===data.selectedBotId)?data.selectedBotId:'efe-250');setRivalLeagueMatch(Boolean(data.rivalLeagueMatch));const preferences=loadSettings();setSoundEnabled(preferences.moveSounds);setBoardTheme(preferences.boardTheme);}}catch{/* ignore an invalid local save */}finally{setHydrated(true);}},[]);
 useEffect(()=>{if(!history.length||paused||finished||preset.minutes===0){lastTick.current=Date.now();return;}const timer=window.setInterval(()=>{const now=Date.now(),elapsed=Math.max(0,now-lastTick.current);lastTick.current=now;setClocks(c=>({...c,[game.turn()]:Math.max(0,c[game.turn()]-elapsed)}));},1000);return()=>window.clearInterval(timer);},[game,history.length,paused,finished,preset.minutes]);
 useEffect(()=>{if(history.length&&preset.minutes>0&&!paused&&!finished&&clocks[game.turn()]<=0)setFlagged(game.turn());},[clocks,game,history.length,paused,finished,preset.minutes]);
 useEffect(()=>{if(!hydrated)return;try{localStorage.setItem(STORAGE_KEY,JSON.stringify({pgn:game.pgn(),timePreset,clocks,orientation,vsComputer,coachMode,selectedCoachId,humanColor,aiDepth,selectedBotId,rivalLeagueMatch,soundEnabled,boardTheme,flagged,paused}));}catch{/* storage unavailable */}},[hydrated,game,gameVersion,timePreset,clocks,orientation,vsComputer,humanColor,aiDepth,rivalLeagueMatch,soundEnabled,boardTheme,flagged,paused]);
 useEffect(()=>{if((!game.isGameOver()&&!flagged)||!history.length||puzzleMode)return;const pgn=game.pgn();const timedOut=!!flagged;const drawnOnFlag=timedOut&&game.isInsufficientMaterial();const winner:Color|null=game.isCheckmate()?(game.turn()==='w'?'b':'w') as Color:timedOut&&!drawnOnFlag?(flagged==='w'?'b':'w') as Color:null;const result=game.isCheckmate()?(winner==='w'?'Beyaz kazandı':'Siyah kazandı'):timedOut?(drawnOnFlag?'Berabere · yetersiz materyal':winner==='w'?'Beyaz süreyle kazandı':'Siyah süreyle kazandı'):'Berabere';const outcome:'win'|'loss'|'draw'|undefined=!winner?'draw':vsComputer?(winner===humanColor?'win':'loss'):undefined;setArchive(current=>{if(current[0]?.pgn===pgn&&current[0]?.result===result)return current;const entry={id:Date.now(),pgn,result,date:new Date().toLocaleDateString('tr-TR'),moves:history.length,outcome,mode:vsComputer?'computer':'local' as 'computer'|'local',color:vsComputer?humanColor:undefined,flagged:timedOut?flagged:undefined,botId:vsComputer?(coachMode?selectedCoachId:selectedBotId):undefined,opponent:vsComputer?activeOpponent.name:'Yerel rakip',timeControl:preset.minutes+'+'+preset.increment,rivalLeague:rivalLeagueMatch,assisted:vsComputer&&(assistedGame||userSettings.showEngineArrows||userSettings.showThreatArrows)};return persistArchiveEntries([entry,...current]);});},[game,history.length,puzzleMode,flagged,vsComputer,coachMode,humanColor,selectedBotId,selectedCoachId,rivalLeagueMatch,assistedGame,userSettings.showEngineArrows,userSettings.showThreatArrows]);
 useEffect(()=>{
  if(!vsComputer||game.turn()===humanColor||paused||finished||promotion){setThinking(false);return;}
  setThinking(true);setNotice(activeOpponent.name+' düşünüyor · Stockfish 19 Lite…');
  const fen=game.fen();
  let worker:Worker;
  try{worker=createStockfishWorker();}
  catch(error){setThinking(false);setNotice('Bot başlatılamadı: '+String(error));return;}
  const skillLevel=Math.max(0,Math.min(20,activeOpponent.skill));
  const deviceMemory=(navigator as Navigator & {deviceMemory?:number}).deviceMemory;
  const botBudget=getBotEngineBudget(activeOpponent,{hardwareConcurrency:navigator.hardwareConcurrency,deviceMemory});
  let finishedSearch=false,startedSearch=false,candidateDepth=0;
  const styleCandidates=new Map<number,{uci:string;scoreCp:number}>();
  const timeout=window.setTimeout(()=>{
   if(finishedSearch)return;
   finishedSearch=true;worker.terminate();setThinking(false);
   setNotice('Bot motoru zaman aşımına uğradı. Motor dosyaları yüklenememiş olabilir; oyunu yeniden başlatıp tekrar dene.');
  },botBudget.timeoutMs);
  const finish=()=>{window.clearTimeout(timeout);worker.terminate();setThinking(false);};
  worker.onmessage=(event:MessageEvent<string>)=>{
   const messages=String(event.data??'').split(/\r?\n/).map(value=>value.trim()).filter(Boolean);
   for(const line of messages){
    if(line==='uciok'){
     worker.postMessage('setoption name Skill Level value '+skillLevel);
     worker.postMessage('setoption name MultiPV value 3');
     worker.postMessage('setoption name Move Overhead value 80');
     worker.postMessage('isready');continue;
    }
    if(line==='readyok'&&!startedSearch){
     startedSearch=true;worker.postMessage('ucinewgame');
     worker.postMessage('position fen '+fen);
     worker.postMessage('go depth '+botBudget.depth+' movetime '+botBudget.moveTimeMs);
     continue;
    }
    if(line.startsWith('info ')){
     const parsed=line.match(/\bdepth (\d+).*?\bmultipv (\d+).*?\bscore (cp|mate) (-?\d+).*?\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);
     if(parsed){const depthValue=Number(parsed[1]),rank=Number(parsed[2]),raw=Number(parsed[4]);if(depthValue>candidateDepth){candidateDepth=depthValue;styleCandidates.clear();}if(depthValue===candidateDepth&&rank<=3)styleCandidates.set(rank,{uci:parsed[5],scoreCp:parsed[3]==='mate'?(raw>0?100000-Math.abs(raw)*100:-100000+Math.abs(raw)*100):raw});}
     continue;
    }
    if(line.startsWith('bestmove ')){
     if(finishedSearch)return;
     finishedSearch=true;const engineToken=parseUciBestMove(line);
     const styleLossWindow=skillLevel<4?35:skillLevel<8?45:55;
     const styledToken=chooseBotStyleMove(fen,activeOpponent.style,[...styleCandidates.values()],styleLossWindow);
     const humanStyleToken=!coachMode&&humanStyleMode?chooseHumanLikeMove(fen,[...styleCandidates.values()],skillLevel,Math.random,styledToken):null;
     const token=humanStyleToken??styledToken??engineToken;
     if(token&&token!=='(none)'&&token!=='0000'&&game.fen()===fen){
      const move={from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4]}:{})};
      const next=cloneCurrentGame();
      try{const played=next.move(move);refresh(next,{from:played.from as Square,to:played.to as Square},played.color);}
      catch{setNotice('Botun hamlesi yasal hamle kontrolünden geçemedi.');}
     }else if(token==='(none)'||token==='0000')setNotice('Bu konumda botun oynayabileceği yasal hamle kalmadı.');
     else if(!token)setNotice('Bot motoru geçerli bir bestmove yanıtı vermedi.');
     finish();return;
    }
   }
  };
  worker.onerror=(event:ErrorEvent)=>{
   if(!finishedSearch){finishedSearch=true;setNotice('Stockfish yüklenemedi: '+(event.message||'Worker veya WASM dosyası açılamadı.'));finish();}
  };
  worker.onmessageerror=()=>{if(!finishedSearch){finishedSearch=true;setNotice('Bot motorundan okunamayan bir mesaj geldi.');finish();}};
  try{worker.postMessage('uci');}
  catch(error){finishedSearch=true;setNotice('Bot başlatılamadı: '+String(error));finish();}
  return()=>{window.clearTimeout(timeout);worker.terminate();};
 },[game,gameVersion,vsComputer,coachMode,selectedCoachId,humanColor,aiDepth,selectedBotId,humanStyleMode,paused,finished,promotion]);
 function playMoveSound(capture=false){if(capture?!userSettings.captureSounds:!userSettings.moveSounds)return;playChessSound(capture,userSettings.soundTheme,userSettings.soundVolume);}
 useEffect(()=>{const onKey=(event:KeyboardEvent)=>{const target=event.target as HTMLElement|null;if(target&&(['INPUT','TEXTAREA','SELECT'].includes(target.tagName)||target.isContentEditable))return;if(event.altKey||event.ctrlKey||event.metaKey)return;const key=event.key.toLowerCase();if(key==='n'){event.preventDefault();newGame();}else if(key==='u'){event.preventDefault();undo();}else if(key==='f'){event.preventDefault();setOrientation(o=>o==='w'?'b':'w');setSelected(null);setTargets([]);}else if(key==='h'){event.preventDefault();requestHint();}else if(key===' '&&preset.minutes>0&&history.length&&!finished){event.preventDefault();setPaused(p=>!p);}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[preset.minutes,history.length,finished,vsComputer,humanColor,game,paused,thinking,hinting,puzzleMode]);
 function cancelAnalysisWorkers(){
  hintWorkerRef.current?.terminate();hintWorkerRef.current=null;
  analysisWorkerRef.current?.terminate();analysisWorkerRef.current=null;
  reviewWorkerRef.current?.terminate();reviewWorkerRef.current=null;
  if(hintTimeoutRef.current!==null){window.clearTimeout(hintTimeoutRef.current);hintTimeoutRef.current=null;}
  if(analysisTimeoutRef.current!==null){window.clearTimeout(analysisTimeoutRef.current);analysisTimeoutRef.current=null;}
  if(reviewTimeoutRef.current!==null){window.clearTimeout(reviewTimeoutRef.current);reviewTimeoutRef.current=null;}
  setHinting(false);setAnalyzing(false);setReviewRunning(false);
 }
 function requestHint(){
  if(finished||paused||thinking||hinting||analyzing||reviewRunning||puzzleMode||(vsComputer&&game.turn()!==humanColor))return;
  if(crownBalance<=0){setNotice('Taç bakiyen kalmadı. Bir bot galibiyeti kazanarak 1 taç elde edebilirsin.');return;}
  cancelAnalysisWorkers();
  setHinting(true);setHintSquares([]);const requestedFen=game.fen();
  let worker:Worker;
  try{worker=createStockfishWorker();}catch(error){setHinting(false);setNotice('Stockfish ipucu motoru açılamadı: '+String(error));return;}
  hintWorkerRef.current=worker;
  let done=false;
  const finish=()=>{if(hintTimeoutRef.current!==null){window.clearTimeout(hintTimeoutRef.current);hintTimeoutRef.current=null;}if(hintWorkerRef.current===worker)hintWorkerRef.current=null;worker.terminate();setHinting(false);};
  const fail=(message:string)=>{if(done)return;done=true;finish();setNotice(message);};
  hintTimeoutRef.current=window.setTimeout(()=>fail('Stockfish ipucu zaman aşımına uğradı. Daha kısa bir analiz deneyebilirsin.'),9000);
  worker.onmessage=(event:MessageEvent<string>)=>{
   if(hintWorkerRef.current!==worker||done)return;
   const line=String(event.data??'').trim();
   if(line==='uciok'){worker.postMessage('setoption name Skill Level value 12');worker.postMessage('isready');return;}
   if(line==='readyok'){worker.postMessage('position fen '+requestedFen);worker.postMessage('go depth 12 movetime 5000');return;}
   if(line.startsWith('bestmove ')){
    done=true;const token=line.split(/\s+/)[1];
    if(token&&token!=='(none)'&&token!=='0000'&&game.fen()===requestedFen){
     const from=token.slice(0,2) as Square,to=token.slice(2,4) as Square;
     const nextSpent=crownsSpentRef.current+1;crownsSpentRef.current=nextSpent;setCrownsSpent(nextSpent);try{window.localStorage.setItem('veyra-crowns-spent-v1',String(nextSpent));}catch{setNotice('Taç harcaması bu oturumda uygulandı ancak tarayıcıya kaydedilemedi.');}
     setHintSquares([from,to]);if(vsComputer)setAssistedGame(true);setNotice('Stockfish önerisi: '+from.toUpperCase()+' → '+to.toUpperCase()+'. · 1 taç harcandı.');
    }else if(!token||token==='(none)'||token==='0000')setNotice('Bu konumda yasal hamle bulunamadı.');
    finish();
   }
  };
  worker.onerror=()=>fail('Stockfish ipucu motoru başlatılamadı. Worker veya WASM dosyasını kontrol et.');
  worker.onmessageerror=()=>fail('Stockfish ipucu motorundan okunamayan bir mesaj geldi.');
  try{worker.postMessage('uci');}catch(error){fail('Stockfish başlatılamadı: '+String(error));}
 } 
 function analyzePosition(){
  if(analyzing||hinting||reviewRunning||thinking||promotion||puzzleMode)return;
  cancelAnalysisWorkers();
  const requestedFen=displayGame.fen(),side=displayGame.turn(),requestedPly=reviewPly;
  setAnalyzing(true);setAnalysis(null);setHintSquares([]);setNotice('Stockfish 19 Lite WASM hazırlanıyor…');
  let worker:Worker;
  try{worker=createStockfishWorker();}catch(error){setAnalyzing(false);setNotice('Stockfish analiz motoru açılamadı: '+String(error));return;}
  analysisWorkerRef.current=worker;
  let completed=false,lastPublishedDepth=0;
  const analysisCandidates=new Map<number,{candidate:{from:Square;to:Square;promotion?:string;san:string;score:number;pv:string[]};depth:number;mate?:number}>();
  const finish=()=>{if(analysisTimeoutRef.current!==null){window.clearTimeout(analysisTimeoutRef.current);analysisTimeoutRef.current=null;}if(analysisWorkerRef.current===worker)analysisWorkerRef.current=null;worker.terminate();setAnalyzing(false);};
  const fail=(message:string)=>{if(completed)return;completed=true;finish();setNotice(message);};
  analysisTimeoutRef.current=window.setTimeout(()=>fail('Stockfish analizi zaman sınırına ulaştı. Daha düşük derinlikli analiz sonraki sürümde seçilebilir olacak.'),15000);
  worker.onmessage=(event:MessageEvent<string>)=>{
   if(analysisWorkerRef.current!==worker||completed)return;
   const line=String(event.data??'').trim();
   if(line==='uciok'){worker.postMessage('setoption name MultiPV value 3');worker.postMessage('isready');return;}
   if(line==='readyok'){worker.postMessage('position fen '+requestedFen);worker.postMessage('go depth 14 movetime 8000');setNotice('Stockfish 19 Lite konumu analiz ediyor…');return;}
   if(line.startsWith('info ')){
    const depth=Number(line.match(/\bdepth (\d+)/)?.[1]??0);
    const nodes=Number(line.match(/\bnodes (\d+)/)?.[1]??0);
    const multipv=Number(line.match(/\bmultipv (\d+)/)?.[1]??1);
    const scoreMatch=line.match(/\bscore (cp|mate) (-?\d+)/);
    const pvMatch=line.match(/\bpv (.+)$/);
    if(!scoreMatch||!pvMatch||!depth)return;
    const scoreKind=scoreMatch[1],rawScore=Number(scoreMatch[2]);
    const scoreSide=scoreKind==='mate'?(Math.sign(rawScore||1)*30000):rawScore;
    const scoreWhite=side==='w'?scoreSide:-scoreSide;
    const replay=new Chess(requestedFen),pv:string[]=[];
    let first:{from:Square;to:Square;promotion?:string}|undefined;
    for(const token of pvMatch[1].split(/\s+/)){
     if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(token))break;
     const move={from:token.slice(0,2) as Square,to:token.slice(2,4) as Square,...(token[4]?{promotion:token[4]}:{})};
     try{const played=replay.move(move);if(!played)break;if(!first)first=move;pv.push(played.san);}catch{break;}
    }
    if(!first)return;
    const candidate={...first,san:pv[0],score:scoreWhite,pv};
    const current=analysisCandidates.get(multipv);
    if(!current||depth>=current.depth)analysisCandidates.set(multipv,{candidate,depth,...(scoreKind==='mate'?{mate:side==='w'?rawScore:-rawScore}:{})});
    if(depth>lastPublishedDepth||multipv===3){
     lastPublishedDepth=Math.max(lastPublishedDepth,depth);
     const candidates=[...analysisCandidates.entries()].sort((a,b)=>a[0]-b[0]).map(([,entry])=>entry.candidate);
     if(displayGame.fen()===requestedFen&&reviewPly===requestedPly){
      const best=analysisCandidates.get(1);
      setAnalysis({engine:'stockfish',depth,nodes,score:best?.candidate.score??scoreWhite,...(best?.mate!==undefined?{mate:best.mate}:{}),candidates});
      if(candidates[0])setHintSquares([candidates[0].from,candidates[0].to]);
     }
    }
    return;
   }
   if(line.startsWith('bestmove ')){
    completed=true;finish();
    setNotice(displayGame.fen()===requestedFen&&reviewPly===requestedPly?'Stockfish analizi tamamlandı. Sonuçlar cihazında, yerel WASM motoruyla üretildi.':'Analiz sırasında konum değişti; eski sonuç gösterilmedi.');
   }
  };
  worker.onerror=()=>fail('Stockfish yüklenemedi. Bağımlılıkların kurulu olduğundan emin ol ve yeniden dene.');
  worker.onmessageerror=()=>fail('Stockfish analiz motorundan okunamayan bir mesaj geldi.');
  try{worker.postMessage('uci');}catch(error){fail('Stockfish başlatılamadı: '+String(error));}
 }
 function analyzeFullGame(){
  const played=game.history({verbose:true});
  if(!played.length){setNotice('İnceleme için önce en az bir hamle oyna veya PGN yükle.');return;}
  if(reviewRunning||hinting||thinking||analyzing)return;
  cancelAnalysisWorkers();
  const moves=played.map(m=>({from:m.from as Square,to:m.to as Square,...(m.promotion?{promotion:m.promotion}:{})}));
  const headers=game.getHeaders();
  const startFen=reviewBaseFen||headers.FEN||new Chess().fen();

  setReviewReport(null);setReviewProgress(0);setReviewRunning(true);setNotice('Oyun inceleniyor: her hamle yerel motorla karşılaştırılıyor…');
  let worker:Worker;
  try{worker=new Worker(new URL('./engine.worker.ts',import.meta.url),{type:'module'});}catch(error){setReviewRunning(false);setNotice('Oyun inceleme motoru açılamadı: '+String(error));return;}
  reviewWorkerRef.current=worker;
  const finish=()=>{if(reviewTimeoutRef.current!==null){window.clearTimeout(reviewTimeoutRef.current);reviewTimeoutRef.current=null;}if(reviewWorkerRef.current===worker)reviewWorkerRef.current=null;worker.terminate();setReviewRunning(false);};
  const fail=(message:string)=>{if(reviewWorkerRef.current!==worker)return;finish();setNotice(message);};
  reviewTimeoutRef.current=window.setTimeout(()=>fail('Oyun incelemesi zaman aşımına uğradı. Daha kısa oyunlarda tekrar deneyebilirsin.'),90000);
  worker.onmessage=(event:MessageEvent<{reviewProgress?:{done:number;total:number};review?:{entries:{ply:number;san:string;color:Color;bestSan:string;loss:number;evalWhite:number;accuracy:number;label:string;phase:'Açılış'|'Oyun ortası'|'Oyun sonu'}[];nodes:number}}>)=>{
   if(reviewWorkerRef.current!==worker)return;
   if(event.data.reviewProgress){setReviewProgress(Math.round(event.data.reviewProgress.done/Math.max(1,event.data.reviewProgress.total)*100));return;}
   if(event.data.review){setReviewReport(event.data.review);setReviewProgress(100);finish();setNotice('Oyun incelemesi tamamlandı. Değerlendirmeler hızlı yerel motora dayanır; kesin turnuva analizi değildir.');}
   else{finish();setNotice('Oyun incelemesi tamamlanamadı.');}
  };
  worker.onerror=()=>fail('İnceleme motoru başlatılamadı.');
  worker.onmessageerror=()=>fail('İnceleme motorundan okunamayan bir mesaj geldi.');
  try{worker.postMessage({fen:startFen,depth:2,color:'w',mode:'review',moves});}catch(error){fail('İnceleme başlatılamadı: '+String(error));}
 }
 useEffect(()=>{if(!finished||!history.length||puzzleMode||reviewRunning)return;const completedPgn=game.pgn();if(!completedPgn||autoReviewPgnRef.current===completedPgn)return;autoReviewPgnRef.current=completedPgn;analyzeFullGame();},[finished,history.length,puzzleMode,reviewRunning,game]);
 useEffect(()=>{const fen=game.fen();if((!evalBarEnabled&&!(vsComputer&&userSettings.showEngineArrows))||!vsComputer||game.turn()!==humanColor||thinking||finished||promotion||puzzleMode||reviewPly!==null||evalAnalyzedFenRef.current===fen)return;evalAnalyzedFenRef.current=fen;analyzePosition();},[evalBarEnabled,userSettings.showEngineArrows,vsComputer,humanColor,thinking,finished,promotion,puzzleMode,reviewPly,game,gameVersion]);
 async function toggleFullscreen(){const target=gameLayoutRef.current;if(!target)return;if(document.fullscreenElement){try{await document.exitFullscreen();}catch{setFullscreen(false);}return;}if(fullscreen){target.classList.remove('is-fullscreen');document.body.classList.remove('game-fallback-fullscreen');setFullscreen(false);return;}try{if(target.requestFullscreen){await target.requestFullscreen();}else{target.classList.add('is-fullscreen');document.body.classList.add('game-fallback-fullscreen');setFullscreen(true);}}catch{target.classList.add('is-fullscreen');setFullscreen(true);}}
 function fmt(ms:number){const t=Math.ceil(ms/1000);return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');}
 function stopLiveFeedback(){if(liveFeedbackStartTimerRef.current!==null){window.clearTimeout(liveFeedbackStartTimerRef.current);liveFeedbackStartTimerRef.current=null;}if(liveFeedbackTimeoutRef.current!==null){window.clearTimeout(liveFeedbackTimeoutRef.current);liveFeedbackTimeoutRef.current=null;}liveFeedbackWorkerRef.current?.terminate();liveFeedbackWorkerRef.current=null;}
  function resetLiveFeedback(){stopLiveFeedback();pendingLiveFeedbackRef.current=null;setLiveFeedback(null);}
  function analyzeLiveMove(beforeFen:string,afterFen:string,mover:Color,san:string,playedUci:string){
   stopLiveFeedback();const feedbackMove={from:playedUci.slice(0,2) as Square,to:playedUci.slice(2,4) as Square};setLiveFeedback({status:'analyzing',san,bestSan:'—',label:'Analiz ediliyor',summary:'Stockfish 19 Lite iki konumu aynı derinlikte karşılaştırıyor…',lossCp:null,depth:0,...feedbackMove});
   let worker:Worker;try{worker=createStockfishWorker();}catch(error){setLiveFeedback({status:'error',san,bestSan:'—',label:'Analiz başlatılamadı',summary:String(error),lossCp:null,depth:0,...feedbackMove});return;}
   liveFeedbackWorkerRef.current=worker;
   let stage:'before'|'after'='before',beforeScore:number|null=null,afterScore:number|null=null,beforeDepth=0,afterDepth=0,bestUci='',bestSan='—',replyPv='',completed=false,searchDepth=12,verification=false;
   const finish=()=>{if(liveFeedbackTimeoutRef.current!==null){window.clearTimeout(liveFeedbackTimeoutRef.current);liveFeedbackTimeoutRef.current=null;}if(liveFeedbackWorkerRef.current===worker)liveFeedbackWorkerRef.current=null;worker.terminate();};
   const fail=(message:string)=>{if(completed)return;completed=true;finish();setLiveFeedback({status:'error',san,bestSan,label:'Geri bildirim alınamadı',summary:message,lossCp:null,depth:0,...feedbackMove});};
   const search=(fen:string,which:'before'|'after')=>{stage=which;if(which==='before'){beforeScore=null;beforeDepth=0;replyPv='';}else{afterScore=null;afterDepth=0;replyPv='';}worker.postMessage('position fen '+fen);worker.postMessage('go depth '+searchDepth);};
   liveFeedbackTimeoutRef.current=window.setTimeout(()=>{if(completed)return;completed=true;finish();setLiveFeedback({status:'provisional',san,bestSan,label:'Kesin sınıflandırma yok',summary:'Motor araması zaman sınırına ulaştı. Eksik analizden hatalı bir etiket üretmemek için bu hamle sınıflandırılmadı.',lossCp:null,depth:Math.min(beforeDepth,afterDepth),...feedbackMove});},22000);
   worker.onerror=()=>fail('Stockfish worker veya WASM dosyası yanıt vermedi.');
   worker.onmessage=(event:MessageEvent<string>)=>{
    if(liveFeedbackWorkerRef.current!==worker||completed)return;
    const line=String(event.data??'').trim();
    if(line==='uciok'){worker.postMessage('setoption name Threads value 1');worker.postMessage('setoption name Hash value 32');worker.postMessage('isready');return;}
    if(line==='readyok'){search(beforeFen,'before');return;}
    if(line.startsWith('info ')&&line.includes(' score ')){
     const depthMatch=line.match(/\bdepth (\d+)/),scoreMatch=line.match(/\bscore (cp|mate) (-?\d+)/),pvMatch=line.match(/\bpv (.+)$/);
     if(depthMatch&&scoreMatch){const depth=Number(depthMatch[1]),score=scoreToCentipawns(scoreMatch[1] as 'cp'|'mate',Number(scoreMatch[2]));if(stage==='before'&&depth>=beforeDepth){beforeDepth=depth;beforeScore=score;}if(stage==='after'&&depth>=afterDepth){afterDepth=depth;afterScore=score;if(pvMatch)replyPv=pvMatch[1];}}
     return;
    }
    if(line.startsWith('bestmove ')){
     const token=line.split(/\s+/)[1]||'';
     if(stage==='before'){
      bestUci=token;
      if(/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestUci)){try{const bestGame=new Chess(beforeFen);const result=bestGame.move({from:bestUci.slice(0,2) as Square,to:bestUci.slice(2,4) as Square,...(bestUci[4]?{promotion:bestUci[4]}:{})});if(result)bestSan=result.san;}catch{/* Ignore malformed engine output. */}}
      search(afterFen,'after');return;
     }
     const beforeValue=beforeScore,afterValue=afterScore;if(beforeValue===null||afterValue===null||beforeDepth<searchDepth||afterDepth<searchDepth){completed=true;finish();setLiveFeedback({status:'provisional',san,bestSan,label:'Kesin sınıflandırma yok',summary:'Her iki konumda da istenen derinlikte değerlendirme alınamadı. Güvenilir olmayan bir hamle etiketi gösterilmiyor.',lossCp:null,depth:Math.min(beforeDepth,afterDepth),...feedbackMove});return;}
     const rawLoss=calculateMoveLoss(beforeValue,-afterValue);const loss=normalizeMoveLossForBestMove(rawLoss,playedUci,bestUci);if(loss===null){completed=true;finish();setLiveFeedback({status:'provisional',san,bestSan,label:'Kesin sınıflandırma yok',summary:'Motor değerlendirmeleri geçerli bir kayıp hesabı üretmedi.',lossCp:null,depth:Math.min(beforeDepth,afterDepth),...feedbackMove});return;}
     // Keep the worker alive for the verification pass. Previously the worker was
     // terminated and marked complete before this branch, so every >=80cp move
     // could never finish its deeper re-check.
     if(!verification&&loss>=80){verification=true;searchDepth=15;setLiveFeedback({status:'analyzing',san,bestSan,label:'Derin doğrulama',summary:'Önemli değerlendirme farkı daha yüksek derinlikte tekrar kontrol ediliyor…',lossCp:null,depth:Math.min(beforeDepth,afterDepth),...feedbackMove});search(beforeFen,'before');return;}
     completed=true;finish();
     const brilliant=isBrilliantSacrifice({fen:beforeFen,playedUci,bestUci,lossCp:loss,replyUci:replyPv||token});
     const label=classifyMoveLoss(loss,{brilliant});
     setLiveFeedback({status:'ready',san,bestSan,label,summary:moveFeedbackSummary(loss,bestSan,san,{brilliant}),lossCp:loss,depth:Math.min(beforeDepth,afterDepth),...feedbackMove});
    }
   };
   try{worker.postMessage('uci');}catch(error){fail('Stockfish başlatılamadı: '+String(error));}
  }
  function scheduleLiveMoveAnalysis(beforeFen:string,afterFen:string,mover:Color,san:string,playedUci:string){
   stopLiveFeedback();
   const from=playedUci.slice(0,2) as Square,to=playedUci.slice(2,4) as Square;
   setLiveFeedback({status:'waiting',san,bestSan:'—',label:'Analiz sırada',summary:'Tahta girişine öncelik veriliyor; motor geri bildirimi kısa bir beklemeden sonra başlayacak.',lossCp:null,depth:0,from,to});
   liveFeedbackStartTimerRef.current=window.setTimeout(()=>{
    liveFeedbackStartTimerRef.current=null;
    analyzeLiveMove(beforeFen,afterFen,mover,san,playedUci);
   },350);
  }
  useEffect(()=>()=>stopLiveFeedback(),[]);
  function refresh(next:Chess,move?:{from:Square;to:Square},mover?:Color,previousFen?:string,playedMove?:ReturnType<Chess['move']>){setResultDismissed(false);setBoardArrows([]);setArrowGesture(null);if(mover===humanColor)setPremove(null);cancelAnalysisWorkers();setReviewReport(null);setReviewRunning(false);setReviewPly(null);const moveHistory=playedMove?null:next.history({verbose:true});const last=playedMove??moveHistory?.at(-1);playMoveSound(Boolean(last?.captured));setAnalysis(null);setAnalyzing(false);
   if(liveFeedbackEnabled&&!vsComputer&&move&&mover&&!puzzleMode){
    const san=last?.san??'Hamle';
    const playedUci=last?last.from+last.to+(last.promotion??''):move?move.from+move.to:'';
    if(vsComputer&&mover===humanColor&&!next.isGameOver()){pendingLiveFeedbackRef.current={beforeFen:previousFen??game.fen(),afterFen:next.fen(),mover,san,playedUci};setLiveFeedback({status:'waiting',san,bestSan:'—',label:'Sırada',summary:'Bilgisayarın cevabından sonra motor analizi başlayacak; oyun saati bundan etkilenmez.',lossCp:null,depth:0,from:playedUci.slice(0,2) as Square,to:playedUci.slice(2,4) as Square});}else if(vsComputer&&mover===humanColor)analyzeLiveMove(previousFen??game.fen(),next.fen(),mover,san,playedUci);
    else if(vsComputer&&mover!==humanColor&&pendingLiveFeedbackRef.current){const pending=pendingLiveFeedbackRef.current;pendingLiveFeedbackRef.current=null;analyzeLiveMove(pending.beforeFen,pending.afterFen,pending.mover,pending.san,pending.playedUci);}
    else if(!vsComputer)scheduleLiveMoveAnalysis(previousFen??game.fen(),next.fen(),mover,san,playedUci);
   }
   setGame(next);if(playedMove)setHistory(current=>[...current,playedMove.san]);else setHistory(moveHistory!.map(entry=>entry.san));setLastMove(move??null);setHintSquares([]);setSelected(null);setTargets([]);setPromotion(null);if(mover&&preset.minutes)setClocks(c=>({...c,[mover]:c[mover]+preset.increment*1000}));if(coachMode&&mover===humanColor&&last){const message=last.san.includes('#')?'Harika! Bu hamleyle mat ettin.':last.san.includes('+')?'Şah tehdidi oluşturdun. Rakibin şahının kaçış karelerini ve olası savunmalarını hesapla.':last.san==='O-O'||last.san==='O-O-O'?'Rok yaparak şahını güvene aldın ve kaleni oyuna yaklaştırdın.':last.captured?'Taş kazandın. Şimdi rakibinin karşı tehdidi var mı ve aldığın taş korunuyor mu kontrol et.':last.piece==='n'||last.piece==='b'?'Taş gelişimi yaptın. Bu taşın merkez karelerine etkisini ve sonraki gelişim hamleni düşün.':'Hamleni yaptın. Rakibin en güçlü cevabını, şah güvenliğini ve taşlarının korunmasını kontrol et.';setCoachFeedback(message);}setNotice(next.isCheckmate()?'Şah mat! Oyun tamamlandı.':next.isCheck()?'Şah! Şahı güvene al.':'Hamle tamamlandı.');}
 function cloneCurrentGame():Chess {
  const startFen=gameStartFenRef.current;
  const clone=new Chess(startFen);
  if(startFen!==new Chess().fen()){clone.setHeader('SetUp','1');clone.setHeader('FEN',startFen);}
  for(const move of game.history({verbose:true}))clone.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})});
  return clone;
 }
 function attemptMove(from:Square,to:Square,promote?:string){const piece=game.get(from);if(!piece)return;if(puzzleMode){const puzzle=PUZZLES[puzzleIndex];if(from!==puzzle.from||to!==puzzle.to){setNotice('Bu hamle bulmacanın çözümü değil. Tahtadaki tehditleri tekrar incele.');setSelected(null);setTargets([]);return;}const next=cloneCurrentGame();try{const played=next.move({from,to,...(promote?{promotion:promote}:{})});refresh(next,{from,to},played.color);setPuzzleSolved(true);setNotice('Doğru hamle! Şah mat. Harika hesaplama.');}catch{setNotice('Hamle uygulanamadı.');}return;}let chosenPromotion=promote;if(piece.type==='p'&&(to.endsWith('8')||to.endsWith('1'))&&!chosenPromotion){if(userSettings.autoQueen==='always')chosenPromotion='q';else{setPromotion({from,to,color:piece.color});return;}}const previousFen=game.fen();const next=cloneCurrentGame();try{const played=next.move({from,to,...(chosenPromotion?{promotion:chosenPromotion}:{})});setGameVersion(version=>version+1);refresh(next,{from,to},piece.color,previousFen,played);}catch{setNotice('Bu hamle kurallara uygun değil.');setSelected(null);setTargets([]);}}
 function queuePremove(from:Square,to:Square){const piece=game.get(from);if(!piece||piece.color!==humanColor)return;const promotes=piece.type==='p'&&(to.endsWith('8')||to.endsWith('1'));const promotion=promotes&&userSettings.autoQueen!=='never'?'q':undefined;setPremove({from,to,...(promotion?{promotion}:{})});setSelected(null);setTargets([]);setNotice('Ön hamle sıraya alındı: '+from+' → '+to+'. Rakibin hamlesinden sonra yasal ise oynanacak.');}
 function chooseSquare(square:Square){if(userSettings.movement==='drag'||reviewPly!==null||finished||promotion||paused||(thinking&&!premoveInput)||(vsComputer&&game.turn()!==humanColor&&!premoveInput))return;const piece=game.get(square);if(selected&&targets.includes(square)){if(premoveInput){queuePremove(selected,square);return;}attemptMove(selected,square);return;}if(piece&&piece.color===(premoveInput?humanColor:game.turn())){let targetsForPiece:Square[]=[];if(premoveInput){try{const fields=game.fen().split(' ');fields[1]=humanColor;targetsForPiece=new Chess(fields.join(' ')).moves({square,verbose:true}).map(m=>m.to);}catch{targetsForPiece=[];}}else targetsForPiece=game.moves({square,verbose:true}).map(m=>m.to);setSelected(square);setTargets(targetsForPiece);setNotice(square.toUpperCase()+' seçildi · '+targetsForPiece.length+' olası hedef');return;}setSelected(null);setTargets([]);}
 useEffect(()=>{
  if(!premove)return;
  if(!vsComputer||finished||puzzleMode){setPremove(null);return;}
  if(paused||reviewPly!==null||game.turn()!==humanColor||thinking)return;
  const piece=game.get(premove.from);
  if(!piece||piece.color!==humanColor){setPremove(null);setNotice('Ön hamle iptal edildi: taş artık bu karede değil.');return;}
  const promotes=piece.type==='p'&&(premove.to.endsWith('8')||premove.to.endsWith('1'));
  if(promotes&&!premove.promotion&&userSettings.autoQueen==='never'){
   setPremove(null);setPromotion({from:premove.from,to:premove.to,color:piece.color});setNotice('Piyon terfi karesine ulaştı. Terfi taşını seç.');return;
  }
  const next=cloneCurrentGame();
  try{
   const played=next.move({from:premove.from,to:premove.to,...(premove.promotion?{promotion:premove.promotion}:promotes?{promotion:'q'}:{})});
   setPremove(null);refresh(next,{from:played.from as Square,to:played.to as Square},played.color);
   setNotice('Ön hamle otomatik oynandı.');
  }catch{
   setPremove(null);setSelected(null);setTargets([]);setNotice('Ön hamle artık yasal değil; otomatik olarak iptal edildi.');
  }
 },[premove,vsComputer,finished,puzzleMode,paused,reviewPly,game,gameVersion,humanColor,thinking,userSettings.autoQueen]);
 function undo(){resetLiveFeedback();if(!history.length||finished||reviewPly!==null)return;if(vsComputer)setAssistedGame(true);setPremove(null);cancelAnalysisWorkers();setReviewReport(null);setReviewPly(null);setAnalysis(null);const next=cloneCurrentGame(),undoneMoves=[] as NonNullable<ReturnType<Chess['undo']>>[];const first=next.undo();if(!first)return;undoneMoves.push(first);if(vsComputer&&next.turn()!==humanColor&&next.history().length){const second=next.undo();if(second)undoneMoves.push(second);}const prev=next.history({verbose:true}).at(-1);setGame(next);setHistory(next.history());setSelected(null);setTargets([]);setPromotion(null);setFlagged(null);setPaused(false);setLastMove(prev?{from:prev.from,to:prev.to}:null);setNotice(vsComputer&&undoneMoves.length===2?'Son oyuncu ve bot turu geri alındı.': 'Son hamle geri alındı.');if(preset.minutes)setClocks(c=>undoneMoves.reduce((value,move)=>({...value,[move.color]:Math.max(0,value[move.color]-preset.increment*1000)}),c));}
 function newGame(){resetLiveFeedback();setResultDismissed(false);setPremove(null);autoReviewPgnRef.current='';if(userSettings.confirmNewGame&&history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Devam eden oyun kapatılacak. Yeni oyun başlatılsın mı?'))return;setRivalLeagueMatch(false);setAssistedGame(userSettings.showEngineArrows||userSettings.showThreatArrows);evalAnalyzedFenRef.current='';cancelAnalysisWorkers();setReviewReport(null);setReviewRunning(false);setReviewBaseFen('');setReviewMoves([]);setReviewPly(null);setAnalysis(null);setPuzzleMode(false);setPuzzleSolved(false);gameStartFenRef.current=new Chess().fen();setGame(new Chess());setThinking(false);if(vsComputer)setOrientation(humanColor);setHistory([]);setSelected(null);setTargets([]);setPromotion(null);setLastMove(null);setFlagged(null);setPaused(false);setClocks({w:preset.minutes*60000,b:preset.minutes*60000});setNotice('Yeni oyun başladı. Beyaz başlar.');}
 function changePreset(value:number){if(rivalLeagueMatch){setNotice('Rakipler Ligi maçlarında süre kontrolü 3+2 olarak sabit.');return;}resetLiveFeedback();setPremove(null);if(userSettings.confirmModeChanges&&history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Süreyi değiştirmek mevcut oyunu bitirecek. Devam edilsin mi?'))return;setAssistedGame(userSettings.showEngineArrows||userSettings.showThreatArrows);evalAnalyzedFenRef.current='';cancelAnalysisWorkers();setReviewReport(null);setReviewBaseFen('');setReviewMoves([]);setReviewPly(null);setAnalysis(null);setPuzzleMode(false);setPuzzleSolved(false);setTimePreset(value);const p=presets[value];setClocks({w:p.minutes*60000,b:p.minutes*60000});gameStartFenRef.current=new Chess().fen();setGame(new Chess());setHistory([]);setFlagged(null);setPaused(false);setLastMove(null);setNotice('Süre ayarı değişti. Yeni oyun başladı.');}
 function onDrop(e:DragEvent<HTMLButtonElement>,target:Square){if(userSettings.movement==='click')return;e.preventDefault();const from=e.dataTransfer.getData('text/plain') as Square;if(!from||game.get(from)?.color!==(premoveInput?humanColor:game.turn())||paused||finished||(thinking&&!premoveInput)||(vsComputer&&game.turn()!==humanColor&&!premoveInput))return;if(premoveInput){queuePremove(from,target);return;}if(game.moves({square:from,verbose:true}).some(m=>m.to===target))attemptMove(from,target);else chooseSquare(target);}
 function exportPgn(){let pgn=game.pgn()||'[Event "VEYRA CHESS"]\n\n*';if(flagged){const result=game.isInsufficientMaterial()?'1/2-1/2':flagged==='w'?'0-1':'1-0';pgn=pgn.replace(/\[Result "[^"]*"\]/, '[Result "'+result+'"]').replace(/\*\s*$/,result);}const blob=new Blob([pgn],{type:'application/x-chess-pgn'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='veyra-chess-game.pgn';document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1500);setNotice('PGN dosyası indirildi.');}
 function importPgn(){resetLiveFeedback();setPremove(null);try{if(userSettings.confirmModeChanges&&history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('PGN/FEN yüklemek mevcut oyunun yerini alacak. Devam edilsin mi?'))return;setRivalLeagueMatch(false);cancelAnalysisWorkers();setPuzzleMode(false);setPuzzleSolved(false);setPromotion(null);setThinking(false);setReviewReport(null);setReviewBaseFen('');setReviewMoves([]);setReviewPly(null);setAnalysis(null);const next=new Chess(),source=pgnText.trim(),parts=source.split(/\s+/);if(parts.length===6&&source.includes('/')){next.load(source);next.setHeader('SetUp','1');next.setHeader('FEN',source);}else next.loadPgn(source);gameStartFenRef.current=next.getHeaders().FEN||new Chess().fen();setGame(next);setHistory(next.history());const last=next.history({verbose:true}).at(-1);setLastMove(last?{from:last.from,to:last.to}:null);setFlagged(null);setPaused(false);if(preset.minutes)setClocks({w:preset.minutes*60000,b:preset.minutes*60000});setShowImport(false);setNotice('PGN veya FEN konumu yüklendi.');}catch{setNotice('PGN okunamadı. Metni kontrol edip tekrar dene.');}}
 async function copyFen(){try{await navigator.clipboard.writeText(game.fen());setNotice('Mevcut konumun FEN kodu panoya kopyalandı.');}catch{setNotice('FEN kopyalanamadı. Tarayıcı izinlerini kontrol et.');}}
 function openArchivedGame(pgn:string,archivedFlag?:Color,skipConfirmation=false){resetLiveFeedback();setPremove(null);try{if(!skipConfirmation&&userSettings.confirmModeChanges&&history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Arşiv oyunu açmak mevcut oyunun yerini alacak. Devam edilsin mi?'))return;setRivalLeagueMatch(false);cancelAnalysisWorkers();setReviewReport(null);setReviewRunning(false);setAnalysis(null);const next=new Chess();next.loadPgn(pgn);const replay=new Chess();replay.loadPgn(pgn);const moves=replay.history({verbose:true}).map(m=>({from:m.from as Square,to:m.to as Square,...(m.promotion?{promotion:m.promotion}:{})}));while(replay.undo()){}setReviewBaseFen(replay.fen());gameStartFenRef.current=replay.fen();setReviewMoves(moves);setReviewPly(moves.length);setPuzzleMode(false);setPuzzleSolved(false);setGame(next);setHistory(next.history());const last=next.history({verbose:true}).at(-1);setLastMove(last?{from:last.from,to:last.to}:null);setSelected(null);setTargets([]);setFlagged(archivedFlag??null);setPaused(true);setNotice('Arşivden oyun açıldı. İnceleme için saat duraklatıldı.');}catch{setNotice('Arşiv kaydı açılamadı.');}}
 function startPuzzle(index:number){resetLiveFeedback();setPremove(null);if(userSettings.confirmModeChanges&&history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Bulmacaya geçmek mevcut oyunu kapatacak. Devam edilsin mi?'))return;setRivalLeagueMatch(false);cancelAnalysisWorkers();setReviewPly(null);setAnalysis(null);const puzzle=PUZZLES[index];const next=new Chess(puzzle.fen);next.setHeader('SetUp','1');next.setHeader('FEN',puzzle.fen);gameStartFenRef.current=puzzle.fen;setPuzzleIndex(index);setPuzzleMode(true);setPuzzleSolved(false);setVsComputer(false);setGame(next);setHistory([]);setOrientation('w');setSelected(null);setTargets(next.moves({verbose:true}).map(m=>m.to));setLastMove(null);setPromotion(null);setFlagged(null);setPaused(false);setThinking(false);setNotice('Bulmaca: '+puzzle.theme+'. En iyi hamleyi bul.');}
 function exitPuzzle(){setRivalLeagueMatch(false);resetLiveFeedback();setPremove(null);cancelAnalysisWorkers();setReviewPly(null);setPuzzleMode(false);setPuzzleSolved(false);const next=new Chess();setGame(next);setHistory([]);setSelected(null);setTargets([]);setLastMove(null);setNotice('Antrenmandan çıkıldı. Yeni oyun hazır.');}
 function loadSaved(){resetLiveFeedback();setPremove(null);try{if(userSettings.confirmModeChanges&&history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Kayıtlı oyunu yüklemek mevcut oyunun yerini alacak. Devam edilsin mi?'))return;cancelAnalysisWorkers();setPuzzleMode(false);setPuzzleSolved(false);setPromotion(null);setThinking(false);setReviewReport(null);setReviewBaseFen('');setReviewMoves([]);setReviewPly(null);const raw=localStorage.getItem(STORAGE_KEY);if(!raw){setNotice('Kayıtlı oyun bulunamadı.');return;}const data=JSON.parse(raw),next=new Chess();if(data.pgn)next.loadPgn(data.pgn);gameStartFenRef.current=next.getHeaders().FEN||new Chess().fen();setGame(next);setHistory(next.history());const savedTimePreset=Number.isInteger(data.timePreset)&&data.timePreset>=0&&data.timePreset<presets.length?data.timePreset:0;setTimePreset(savedTimePreset);setClocks(data.clocks&&typeof data.clocks.w==='number'&&typeof data.clocks.b==='number'?data.clocks:{w:presets[savedTimePreset].minutes*60000,b:presets[savedTimePreset].minutes*60000});setOrientation(data.orientation==='b'?'b':'w');setFlagged(data.flagged==='w'||data.flagged==='b'?data.flagged:null);setPaused(Boolean(data.paused)||presets[savedTimePreset].minutes>0);setNotice('Kayıtlı oyun yüklendi. Saat duraklatıldı.');}catch{setNotice('Kayıtlı oyun açılamadı.');}}
 const pieceValues:Record<string,number>={p:1,n:3,b:3,r:5,q:9,k:0};
 const moveDetails=displayGame.history({verbose:true});
 const displayLastMove=moveDetails.at(-1);
 const capturedByWhite=moveDetails.filter(move=>move.color==='w'&&move.captured);
 const capturedByBlack=moveDetails.filter(move=>move.color==='b'&&move.captured);
 const whiteMaterial=capturedByWhite.reduce((sum,move)=>sum+pieceValues[move.captured??''],0);
 const blackMaterial=capturedByBlack.reduce((sum,move)=>sum+pieceValues[move.captured??''],0);
 const materialLead=whiteMaterial-blackMaterial;
 const rows:{number:number;white?:string;black?:string}[]=[];history.forEach((san,index)=>{const i=Math.floor(index/2);rows[i]??={number:i+1};if(index%2===0)rows[i].white=san;else rows[i].black=san;});
 const matchedOpening=OPENINGS.filter(opening=>opening.moves.every((move,index)=>history[index]===move)).sort((x,y)=>y.moves.length-x.moves.length)[0];
 const dailyPuzzleIndex=Math.floor(Date.now()/86400000)%PUZZLES.length;
 function startRivalMatch(botId:string,botName:string){
  if(localStorage.getItem('veyra-lichess-live-game-id')){window.alert('Lichess canlı maçın bitmeden Rakipler Ligi maçına geçemezsin. Önce canlı maçı tamamla veya terk et.');return;}
  if(history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Lig maçına başlamak mevcut oyunu kapatacak. Devam edilsin mi?'))return;
  resetLiveFeedback();setResultDismissed(false);setPremove(null);autoReviewPgnRef.current='';
  setSelectedBotId(botId);setRivalLeagueMatch(true);setVsComputer(true);setCoachMode(false);
  setAssistedGame(userSettings.showEngineArrows||userSettings.showThreatArrows||evalBarEnabled);
  evalAnalyzedFenRef.current='';cancelAnalysisWorkers();stopLiveFeedback();
  setReviewReport(null);setReviewRunning(false);setReviewBaseFen('');setReviewMoves([]);setReviewPly(null);setAnalysis(null);setHintSquares([]);setBoardArrows([]);
  setPuzzleMode(false);setPuzzleSolved(false);setPromotion(null);setThinking(false);
  gameStartFenRef.current=new Chess().fen();setGame(new Chess());setHistory([]);
  setOrientation(humanColor);setSelected(null);setTargets([]);setLastMove(null);setFlagged(null);setPaused(false);
  setTimePreset(2);setClocks({w:180000,b:180000});
  setNotice('Rakipler Ligi: '+botName+' ile 3+2 lig maçı başladı. İpucu veya motor yardımı kullanılan maç lig puanına sayılmaz.');
  navigateToPage('play');
 }
 const isCurrentPage=(page:AppPage)=>activePage===page;
 const pageTabs=<PageTabs activePage={activePage} onNavigate={navigateToPage}/>;
 if(activeVariant)return <Suspense fallback={pageFallback}><>{pageTabs}<VariantBoard key={activeVariant} variant={activeVariant} onExit={()=>{setActiveVariant(null);navigateToPage('home');}} /></></Suspense>;
 if(activePage==='variants')return <Suspense fallback={pageFallback}><>{pageTabs}<VariantCenter onSelect={variant=>{setActiveVariant(variant);navigateToPage('play');}}/></></Suspense>;
 if(activePage==='adventure')return <Suspense fallback={pageFallback}><>{pageTabs}<AdventureMode onBack={()=>navigateToPage('home')}/></></Suspense>;
 if(activePage==='rift')return <Suspense fallback={pageFallback}><>{pageTabs}<VeyraRift onBack={()=>navigateToPage('home')}/></></Suspense>;
 if(activePage==='rivals')return <Suspense fallback={pageFallback}><>{pageTabs}<RivalLeague archive={archive} onChallenge={(botId,name)=>startRivalMatch(botId,name)}/></></Suspense>;
 if(activePage==='training')return <Suspense fallback={pageFallback}><>{pageTabs}<TrainingHub archive={archive} onNavigate={navigateToPage}/></></Suspense>;
 if(activePage==='game-review')return <Suspense fallback={pageFallback}><>{pageTabs}<GameReview archive={archive} onBack={()=>navigateToPage('training')} initialPgn={reviewInitialPgn} onInitialPgnConsumed={clearReviewInitialPgn}/></></Suspense>;
 if(activePage==='records')return <Suspense fallback={pageFallback}><>{pageTabs}<RecordsCenter archive={archive} storageMode={archiveStorageMode} onReviewGame={pgn=>{setReviewInitialPgn(pgn);navigateToPage('game-review');}} onOpenGame={(pgn,archivedFlag)=>{openArchivedGame(pgn,archivedFlag,true);navigateToPage('play');}}/></></Suspense>;
 if(activePage==='profile'||activePage==='statistics')return <Suspense fallback={pageFallback}><>{pageTabs}<PlayerCenter archive={archive} onNavigate={navigateToPage}/></></Suspense>;
 if(['messages','support','explorer','leaderboard','tv','vision'].includes(activePage))return <Suspense fallback={pageFallback}><>{pageTabs}<VeyraFeatures page={activePage as VeyraFeaturePage} archive={archive}/></></Suspense>;
 if(activePage==='academy')return <Suspense fallback={pageFallback}><>{pageTabs}<StudyCenter onBack={()=>navigateToPage('home')} initialTab="paths"/></></Suspense>;
 if(activePage==='openings')return <Suspense fallback={pageFallback}><>{pageTabs}<StudyCenter onBack={()=>navigateToPage('home')} initialTab="openings"/></></Suspense>;
 if(activePage==='coach')return <Suspense fallback={pageFallback}><>{pageTabs}<VeyraCoach archive={archive} onBack={()=>navigateToPage('home')} onOpenReview={()=>navigateToPage('game-review')}/></></Suspense>;
 if(activePage==='analysis')return <Suspense fallback={pageFallback}><>{pageTabs}<AnalysisStudio onBack={()=>navigateToPage('home')} onPlayPosition={(fen)=>{if(localStorage.getItem('veyra-lichess-live-game-id')){window.alert('Lichess maçın devam ederken analiz konumundan bot maçına geçemezsin. Önce canlı maçı tamamla veya terk et.');return;}setRivalLeagueMatch(false);setPendingAnalysisBotFen(fen);navigateToPage('play');}}/></></Suspense>;
 if(activePage==='online')return <Suspense fallback={pageFallback}><>{pageTabs}<OnlinePlay/></></Suspense>;
 if(activePage==='accounts')return <Suspense fallback={pageFallback}><>{pageTabs}<AccountsCenter onBack={()=>navigateToPage('home')} onImportGames={importExternalGames}/></></Suspense>;
 if(activePage==='tournaments')return <Suspense fallback={pageFallback}><>{pageTabs}<TournamentCenter/></></Suspense>;
 if(activePage==='awards')return <Suspense fallback={pageFallback}><>{pageTabs}<AwardsCenter games={archive} onBack={()=>navigateToPage('home')}/></></Suspense>;
 if(activePage==='friends')return <Suspense fallback={pageFallback}><>{pageTabs}<FriendsCenter onBack={()=>navigateToPage('home')}/></></Suspense>;
 if(activePage==='clubs')return <Suspense fallback={pageFallback}><>{pageTabs}<ClubsCenter onBack={()=>navigateToPage('home')}/></></Suspense>;
 if(activePage==='settings')return <Suspense fallback={pageFallback}><>{pageTabs}<SettingsCenter onBack={()=>navigateToPage('home')}/></></Suspense>;
 return <>{pageTabs}<main className="app-shell">
 <header className="topbar"><a className="brand" href="#/home" onClick={e=>{e.preventDefault();navigateToPage('home');}}><span className="brand-mark">♞</span><span>VEYRA<span className="brand-accent"> CHESS</span></span></a><nav className="top-links" aria-label="Hızlı bağlantılar"><a href="#/play" onClick={e=>{e.preventDefault();navigateToPage('play');}}>Oyna</a><a href="#/academy" onClick={e=>{e.preventDefault();navigateToPage('academy');}}>Akademi</a><a href="#/openings" onClick={e=>{e.preventDefault();navigateToPage('openings');}}>Açılışlar</a><a href="#/analysis" onClick={e=>{e.preventDefault();navigateToPage('analysis');}}>Analiz</a><a href="#/profile" onClick={e=>{e.preventDefault();navigateToPage('profile');}}>Oyuncu</a><a href="#/accounts" onClick={e=>{e.preventDefault();navigateToPage('accounts');}}>Hesaplar</a><a href="#/settings" onClick={e=>{e.preventDefault();navigateToPage('settings');}}>Ayarlar</a></nav><div className="top-actions"><span className="online-dot"/> <span className="top-label">THINK. PLAY. MASTER.</span><button className="top-auth-button" type="button" onClick={()=>navigateToPage('profile')}>Oyuncu Merkezi</button></div></header>
 <div className="site-grid">
 <aside className="side-nav"><div className="side-nav-label">MENÜ</div><a className={'nav-item'+(activePage==='home'?' active':'')} href="#/home" onClick={e=>{e.preventDefault();navigateToPage('home');}}><span>⌂</span> Ana sayfa</a><a className={'nav-item'+(activePage==='play'?' active':'')} href="#/play" onClick={e=>{e.preventDefault();navigateToPage('play');}}><span>♟</span> Oyna & botlar</a><a className={'nav-item'+(isCurrentPage('variants')?' active':'')} href="#/variants" onClick={e=>{e.preventDefault();navigateToPage('variants');}}><span>♜</span> Varyantlar</a><a className={'nav-item'+(isCurrentPage('training')?' active':'')} href="#/training" onClick={e=>{e.preventDefault();navigateToPage('training');}}><span>♞</span> Bulmacalar</a><a className={'nav-item'+(isCurrentPage('academy')?' active':'')} href="#/academy" onClick={e=>{e.preventDefault();navigateToPage('academy');}}><span>▤</span> Akademi</a><a className={'nav-item'+(isCurrentPage('openings')?' active':'')} href="#/openings" onClick={e=>{e.preventDefault();navigateToPage('openings');}}><span>♘</span> Açılışlar</a><a className={'nav-item'+(isCurrentPage('analysis')?' active':'')} href="#/analysis" onClick={e=>{e.preventDefault();navigateToPage('analysis');}}><span>⌕</span> Analiz stüdyosu</a><a className={'nav-item'+(isCurrentPage('records')?' active':'')} href="#/records" onClick={e=>{e.preventDefault();navigateToPage('records');}}><span>◷</span> Oyun arşivi</a><a className={'nav-item'+(isCurrentPage('records')?' active':'')} href="#/records" onClick={e=>{e.preventDefault();navigateToPage('records');}}><span>▥</span> İstatistikler</a><a className={'nav-item'+(isCurrentPage('profile')?' active':'')} href="#/profile" onClick={e=>{e.preventDefault();navigateToPage('profile');}}><span>◉</span> Oyuncu Merkezi</a><a className={'nav-item'+(isCurrentPage('accounts')?' active':'')} href="#/accounts" onClick={e=>{e.preventDefault();navigateToPage('accounts');}}><span>⛓</span> Hesap bağlantıları</a><a className={'nav-item'+(isCurrentPage('settings')?' active':'')} href="#/settings" onClick={e=>{e.preventDefault();navigateToPage('settings');}}><span>⚙</span> Ayarlar</a><div className="side-nav-divider"/><div className="side-nav-label">OYUNCU</div><div className="nav-note"><b>Yerel oyuncu kartın</b><small>Takma adını, avatarını ve gelişimini takip et.</small><button type="button" onClick={()=>navigateToPage('profile')}>Oyuncu merkezini aç →</button></div><div className="side-nav-footer">VEYRA CHESS<br/><span>VEYRA CHESS · THINK. PLAY. MASTER.</span></div></aside>
 <div className="main-content">
 {activePage==='home' && <section className="home-dashboard" id="home">
  <div className="welcome-row"><div><p className="eyebrow">VEYRA CHESS DÜNYASINA HOŞ GELDİN</p><h1>Bugün hangi hamleyi <em>yapacaksın?</em></h1><p className="hero-copy">Oyna, taktiklerini geliştir ve kendi oyun yolculuğunu takip et.</p></div><div className="welcome-piece">♞</div></div>
  <div className="home-feature-grid">
   <a className="home-play-card" href="#/play" onClick={e=>{e.preventDefault();navigateToPage('play');}}><div className="feature-kicker">♟ HEMEN BAŞLA</div><h2>Satranç oyna</h2><p>Hızlı maç başlat veya aynı cihazda arkadaşınla oyna.</p><span className="feature-cta">OYUNA GİT <b>→</b></span><div className="feature-board-art" aria-hidden="true"><span>♜♞♝♛</span><span>♟♟♟♟</span><span>♙♙♙♙</span><span>♖♘♗♕</span></div></a>
   <a className="home-puzzle-card bot-feature-card" href="#/play" onClick={e=>{e.preventDefault();if(history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Bot arenasına geçmek mevcut oyunu kapatacak. Devam edilsin mi?')){e.preventDefault();return;}setRivalLeagueMatch(false);cancelAnalysisWorkers();setReviewPly(null);setReviewMoves([]);setReviewBaseFen('');setPuzzleMode(false);setPuzzleSolved(false);setPromotion(null);setVsComputer(true);setCoachMode(false);setThinking(false);gameStartFenRef.current=new Chess().fen();setGame(new Chess());setHistory([]);setOrientation(humanColor);setSelected(null);setTargets([]);setLastMove(null);setFlagged(null);setPaused(false);setNotice("Bot arenası hazır. Rakibini seç ve oyna.");navigateToPage('play');}}><div className="feature-kicker">♚ RAKİBİNİ SEÇ</div><h2>Botlarla oyna</h2><p>50 özgün rakip profili, başlangıçtan en yüksek motor ayarına kadar.</p><span className="feature-cta">BOT ARENASI <b>→</b></span><div className="puzzle-art">♞</div></a>
   <a className="home-puzzle-card" href="#/training" onClick={e=>{e.preventDefault();navigateToPage('training');}}> <div className="feature-kicker">✦ ZİHNİNİ ÇALIŞTIR</div><h2>Taktik bulmacaları</h2><p>Mat fikirlerini keşfet, hesaplama becerini geliştir.</p><span className="feature-cta">BULMACALARA GİT <b>→</b></span><div className="puzzle-art">♛</div></a>
  </div>
  <div className="home-lower-grid">
   <a className="home-shortcut" href="#/openings" onClick={e=>{e.preventDefault();navigateToPage('openings');}}><span className="shortcut-icon">▤</span><span><b>Açılışları öğren</b><small>İtalyan, Londra ve Sicilya</small></span><strong>→</strong></a>
   <a className="home-shortcut" href="#/records" onClick={e=>{e.preventDefault();navigateToPage('records');}}><span className="shortcut-icon">◷</span><span><b>Oyunlarını incele</b><small>Son tamamlanan maçların</small></span><strong>→</strong></a>
   <div className="home-stat-card"><span className="shortcut-icon">♟</span><span><b>{history.length} yarım hamle</b><small>{history.length?'Mevcut oyunda':'Yeni oyununa hazır'}</small></span></div>
  </div>
  <section className="variant-hub" id="variant-hub">
   <div className="section-heading-row"><div><p className="eyebrow">KLASİK DIŞINA ÇIK</p><h2>Satranç varyantları</h2><p>Farklı kurallar, yeni hedefler. Varyantlar aynı cihazda iki kişi oynanabilir.</p></div><span className="variant-count">8 MOD</span></div>
   <div className="variant-card-grid">{VARIANT_CARDS.map(variant=><button className="variant-card" key={variant.id} onClick={()=>{setVsComputer(false);setSelectedBotId('efe-250');setActiveVariant(variant.id);navigateToPage('play');}}><span className="variant-icon">{variant.icon}</span><span className="variant-card-copy"><b>{variant.name}</b><small>{variant.tag}</small><em>{variant.description}</em></span><strong>Oyna →</strong></button>)}</div>
  </section>
  <div className="stats-strip" id="stats"><div><small>TAMAMLANAN OYUN</small><b>{archive.length}</b></div><div><small>BİLGİSAYARA KARŞI GALİBİYET</small><b>{archive.filter(item=>item.outcome==='win').length}</b></div><div><small>MAĞLUBİYET</small><b>{archive.filter(item=>item.outcome==='loss').length}</b></div><div><small>BERABERLİK</small><b>{archive.filter(item=>item.outcome==='draw').length}</b></div><div><small>GALİBİYET ORANI</small><b>{(()=>{const w=archive.filter(item=>item.outcome==='win').length,l=archive.filter(item=>item.outcome==='loss').length;return w+l?Math.round(w/(w+l)*100)+'%':'—';})()}</b></div></div>
 </section>}
 {activePage==='play' && <section ref={gameLayoutRef} className={'game-layout'+(fullscreen?' is-fullscreen':'')} id="game-board" aria-label="Satranç oyunu"><div className="board-column">
 <div className="player-strip opponent"><div className="avatar dark-avatar">♚</div><div className="player-meta"><b>{vsComputer&&humanColor==='b'?'Siyah · SEN':'Siyah'+(vsComputer?' · '+(coachMode?selectedCoach.name:'BİLGİSAYAR'):'')}</b><small>{displayGame.turn()==='b'?'Hamle sırası':'Yerel oyuncu'}</small></div><div className={'clock '+(displayGame.turn()==='b'&&history.length&&!paused?'clock-active':'')}>{preset.minutes?fmt(clocks.b):'—:—'}</div></div><div className="capture-tray"><span className="capture-label">ALINAN TAŞLAR</span><span className="captured-pieces">{capturedByBlack.map((move,index)=><span key={index}>{move.captured?glyphs['w'+move.captured]:''}</span>)}</span>{materialLead<0&&<b className="material-edge">+{Math.abs(materialLead)}</b>}</div>
 <div className="board-frame">{vsComputer&&evalBarEnabled&&<div className="veyra-eval-wrap" aria-label="Stockfish konum değerlendirmesi"><div className="veyra-eval-track"><span style={{height:(analysis?Math.max(4,Math.min(96,50+50*Math.tanh(analysis.score/400))):50)+'%'}}/></div><div className="veyra-eval-label">{analysis?(analysis.mate!==undefined?'Mat '+analysis.mate:((analysis.score>=0?'+':'')+(analysis.score/100).toFixed(2))):'…'}</div></div>}<div className={'board board-'+boardTheme+' piece-set-'+userSettings.pieceStyle} role="grid" aria-label="Satranç tahtası" onContextMenu={e=>e.preventDefault()} onPointerDown={e=>{const target=(e.target as HTMLElement).closest('.square') as HTMLElement|null;if(!target)return;const square=target.getAttribute('aria-label')?.slice(0,2) as Square|undefined;if(!square)return;if(e.pointerType==='mouse'&&e.button!==2)return;if(e.pointerType==='touch'&&game.get(square)){if(touchDragRef.current===square){try{e.currentTarget.setPointerCapture(e.pointerId);}catch{/* Pointer capture may be unavailable in synthetic events. */}}return;}if(e.pointerType!=='mouse'&&game.get(square))return;if(reviewPly!==null||finished||paused||thinking||promotion)return;setArrowGesture({pointerId:e.pointerId,from:square,to:square});try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}}} onPointerMove={e=>{if(!arrowGesture||arrowGesture.pointerId!==e.pointerId)return;const rect=e.currentTarget.getBoundingClientRect();const col=Math.max(0,Math.min(7,Math.floor((e.clientX-rect.left)/rect.width*8)));const row=Math.max(0,Math.min(7,Math.floor((e.clientY-rect.top)/rect.height*8)));const square=board[row*8+col];if(square)setArrowGesture(current=>current?{...current,to:square}:null);}} onPointerUp={e=>{if(e.pointerType==='touch'&&touchDragRef.current){const from=touchDragRef.current;touchDragRef.current=null;const rect=e.currentTarget.getBoundingClientRect();const col=Math.max(0,Math.min(7,Math.floor((e.clientX-rect.left)/rect.width*8)));const row=Math.max(0,Math.min(7,Math.floor((e.clientY-rect.top)/rect.height*8)));const to=board[row*8+col];if(to&&to!==from){if(premoveInput)queuePremove(from,to);else if(game.moves({square:from,verbose:true}).some(m=>m.to===to))attemptMove(from,to);else chooseSquare(to);}return;}if(!arrowGesture||arrowGesture.pointerId!==e.pointerId)return;const rect=e.currentTarget.getBoundingClientRect();const col=Math.max(0,Math.min(7,Math.floor((e.clientX-rect.left)/rect.width*8)));const row=Math.max(0,Math.min(7,Math.floor((e.clientY-rect.top)/rect.height*8)));const to=board[row*8+col];if(to&&to!==arrowGesture.from){setBoardArrows(current=>current.some(a=>a.from===arrowGesture.from&&a.to===to)?current.filter(a=>!(a.from===arrowGesture.from&&a.to===to)):[...current,{from:arrowGesture.from,to}]);}setArrowGesture(null);}} onPointerCancel={()=>{touchDragRef.current=null;setArrowGesture(null);}}>{board.map(square=>{const piece=displayGame.get(square) as Piece,fi=files.indexOf(square[0]),rank=Number(square[1]),light=(fi+rank)%2===1,isSelected=selected===square,isTarget=targets.includes(square),isLast=displayLastMove?.from===square||displayLastMove?.to===square,isQueuedPremove=premove?.from===square||premove?.to===square,isPremoveTarget=premove?.to===square,isCheck=piece?.type==='k'&&piece.color===displayGame.turn()&&displayGame.isCheck();return <button key={square} role="gridcell" aria-label={square+(piece?' '+(piece.color==='w'?'beyaz':'siyah')+' '+piece.type:'')} className={'square '+(light?'light':'dark')+(isSelected?' selected':'')+(isLast?' last-move':'')+(isQueuedPremove?' premove-square':'')+(hintSquares.includes(square)?' hint-square':'')+(isCheck?' in-check':'')+(liveFeedbackEnabled&&!vsComputer&&liveFeedback?.from===square?' feedback-from':'')+(liveFeedbackEnabled&&!vsComputer&&liveFeedback?.to===square?' feedback-to':'')} onClick={()=>chooseSquare(square)} onDragOver={e=>{if(userSettings.movement!=='click')e.preventDefault();}} onDrop={e=>{if(userSettings.movement!=='click')onDrop(e,square);}}>{fi===(orientation==='w'?0:7)&&<span className="coordinate rank-coordinate">{rank}</span>}{((orientation==='w'&&rank===1)||(orientation==='b'&&rank===8))&&<span className="coordinate file-coordinate">{square[0]}</span>}{piece&&<span draggable={userSettings.movement!=='click'&&reviewPly===null&&!paused&&!finished&&(!thinking||premoveInput)&&(!vsComputer||game.turn()===humanColor||premoveInput)&&piece.color===(premoveInput?humanColor:game.turn())} onDragStart={e=>{if(reviewPly!==null||piece.color!==(premoveInput?humanColor:game.turn())||finished||paused||(thinking&&!premoveInput)||(vsComputer&&game.turn()!==humanColor&&!premoveInput)){e.preventDefault();return;}e.dataTransfer.setData('text/plain',square);setSelected(square);if(premoveInput){try{const fields=game.fen().split(' ');fields[1]=humanColor;setTargets(new Chess(fields.join(' ')).moves({square,verbose:true}).map(m=>m.to));}catch{setTargets([]);}}else setTargets(game.moves({square,verbose:true}).map(m=>m.to));}} className={'piece '+(piece.color==='w'?'white-piece':'black-piece')} onPointerDown={e=>{if(e.pointerType==='touch'&&userSettings.movement!=='click'&&reviewPly===null&&!paused&&!finished&&(!vsComputer||game.turn()===humanColor||premoveInput)&&piece.color===(premoveInput?humanColor:game.turn())){touchDragRef.current=square;setSelected(square);}}} onClick={e=>{e.stopPropagation();chooseSquare(square);}}>{glyphs[piece.color+piece.type]}</span>}{(isTarget||isPremoveTarget)&&<span className={'move-dot '+(piece?'capture-dot':'')+(isPremoveTarget?' premove-dot':'')}/>}</button>;})}</div>{(boardArrows.length>0||arrowGesture||engineSuggestionArrow||threatArrows.length>0)&&<svg className="board-arrow-layer" viewBox="0 0 8 8" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="veyra-arrow-head" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#e3b34f"/></marker><marker id="veyra-engine-arrow-head" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#70d6a2"/></marker><marker id="veyra-threat-arrow-head" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 Z" fill="#e87970"/></marker></defs>{[...boardArrows,...(arrowGesture&&arrowGesture.to!==arrowGesture.from?[{from:arrowGesture.from,to:arrowGesture.to}]:[])].map((arrow,index)=>{const a=board.indexOf(arrow.from),b=board.indexOf(arrow.to);return <line key={'manual-'+arrow.from+'-'+arrow.to+'-'+index} x1={a%8+.5} y1={Math.floor(a/8)+.5} x2={b%8+.5} y2={Math.floor(b/8)+.5} stroke="#e3b34f" strokeWidth=".15" strokeLinecap="round" markerEnd="url(#veyra-arrow-head)" opacity=".9"/>;})}{engineSuggestionArrow&&(()=>{const a=board.indexOf(engineSuggestionArrow.from),b=board.indexOf(engineSuggestionArrow.to);return <line x1={a%8+.5} y1={Math.floor(a/8)+.5} x2={b%8+.5} y2={Math.floor(b/8)+.5} stroke="#70d6a2" strokeWidth=".2" strokeLinecap="round" markerEnd="url(#veyra-engine-arrow-head)" opacity=".95"/>;})()}{threatArrows.map((arrow,index)=>{const a=board.indexOf(arrow.from),b=board.indexOf(arrow.to);return <line key={'threat-'+arrow.from+'-'+arrow.to+'-'+index} x1={a%8+.5} y1={Math.floor(a/8)+.5} x2={b%8+.5} y2={Math.floor(b/8)+.5} stroke="#e87970" strokeWidth=".14" strokeLinecap="round" markerEnd="url(#veyra-threat-arrow-head)" opacity=".85"/>;})}</svg>}
 {liveFeedbackEnabled&&!vsComputer&&liveFeedback&&<div className={'board-feedback-toast '+liveFeedback.status} role="status" aria-live="polite"><div className="board-feedback-heading"><b>{liveFeedback.label}</b><span>{liveFeedback.san}{liveFeedback.bestSan!=='—'?' · En iyi: '+liveFeedback.bestSan:''}</span></div><p>{liveFeedback.summary}</p>{liveFeedback.lossCp!==null&&<small>{Math.round(liveFeedback.lossCp)} cp kayıp · Derinlik {liveFeedback.depth}</small>}</div>}
 {promotion&&<div className="promotion-overlay"><div className="promotion-card"><b>Piyon hangi taşa dönüşsün?</b><div className="promotion-options">{(['q','r','b','n'] as const).map(type=><button key={type} onClick={()=>attemptMove(promotion.from,promotion.to,type)}>{glyphs[promotion.color+type]}</button>)}</div></div></div>}</div>
 <div className="player-strip"><div className="avatar light-avatar">♔</div><div className="player-meta"><b>{vsComputer&&humanColor==='w'?'Beyaz · SEN':vsComputer?'Beyaz · '+(coachMode?selectedCoach.name:'BİLGİSAYAR'):'Beyaz'} <span className="you-tag">{vsComputer?(humanColor==='w'?'OYUNCU':'RAKİP'):'OYUNCU 1'}</span></b><small>{displayGame.turn()==='w'?'Hamle sırası':'Yerel oyuncu'}</small></div><div className={'clock '+(displayGame.turn()==='w'&&history.length&&!paused?'clock-active':'')}>{preset.minutes?fmt(clocks.w):'—:—'}</div></div><div className="capture-tray"><span className="capture-label">ALINAN TAŞLAR</span><span className="captured-pieces">{capturedByWhite.map((move,index)=><span key={index}>{move.captured?glyphs['b'+move.captured]:''}</span>)}</span>{materialLead>0&&<b className="material-edge">+{materialLead}</b>}</div>
 </div><aside className="side-panel"><div className="panel-heading"><div><p className="eyebrow">CANLI OYUN</p><h2>Oyun paneli</h2></div><div className="game-panel-actions"><button className="fullscreen-button" type="button" onClick={toggleFullscreen} aria-label={fullscreen?'Tam ekrandan çık':'Tam ekran'} title={fullscreen?'Tam ekrandan çık':'Tam ekran'}><span>{fullscreen?'⤢':'⛶'}</span><b>{fullscreen?'KÜÇÜLT':'TAM EKRAN'}</b></button><span className="live-pill"><i/> {finished?'TAMAMLANDI':reviewPly!==null?'İNCELEME':paused?'DURAKLATILDI':'AKTİF'}</span></div></div>
 <div className="status-card"><span className="status-icon">♟</span><div><small>OYUN DURUMU</small><b>{status}</b></div></div>
  <section className="live-feedback-panel feedback-setting" aria-label="Hamle geri bildirimi ayarı">
   <label><input type="checkbox" checked={liveFeedbackEnabled&&!vsComputer} disabled={vsComputer} onChange={event=>{const enabled=event.target.checked;setLiveFeedbackEnabled(enabled);try{localStorage.setItem('veyra-live-move-feedback-v1',String(enabled));}catch{}if(!enabled){stopLiveFeedback();pendingLiveFeedbackRef.current=null;setLiveFeedback(null);}}}/> <b>Hamle geri bildirimini tahtada göster</b></label>
   <small>{vsComputer?'Bot ve eğitmen maçlarında hamle geri bildirimi haksız motor yardımı sayıldığı için kapalıdır. Maç sonrası Oyun İncelemesi kullanılabilir.':'Motor değerlendirmesi, hamle etiketi ve kısa açıklama doğrudan tahta üzerinde görünür.'}</small>
  </section>
 <div className="time-controls"><label htmlFor="opponent-mode">OYUN MODU</label><select id="opponent-mode" value={vsComputer?(coachMode?'coach':'computer'):'local'} onChange={e=>{if(userSettings.confirmModeChanges&&history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Oyun modunu değiştirmek mevcut oyunu kapatacak. Devam edilsin mi?'))return;setRivalLeagueMatch(false);resetLiveFeedback();setAssistedGame(userSettings.showEngineArrows||userSettings.showThreatArrows);evalAnalyzedFenRef.current='';cancelAnalysisWorkers();setReviewPly(null);setReviewMoves([]);setReviewBaseFen('');setPuzzleMode(false);setPuzzleSolved(false);setPromotion(null);const enabled=e.target.value!=='local';setCoachMode(e.target.value==='coach');setVsComputer(enabled);setThinking(false);setCoachFeedback('Yeni eğitmen maçı başladı. Hamlelerini birlikte inceleyelim.');setOrientation(enabled?humanColor:'w');gameStartFenRef.current=new Chess().fen();setGame(new Chess());setHistory([]);setSelected(null);setTargets([]);setLastMove(null);setFlagged(null);setPaused(false);setClocks({w:preset.minutes*60000,b:preset.minutes*60000});setNotice('Yeni oyun başladı.');}}><option value="local">İki kişi · Aynı cihaz</option><option value="computer">Bilgisayara karşı</option><option value="coach">Eğitmenle oyna</option></select></div>
 {vsComputer&&<><div className="time-controls"><label htmlFor="human-side">SENİN RENGİN</label><select id="human-side" value={humanColor} onChange={e=>{if(userSettings.confirmModeChanges&&history.length&&!game.isGameOver()&&!flagged&&!puzzleMode&&!window.confirm('Rengini değiştirmek mevcut oyunu kapatacak. Devam edilsin mi?'))return;resetLiveFeedback();cancelAnalysisWorkers();setReviewPly(null);setReviewMoves([]);setReviewBaseFen('');setPuzzleMode(false);setPuzzleSolved(false);setPromotion(null);const color=e.target.value as Color;setAssistedGame(userSettings.showEngineArrows||userSettings.showThreatArrows);evalAnalyzedFenRef.current='';setHumanColor(color);setOrientation(color);gameStartFenRef.current=new Chess().fen();setGame(new Chess());setHistory([]);setLastMove(null);setFlagged(null);setPaused(false);setClocks({w:preset.minutes*60000,b:preset.minutes*60000});setNotice('Yeni bilgisayar maçı hazır.');}}><option value="w">Beyaz</option><option value="b">Siyah</option></select></div><div className="bot-selector">
 <div className="bot-selector-heading"><span>{coachMode?"✦":"♚"}</span><div><b>{coachMode?"VEYRA COACHES":"BOT ARENASI"}</b><small>{coachMode?"Eğitmenini seç ve birlikte çalış":"Tarzını seç, maça başla"}</small></div><strong>{coachMode?"4 EĞİTMEN":"50 BOT"}</strong></div>
 <div className="opponent-mode-switch"><button type="button" className={!coachMode?"active":""} onClick={()=>{setCoachMode(false);setCoachFeedback("Bot rakibin hazır.");}}>Botlar</button><button type="button" className={coachMode?"active":""} onClick={()=>{setCoachMode(true);setCoachFeedback("Eğitmenin hazır. İlk hamleni yap.");}}>Eğitmenler</button></div><div className="coach-settings-toggle-row"><button type="button" className="coach-settings-toggle" style={{border:'1px solid #496354',borderRadius:10,padding:'9px 12px',background:'#1a2a21',color:'#f3f5f0',fontWeight:750,cursor:'pointer'}} onClick={()=>setCoachSettingsOpen(open=>!open)} aria-expanded={coachSettingsOpen}>⚙ Tavsiye ve tehdit okları · {coachSettingsOpen?'Açık ayarlar':'Ayarlar'}</button></div>{coachSettingsOpen&&<div className="coach-settings"><label><input type="checkbox" checked={userSettings.showEngineArrows} onChange={e=>{const enabled=e.target.checked,prefs={...userSettings,showEngineArrows:enabled};saveSettings(prefs);setUserSettings(prefs);if(enabled){setAssistedGame(true);evalAnalyzedFenRef.current='';}}}/> Motorun en iyi hamle tavsiye oku</label><label><input type="checkbox" checked={userSettings.showThreatArrows} onChange={e=>{const enabled=e.target.checked,prefs={...userSettings,showThreatArrows:enabled};saveSettings(prefs);setUserSettings(prefs);if(enabled)setAssistedGame(true);}}/> Rakibin tehdit okları</label>{coachMode&&<label><input type="checkbox" checked={showCoachFeedback} onChange={e=>setShowCoachFeedback(e.target.checked)}/> Hamle sonrası eğitmen açıklamaları</label>}<small>Bu oklar açıkken maç yardımlı sayılır: üç yıldız/taç ödülünün tamamı devre dışı kalır. Ayarı kapatmak, başlamış maçın ödül durumunu geri getirmez.</small></div>}<label className="eval-option"><input type="checkbox" checked={evalBarEnabled} onChange={e=>{if(e.target.checked&&!evalBarPaid){if(crownBalance<1){setNotice('Değerlendirme çubuğunu açmak için 1 taç gerekiyor.');return;}const spent=crownsSpentRef.current+1;crownsSpentRef.current=spent;setCrownsSpent(spent);setEvalBarPaid(true);try{localStorage.setItem('veyra-crowns-spent-v1',String(spent));localStorage.setItem('veyra-eval-bar-paid-v1','true');}catch{}setNotice('Stockfish değerlendirme çubuğu açıldı · 1 taç harcandı.');}setEvalBarEnabled(e.target.checked);if(e.target.checked&&vsComputer)setAssistedGame(true);if(!e.target.checked)setNotice('Değerlendirme çubuğu kapatıldı.');}}/> <span>Stockfish değerlendirme çubuğu <small>{evalBarPaid?'1 taç harcandı':'Açmak için 1 taç'}</small></span></label>
 {coachMode?<><label htmlFor="coach-profile">EĞİTMEN PROFİLİ</label><select id="coach-profile" value={selectedCoachId} onChange={e=>setSelectedCoachId(e.target.value)}>{COACH_PROFILES.map(coach=><option key={coach.id} value={coach.id}>{coach.name} · ≈{coach.rating}</option>)}</select><div className="bot-profile-card"><span className="bot-avatar">{selectedCoach.avatar}</span><div><b>{selectedCoach.name}</b><small>Yaklaşık güç {selectedCoach.rating} · {selectedCoach.group}</small><em>{selectedCoach.style}</em></div></div><p className="bot-description">{selectedCoach.description}</p><div className="coach-feedback-card"><div className="coach-feedback-heading"><b>✦ EĞİTMENİNİN NOTU</b></div>{showCoachFeedback&&<p>{coachFeedback}</p>}<div className="coach-feedback-actions"><button type="button" onClick={requestHint} disabled={finished||thinking||hinting||analyzing||reviewRunning}>✦ İpucu al</button><button type="button" onClick={undo} disabled={!history.length||finished}>↶ Hamleyi geri al</button></div><small>Bu eğitmen profilleri Stockfish rakibini öğretici yorumlarla birleştirir. Hamle açıklamaları kural tabanlıdır; motorun resmî hamle sınıflandırması değildir.</small></div><Suspense fallback={<div className="coach-feedback-card">Eğitmen profili yükleniyor…</div>}><OpponentCompanion mode="coach" profile={selectedCoach} fen={game.fen()} wins={archive.filter(item=>item.botId===selectedCoachId&&item.outcome==='win').length} crowns={assistedGame||userSettings.showEngineArrows||userSettings.showThreatArrows?0:Math.min(3,archive.filter(item=>item.botId===selectedCoachId&&item.outcome==='win'&&!item.assisted).length)} /></Suspense></>:<><label htmlFor="bot-profile">RAKİP PROFİLİ</label><select id="bot-profile" value={selectedBotId} disabled={rivalLeagueMatch} onChange={e=>setSelectedBotId(e.target.value)}>{BOT_GROUPS.map(group=><optgroup key={group} label={group}>{ALL_BOTS.filter(bot=>bot.group===group).map(bot=><option key={bot.id} value={bot.id}>{bot.name} · ≈{bot.rating}</option>)}</optgroup>)}</select><div className="bot-profile-card"><span className="bot-avatar">{selectedBot.avatar}</span><div><b>{selectedBot.name}</b><small>Yaklaşık güç {selectedBot.rating} · {selectedBot.group}</small><em>{selectedBot.style}</em><div className="bot-crown-progress" aria-label={`${selectedBotWins} galibiyet, ${crownBalance} kullanılabilir taç`}><span className="bot-crowns">{[0,1,2].map(index=><span key={index} className={index<selectedBotCrowns?'earned':''}>♛</span>)}</span><small>{selectedBotWins} galibiyet · ♛ {crownBalance} kullanılabilir taç</small></div></div></div><p className="bot-description">{selectedBot.description}</p><p className="bot-disclaimer">Puanlar ölçülmüş Elo değildir. 50 profil özgün isim ve oyun tarzları kullanır; hepsi Stockfish 19 Lite motoruyla oynar. Zorluk, motor beceri seviyesi ve sınırlı düşünme süresiyle yaklaşık ayarlanır. Gerçek oyuncu veya Chess.com botu taklidi değildir.</p><label className="human-style-toggle"><input type="checkbox" checked={humanStyleMode} onChange={event=>{const enabled=event.target.checked;setHumanStyleMode(enabled);try{localStorage.setItem('veyra-human-style-mode-v1',String(enabled));}catch{/* optional preference */}}}/> İnsanî hamle çeşitliliği · deneysel</label><small className="human-style-note">Stockfish'in en iyi birkaç yasal aday hamlesi arasından seviyeye göre seçim yapar. Gerçek insan verisi veya Maia modeli değildir.</small><Suspense fallback={<div className="bot-profile-card">Rakip profili yükleniyor…</div>}><OpponentCompanion mode="bot" profile={selectedBot} fen={game.fen()} wins={selectedBotWins} crowns={selectedBotCrowns} /></Suspense></>}
 </div></>}
 {puzzleMode?<div className="training-card puzzle-active" id="training-hub"><div className="training-heading"><span>♟</span><div><b>TAKTİK ANTRENMANI</b><small>Bulmaca {puzzleIndex+1} / {PUZZLES.length} · {PUZZLES[puzzleIndex].theme}</small></div></div><p>{puzzleSolved?PUZZLES[puzzleIndex].explanation:'Beyazın hamlesi. Tek hamlede matı bulabilir misin?'}</p><div className="training-actions">{puzzleSolved&&<button onClick={()=>startPuzzle((puzzleIndex+1)%PUZZLES.length)}>Sonraki bulmaca →</button>}<button className="training-quiet" onClick={exitPuzzle}>Antrenmandan çık</button></div></div>:<div className="training-card" id="training-hub"><div className="training-heading"><span>♟</span><div><b>ANTRENMAN MERKEZİ</b><small>Hesaplama becerini geliştir</small></div></div><button className="daily-puzzle-button" onClick={()=>startPuzzle(dailyPuzzleIndex)}>✦ Günün bulmacası · {PUZZLES[dailyPuzzleIndex].difficulty} · {PUZZLES[dailyPuzzleIndex].rating}</button><div className="puzzle-list">{PUZZLES.map((p,i)=><button key={p.title} onClick={()=>startPuzzle(i)}><span><b>{p.title}</b><small>{p.theme} · {p.difficulty} · {p.rating} puan</small></span><strong>Çöz →</strong></button>)}</div><details className="lesson-details"><summary>Mini dersler · Satranç temelleri</summary><div><b>1. Çatal</b><p>Tek bir taşın aynı anda iki veya daha fazla rakip taşa saldırmasıdır. At çatalları özellikle etkilidir.</p><b>2. Açmaz</b><p>Bir taşın hareket etmesi hâlinde arkasındaki daha değerli taşın veya şahın saldırıya açık kalmasıdır.</p><b>3. Açık hat</b><p>Önünde piyon bulunmayan dikey hatları kale ve vezirlerle kullanarak baskı kur.</p></div></details><details className="lesson-details" id="opening-guide"><summary>Açılış rehberi · temel sistemler</summary><div><b>İtalyan Açılışı</b><p>1. e4 e5 2. Af3 Ac6 3. Fc4. Merkez ve hızlı gelişim hedeflenir.</p><b>Londra Sistemi</b><p>1. d4 ve ardından Ff4. Sağlam, plan odaklı bir beyaz düzenidir.</p><b>Sicilya Savunması</b><p>1. e4 c5. Siyah merkezde asimetrik oyun ve karşı oyun arar.</p></div></details><details className="lesson-details" id="opening-explorer"><summary>Açılış gezgini · ECO tanıma</summary><div className="opening-explorer-result"><b>{matchedOpening?matchedOpening.name:'Henüz tanınan bir açılış yok'}</b><span>{matchedOpening?matchedOpening.eco:'İlk hamlelerden sonra açılış otomatik tanınır.'}</span><p>{matchedOpening?matchedOpening.idea:'Merkez piyonlarını sürerek veya taş geliştirerek oyuna başla.'}</p>{matchedOpening&&<><small>Önerilen devam: {matchedOpening.next.join(' · ')}</small><small>Tanıma: oynanan SAN hamlelerinin açılış dizisiyle eşleşmesi</small></>}</div><div className="opening-reference-list">{OPENINGS.map(opening=><div key={opening.eco+opening.name}><b>{opening.name}</b><small>{opening.eco} · {opening.moves.join(' ')}</small></div>)}</div></details></div>}
 <div className="time-controls"><label htmlFor="time-control">SÜRE KONTROLÜ</label><select id="time-control" value={timePreset} onChange={e=>changePreset(Number(e.target.value))}>{presets.map((p,i)=><option key={p.label} value={i}>{p.label}</option>)}</select></div>
<div className="time-controls"><label htmlFor="board-theme">TAHTA TEMASI</label><select id="board-theme" value={boardTheme} onChange={e=>{const value=e.target.value as AppSettings['boardTheme'];setBoardTheme(value);const prefs={...loadSettings(),boardTheme:value};saveSettings(prefs);setUserSettings(prefs);}}><option value="forest">Orman</option><option value="classic">Klasik</option><option value="blue">Okyanus</option><option value="walnut">Ceviz</option><option value="marble">Mermer</option><option value="royal">Kraliyet</option><option value="dusk">Alacakaranlık</option></select></div>
 <div className="controls"><button className="primary-button" onClick={newGame}><span>＋</span> Yeni oyun</button><button className="secondary-button" onClick={navigateToQuickMatch}>⚡ Hızlı eşleştirme</button>{premove&&<div className="premove-status"><span>Ön hamle: {premove.from} → {premove.to}</span><button type="button" onClick={()=>{setPremove(null);setSelected(null);setTargets([]);setNotice('Ön hamle iptal edildi.');}}>Ön hamleyi iptal et</button></div>}<div className="control-row"><button onClick={undo} disabled={!history.length||finished||reviewPly!==null}>↶ <span>Geri al</span></button><button onClick={()=>{setOrientation(o=>o==='w'?'b':'w');setSelected(null);setTargets([]);}}>⇅ <span>Tahtayı çevir</span></button></div><div className="control-row"><button onClick={()=>{setPaused(p=>!p);setNotice(paused?'Saat devam ediyor.':'Saat duraklatıldı.');}} disabled={!history.length||finished||!preset.minutes}>{paused?'▶':'Ⅱ'} <span>{paused?'Devam et':'Duraklat'}</span></button><button onClick={exportPgn} disabled={!history.length}>⇩ <span>PGN indir</span></button></div><div className="control-row"><button onClick={()=>setShowImport(v=>!v)}>＋ <span>PGN içe aktar</span></button><button onClick={loadSaved}>▣ <span>Kaydı yükle</span></button></div><div className="control-row"><button onClick={requestHint} disabled={finished||paused||thinking||hinting||analyzing||reviewRunning||puzzleMode||(vsComputer&&game.turn()!==humanColor)}>✦ <span>{hinting?"İpucu aranıyor…":`Hamle ipucu · ♛ ${crownBalance}`}</span></button><button onClick={copyFen}>⌗ <span>FEN kopyala</span></button></div><div className="control-row"><button onClick={()=>{const value=!soundEnabled;setSoundEnabled(value);const prefs={...loadSettings(),moveSounds:value};saveSettings(prefs);setUserSettings(prefs);}} aria-pressed={soundEnabled}>♫ <span>Ses: {soundEnabled?"Açık":"Kapalı"}</span></button><span className="engine-note">Stockfish 19 Lite · WASM</span></div>{!vsComputer&&<div className="control-row"><button className="analysis-trigger" onClick={analyzePosition} disabled={analyzing||hinting||reviewRunning||thinking||promotion!==null||puzzleMode}>⌕ <span>{analyzing?"Konum analiz ediliyor…":"Stockfish ile analiz et"}</span></button></div>}<div className="control-row"><button className="analysis-trigger" onClick={analyzeFullGame} disabled={reviewRunning||hinting||thinking||analyzing||puzzleMode||!history.length}>▤ <span>{reviewRunning?`Oyun inceleniyor… ${reviewProgress}%`:"Tüm oyunu incele"}</span></button></div><div className="shortcut-hint">Kısayollar: <kbd>N</kbd> yeni oyun · <kbd>U</kbd> geri al · <kbd>F</kbd> tahtayı çevir · <kbd>H</kbd> ipucu · <kbd>Space</kbd> duraklat</div></div>
 {reviewRunning&&<div className="review-report"><div className="analysis-heading"><div><b>OYUN İNCELEMESİ</b><small>Yerel motor · {reviewProgress}% tamamlandı</small></div></div><div className="review-progress"><span style={{width:reviewProgress+'%'}}/></div><p>Her hamle, aynı konumdaki en iyi bulunan hamleyle karşılaştırılıyor.</p></div>}
 {reviewReport&&<div className="review-report"><div className="analysis-heading"><div><b>OYUN RAPORU</b><small>{reviewReport.entries.length} yarım hamle · {reviewReport.nodes.toLocaleString('tr-TR')} arama düğümü</small></div><button onClick={()=>setReviewReport(null)}>Kapat</button></div><div className="review-summary"><div><small>TAHMİNİ DOĞRULUK</small><b>{reviewReport.entries.length?Math.round(reviewReport.entries.reduce((n,e)=>n+e.accuracy,0)/reviewReport.entries.length)+'%':'—'}</b></div><div><small>EN İYİ HAMLE</small><b>{reviewReport.entries.filter(e=>e.label==='En iyi').length}</b></div><div><small>HATA / BÜYÜK HATA</small><b>{reviewReport.entries.filter(e=>['Hafif hata','Hata','Büyük hata','Ciddi hata'].includes(e.label)).length}</b></div><div><small>KAÇAN FIRSAT</small><b>{reviewReport.entries.filter(e=>e.label==='Kaçırılan fırsat').length}</b></div></div><div className="phase-performance"><b>OYUN EVRELERİNE GÖRE GELİŞİM</b><div className="phase-performance-grid">{(['Açılış','Oyun ortası','Oyun sonu'] as const).map(phase=>{const entries=reviewReport.entries.filter(entry=>entry.phase===phase);const avg=entries.length?Math.round(entries.reduce((sum,entry)=>sum+entry.loss,0)/entries.length):null;const quality=avg===null?null:Math.max(0,100-Math.round(avg/15));return <div key={phase}><small>{phase.toUpperCase()}</small><strong>{quality===null?'—':quality+'/100'}</strong><span>{entries.length?entries.length+' yarım hamle · ort. '+avg+' cp kayıp':'Bu evrede hamle yok'}</span></div>;})}</div><p>Bu evre skorları mevcut hızlı yerel motorun yaklaşık hamle kaybından hesaplanır; resmî doğruluk puanı değildir.</p></div><div className="review-chart-wrap"><div className="review-chart-title">Konum değerlendirmesi · Beyaz perspektifi</div><svg className="review-chart" viewBox="0 0 300 100" role="img" aria-label="Hamleler boyunca konum değerlendirmesi"><line x1="0" y1="50" x2="300" y2="50" stroke="currentColor" strokeOpacity=".25" strokeDasharray="4 4"/><polyline fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={reviewReport.entries.map((e,i)=>{const x=reviewReport.entries.length<=1?150:i/(reviewReport.entries.length-1)*300;const y=50-Math.max(-800,Math.min(800,e.evalWhite))/800*44;return x.toFixed(1)+','+y.toFixed(1);}).join(' ')}/></svg><div className="review-chart-legend"><span>Siyah üstün</span><span>Dengeli</span><span>Beyaz üstün</span></div></div><div className="review-move-list">{reviewReport.entries.map(entry=><div className="review-move-row" key={entry.ply}><span className="review-ply">{Math.ceil(entry.ply/2)}{entry.color==='w'?'.':'…'}</span><b>{entry.san}</b><span className="review-classification">{entry.label}</span><small>En iyi bulunan: {entry.bestSan} · kayıp ~{Math.round(entry.loss)} cp · tahmini doğruluk {Math.round(entry.accuracy)}%</small></div>)}</div><p className="analysis-disclaimer">Bu rapor Veyra'nın yerel arama motoruyla üretilir. Doğruluk hesabı Lichess'in kazanma şansı yaklaşımından esinlenen yaklaşık bir metriktir; motor araması ve derinliği aynı değildir. Resmî Chess.com veya Lichess puanı değildir.</p></div>}
 {analysis&&!vsComputer&&<div className="analysis-panel"><div className="analysis-heading"><div><b>ANALİZ TAHTASI</b><small>Stockfish 19 Lite WASM · {analysis.depth} derinlik · {analysis.nodes.toLocaleString('tr-TR')} düğüm</small></div><button onClick={()=>{setAnalysis(null);setHintSquares([]);}}>Kapat</button></div><div className="evaluation-row"><strong>{analysis.mate!==undefined?(analysis.mate>0?'Mat +':'Mat −')+Math.abs(analysis.mate):((analysis.score>=0?'+':'')+(analysis.score/100).toFixed(2))}</strong><span>{analysis.score>35?'Beyaz üstün':analysis.score< -35?'Siyah üstün':'Dengeli konum'} · hamle sırasına göre değil, beyaz bakış açısından</span></div><div className="analysis-lines">{analysis.candidates.map((candidate,index)=><div className="analysis-line" key={candidate.from+candidate.to}><span className="analysis-rank">{index+1}</span><b>{candidate.san}</b><span className="analysis-score">{Math.abs(candidate.score)>=30000?'Mat':(candidate.score>=0?'+':'')+(candidate.score/100).toFixed(2)}</span><small>{candidate.pv.join(' ')||candidate.san}</small><button onClick={()=>{const next=new Chess(displayGame.fen());try{const move=next.move({from:candidate.from,to:candidate.to,...(candidate.promotion?{promotion:candidate.promotion}:{})});if(move)refresh(next,{from:move.from as Square,to:move.to as Square},move.color);}catch{setNotice('Önerilen hamle artık yasal değil.');}}}>Hamleyi oyna</button></div>)}</div><p className="analysis-disclaimer">Bu analiz Stockfish 19 Lite WASM tarafından cihazında üretilir. Bilgisayar rakibi ve konum analizi Stockfish kullanır; tam oyun raporu hâlâ hızlı yerel motordur.</p></div>}
 {showImport&&<div className="import-panel"><label htmlFor="pgn-input">PGN metnini yapıştır</label><textarea id="pgn-input" value={pgnText} onChange={e=>setPgnText(e.target.value)} placeholder={'[Event "Friendly Match"]\n\n1. e4 e5 2. Nf3 Nc6'}/><button onClick={importPgn} disabled={!pgnText.trim()}>Oyunu yükle</button></div>}
 <div className="moves-section"><div className="section-title"><h3>Hamle geçmişi</h3><span>{history.length} yarım hamle</span></div><div className="moves-list">{reviewPly!==null&&<div className="review-toolbar"><b>OYUN İNCELEMESİ · {reviewPly}/{reviewMoves.length}</b><div className="review-stepper"><button onClick={()=>setReviewPly(0)} disabled={reviewPly===0}>|◀</button><button onClick={()=>setReviewPly(p=>Math.max(0,(p??0)-1))} disabled={reviewPly===0}>◀</button><button onClick={()=>setReviewPly(p=>Math.min(reviewMoves.length,(p??0)+1))} disabled={reviewPly===reviewMoves.length}>▶</button><button onClick={()=>setReviewPly(reviewMoves.length)} disabled={reviewPly===reviewMoves.length}>▶|</button></div><button className="review-return" onClick={()=>setReviewPly(null)}>Oyuna dön</button></div>}{rows.length?<table><tbody>{rows.map(row=><tr key={row.number}><td>{row.number}.</td><td><button className={'move-jump '+(reviewPly===row.number*2-1?'move-current':'')} onClick={()=>setReviewPly(row.number*2-1)}>{row.white}</button></td><td>{row.black?<button className={'move-jump '+(reviewPly===row.number*2?'move-current':'')} onClick={()=>setReviewPly(row.number*2)}>{row.black}</button>:'…'}</td></tr>)}</tbody></table>:<div className="empty-moves"><span>♙</span><b>İlk hamleni yap</b><small>Hamlelerin burada listelenecek.</small></div>}</div></div>
 <div className="archive-card" id="archive"><div className="section-title"><h3>Oyun arşivi</h3><span>Son {Math.min(8,archive.length)} maç · {archive.length} toplam</span></div>{archive.length?<><div className="archive-list">{archive.slice(0,8).map(item=><button key={item.id} onClick={()=>openArchivedGame(item.pgn,item.flagged)}><span><b>{item.result}</b><small>{item.date} · {Math.ceil(item.moves/2)} hamle</small></span><strong>İncele →</strong></button>)}</div>{archive.length>8&&<button className="archive-open-all" onClick={()=>navigateToPage('records')}>Tüm arşivi aç · {archive.length} maç →</button>}</>:<div className="archive-empty">Henüz tamamlanmış oyun yok. Bir maç bitirdiğinde kayıtların burada görünecek.</div>}</div>
 <div className="notation-tip"><span>✦</span><p>{notice} · Otomatik kayıt açık.</p></div></aside>{showGameResult&&<GameEndOverlay kind={gameResultKind} title={gameResultTitle} description={gameResultDescription} animated={userSettings.animations&&userSettings.resultAnimations&&!userSettings.reducedMotion} onDismiss={()=>setResultDismissed(true)} onNewGame={newGame} onReview={()=>{setResultDismissed(true);analyzeFullGame();}}/>}</section>}
 </div></div>
 <footer><span>© 2026 VEYRA CHESS</span><span>♞ <b>OYUNUNU GELİŞTİR.</b></span><span>SÜRÜM · 0.28.0</span></footer></main></>;
}