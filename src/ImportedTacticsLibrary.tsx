import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';

type ImportedPuzzle = {
  id: string; sourceUrl: string; fen: string; playerColor: 'w'|'b'; line: string[];
  theme: string; themeKey: string; rating: number; ratingBucket: string; popularity: number;
  nbPlays: number; themes: string[];
};
type PuzzlePack = { schemaVersion: number; source: string; sourceUrl: string; license: string; puzzles: ImportedPuzzle[] };
const FILES = 'abcdefgh';
const GLYPHS: Record<string,string> = { wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟' };

function validatePuzzle(puzzle: ImportedPuzzle) {
  try {
    const game = new Chess(puzzle.fen);
    if (game.turn() !== puzzle.playerColor || !Array.isArray(puzzle.line) || puzzle.line.length < 3) return false;
    for (const san of puzzle.line) if (!game.move(san)) return false;
    return true;
  } catch { return false; }
}

export default function ImportedTacticsLibrary() {
  const [pack,setPack] = useState<PuzzlePack|null>(null);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState('');
  const [index,setIndex] = useState(0);
  const [fen,setFen] = useState('');
  const [ply,setPly] = useState(0);
  const [selected,setSelected] = useState<Square|null>(null);
  const [notice,setNotice] = useState('Önce rakibin son hamlesinden sonra oluşan taktik fırsatını bul.');
  const [completed,setCompleted] = useState<string[]>([]);
  const [attempts,setAttempts] = useState(0);

  useEffect(() => {
    let active = true;
    fetch(import.meta.env.BASE_URL + 'data/veyra-tactics-v1.json', { cache: 'no-cache' })
      .then(response => { if (!response.ok) throw new Error('Tactics 2.0 paketi henüz yüklenmemiş.'); return response.json(); })
      .then((data: PuzzlePack) => {
        if (!active) return;
        if (data.schemaVersion !== 1 || data.license !== 'CC0-1.0' || !Array.isArray(data.puzzles)) throw new Error('Bulmaca paketi biçimi veya lisans metaverisi geçersiz.');
        const valid = data.puzzles.filter(validatePuzzle);
        if (!valid.length) throw new Error('Paket bulundu ancak doğrulamadan geçen çok hamleli bulmaca yok.');
        setPack({ ...data, puzzles: valid });
        setFen(valid[0].fen);
        setLoading(false);
      })
      .catch(cause => { if (!active) return; setError(cause instanceof Error ? cause.message : String(cause)); setLoading(false); });
    return () => { active = false; };
  }, []);

  const puzzle = pack?.puzzles[index] ?? null;
  const game = useMemo(() => fen ? new Chess(fen) : new Chess(), [fen]);
  const squares = useMemo(() => {
    const files = puzzle?.playerColor === 'b' ? [...FILES].reverse() : [...FILES];
    const ranks = puzzle?.playerColor === 'b' ? ['1','2','3','4','5','6','7','8'] : ['8','7','6','5','4','3','2','1'];
    return ranks.flatMap(rank => files.map(file => (file + rank) as Square));
  }, [puzzle?.playerColor]);
  const legal = useMemo(() => selected ? game.moves({ square: selected, verbose: true }).map(move => move.to as Square) : [], [game,selected]);

  const reset = (nextIndex = index) => {
    if (!pack) return;
    const next = pack.puzzles[nextIndex];
    setIndex(nextIndex);setFen(next.fen);setPly(0);setSelected(null);setAttempts(0);
    setNotice('Sırası gelen taraf için doğru taktik hamlesini bul.');
  };

  const play = useCallback((from: Square,to: Square) => {
    if (!puzzle || ply >= puzzle.line.length || game.turn() !== puzzle.playerColor) return;
    const next = new Chess(fen);
    try {
      const move = next.move({ from,to,promotion:'q' });
      if (move.san !== puzzle.line[ply]) {
        setAttempts(value => value + 1);
        setNotice('Yasal hamle ama çözüm çizgisi değil. Rakibin tehditlerini ve taşların savunmasını yeniden hesapla.');
        setSelected(null);
        return;
      }
      let nextPly = ply + 1;
      let message = 'Doğru! ' + move.san + '.';
      if (nextPly < puzzle.line.length && next.turn() !== puzzle.playerColor) {
        const reply = next.move(puzzle.line[nextPly]);
        nextPly += 1;
        message += ' Rakibin en dirençli cevabı: ' + reply.san + '.';
      }
      setFen(next.fen());setPly(nextPly);setSelected(null);
      if (nextPly >= puzzle.line.length) {
        setCompleted(current => current.includes(puzzle.id) ? current : [...current,puzzle.id]);
        setNotice('Taktik tamamlandı! Bütün çözüm çizgisini doğru oynadın.');
      } else setNotice(message + ' Şimdi kazancı tamamla.');
    } catch {
      setAttempts(value => value + 1);
      setNotice('Bu hamle yasal değil. Taşın hareketini ve şah güvenliğini kontrol et.');
      setSelected(null);
    }
  },[puzzle,ply,game,fen]);

  const boardDrag = useBoardDrag<Square>(play,from => {
    const piece = game.get(from);
    return Boolean(piece && puzzle && piece.color === puzzle.playerColor && game.turn() === puzzle.playerColor && ply < puzzle.line.length);
  });
  const click = (square: Square) => {
    if (!puzzle || ply >= puzzle.line.length) return;
    if (selected && legal.includes(square)) { play(selected,square); return; }
    const piece = game.get(square);
    setSelected(piece?.color === puzzle.playerColor ? square : null);
  };

  if (loading) return <section className="imported-tactics"><p role="status">Tactics 2.0 bulmaca paketi yükleniyor…</p></section>;
  if (error || !pack || !puzzle) return <section className="imported-tactics"><div className="imported-tactics-empty"><b>Tactics 2.0 koleksiyonu</b><p>{error || 'Doğrulanmış bulmaca paketi bulunamadı.'}</p><small>Kaynak CC0 Lichess veritabanıdır. Paketi üretmek için docs/TACTICS_2_0_IMPORT.md içindeki aktarım adımları gerekir. Şu anda mevcut 730 günlük takvim ve 5 küratörlü çalışma aynen kullanılabilir.</small></div></section>;

  return <section className="imported-tactics">
    <header className="imported-tactics-header"><div><span>VEYRA TACTICS 2.0 · CC0 COLLECTION</span><h2>Çok hamleli taktik koleksiyonu</h2><p>{pack.puzzles.length.toLocaleString('tr-TR')} doğrulanmış bulmaca · tema ve zorluk dengeli seçki</p></div><b>{completed.length}/{pack.puzzles.length}</b></header>
    <div className="imported-tactics-layout">
      <div className="imported-tactics-board" role="grid" aria-label={puzzle.theme + ' satranç bulmacası'}>
        {squares.map((square,i) => {
          const piece = game.get(square),row = Math.floor(i/8),file = i%8;
          return <button type="button" key={square} aria-label={square} className={((row+file)%2?'dark':'light')+(selected===square?' selected':'')+(selected&&legal.includes(square)?' target':'')} {...boardDrag.squareProps(square)} onClick={() => { if (boardDrag.shouldIgnoreClick()) return; click(square); }}>
            {file===0&&<small>{square[1]}</small>}{row===7&&<small>{square[0]}</small>}
            {piece&&<span {...boardDrag.pieceProps(square,piece.color===puzzle.playerColor&&ply<puzzle.line.length)} className={piece.color==='w'?'white-piece':'black-piece'}>{GLYPHS[piece.color+piece.type]}</span>}
          </button>;
        })}
      </div>
      <aside className="imported-tactics-info">
        <div className="imported-tactics-tags"><span>{puzzle.theme}</span><span>{puzzle.rating} puan · {puzzle.ratingBucket}</span></div>
        <h3>{puzzle.theme} çalışması</h3>
        <p>{puzzle.themes.slice(0,5).join(' · ')}</p>
        <div role="status" className={ply>=puzzle.line.length?'solved':''}>{notice}</div>
        <small>{attempts} yanlış deneme · {puzzle.line.length} yarım hamlelik doğrulanmış çizgi</small>
        <label htmlFor="imported-tactics-select">Bulmaca seç</label>
        <select id="imported-tactics-select" value={index} onChange={event=>reset(Number(event.target.value))}>
          {pack.puzzles.map((item,i)=><option key={item.id} value={i}>{i+1}. {item.theme} · {item.rating}</option>)}
        </select>
        <button type="button" onClick={()=>reset((index+1)%pack.puzzles.length)}>Sonraki bulmaca →</button>
        <a href={puzzle.sourceUrl} target="_blank" rel="noreferrer">Kaynak oyunu görüntüle ↗</a>
      </aside>
    </div>
  </section>;
}
