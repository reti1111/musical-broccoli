type VariantId='chess960'|'crazyhouse'|'kingofthehill'|'3check'|'atomic'|'antichess'|'horde'|'racingkings';

const variants:{id:VariantId;name:string;tag:string;description:string;icon:string;goal:string}[]=[
 {id:'chess960',name:'Chess960',tag:'Rastgele başlangıç',description:'Arka sıradaki taşların dizilişi her oyunda değişir.',icon:'🎲',goal:'Rakibin şahını mat et.'},
 {id:'crazyhouse',name:'Crazyhouse',tag:'Taş bırakma',description:'Aldığın taşlar renk değiştirir ve tekrar tahtaya bırakılabilir.',icon:'♜',goal:'Rakibin şahını mat et.'},
 {id:'kingofthehill',name:'King of the Hill',tag:'Merkezi ele geçir',description:'Şahını dört merkez karesinden birine ulaştırarak kazan.',icon:'♔',goal:'Şahını d4, e4, d5 veya e5 karelerinden birine getir.'},
 {id:'3check',name:'3-Check',tag:'Üç şah',description:'Rakip şahı üçüncü kez şah çekerek oyunu kazan.',icon:'＋',goal:'Rakip şahı üçüncü kez şah altında bırak.'},
 {id:'atomic',name:'Atomic',tag:'Patlayan taşlar',description:'Taş alma hamleleri çevresindeki taşları da etkiler.',icon:'✹',goal:'Rakip şahını patlama tehdidiyle mat et.'},
 {id:'antichess',name:'Antichess',tag:'Taşlarını kaybet',description:'Taş almak zorunludur; tüm taşlarını ilk bitiren kazanır.',icon:'♟',goal:'Tüm taşlarını ilk bitiren ol.'},
 {id:'horde',name:'Horde',tag:'Piyon ordusu',description:'Bir taraf büyük bir piyon ordusuyla diğer tarafa karşı oynar.',icon:'♟',goal:'Piyon ordusuyla rakip şahı mat et veya savunmacı taraf olarak hayatta kal.'},
 {id:'racingkings',name:'Racing Kings',tag:'Yarış',description:'Şahını rakibinden önce son sıraya ulaştır.',icon:'♚',goal:'Şahını önce sekizinci sıraya ulaştır.'}
];

export default function VariantCenter({onSelect}:{onSelect:(variant:VariantId)=>void}){
 return <main className="app-shell variant-center-shell">
  <header className="study-topbar"><a className="brand" href="#/variants" onClick={e=>e.preventDefault()}><span className="brand-mark">♞</span><span>CHECKMATE<span className="brand-accent"> VARIANTS</span></span></a><span className="study-version">8 OYUN MODU</span></header>
  <section className="study-hero"><div><p className="eyebrow">SATRANÇ DIŞINDA DA STRATEJİ</p><h1>Varyantını <em>seç.</em></h1><p>Her mod farklı bir hedef sunar. Kuralları incele ve tahtaya geç.</p></div><div className="account-shield" aria-hidden="true">♜</div></section>
  <div className="variant-center-grid">{variants.map(item=><article className="variant-center-card" key={item.id}>
    <div className="variant-center-icon">{item.icon}</div><div className="variant-center-copy"><small>{item.tag}</small><h2>{item.name}</h2><p>{item.description}</p><div><b>Hedef</b><span>{item.goal}</span></div></div>
    <button onClick={()=>onSelect(item.id)}>Bu modu oyna <span>→</span></button>
  </article>)}</div>
  <footer className="study-footer"><span>CHECKMATE ARENA · VARYANTLAR</span><span>8 farklı satranç deneyimi.</span></footer>
 </main>;
}
