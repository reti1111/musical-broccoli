import { useMemo, useState } from 'react';
import { loadSettings, saveSettings, type AppSettings } from './settingsStore';
import './social.css';

type GameRecord={id:number;outcome?:'win'|'loss'|'draw';pgn:string;moves:number;mode?:string};
type Award={id:string;title:string;description:string;category:'Oyunlar'|'Zaferler'|'Ustalık'|'Koleksiyon';goal:number;reward?:{label:string;board:AppSettings['boardTheme']};secret?:boolean;test:(games:GameRecord[])=>number};
const AWARDS:Award[]=[
 {id:'first-game',title:'İlk Hamle',description:'İlk oyununu arşivle.',category:'Oyunlar',goal:1,test:g=>g.length,reward:{label:'Ceviz tahtası',board:'walnut'}},
 {id:'ten-games',title:'Isınma Turu',description:'10 oyun tamamla.',category:'Oyunlar',goal:10,test:g=>g.length,reward:{label:'Okyanus tahtası',board:'blue'}},
 {id:'twenty-five-games',title:'Düzenli Oyuncu',description:'25 oyun tamamla.',category:'Oyunlar',goal:25,test:g=>g.length,reward:{label:'Mermer tahtası',board:'marble'}},
 {id:'fifty-games',title:'Arena Müdavimi',description:'50 oyun tamamla.',category:'Oyunlar',goal:50,test:g=>g.length,reward:{label:'Kraliyet tahtası',board:'royal'}},
 {id:'hundred-games',title:'Yüz Oyun Kulübü',description:'100 oyun tamamla.',category:'Oyunlar',goal:100,test:g=>g.length,reward:{label:'Alacakaranlık tahtası',board:'dusk'}},
 {id:'first-win',title:'İlk Zafer',description:'İlk galibiyetini al.',category:'Zaferler',goal:1,test:g=>g.filter(x=>x.outcome==='win').length},
 {id:'ten-wins',title:'Kazanan Alışkanlık',description:'10 galibiyet kazan.',category:'Zaferler',goal:10,test:g=>g.filter(x=>x.outcome==='win').length},
 {id:'twenty-five-wins',title:'Zafer Koleksiyoncusu',description:'25 galibiyet kazan.',category:'Zaferler',goal:25,test:g=>g.filter(x=>x.outcome==='win').length},
 {id:'fifty-wins',title:'Yarım Yüzlük',description:'50 galibiyet kazan.',category:'Zaferler',goal:50,test:g=>g.filter(x=>x.outcome==='win').length},
 {id:'first-draw',title:'Dengeli Oyun',description:'İlk beraberliğini yap.',category:'Ustalık',goal:1,test:g=>g.filter(x=>x.outcome==='draw').length},
 {id:'ten-draws',title:'Barış Ustası',description:'10 beraberlik tamamla.',category:'Ustalık',goal:10,test:g=>g.filter(x=>x.outcome==='draw').length},
 {id:'first-mate',title:'Mat Sanatı',description:'Bir oyunu mat ile bitir.',category:'Ustalık',goal:1,test:g=>g.filter(x=>/#/.test(x.pgn)).length},
 {id:'long-game',title:'Maratoncu',description:'En az 40 hamlelik bir oyun tamamla.',category:'Ustalık',goal:1,test:g=>g.some(x=>x.moves>=40)?1:0},
 {id:'external-archive',title:'Gezgin Arşivci',description:'Bağlı platformlarından bir oyunu arşive aktar.',category:'Koleksiyon',goal:1,test:g=>g.filter(x=>x.mode==='external').length},
 {id:'ten-external',title:'Çift Platform',description:'10 dış platform oyununu arşivle.',category:'Koleksiyon',goal:10,test:g=>g.filter(x=>x.mode==='external').length},
];
const CATEGORIES=['Tümü','Oyunlar','Zaferler','Ustalık','Koleksiyon'] as const;
export default function AwardsCenter({games,onBack}:{games:GameRecord[];onBack:()=>void}){
 const [category,setCategory]=useState<typeof CATEGORIES[number]>('Tümü');
 const [filter,setFilter]=useState<'all'|'earned'|'locked'|'rewards'>('all');
 const [notice,setNotice]=useState('');
 const items=useMemo(()=>AWARDS.map(award=>{const progress=Math.min(award.goal,award.test(games));return {...award,progress,earned:progress>=award.goal};}),[games]);
 const earned=items.filter(x=>x.earned).length;
 const shown=items.filter(x=>(category==='Tümü'||x.category===category)&&(filter==='all'||(filter==='earned'&&x.earned)||(filter==='locked'&&!x.earned)||(filter==='rewards'&&!!x.reward)));
 function equip(board:AppSettings['boardTheme'],label:string){const prefs={...loadSettings(),boardTheme:board};saveSettings(prefs);setNotice(label+' etkinleştirildi. Oyun tahtanda kullanıma hazır.');}
 return <main className="awards-shell">
  <header className="awards-header"><div><p className="awards-kicker">VEYRA CHESS · KOLEKSİYON</p><h1>Ödüller <em>merkezi.</em></h1><p>Oynadıkça ilerle, başarılarını topla ve açtığın kozmetik ödülleri tahtana uygula.</p></div><button onClick={onBack}>← Geri</button></header>
  <section className="awards-overview"><div className="awards-trophy">🏆</div><div><small>KOLEKSİYON İLERLEMESİ</small><strong>{earned} / {items.length}</strong><span>ödül kazanıldı</span></div><div className="awards-progress"><i style={{width:(earned/items.length*100)+'%'}}/></div></section>
  {notice&&<p className="awards-notice" role="status">{notice}</p>}
  <div className="awards-filters">{CATEGORIES.map(x=><button key={x} className={category===x?'active':''} onClick={()=>setCategory(x)}>{x}</button>)}</div>
  <div className="awards-subfilters">{([{id:'all',label:'Tüm ödüller'},{id:'earned',label:'Kazanılanlar'},{id:'locked',label:'Kilitli'},{id:'rewards',label:'Ekipman ödülleri'}] as const).map(x=><button key={x.id} className={filter===x.id?'active':''} onClick={()=>setFilter(x.id)}>{x.label}</button>)}</div>
  <section className="awards-grid">{shown.map(award=><article key={award.id} className={'award-card '+(award.earned?'earned':'locked')}>
   <div className="award-card-top"><span className="award-icon">{award.earned?'🏅':'🔒'}</span><span className={award.earned?'award-state earned':'award-state'}>{award.earned?'KAZANILDI':'KİLİTLİ'}</span></div>
   <div><small>{award.category.toUpperCase()}</small><h2>{award.title}</h2><p>{award.description}</p></div>
   <div className="award-progress-label"><span>İlerleme</span><b>{award.progress} / {award.goal}</b></div><div className="award-progress-track"><i style={{width:(award.progress/award.goal*100)+'%'}}/></div>
   {award.reward&&<div className="award-reward"><span>🎁 {award.reward.label}</span>{award.earned?<button onClick={()=>equip(award.reward!.board,award.reward!.label)}>Tahtaya uygula</button>:<small>Ödül kazanılınca açılır</small>}</div>}
  </article>)}</section>
  {!shown.length&&<div className="awards-empty">Bu filtrede henüz ödül yok. Oyunlarına devam et! ♟</div>}
  <p className="awards-footnote">İlerleme şu anda bu cihazdaki Veyra oyun arşivinden hesaplanır. Bulutlar arası ödül senkronizasyonu henüz etkin değil. Ödül adları ve görselleri Veyra’ya özgüdür.</p>
 </main>;
}
