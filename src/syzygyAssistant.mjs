import { Chess } from 'chess.js';

const ENDPOINT = 'https://tablebase.lichess.org/standard?fen=';
const MAX_PIECES = 7;
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 250;
const MINIMUM_RATE_LIMIT_WAIT = 60 * 1000;
const CATEGORIES = new Set([
  'win', 'syzygy-win', 'maybe-win', 'cursed-win',
  'draw', 'blessed-loss', 'maybe-loss', 'syzygy-loss', 'loss', 'unknown',
]);

function abortError() {
  const error = new Error('Syzygy isteği iptal edildi.');
  error.name = 'AbortError';
  return error;
}

function waitFor(ms, signal) {
  if (signal?.aborted) return Promise.reject(abortError());
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(abortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function parseRetryAfter(response, now) {
  const raw = response.headers?.get?.('Retry-After');
  if (!raw) return MINIMUM_RATE_LIMIT_WAIT;
  const seconds = Number(raw);
  const date = Date.parse(raw);
  const requested = Number.isFinite(seconds) && seconds >= 0
    ? seconds * 1000
    : Number.isFinite(date) ? Math.max(0, date - now()) : 0;
  return Math.max(MINIMUM_RATE_LIMIT_WAIT, requested);
}

function finiteInteger(value) {
  return Number.isInteger(value) ? value : undefined;
}

function safeFlag(value) {
  return value === true;
}

export function inspectSyzygyEligibility(fen, variant = 'standard') {
  if (variant !== 'standard') {
    return { eligible: false, reason: 'unsupported-variant', message: 'Syzygy yalnızca standart satranç konumlarında kullanılabilir.' };
  }
  try {
    const game = new Chess(String(fen ?? '').trim());
    const normalizedFen = game.fen();
    const fields = normalizedFen.split(/\s+/);
    const pieceCount = game.board().flat().filter(Boolean).length;
    if (pieceCount > MAX_PIECES) {
      return { eligible: false, reason: 'too-many-pieces', pieceCount, fen: normalizedFen, message: 'Syzygy en fazla 7 taş bulunan konumları destekler.' };
    }
    if (fields[2] !== '-') {
      return { eligible: false, reason: 'castling-rights', pieceCount, fen: normalizedFen, message: 'Konumda rok hakkı var. Syzygy tablo tabanı rok haklarını içeren konumları kapsamaz.' };
    }
    return { eligible: true, pieceCount, fen: normalizedFen };
  } catch {
    return { eligible: false, reason: 'invalid-fen', message: 'FEN geçerli bir standart satranç konumu değil.' };
  }
}

export function normalizeSyzygyResponse(payload, fen = '') {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Syzygy yanıtı beklenen JSON biçiminde değil.');
  }
  const category = CATEGORIES.has(payload.category) ? payload.category : 'unknown';
  const moves = Array.isArray(payload.moves) ? payload.moves.filter(move =>
    move && typeof move.uci === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move.uci) &&
    typeof move.san === 'string' && move.san.length <= 24,
  ).slice(0, 128).map(move => ({
    uci: move.uci,
    san: move.san,
    category: CATEGORIES.has(move.category) ? move.category : 'unknown',
    ...(finiteInteger(move.dtz) !== undefined ? { dtz: finiteInteger(move.dtz) } : {}),
    ...(finiteInteger(move.precise_dtz) !== undefined ? { precise_dtz: finiteInteger(move.precise_dtz) } : {}),
    ...(finiteInteger(move.dtm) !== undefined ? { dtm: finiteInteger(move.dtm) } : {}),
    zeroing: safeFlag(move.zeroing),
    checkmate: safeFlag(move.checkmate),
    stalemate: safeFlag(move.stalemate),
    insufficient_material: safeFlag(move.insufficient_material),
  })) : [];
  return {
    fen,
    category,
    ...(finiteInteger(payload.dtz) !== undefined ? { dtz: finiteInteger(payload.dtz) } : {}),
    ...(finiteInteger(payload.precise_dtz) !== undefined ? { precise_dtz: finiteInteger(payload.precise_dtz) } : {}),
    ...(finiteInteger(payload.dtm) !== undefined ? { dtm: finiteInteger(payload.dtm) } : {}),
    checkmate: safeFlag(payload.checkmate),
    stalemate: safeFlag(payload.stalemate),
    insufficient_material: safeFlag(payload.insufficient_material),
    moves,
  };
}

