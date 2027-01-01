import { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import './adventure.css';

type Trial = {
  id: string;
  title: string;
  subtitle: string;
  story: string;
  objective: string;
  fen: string;
  solution: string;
  success: string;
  reward: string;
};

const TRIALS: Trial[] = [
  {
    id: 'tower-gate',
    title: 'Kulenin Kapısı',
    subtitle: 'I. BÖLÜM · ŞAH MAT',
    story: 'Zümrüt Kule’nin kapısı tek bir hamleyle açılıyor. Rakip şahın kaçış karelerini hesapla ve yolu temizle.',
    objective: 'Tek hamlede şah mat et.',
    fen: '7k/8/5KQ1/8/8/8/8/8 w - - 0 1',
    solution: 'g6g7',
    success: 'Kapı açıldı! Şahın kaçış karelerini doğru kapattın.',
    reward: 'Kule Anahtarı',
  },
  {
    id: 'queen-trap',
    title: 'Kraliçenin Tuzağı',
    subtitle: 'II. BÖLÜM · SAVUNMA',
    story: 'Rakibin veziri şahını tehdit ediyor. Panik yapma: tehdidi ortadan kaldırırken en değerli taşı kazanabilirsin.',
    objective: 'Şah çekini bitir ve veziri al.',
    fen: '4k3/8/8/8/8/8/4q3/4K3 w - - 0 1',
    solution: 'e1e2',
    success: 'Harika savunma! Şah çekini bitirip veziri kazandın.',
    reward: 'Zümrüt Kalkan',
  },
  {
    id: 'last-passage',
    title: 'Son Geçit',
    subtitle: 'III. BÖLÜM · TERFİ',
    story: 'Kulenin son geçidinde bir piyonun var. Onu son yataya ulaştır ve yeni bir vezir kazan.',
    objective: 'Piyonunu vezire terfi ettir.',
    fen: '7k/P7/2K5/8/8/8/8/8 w - - 0 1',
    solution: 'a7a8q',
    success: 'Son geçit aşıldı! Piyonun vezire dönüştü.',
    reward: 'Veyra’nın Tacı',
  },
];

const STORAGE_KEY = 'veyra-adventure-progress-v1';
const FILES = 'abcdefgh';

function readProgress(): string[] {
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value.filter((id): id is string => TRIALS.some(trial => trial.id === id)) : [];
  } catch {
    return [];
  }
}

