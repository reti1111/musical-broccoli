const DEFAULT_CACHE_TTL = 5 * 60 * 1000;
const DEFAULT_MAX_CACHE = 100;
const MINIMUM_RATE_LIMIT_WAIT = 60 * 1000;

function abortError() {
  const error = new Error('İstek iptal edildi.');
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

function retryDelay(response, now) {
  const raw = response.headers?.get?.('Retry-After');
  if (!raw) return MINIMUM_RATE_LIMIT_WAIT;
  const seconds = Number(raw);
  const parsedDate = Date.parse(raw);
  const requested = Number.isFinite(seconds) && seconds >= 0
    ? seconds * 1000
    : Number.isFinite(parsedDate) ? Math.max(0, parsedDate - now()) : 0;
  return Math.max(MINIMUM_RATE_LIMIT_WAIT, requested);
}

/** Serial, bounded-cache client for Lichess Opening Explorer endpoints. */
export function createLichessExplorerClient({
  fetchImpl = (...args) => fetch(...args),
  wait = waitFor,
  now = () => Date.now(),
  cacheTtlMs = DEFAULT_CACHE_TTL,
  maxCacheEntries = DEFAULT_MAX_CACHE,
} = {}) {
  let queue = Promise.resolve();
  let nextAllowedAt = 0;
  const cache = new Map();

  function request(url, options = {}) {
    const task = queue.then(async () => {
      const signal = options.signal;
      if (signal?.aborted) throw abortError();
      const headers = options.headers ?? {};
      const cacheKey = String(url) + '|' + (headers.Authorization ? 'authenticated' : 'public');
      const cached = cache.get(cacheKey);
      if (cached && cached.expiresAt > now()) return cached.value;
      if (cached) cache.delete(cacheKey);

      await wait(Math.max(0, nextAllowedAt - now()), signal);
      let response = await fetchImpl(url, options);
      if (response.status === 429) {
        const delay = retryDelay(response, now);
        nextAllowedAt = Math.max(nextAllowedAt, now() + delay);
        await wait(Math.max(0, nextAllowedAt - now()), signal);
        response = await fetchImpl(url, options);
      }
      if (!response.ok) {
        if (response.status === 429) throw new Error('Lichess hız sınırı devam ediyor. En az 60 saniye beklendi; daha sonra yeniden dene.');
        throw new Error('Lichess açılış verisi alınamadı (HTTP ' + response.status + ').');
      }

      const value = await response.json();
      cache.delete(cacheKey);
      cache.set(cacheKey, { value, expiresAt: now() + cacheTtlMs });
      while (cache.size > Math.max(1, maxCacheEntries)) cache.delete(cache.keys().next().value);
      return value;
    });
    queue = task.catch(() => undefined);
    return task;
  }

  return { request, clearCache: () => cache.clear() };
}

const defaultClient = createLichessExplorerClient();
export const fetchLichessExplorerJson = (url, options) => defaultClient.request(url, options);
