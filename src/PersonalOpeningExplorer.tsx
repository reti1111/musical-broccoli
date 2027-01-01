import { useEffect, useMemo, useState } from 'react';
import { buildPersonalExplorerMoves } from './archiveInsights.mjs';
import { readArchive, type StoredArchiveEntry } from './archiveStorage.mjs';
import { derivePersonalOpeningStats } from './personalOpeningExplorer.mjs';
import { getAnalyzedGameKey, readAnalyzedMistakeRecords } from './mistakeInsights';
import './personal-opening-explorer.css';

type ExplorerMove = { uci: string; san: string; white: number; draws: number; black: number; averageRating?: number };
type ExternalResult = { white: number; draws: number; black: number; moves: ExplorerMove[]; opening?: { eco: string; name: string } };
type Props = {
  positionFen: string;
  externalResult: ExternalResult | null;
  externalSource: 'masters' | 'lichess';
  onPlayMove: (uci: string) => void;
  onStudyPgn: (pgn: string) => void;
};

const ARCHIVE_KEY = 'checkmate-arena-archive-v1';
export default function PersonalOpeningExplorer({ positionFen, externalResult, externalSource, onPlayMove, onStudyPgn }: Props) {
  const [entries, setEntries] = useState<StoredArchiveEntry[]>(() => {
    try { return readArchive(window.localStorage, ARCHIVE_KEY); } catch { return []; }
  });
  const [mistakeRecords, setMistakeRecords] = useState(() => readAnalyzedMistakeRecords());
  const [selectedKey, setSelectedKey] = useState('');
  const [view, setView] = useState<'repertoire' | 'position' | 'weaknesses'>('repertoire');
  const [refreshCount, setRefreshCount] = useState(0);

  const refreshArchive = () => {
    try { setEntries(readArchive(window.localStorage, ARCHIVE_KEY)); } catch { setEntries([]); }
    try { setMistakeRecords(readAnalyzedMistakeRecords()); } catch { setMistakeRecords([]); }
    setRefreshCount(value => value + 1);
  };

  useEffect(() => {
    window.addEventListener('storage', refreshArchive);
    window.addEventListener('veyra-archive-updated', refreshArchive);
    window.addEventListener('veyra-mistake-insights-updated', refreshArchive);
    return () => {
      window.removeEventListener('storage', refreshArchive);
      window.removeEventListener('veyra-archive-updated', refreshArchive);
      window.removeEventListener('veyra-mistake-insights-updated', refreshArchive);
    };
  }, []);

  const earlyMistakesByGame = useMemo(() => {
    const entryIds = new Map(entries.map(entry => [getAnalyzedGameKey(entry.pgn), String(entry.id)]));
    const counts = new Map<string, number>();
    for (const mistake of mistakeRecords) {
      if (mistake.phase !== 'Açılış' && mistake.ply > 20) continue;
      const id = entryIds.get(mistake.gameKey);
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [entries, mistakeRecords]);
  const stats = useMemo(() => derivePersonalOpeningStats(entries, undefined, earlyMistakesByGame), [entries, earlyMistakesByGame, refreshCount]);
  const position = useMemo(() => buildPersonalExplorerMoves(entries, positionFen, 300), [entries, positionFen, refreshCount]);
  const selected = stats.openings.find(item => item.key === selectedKey) ?? stats.openings[0] ?? null;
  const totalUserGames = stats.openings.reduce((sum, item) => sum + item.userGames, 0);

  return <section className="personal-opening-card">
    <header className="personal-opening-heading">
      <div><small>VEYRA PERSONAL REPERTOIRE</small><h2>Kişisel Açılış Gezgini</h2></div>
      <button type="button" onClick={refreshArchive} aria-label="Arşiv analizini yenile">↻ Yenile</button>
    </header>
    <p className="personal-opening-intro">Kendi PGN arşivinden hesaplanır. Oyunların sunucuya gönderilmez; eksik renk veya sonuç bilgisi tahmin edilmez.</p>
    <div className="personal-opening-metrics">
      <div><b>{stats.parsedGames}</b><span>İncelenen oyun</span></div>
      <div><b>{stats.openings.length}</b><span>Açılış grubu</span></div>
      <div><b>{stats.transpositionGroups}</b><span>Transpozisyon</span></div>
      <div><b>{totalUserGames}</b><span>Rengi bilinen oyun</span></div>
    </div>
    <nav className="personal-opening-tabs" aria-label="Kişisel açılış görünümleri">
      <button type="button" className={view === 'repertoire' ? 'active' : ''} onClick={() => setView('repertoire')}>Repertuvarım</button>
      <button type="button" className={view === 'position' ? 'active' : ''} onClick={() => setView('position')}>Bu konum</button>
      <button type="button" className={view === 'weaknesses' ? 'active' : ''} onClick={() => setView('weaknesses')}>Zayıf açılışlar</button>
    </nav>

    {view === 'repertoire' && <div className="personal-opening-body">
      {stats.openings.length === 0 ? <p className="personal-opening-empty">Henüz çözümlenebilir PGN bulunamadı. Arşivine PGN oyunları ekledikçe kişisel repertuvarın burada oluşacak.</p> :
        <div className="personal-opening-layout">
          <div className="personal-opening-list">
            {stats.openings.slice(0, 30).map(item => <button type="button" key={item.key} className={selected?.key === item.key ? 'selected' : ''} onClick={() => setSelectedKey(item.key)}>
              <span><b>{item.eco || '—'}</b><strong>{item.name}</strong></span><small>{item.games} oyun</small>
            </button>)}
          </div>
          {selected && <article className="personal-opening-detail">
            <small>{selected.eco || 'KİŞİSEL AÇILIŞ'}</small><h3>{selected.name}</h3>
            <div className="personal-opening-score">
              <span><b>{selected.wins}</b> Galibiyet</span><span><b>{selected.draws}</b> Beraberlik</span><span><b>{selected.losses}</b> Mağlubiyet</span>
            </div>
            <p>{selected.games} toplam oyun · {selected.whiteGames} Beyaz · {selected.blackGames} Siyah</p>
            <div className="personal-opening-color-split" aria-label="Renge göre sonuçlar">
              <div><small>Beyazla</small><strong>{selected.whiteWins}G / {selected.whiteDraws}B / {selected.whiteLosses}M</strong></div>
              <div><small>Siyahla</small><strong>{selected.blackWins}G / {selected.blackDraws}B / {selected.blackLosses}M</strong></div>
            </div>
            <p>{selected.userGames ? 'Rengi bilinen oyunlarda' + (selected.decisiveWinRate === null ? ' yeterli sonuç yok.' : ' galibiyet oranı %' + selected.decisiveWinRate + '.') : 'Oyuncu rengi veya sonucu bilinmediği için kişisel galibiyet oranı hesaplanmadı.'}</p>
            <p>{selected.earlyMistakes ? 'Game Review kayıtlarında açılışta ' + selected.earlyMistakes + ' adet 60 cp üzeri hata, ' + selected.earlyMistakeGames + ' ayrı oyunda bulundu.' : 'Erken hata verisi için bu açılışla oynadığın oyunları Game Review ile analiz et.'}</p>
            {stats.transpositionSummaries.length > 0 && <div className="personal-opening-transpositions">
              <b>Arşiv genelinde · farklı hamle sıralarıyla aynı konum</b>
              {stats.transpositionSummaries.slice(0, 3).map((group, index) => <article key={index}>
                <strong>{group.games} oyun · {group.moveOrders} hamle sırası</strong>
                <small>{group.sampleLines.join(' ↔ ')}</small>
                <small>Beyaz: {group.whiteWins}G / {group.whiteDraws}B / {group.whiteLosses}M · Siyah: {group.blackWins}G / {group.blackDraws}B / {group.blackLosses}M</small>
              </article>)}
            </div>}
            <button type="button" className="personal-opening-primary" onClick={() => onStudyPgn(selected.examplePgn)}>Bu açılışı tahtada çalış</button>
          </article>}
        </div>}
    </div>}

    {view === 'position' && <div className="personal-opening-body">
      <div className="personal-opening-compare">
        <div><small>KİŞİSEL ARŞİV</small><b>{position.gamesAtPosition} oyun</b><span>{position.scannedGames} oyun tarandı</span></div>
        {externalResult && <div><small>{externalSource === 'masters' ? 'MASTERS' : 'LICHESS'}</small><b>{externalResult.white + externalResult.draws + externalResult.black} oyun</b><span>{externalResult.opening?.eco ? externalResult.opening.eco + ' · ' + externalResult.opening.name : 'Açılış etiketi yok'}</span></div>}
      </div>
      {position.moves.length ? position.moves.slice(0, 8).map(move => {
        const external = externalResult?.moves?.find(item => item.uci === move.uci);
        return <div className="personal-opening-move" key={move.uci}>
          <button type="button" onClick={() => onPlayMove(move.uci)}>{move.san}</button>
          <span>Kişisel {move.games}: {move.white}/{move.draws}/{move.black}</span>
          <span>{external ? 'Veritabanı ' + external.white + '/' + external.draws + '/' + external.black : 'Veritabanında karşılık yok'}</span>
        </div>;
      }) : <p className="personal-opening-empty">Bu konumdan devam eden kayıtlı oyun bulunamadı. Başlangıç konumunda veya daha önce oynadığın bir konumda dene.</p>}
      <small className="personal-opening-footnote">Sıralama, bu konumdan arşivinde görülen devamların sayısına göredir; motorun en iyi hamlesi anlamına gelmez.</small>
    </div>}

    {view === 'weaknesses' && <div className="personal-opening-body">
      {stats.weaknesses.length ? stats.weaknesses.map(item => <div className="personal-opening-weakness" key={item.key}>
        <div><b>{item.name}</b><small>{item.userGames} renk/sonuç bilgisi olan oyun · {item.wins}G / {item.draws}B / {item.losses}M · {item.earlyMistakeGames} oyunda {item.earlyMistakes} erken hata</small></div>
        <strong>{item.decisiveWinRate === null ? '—' : '%' + item.decisiveWinRate}</strong>
        <button type="button" onClick={() => { setSelectedKey(item.key); setView('repertoire'); }}>İncele</button>
      </div>) : <p className="personal-opening-empty">En az üç sonuç bilgili oyun gereklidir. Şimdilik yeterli örnek yok; düşük örneklemden zayıflık etiketi üretmiyoruz.</p>}
    </div>}
    <footer className="personal-opening-footer">Yerel analiz sınırı: son 500 arşiv kaydı · geçerli PGN başına en fazla 80 KB. {stats.scannedGames - stats.parsedGames > 0 ? (stats.scannedGames - stats.parsedGames) + ' kayıt çözümlenemedi veya atlandı.' : ''}</footer>
  </section>;
}
