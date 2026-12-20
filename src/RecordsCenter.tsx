import { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import studyData from './studyData.json';
type OpeningRecord={id:string;eco:string;name:string;moves:string[]};
const OPENING_RECORDS=studyData.openings as OpeningRecord[];
type ArchiveEntry={id:number;pgn:string;result:string;date:string;moves:number;outcome?:'win'|'loss'|'draw';mode?:'computer'|'local'|'external';color?:'w'|'b';flagged?:'w'|'b';provider?:'lichess'|'chesscom';externalKey?:string};

export default function RecordsCenter({archive,onOpenGame}:{archive:ArchiveEntry[];onOpenGame:(pgn:string,flagged?:'w'|'b')=>void}){
 const [query,setQuery]=useState('');
 const [resultFilter,setResultFilter]=useState<'all'|'win'|'loss'|'draw'>('all');
 const [modeFilter,setModeFilter]=useState<'all'|'computer'|'local'|'external'>('all');
 const [colorFilter,setColorFilter]=useState<'all'|'w'|'b'>('all');
 const [page,setPage]=useState(0);
 const pageSize=30;
 const whiteGames=archive.filter(item=>item.color==='w'),blackGames=archive.filter(item=>item.color==='b');
 const colorSummary=(items:ArchiveEntry[])=>({games:items.length,wins:items.filter(x=>x.outcome==='win').length,draws:items.filter(x=>x.outcome==='draw').length,losses:items.filter(x=>x.outcome==='loss').length});
 const whiteSummary=colorSummary(whiteGames),blackSummary=colorSummary(blackGames);
 const wins=archive.filter(item=>item.outcome==='win').length;
 const losses=archive.filter(item=>item.outcome==='loss').length;
 const draws=archive.filter(item=>item.outcome==='draw').length;
 const played=wins+losses+draws;
 const winRate=wins+losses?Math.round(wins/(wins+losses)*100):0;
 const totalMoves=archive.reduce((sum,item)=>sum+item.moves,0);
 const topOpenings=useMemo(()=>{
  const openingStats=new Map<string,{opening:OpeningRecord;games:number;wins:number;draws:number;losses:number}>();
  archive.slice(0,120).forEach(item=>{
   try{
    const parsed=new Chess();parsed.loadPgn(item.pgn);const san=parsed.history();
    let match:{opening:OpeningRecord;plies:number}|null=null;
    for(const opening of OPENING_RECORDS){
     let plies=0;while(plies<Math.min(san.length,opening.moves.length)&&san[plies]===opening.moves[plies])plies++;
     if(plies>=4&&(!match||plies>match.plies))match={opening,plies};
    }
    if(match){
     const current=openingStats.get(match.opening.id)||{opening:match.opening,games:0,wins:0,draws:0,losses:0};
     current.games++;if(item.outcome==='win')current.wins++;else if(item.outcome==='loss')current.losses++;else if(item.outcome==='draw')current.draws++;
     openingStats.set(match.opening.id,current);
    }
   }catch{/* Ignore malformed legacy PGNs in the optional opening summary. */}
  });
  return [...openingStats.values()].sort((a,b)=>b.games-a.games).slice(0,5);
 },[archive]);
 const filtered=archive.filter(item=>{
  const haystack=[item.result,item.date,item.pgn,item.mode==='computer'?'bilgisayar':item.mode==='external'?(item.provider==='lichess'?'lichess':'chess.com'):'yerel'].join(' ').toLocaleLowerCase('tr-TR');
  return (!query.trim()||haystack.includes(query.trim().toLocaleLowerCase('tr-TR')))
   &&(resultFilter==='all'||item.outcome===resultFilter)
   &&(modeFilter==='all'||item.mode===modeFilter)
   &&(colorFilter==='all'||item.color===colorFilter);
 });
 const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
 const currentPage=Math.min(page,pageCount-1);
 const visibleFiltered=filtered.slice(currentPage*pageSize,(currentPage+1)*pageSize);
 const download=(content:string,name:string)=>{
  const url=URL.createObjectURL(new Blob([content],{type:'application/x-chess-pgn;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download=name;document.body.appendChild(anchor);anchor.click();anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1500);
 };
 const exportAll=()=>download(archive.map(item=>item.pgn.trim()).filter(Boolean).join('\n\n')+'\n','arena-oyun-arsivi.pgn');
 const exportOne=(item:ArchiveEntry)=>download(item.pgn.trim()+'\n','arena-oyun-'+item.id+'.pgn');
 return <main className="app-shell records-shell">
  <header className="study-topbar"><a className="brand" href="#/records" onClick={e=>e.preventDefault()}><span className="brand-mark">♞</span><span>ARENA<span className="brand-accent"> OYUN ARŞİVİ</span></span></a><span className="study-version">OYUN DEFTERİ</span></header>
  <section className="study-hero"><div><p className="eyebrow">PERFORMANSIN VE GEÇMİŞİN</p><h1>Oyun <em>defterin.</em></h1><p>Tamamlanan maçlarını ara, filtrele, yeniden incele veya PGN olarak dışa aktar.</p></div><div className="account-shield" aria-hidden="true">◷</div></section>
  <div className="records-metrics">
   <div><small>TAMAMLANAN OYUN</small><b>{played}</b><span>Bu cihazdaki kayıtlar</span></div>
   <div><small>GALİBİYET</small><b>{wins}</b><span>Kayıtlı kazanımlar</span></div>
   <div><small>MAĞLUBİYET</small><b>{losses}</b><span>Kayıtlı kayıplar</span></div>
   <div><small>BERABERLİK</small><b>{draws}</b><span>Kayıtlı beraberlikler</span></div>
   <div><small>GALİBİYET ORANI</small><b>{wins+losses?winRate+'%':'—'}</b><span>Beraberlikler hariç</span></div>
   <div><small>TOPLAM YARIM HAMLE</small><b>{totalMoves}</b><span>Arşivde bulunan hamleler</span></div>
  </div>
  <section className="records-color-section">
   <div className="records-list-heading"><div><p className="eyebrow">RENK BAZLI PERFORMANS</p><h2>Beyaz ve siyah</h2></div><span>Renk bilgisi kayıtlı oyunlar</span></div>
   <div className="records-color-grid"><article><div><b>♔ Beyaz</b><strong>{whiteSummary.games} oyun</strong></div><p>{whiteSummary.wins} galibiyet · {whiteSummary.draws} beraberlik · {whiteSummary.losses} mağlubiyet</p></article><article><div><b>♚ Siyah</b><strong>{blackSummary.games} oyun</strong></div><p>{blackSummary.wins} galibiyet · {blackSummary.draws} beraberlik · {blackSummary.losses} mağlubiyet</p></article></div>
  </section>
  {topOpenings.length>0&&<section className="records-opening-section">
   <div className="records-list-heading"><div><p className="eyebrow">KENDİ MAÇLARINDAN</p><h2>Açılış performansın</h2></div><span>{topOpenings.reduce((sum,item)=>sum+item.games,0)} eşleşen oyun</span></div>
   <p>Bu özet cihazındaki en yeni 120 PGN kaydını hamle dizileriyle eşleştirir. Büyük usta verisi veya genel açılış kazanma oranı değildir.</p>
   <div className="records-opening-grid">{topOpenings.map(item=><article key={item.opening.id}><small>{item.opening.eco}</small><b>{item.opening.name}</b><strong>{item.games} oyun</strong><span>{item.wins}G · {item.draws}B · {item.losses}M</span></article>)}</div>
  </section>}
  <section className="records-list-section">
   <div className="records-list-heading"><div><p className="eyebrow">SON MAÇLARIN</p><h2>Oyun arşivi</h2></div><div className="records-heading-actions"><span>{archive.length} kayıt</span><button onClick={exportAll} disabled={!archive.length}>Tümünü PGN indir</button></div></div>
   <div className="records-filters">
    <input aria-label="Arşivde ara" value={query} onChange={event=>{setPage(0);setQuery(event.target.value);}} placeholder="Rakip, tarih veya hamlelerde ara…"/>
    <select aria-label="Sonuca göre filtrele" value={resultFilter} onChange={event=>{setPage(0);setResultFilter(event.target.value as typeof resultFilter);}}><option value="all">Tüm sonuçlar</option><option value="win">Galibiyet</option><option value="loss">Mağlubiyet</option><option value="draw">Beraberlik</option></select>
    <select aria-label="Oyun türüne göre filtrele" value={modeFilter} onChange={event=>{setPage(0);setModeFilter(event.target.value as typeof modeFilter);}}><option value="all">Tüm oyun türleri</option><option value="computer">Bilgisayara karşı</option><option value="local">Yerel oyun</option><option value="external">Dış platform</option></select>
    <select aria-label="Taş rengine göre filtrele" value={colorFilter} onChange={event=>{setPage(0);setColorFilter(event.target.value as typeof colorFilter);}}><option value="all">Beyaz ve siyah</option><option value="w">Beyaz taşlarla</option><option value="b">Siyah taşlarla</option></select>
    {(query||resultFilter!=='all'||modeFilter!=='all'||colorFilter!=='all')&&<button className="records-clear-filters" onClick={()=>{setPage(0);setQuery('');setResultFilter('all');setModeFilter('all');setColorFilter('all');}}>Filtreleri temizle</button>}
   </div>
   {filtered.length?<div className="records-list">{visibleFiltered.map(item=><article className="records-item" key={item.id}>
     <div className={'records-result '+(item.outcome||'local')}>{item.outcome==='win'?'KAZANÇ':item.outcome==='loss'?'KAYIP':item.outcome==='draw'?'BERABERE':'OYUN'}</div>
     <div className="records-item-main"><b>{item.result}</b><small>{item.date} · {Math.ceil(item.moves/2)} hamle · {item.mode==='computer'?'Bilgisayara karşı':item.mode==='external'?(item.provider==='lichess'?'Lichess':'Chess.com')+' · Dış platform':'Yerel oyun'}</small></div>
     <button onClick={()=>onOpenGame(item.pgn,item.flagged)}>Oyunu incele →</button>
     <button className="records-export-one" aria-label="Bu oyunu PGN indir" title="PGN indir" onClick={()=>exportOne(item)}>↓ PGN</button>
   </article>)}</div>:<div className="records-empty"><span>♙</span><b>{archive.length?'Filtrelerle eşleşen oyun bulunamadı.':'Henüz kayıtlı maçın yok.'}</b><p>{archive.length?'Arama kelimesini veya filtreleri değiştir.':'Bir oyun tamamladığında buraya eklenir. Arşiv bu cihazda tutulur.'}</p></div>}
   {filtered.length>pageSize&&<div className="records-pagination"><button disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>← Önceki</button><span>{currentPage+1} / {pageCount} sayfa · {filtered.length} maç</span><button disabled={currentPage>=pageCount-1} onClick={()=>setPage(currentPage+1)}>Sonraki →</button></div>}
  </section>
  <div className="records-footnote">Toplam istatistikler bu cihazdaki kayıtlı maçlara dayanır; açılış karşılaştırması performans için en yeni 120 PGN ile sınırlıdır. Arşiv bu cihazda tutulur. Lichess ve Chess.com oyunlarını Hesaplar sayfasından içe aktarabilirsin; bulut eşitleme henüz etkin değildir.</div>
  <footer className="study-footer"><span>ARENA · OYUN ARŞİVİ</span><span>Her maç yeni bir ders.</span></footer>
 </main>;
}
