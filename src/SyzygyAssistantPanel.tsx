import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getSyzygyCategoryInfo, getSyzygyDtz, inspectSyzygyEligibility, judgeSyzygyMove, probeSyzygy,
  type SyzygyPosition,
} from './syzygyAssistant.mjs';
import './syzygy-assistant.css';

type Props = { fen: string; onPlayMove?: (uci: string) => void; title?: string };

export default function SyzygyAssistantPanel({ fen, onPlayMove, title = 'Syzygy oyunsonu asistanı' }: Props) {
  const eligibility = useMemo(() => inspectSyzygyEligibility(fen), [fen]);
  const [result, setResult] = useState<SyzygyPosition | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setResult(null);
    setLoading(false);
    setError('');
    return () => abortRef.current?.abort();
  }, [fen]);

  const query = async () => {
    if (!eligibility.eligible) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const data = await probeSyzygy(fen, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!data.eligible) {
        setError(data.message);
        return;
      }
      setResult(data);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Syzygy sorgusu tamamlanamadı.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoading(false);
      }
    }
  };

  const dtz = result ? getSyzygyDtz(result) : null;
  const category = result ? getSyzygyCategoryInfo(result.category) : null;

  return <section className="syzygy-assistant-card">
    <header className="syzygy-assistant-heading">
      <div><small>7 TAŞA KADAR · 50 HAMLE KURALI</small><h3>{title}</h3></div>
      <span className="syzygy-assistant-mark">♔</span>
    </header>
    {!eligibility.eligible ? <p className="syzygy-assistant-muted">{eligibility.message}</p> : <>
      <p className="syzygy-assistant-muted">Konumun teorik sonucunu ve tablo tabanındaki devamları sorgula. Bu analiz canlı maç yardımı değildir.</p>
      <button type="button" className="syzygy-assistant-query" onClick={() => void query()} disabled={loading}>
        {loading ? 'Syzygy sorgulanıyor…' : 'Syzygy ile konumu kontrol et'}
      </button>
    </>}
    {error && <p className="syzygy-assistant-error" role="alert">{error}</p>}
    {result && category && <div className="syzygy-assistant-result">
      <div className="syzygy-assistant-outcome"><small>TEORİK SONUÇ</small><b>{category.label}</b></div>
      <div className="syzygy-assistant-metrics">
        <div><small>DTZ50 · sıfırlama</small><b>{dtz ? (dtz.value > 0 ? '+' : '') + dtz.value + ' ply' : '—'}</b><span>{dtz ? (dtz.precise ? 'Kesin DTZ' : 'Yuvarlanmış DTZ') : 'Veri yok'}</span></div>
        <div><small>DTM · mat uzaklığı</small><b>{Number.isInteger(result.dtm) ? (result.dtm! > 0 ? '+' : '') + result.dtm + ' ply' : '—'}</b><span>{Number.isInteger(result.dtm) ? 'Yarım hamle cinsinden' : 'Bu konumda mevcut değil'}</span></div>
      </div>
      {result.checkmate && <p className="syzygy-assistant-muted">Bu konum mat.</p>}
      {result.stalemate && <p className="syzygy-assistant-muted">Bu konum pat.</p>}
      {result.moves.length > 0 && <div className="syzygy-assistant-moves">
        <b>En iyi tablo tabanı devamları</b>
        {result.moves.slice(0, 8).map(move => {
          const verdict = judgeSyzygyMove(result, move.uci);
          const moveDtz = getSyzygyDtz(move);
          return <div className="syzygy-assistant-move" key={move.uci}>
            <button type="button" disabled={!onPlayMove} onClick={() => onPlayMove?.(move.uci)}>{move.san}</button>
            <span>{verdict.status === 'kept' ? 'Sonucu korur' : verdict.status === 'lost-win' ? 'Kazancı kaçırır' : verdict.status === 'lost-draw' ? 'Beraberliği kaybeder' : verdict.status === 'improved' ? 'Sonucu iyileştirir' : 'Kesin sınıflandırma yok'}</span>
            <small>{moveDtz ? 'DTZ ' + (moveDtz.value > 0 ? '+' : '') + moveDtz.value : getSyzygyCategoryInfo(move.category).label}</small>
            {move.zeroing && <small>50 hamle sayacını sıfırlar</small>}
          </div>;
        })}
      </div>}
      <p className="syzygy-assistant-footnote">DTZ50, piyon hamlesi veya taş alışıyla 50 hamle sayacının sıfırlanmasına uzaklığı; DTM ise mata uzaklığı gösterir. Bunlar aynı ölçü değildir. DTZ işareti hamle sırasındaki tarafın perspektifindedir. Hamle kategorileri, hamleden sonra sıradaki oyuncunun perspektifindedir.</p>
    </div>}
  </section>;
}
