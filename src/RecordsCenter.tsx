type ArchiveEntry={id:number;pgn:string;result:string;date:string;moves:number;outcome?:'win'|'loss'|'draw';mode?:'computer'|'local';color?:'w'|'b';flagged?:'w'|'b'};

export default function RecordsCenter({archive,onOpenGame}:{archive:ArchiveEntry[];onOpenGame:(pgn:string,flagged?:'w'|'b')=>void}){
 const wins=archive.filter(item=>item.outcome==='win').length;
 const losses=archive.filter(item=>item.outcome==='loss').length;
 const draws=archive.filter(item=>item.outcome==='draw').length;
 const played=wins+losses+draws;
 const winRate=wins+losses?Math.round(wins/(wins+losses)*100):0;
 const totalMoves=archive.reduce((sum,item)=>sum+item.moves,0);
 return <main className="app-shell records-shell">
  <header className="study-topbar"><a className="brand" href="#/records" onClick={e=>e.preventDefault()}><span className="brand-mark">♞</span><span>CHECKMATE<span className="brand-accent"> RECORDS</span></span></a><span className="study-version">OYUN DEFTERİ</span></header>
  <section className="study-hero"><div><p className="eyebrow">PERFORMANSIN VE GEÇMİŞİN</p><h1>Oyun <em>defterin.</em></h1><p>Tamamlanan maçların ve yerel performans özetin tek ekranda.</p></div><div className="account-shield" aria-hidden="true">◷</div></section>
  <div className="records-metrics">
   <div><small>TAMAMLANAN OYUN</small><b>{played}</b><span>Bu cihazdaki kayıtlar</span></div>
   <div><small>GALİBİYET</small><b>{wins}</b><span>Bilgisayara karşı kayıtlı kazanımlar</span></div>
   <div><small>MAĞLUBİYET</small><b>{losses}</b><span>Kayıtlı kayıplar</span></div>
   <div><small>BERABERLİK</small><b>{draws}</b><span>Kayıtlı beraberlikler</span></div>
   <div><small>GALİBİYET ORANI</small><b>{wins+losses?winRate+'%':'—'}</b><span>Beraberlikler hariç</span></div>
   <div><small>TOPLAM YARIM HAMLE</small><b>{totalMoves}</b><span>Arşivde bulunan hamleler</span></div>
  </div>
  <section className="records-list-section">
   <div className="records-list-heading"><div><p className="eyebrow">SON MAÇLARIN</p><h2>Oyun arşivi</h2></div><span>{archive.length} / 20 kayıt</span></div>
   {archive.length?<div className="records-list">{archive.map(item=><article className="records-item" key={item.id}>
     <div className={'records-result '+(item.outcome||'local')}>{item.outcome==='win'?'KAZANÇ':item.outcome==='loss'?'KAYIP':item.outcome==='draw'?'BERABERE':'OYUN'}</div>
     <div className="records-item-main"><b>{item.result}</b><small>{item.date} · {Math.ceil(item.moves/2)} hamle · {item.mode==='computer'?'Bilgisayara karşı':'Yerel oyun'}</small></div>
     <button onClick={()=>onOpenGame(item.pgn,item.flagged)}>Oyunu incele →</button>
   </article>)}</div>:<div className="records-empty"><span>♙</span><b>Henüz kayıtlı maçın yok.</b><p>Bir oyun tamamladığında buraya eklenir. Arşiv bu cihazda tutulur.</p></div>}
  </section>
  <div className="records-footnote">Bu istatistikler yalnızca bu tarayıcıdaki en son 20 tamamlanmış oyuna dayanır. Çevrimiçi maçlar veya Lichess / Chess.com oyunları bu sürümde otomatik içe aktarılmaz.</div>
  <footer className="study-footer"><span>CHECKMATE ARENA · OYUN DEFTERİ</span><span>Her maç yeni bir ders.</span></footer>
 </main>;
}
