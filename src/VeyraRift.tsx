import { useEffect, useMemo, useState } from 'react';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import { RIFT_TRIALS } from './veyrarift-data.mjs';
import { buildRiftShareUrl, readSharedRift, validateCustomRift } from './veyrarift-sharing.mjs';
import './veyrarift.css';

const FILES = 'abcdefgh';
const STORAGE_KEY = 'veyra-rift-shards-v1';
const PIECES: Record<string, string> = {
  wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙',
  bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟',
};
type Progress = { completed: string[] };
type RiftDraft = { title: string; story: string; objective: string; fen: string; solution: string };

function readProgress(): Progress {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') as Partial<Progress>;
    const completed = Array.isArray(parsed.completed)
      ? parsed.completed.filter((id): id is string => RIFT_TRIALS.some(trial => trial.id === id))
      : [];
    return { completed };
  } catch {
    return { completed: [] };
  }
}

export default function VeyraRift({ onBack }: { onBack: () => void }) {
  const [progress, setProgress] = useState<Progress>(readProgress);
  const [sharedTrial, setSharedTrial] = useState(() => readSharedRift(window.location.search));
  const [activeId, setActiveId] = useState(() => readSharedRift(window.location.search) ? 'shared' : RIFT_TRIALS[0].id);
  const trial = activeId === 'shared' && sharedTrial ? sharedTrial : RIFT_TRIALS.find(item => item.id === activeId) ?? RIFT_TRIALS[0];
  const [fen, setFen] = useState(trial.fen);
  const [selected, setSelected] = useState<Square | null>(null);
  const [wrongMove, setWrongMove] = useState(false);
  const [echoUsed, setEchoUsed] = useState(false);
  const [solved, setSolved] = useState(false);
  const [promotion, setPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [feedback, setFeedback] = useState('Taşını seç, yasal kareleri gör ve zaman çizgisini değiştir.');
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [draft, setDraft] = useState<RiftDraft>({ title: '', story: '', objective: '', fen: RIFT_TRIALS[0].fen, solution: '' });
  const [creatorError, setCreatorError] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const game = useMemo(() => new Chess(fen), [fen]);
  const legalMoves = useMemo(() => selected ? game.moves({ square: selected, verbose: true }) : [], [game, selected]);
  const completedCount = progress.completed.filter(id => RIFT_TRIALS.some(item => item.id === id)).length;
  const percent = Math.round(completedCount / RIFT_TRIALS.length * 100);

  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch { /* local progress remains in memory */ }
  }, [progress]);

  function openTrial(id: string) {
    const next = RIFT_TRIALS.find(item => item.id === id);
    if (!next) return;
    setActiveId(id);
    setFen(next.fen);
    setSelected(null);
    setWrongMove(false);
    setEchoUsed(false);
    setSolved(false);
    setPromotion(null);
    setFeedback(progress.completed.includes(id) ? 'Bu yarığı yeniden oynuyorsun. Yeni bir yankı dene.' : 'Taşını seç, yasal kareleri gör ve zaman çizgisini değiştir.');
  }

  function playMove(from: Square, to: Square, promotionPiece?: PieceSymbol) {
    try {
      const next = new Chess(fen);
      const move = next.move({ from, to, ...(promotionPiece ? { promotion: promotionPiece } : {}) });
      const uci = move.from + move.to + (move.promotion ?? '');
      setFen(next.fen());
      setSelected(null);
      setPromotion(null);
      if (uci === trial.solution) {
        setSolved(true);
        setWrongMove(false);
        setFeedback(trial.success);
        if (trial.id !== 'shared-rift') setProgress(current => current.completed.includes(trial.id)
          ? current
          : { completed: [...current.completed, trial.id] });
      } else {
        setWrongMove(true);
        setFeedback('Bu hamle yasal, fakat bu yarığın hedefini tamamlamıyor. Yankı hakkınla hamleni geri sarabilirsin.');
      }
    } catch {
      setFeedback('Bu hamle yasal değil. Vurgulanan hedef karelerden birini seç.');
    }
  }

  function clickSquare(square: Square) {
    if (solved || wrongMove || promotion) return;
    const piece = game.get(square);
    if (selected) {
      const options = legalMoves.filter(move => move.to === square);
      if (options.length > 1 && options.every(move => Boolean(move.promotion))) {
        setPromotion({ from: selected, to: square });
        return;
      }
      if (options.length === 1) {
        playMove(selected, square, options[0].promotion);
        return;
      }
      if (piece?.color === game.turn()) {
        setSelected(square);
        return;
      }
      setSelected(null);
      return;
    }
    if (piece?.color === game.turn()) setSelected(square);
  }

  function useEcho() {
    if (!wrongMove || echoUsed || solved) return;
    setFen(trial.fen);
    setSelected(null);
    setWrongMove(false);
    setEchoUsed(true);
    setPromotion(null);
    setFeedback('⟲ Zaman yankısı kullanıldı. Bu yarıkta ikinci bir geri sarma hakkın yok; hamleni dikkatle seç.');
  }

  function createCustomRift() {
    try {
      const custom = validateCustomRift(draft);
      const url = buildRiftShareUrl(draft, window.location.href);
      setSharedTrial(custom);
      setActiveId('shared');
      setFen(custom.fen);
      setSelected(null);
      setWrongMove(false);
      setEchoUsed(false);
      setSolved(false);
      setPromotion(null);
      setShareUrl(url);
      setCreatorError('');
      setCreatorOpen(false);
      setFeedback('Kendi zaman yarığını oluşturdun! Bağlantıyı arkadaşınla paylaşabilirsin.');
    } catch (error) {
      setCreatorError(error instanceof Error ? error.message : 'Yarık oluşturulamadı.');
    }
  }

  function loadCreatorFromCurrent() {
    setDraft(current => ({ ...current, fen: trial.fen }));
    setCreatorError('');
    setCreatorOpen(true);
  }

  function restart() {
    setFen(trial.fen);
    setSelected(null);
    setWrongMove(false);
    setEchoUsed(false);
    setSolved(false);
    setPromotion(null);
    setFeedback('Zaman çizgisi sıfırlandı. Yankı hakkın yenilendi.');
  }

  return <main className="rift-shell">
    <header className="rift-topbar">
      <button className="rift-back" onClick={onBack}>← Ana sayfa</button>
      <div className="rift-brand"><span>✧</span> VEYRA / RIFT</div>
      <span className="rift-mode-tag">ÖZGÜN OYUN MODU</span>
    </header>

    <section className="rift-hero">
      <div className="rift-hero-copy">
        <p className="rift-eyebrow">ZAMAN ÇİZGİSİ KARARSIZ · SEZON 01</p>
        <h1>Zaman <em>Yarıkları</em></h1>
        <p>Her konum başka bir gelecek saklıyor. Hamleni seç, sonucu gör; gerekirse tek kullanımlık Zaman Yankısı ile son hamleni geri sar ve başka bir yol dene.</p>
      </div>
      <div className="rift-progress-card">
        <span>TOPLANAN YANKILAR</span>
        <strong>{completedCount}<small> / {RIFT_TRIALS.length}</small></strong>
        <div className="rift-progress"><i style={{ width: percent + '%' }} /></div>
        <b>{percent}% tamamlandı</b>
      </div>
    </section>

    <section className="rift-create-strip">
      <div><span>YENİ BİR GELECEK YAZ</span><b>Kendi satranç yarığını oluştur ve arkadaşına meydan oku.</b><small>FEN konumunu ve hedef hamleyi gir; Veyra yasal hamleyi doğrular ve paylaşılabilir bir bağlantı üretir.</small></div>
      <button className="rift-primary" onClick={loadCreatorFromCurrent}>＋ Yarık oluştur</button>
    </section>
    {creatorOpen && <section className="rift-creator-panel" aria-label="Kendi yarığını oluştur">
      <div className="rift-creator-heading"><div><span>VEYRA YARIK ATÖLYESİ</span><h2>Kendi konumunu tasarla</h2></div><button className="rift-secondary" onClick={() => setCreatorOpen(false)}>Kapat</button></div>
      <div className="rift-creator-fields">
        <label>Yarık adı<input maxLength={48} value={draft.title} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))} placeholder="Örn. Son Savunma" /></label>
        <label>Hikâye<textarea maxLength={180} value={draft.story} onChange={event => setDraft(current => ({ ...current, story: event.target.value }))} placeholder="Oyuncuya konumu anlat..." /></label>
        <label>Hedef<textarea maxLength={100} value={draft.objective} onChange={event => setDraft(current => ({ ...current, objective: event.target.value }))} placeholder="Örn. Tek hamlede mat et." /></label>
        <label className="rift-creator-wide">Başlangıç konumu (FEN)<textarea value={draft.fen} onChange={event => setDraft(current => ({ ...current, fen: event.target.value }))} /></label>
        <label>Çözüm hamlesi (UCI)<input maxLength={5} value={draft.solution} onChange={event => setDraft(current => ({ ...current, solution: event.target.value }))} placeholder="Örn. g6g7" /></label>
      </div>
      <p className="rift-creator-help">FEN'i analiz tahtasından kopyalayabilirsin. UCI biçimi: başlangıç karesi + varış karesi; terfide sona q, r, b veya n ekle. Örnek: a7a8q.</p>
      {creatorError && <p className="rift-creator-error" role="alert">{creatorError}</p>}
      <button className="rift-primary" onClick={createCustomRift}>Yarığı doğrula ve oluştur</button>
    </section>}
    {shareUrl && <section className="rift-share-panel"><div><b>YARIK BAĞLANTIN HAZIR</b><small>Bu bağlantıyı açan kişi oluşturduğun konumu doğrudan oynayabilir.</small></div><input readOnly value={shareUrl} aria-label="Paylaşım bağlantısı" onFocus={event => event.currentTarget.select()} /><button className="rift-primary" onClick={() => { if (!navigator.clipboard?.writeText) { setFeedback('Bağlantıyı seçip Ctrl+C ile kopyalayabilirsin.'); return; } void navigator.clipboard.writeText(shareUrl).then(() => setFeedback('Paylaşım bağlantısı panoya kopyalandı.')).catch(() => setFeedback('Bağlantıyı seçip Ctrl+C ile kopyalayabilirsin.')); }}>Bağlantıyı kopyala</button></section>}
    <section className="rift-layout">
      <aside className="rift-chapter-panel">
        <div className="rift-panel-heading"><span>YARIK DOSYALARI</span><b>◈</b></div>
        {RIFT_TRIALS.map((item, index) => {
          const done = progress.completed.includes(item.id);
          return <button key={item.id} className={'rift-chapter' + (activeId === item.id ? ' active' : '') + (done ? ' done' : '')} onClick={() => openTrial(item.id)}>
            <span className="rift-chapter-index">{done ? '✓' : String(index + 1).padStart(2, '0')}</span>
            <span className="rift-chapter-copy"><b>{item.title}</b><small>{item.chapter}</small></span>
            <span className="rift-chapter-state">{done ? 'SABİTLENDİ' : item.difficulty.toUpperCase()}</span>
          </button>;
        })}
        <div className="rift-lore-card"><b>YANKI KURALI</b><p>Her yarıkta yalnızca bir kez geri sarabilirsin. Yasal hamleler serbesttir; hedefi tamamlayan hamle sana bir Yankı Kristali kazandırır.</p></div>
      </aside>

      <section className="rift-mission-panel">
        <div className="rift-mission-heading">
          <div><span>{trial.chapter}</span><h2>{trial.title}</h2><small>{trial.subtitle}</small></div>
          <span className="rift-difficulty">{trial.difficulty}</span>
        </div>
        <p className="rift-story">{trial.story}</p>
        <div className="rift-game-grid">
          <div className="rift-board-wrap">
            <div className="rift-board" role="group" aria-label="Veyra Zaman Yarıkları satranç tahtası">
              {Array.from({ length: 64 }, (_, index) => {
                const row = Math.floor(index / 8);
                const file = index % 8;
                const rank = 8 - row;
                const square = (FILES[file] + rank) as Square;
                const piece = game.get(square);
                const light = (file + rank) % 2 === 0;
                const isSelected = selected === square;
                const isTarget = legalMoves.some(move => move.to === square);
                return <button key={square} type="button" aria-label={square + (piece ? ' ' + (piece.color === 'w' ? 'beyaz ' : 'siyah ') + piece.type : '')} className={'rift-square ' + (light ? 'light' : 'dark') + (isSelected ? ' selected' : '') + (isTarget ? ' target' : '')} onClick={() => clickSquare(square)}>
                  {piece && <span className={'rift-piece ' + (piece.color === 'w' ? 'white' : 'black')}>{PIECES[piece.color + piece.type]}</span>}
                  {isTarget && !piece && <i />}
                  {file === 0 && <small className="rift-rank">{rank}</small>}
                  {rank === 1 && <small className="rift-file">{FILES[file]}</small>}
                </button>;
              })}
            </div>
            <div className="rift-board-caption"><span>♙ BEYAZ OYNAR</span><span>YASAL HAMLELER VURGULANIR</span></div>
          </div>
          <aside className="rift-mission-side">
            <div className="rift-objective"><span>BU YARIĞIN HEDEFİ</span><b>{trial.objective}</b></div>
            <div className={'rift-feedback' + (solved ? ' success' : wrongMove ? ' warning' : '')} role="status">{solved ? '✦ ' : wrongMove ? '◌ ' : '♟ '}{feedback}</div>
            <div className="rift-echo-meter"><span>ZAMAN YANKISI</span><strong>{echoUsed ? 'KULLANILDI' : '1 HAK'}</strong><i className={echoUsed ? 'spent' : ''}><b /></i><small>{echoUsed ? 'Bu yarığın geri sarma hakkı tükendi.' : 'Yanlış bir hamleden sonra bir kez kullan.'}</small></div>
            {promotion && <div className="rift-promotion"><b>Terfi taşını seç</b>{(['q', 'r', 'b', 'n'] as const).map(piece => <button key={piece} onClick={() => playMove(promotion.from, promotion.to, piece)}>{({ q: '♕', r: '♖', b: '♗', n: '♘' } as Record<string,string>)[piece]}</button>)}</div>}
            <div className="rift-actions">
              {wrongMove && !echoUsed && <button className="rift-primary" onClick={useEcho}>⟲ Zamanı geri sar</button>}
              {solved && <div className="rift-reward"><b>✧ YANKI KRİSTALİ KAZANILDI</b><span>{trial.shard}</span></div>}
              <button className="rift-secondary" onClick={restart}>Yarığı yeniden başlat</button>
            </div>
            <div className="rift-tip">İpucu: Önce şahın güvenliğini, sonra hedef karelerin kontrolünü hesapla. Motor yardımı yok; çözüm tamamen senin.</div>
          </aside>
        </div>
        {solved && <div className="rift-complete-banner"><span>✦</span><div><b>ZAMAN ÇİZGİSİ SABİTLENDİ</b><small>Bu bölüm koleksiyonuna eklendi. Başka bir yarığı seçerek devam edebilirsin.</small></div></div>}
      </section>
    </section>
    <footer className="rift-footer">VEYRA RIFT · HER HAMLE BAŞKA BİR GELECEK AÇAR</footer>
  </main>;
}