export function getSyzygyCategoryInfo(category) {
  switch (category) {
    case 'win': return { label: 'Kazanıyor · 50 hamle kuralı içinde', outcome: 'win', theoreticalOutcome: 'win', fiftyMoveCertain: true };
    case 'loss': return { label: 'Kaybediyor · 50 hamle kuralı içinde', outcome: 'loss', theoreticalOutcome: 'loss', fiftyMoveCertain: true };
    case 'draw': return { label: 'Beraberlik', outcome: 'draw', theoreticalOutcome: 'draw', fiftyMoveCertain: true };
    case 'cursed-win': return { label: 'Teorik kazanç · 50 hamle kuralına göre beraberlik', outcome: 'draw', theoreticalOutcome: 'win', fiftyMoveCertain: true };
    case 'blessed-loss': return { label: 'Teorik kayıp · 50 hamle kuralına göre beraberlik', outcome: 'draw', theoreticalOutcome: 'loss', fiftyMoveCertain: true };
    case 'syzygy-win': return { label: 'Teorik kazanç · 50 hamle sonucu kesin değil', outcome: 'unknown', theoreticalOutcome: 'win', fiftyMoveCertain: false };
    case 'syzygy-loss': return { label: 'Teorik kayıp · 50 hamle sonucu kesin değil', outcome: 'unknown', theoreticalOutcome: 'loss', fiftyMoveCertain: false };
    case 'maybe-win': return { label: 'Muhtemel kazanç · kesin sonuç yok', outcome: 'unknown', theoreticalOutcome: 'unknown', fiftyMoveCertain: false };
    case 'maybe-loss': return { label: 'Muhtemel kayıp · kesin sonuç yok', outcome: 'unknown', theoreticalOutcome: 'unknown', fiftyMoveCertain: false };
    default: return { label: 'Sonuç bilinmiyor', outcome: 'unknown', theoreticalOutcome: 'unknown', fiftyMoveCertain: false };
  }
}

function invertOutcome(outcome) {
  if (outcome === 'win') return 'loss';
  if (outcome === 'loss') return 'win';
  return outcome;
}

export function judgeSyzygyMove(position, uci) {
  const move = position?.moves?.find(item => item.uci === uci);
  if (!move) return { status: 'unknown', explanation: 'Bu hamle için tablo tabanı sonucu bulunamadı.' };
  const before = getSyzygyCategoryInfo(position.category).outcome;
  const afterForOpponent = getSyzygyCategoryInfo(move.category).outcome;
  const after = invertOutcome(afterForOpponent);
  if (before === 'unknown' || after === 'unknown') {
    return { status: 'unknown', explanation: '50 hamle kuralı veya eksik tablo verisi nedeniyle bu hamlenin sonucu kesin sınıflandırılamıyor.' };
  }
  if (before === after) return { status: 'kept', explanation: 'Hamle mevcut teorik sonucu koruyor.' };
  if (before === 'win' && after === 'draw') return { status: 'lost-win', explanation: 'Hamle zorunlu kazancı beraberliğe düşürüyor.' };
  if (before === 'draw' && after === 'loss') return { status: 'lost-draw', explanation: 'Hamle beraberliği kayba çeviriyor.' };
  if (before === 'loss' && after === 'draw') return { status: 'improved', explanation: 'Hamle kayıp konumdan beraberlik şansı yaratıyor.' };
  return { status: 'changed', explanation: 'Hamle teorik sonucu değiştiriyor: ' + before + ' → ' + after + '.' };
}

export function getSyzygyDtz(position) {
  if (Number.isInteger(position?.precise_dtz)) return { value: position.precise_dtz, precise: true };
  if (Number.isInteger(position?.dtz)) return { value: position.dtz, precise: false };
  return null;
}

export function createSyzygyClient({
  fetchImpl = (...args) => fetch(...args),
  wait = waitFor,
  now = () => Date.now(),
  cacheTtlMs = CACHE_TTL_MS,
  maxCacheEntries = MAX_CACHE_ENTRIES,
} = {}) {
  let queue = Promise.resolve();
  let nextAllowedAt = 0;
  const cache = new Map();

  function probe(fen, options = {}) {
    const eligibility = inspectSyzygyEligibility(fen, options.variant ?? 'standard');
    if (!eligibility.eligible) return Promise.resolve(eligibility);
    const normalizedFen = eligibility.fen;
    const task = queue.then(async () => {
      const signal = options.signal;
      if (signal?.aborted) throw abortError();
      const cached = cache.get(normalizedFen);
      if (cached && cached.expiresAt > now()) return { eligible: true, ...cached.value };
      if (cached) cache.delete(normalizedFen);

      await wait(Math.max(0, nextAllowedAt - now()), signal);
      const url = ENDPOINT + encodeURIComponent(normalizedFen);
      let response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal });
      if (response.status === 429) {
        nextAllowedAt = Math.max(nextAllowedAt, now() + parseRetryAfter(response, now));
        await wait(Math.max(0, nextAllowedAt - now()), signal);
        response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal });
      }
      if (!response.ok) {
        if (response.status === 404) throw new Error('Bu konum için gerekli Syzygy tablosu bulunamadı veya konum desteklenmiyor.');
        if (response.status === 429) throw new Error('Syzygy hız sınırı devam ediyor. En az 60 saniye beklendi; daha sonra yeniden dene.');
        throw new Error('Syzygy sorgusu başarısız oldu (HTTP ' + response.status + ').');
      }
      const normalized = normalizeSyzygyResponse(await response.json(), normalizedFen);
      cache.delete(normalizedFen);
      cache.set(normalizedFen, { value: normalized, expiresAt: now() + cacheTtlMs });
      while (cache.size > Math.max(1, maxCacheEntries)) cache.delete(cache.keys().next().value);
      return { eligible: true, ...normalized };
    });
    queue = task.catch(() => undefined);
    return task;
  }

  return { probe, clearCache: () => cache.clear() };
}

const defaultClient = createSyzygyClient();
export const probeSyzygy = (fen, options) => defaultClient.probe(fen, options);