export default function AdventureMode({ onBack }: { onBack: () => void }) {
  const [completed, setCompleted] = useState<string[]>(readProgress);
  const [activeId, setActiveId] = useState(() => {
    const done = readProgress();
    return TRIALS.find(trial => !done.includes(trial.id))?.id ?? TRIALS[0].id;
  });
  const [boardFen, setBoardFen] = useState(() => {
    const done = readProgress();
    return (TRIALS.find(trial => !done.includes(trial.id)) ?? TRIALS[0]).fen;
  });
  const [selected, setSelected] = useState<Square | null>(null);
  const [feedback, setFeedback] = useState('Tahtadaki doğru hamleyi bul. İpucu istersen aşağıdaki düğmeyi kullan.');
  const [solved, setSolved] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const activeIndex = Math.max(0, TRIALS.findIndex(trial => trial.id === activeId));
  const trial = TRIALS[activeIndex];
  const game = useMemo(() => new Chess(boardFen), [boardFen]);
  const legalTargets = useMemo(() => selected
    ? game.moves({ square: selected, verbose: true }).map(move => move.to)
    : [], [game, selected]);
  const unlockedCount = Math.min(TRIALS.length, completed.length + (completed.length === TRIALS.length ? 0 : 1));
  const progress = Math.round((completed.length / TRIALS.length) * 100);

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(completed)); } catch { /* progress remains available for this session */ }
  }, [completed]);

  function openTrial(next: Trial) {
    const index = TRIALS.findIndex(item => item.id === next.id);
    if (index > unlockedCount - 1 && !completed.includes(next.id)) return;
    setActiveId(next.id);
    setBoardFen(next.fen);
    setSelected(null);
    setSolved(false);
    setShowHint(false);
    setFeedback(completed.includes(next.id) ? 'Bu bölümü tekrar oynuyorsun. Görevi yeniden tamamlayabilirsin.' : 'Tahtadaki doğru hamleyi bul.');
  }

  function chooseSquare(square: Square) {
    if (solved) return;
    const piece = game.get(square);
    if (selected) {
      try {
        const position = new Chess(boardFen);
        const move = position.move({ from: selected, to: square, promotion: 'q' });
        const uci = move.from + move.to + (move.promotion || '');
        setSelected(null);
        if (uci === trial.solution) {
          setBoardFen(position.fen());
          setSolved(true);
          setFeedback(trial.success);
          setCompleted(current => current.includes(trial.id) ? current : [...current, trial.id]);
        } else {
          setFeedback('Bu hamle yasal ama görevin çözümü değil. Başlangıç konumunda tekrar dene.');
        }
        return;
      } catch {
        if (piece?.color === game.turn()) { setSelected(square); return; }
        setSelected(null);
        return;
      }
    }
    if (piece?.color === game.turn()) setSelected(square);
  }

  function resetTrial() {
    setBoardFen(trial.fen);
    setSelected(null);
    setSolved(false);
    setShowHint(false);
    setFeedback('Konum sıfırlandı. Planını yeniden kur.');
  }

  return <main className="adventure-shell">
    <header className="adventure-topbar">
      <button className="adventure-back" onClick={onBack}>← Ana sayfa</button>
      <div className="adventure-brand"><span>♜</span> VEYRA QUEST</div>
      <span className="adventure-season">MACERA MODU</span>
    </header>

    <section className="adventure-hero">
      <div>
        <p className="adventure-eyebrow">ZÜMRÜT KRALLIĞI · BÖLÜM I</p>
        <h1>Zümrüt <em>Kule</em></h1>
        <p>Üç sınavı geç, kulenin sırlarını açığa çıkar ve Veyra’nın tacına ulaş. Her bölüm satranç tahtasında çözülen gerçek bir görev.</p>
      </div>
      <div className="adventure-progress-card">
        <span>MACERA İLERLEMESİ</span>
        <strong>{completed.length}<small> / {TRIALS.length}</small></strong>
        <div className="adventure-progress"><i style={{ width: progress + '%' }} /></div>
        <b>{progress}% tamamlandı</b>
      </div>
    </section>

    <section className="adventure-layout">
      <aside className="adventure-map">
        <div className="adventure-map-heading"><span>BÖLÜM HARİTASI</span><b>✦</b></div>
        {TRIALS.map((item, index) => {
          const isDone = completed.includes(item.id);
          const isLocked = index > unlockedCount - 1 && !isDone;
          return <button key={item.id} className={'adventure-stage' + (activeId === item.id ? ' active' : '') + (isDone ? ' done' : '')} disabled={isLocked} onClick={() => openTrial(item)}>
            <span className="adventure-stage-icon">{isLocked ? '🔒' : isDone ? '✓' : String(index + 1).padStart(2, '0')}</span>
            <span className="adventure-stage-copy"><b>{item.title}</b><small>{item.subtitle}</small></span>
            <span className="adventure-stage-state">{isDone ? 'TAMAM' : isLocked ? 'KİLİTLİ' : activeId === item.id ? 'ŞİMDİ' : 'AÇIK'}</span>
          </button>;
        })}
        <div className="adventure-map-note"><b>Yol notu</b><p>Bir bölümü bitirdiğinde sonraki geçit açılır. Tamamladığın bölümleri istediğin kadar tekrar oynayabilirsin.</p></div>
      </aside>

      <section className="adventure-mission">
        <div className="adventure-mission-heading">
          <div><span>{trial.subtitle}</span><h2>{trial.title}</h2></div>
          <span className="adventure-reward">✧ {trial.reward}</span>
        </div>
        <p className="adventure-story">{trial.story}</p>
        <div className="adventure-play-area">
          <div className="adventure-board" role="group" aria-label="Macera satranç tahtası">
            {Array.from({ length: 64 }, (_, index) => {
              const rank = 7 - Math.floor(index / 8);
              const file = index % 8;
              const square = (FILES[file] + (rank + 1)) as Square;
              const piece = game.get(square);
              const isLight = (rank + file) % 2 === 1;
              const isSelected = selected === square;
              const isTarget = legalTargets.includes(square);
              return <button key={square} type="button" aria-label={square + (piece ? ' ' + (piece.color === 'w' ? 'beyaz ' : 'siyah ') + piece.type : '')} className={'adventure-square ' + (isLight ? 'light' : 'dark') + (isSelected ? ' selected' : '') + (isTarget ? ' target' : '')} onClick={() => chooseSquare(square)}>
                {piece && <span className={'adventure-piece ' + (piece.color === 'w' ? 'white' : 'black')}>{({ k:'♚', q:'♛', r:'♜', b:'♝', n:'♞', p:'♟' } as Record<string,string>)[piece.type]}</span>}
                {isTarget && !piece && <i />}
                {file === 0 && <small className="rank-label">{rank + 1}</small>}
                {rank === 0 && <small className="file-label">{FILES[file]}</small>}
              </button>;
            })}
          </div>
          <div className="adventure-board-side">
            <div className="adventure-objective"><span>GÖREV</span><b>{trial.objective}</b></div>
            <div className={'adventure-feedback' + (solved ? ' success' : '')} role="status">{solved ? '✦ ' : '♟ '}{feedback}</div>
            {showHint && <div className="adventure-hint">İpucu: {trial.solution.slice(0, 2).toUpperCase()} karesinden başlayan hamleyi hesapla.</div>}
            <div className="adventure-actions">
              <button className="adventure-primary" onClick={() => setShowHint(true)} disabled={solved}>İpucu göster</button>
              <button className="adventure-secondary" onClick={resetTrial}>Yeniden başlat</button>
            </div>
            {solved && <div className="adventure-unlocked"><b>✦ BÖLÜM TAMAMLANDI</b><span>{trial.reward} kazanıldı.</span>{activeIndex < TRIALS.length - 1 && <button onClick={() => openTrial(TRIALS[activeIndex + 1])}>Sonraki bölüme geç →</button>}</div>}
            <div className="adventure-control-note">Taş seçmek için dokun veya tıkla, ardından hedef kareyi seç. Piyon son yataya ulaşırsa vezire terfi eder.</div>
          </div>
        </div>
      </section>
    </section>
    <footer className="adventure-footer">VEYRA QUEST · HER HAMLE BİR ADIMDIR</footer>
  </main>;
}
