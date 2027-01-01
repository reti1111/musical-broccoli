import { useMemo } from 'react';
import { getRivalLeagueState } from './rivalLeague.mjs';
import './rival-league.css';

type ArchiveGame = { id:number; pgn:string; result:string; date:string; moves:number; outcome?:'win'|'loss'|'draw'; mode?:'computer'|'local'|'external'; botId?:string; assisted?:boolean; rivalLeague?:boolean };
type Props = { archive: ArchiveGame[]; onChallenge: (botId:string, name:string) => void };

export default function RivalLeague({ archive, onChallenge }: Props) {
  const league = useMemo(() => getRivalLeagueState(archive), [archive]);
  const progress = Math.round(league.clearedCount / league.totalStages * 100);
  const current = league.nextStage === null ? null : league.records[league.nextStage];
  const recent = archive.filter(game => game.rivalLeague === true && game.mode === 'computer' && game.assisted !== true && league.records.some(stage => stage.id === game.botId)).slice(0, 6);

  return <main className="rival-shell">
    <header className="rival-header">
      <div><p className="rival-kicker">VEYRA CHESS · COMPETITIVE CIRCUIT</p><h1>Rakipler <em>Ligi</em></h1><p>Altı rakibi sırayla geç, lig basamaklarını tırman ve şampiyonluk maçına ulaş.</p></div>
      <div className="rival-trophy">🏆<small>SEZON I</small></div>
    </header>

    <section className="rival-score-card">
      <div className="rival-score-top"><div><span>LİG İLERLEMESİ</span><strong>{league.clearedCount}<small> / {league.totalStages} rakip</small></strong></div><div className="rival-points"><b>{league.points}</b><small>lig puanı</small></div></div>
      <div className="rival-progress"><i style={{ width: progress + '%' }} /></div>
      <div className="rival-progress-foot"><span>{progress}% tamamlandı</span><span>{league.eligibleMatches} geçerli lig maçı</span></div>
    </section>

    <section className="rival-main-grid">
      <div className="rival-ladder-panel">
        <div className="rival-section-heading"><div><span>YÜKSELİŞ YOLU</span><h2>Lig basamakları</h2></div><b>♜</b></div>
        <div className="rival-ladder">
          {league.records.map((stage,index) => {
            const locked = index > (league.nextStage ?? league.totalStages - 1) && !stage.cleared;
            const active = league.nextStage === index;
            return <article className={'rival-stage' + (stage.cleared ? ' cleared' : '') + (active ? ' active' : '') + (locked ? ' locked' : '')} key={stage.id}>
              <div className="rival-stage-number">{stage.cleared ? '✓' : locked ? '🔒' : String(index + 1).padStart(2,'0')}</div>
              <div className="rival-avatar">{stage.avatar}</div>
              <div className="rival-stage-copy"><span>{stage.tier}</span><b>{stage.name}</b><small>Yaklaşık {stage.rating} · {stage.motto}</small><em>{stage.wins}G · {stage.losses}M · {stage.draws}B</em></div>
              <div className="rival-stage-action">{stage.cleared ? <b className="rival-cleared-label">GEÇİLDİ</b> : locked ? <span>KİLİTLİ</span> : <button onClick={() => onChallenge(stage.id,stage.name)}>Meydan oku →</button>}</div>
            </article>;
          })}
        </div>
      </div>

      <aside className="rival-side-column">
        <section className="rival-challenge-card">
          <span>SONRAKİ RAKİP</span>
          {current ? <><div className="rival-feature-avatar">{current.avatar}</div><h2>{current.name}</h2><p>{current.tier} · ≈{current.rating}</p><small>{current.motto}</small><button onClick={() => onChallenge(current.id,current.name)}>Maça başla <b>→</b></button></> : <><div className="rival-feature-avatar">♛</div><h2>Şampiyon!</h2><p>Bütün lig basamaklarını tamamladın.</p><small>Rakiplerin tamamını yendin. Bu ligde artık tekrar maçları oynayabilirsin.</small><button onClick={() => onChallenge(league.records[5].id,league.records[5].name)}>Nova ile rövanş <b>→</b></button></>}
        </section>
        <section className="rival-rules-card"><b>⚖ LİG KURALLARI</b><ul><li>Her rakibi geçmek için en az bir galibiyet gerekir.</li><li>Beraberlik ve mağlubiyet ilerlemeyi durdurmaz; tekrar deneyebilirsin.</li><li>Maçlar 3+2 süre kontrolüyle oynanır.</li><li>İpucu ve motor yardımı kullanılan maçlar lig kaydına sayılmaz.</li></ul></section>
        <section className="rival-history-card"><b>SON MAÇLAR</b>{recent.length ? recent.map(game=><div key={game.id}><span>{league.records.find(stage=>stage.id===game.botId)?.name ?? 'Rakip'}</span><strong className={game.outcome==='win'?'win':game.outcome==='loss'?'loss':'draw'}>{game.outcome==='win'?'GALİBİYET':game.outcome==='loss'?'MAĞLUBİYET':'BERABERE'}</strong></div>) : <p>Henüz lig maçı yok. İlk rakibin seni bekliyor!</p>}</section>
      </aside>
    </section>
    <footer className="rival-footnote">VEYRA RIVALS · LİG SONUÇLARI BU TARAYICIDAKİ GERÇEK, YARDIMSIZ BOT MAÇLARINDAN HESAPLANIR.</footer>
  </main>;
}
