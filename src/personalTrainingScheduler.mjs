const STORAGE_KEY = 'veyra:spaced-repetition:v1';
const CHANGE_EVENT = 'veyra:spaced-repetition-change';
export const REVIEW_INTERVALS_MS = Object.freeze([
  10 * 60 * 1000,
  1 * 24 * 60 * 60 * 1000,
  3 * 24 * 60 * 60 * 1000,
  7 * 24 * 60 * 60 * 1000,
  14 * 24 * 60 * 60 * 1000,
  30 * 24 * 60 * 60 * 1000,
]);
const MAX_CARDS = 500;
const MAX_KEY_LENGTH = 300;

export function emptyReviewSchedule() {
  return { version: 1, cards: {} };
}

function isFiniteNonNegativeInteger(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

export function normalizeReviewSchedule(value) {
  if (!value || typeof value !== 'object' || value.version !== 1 ||
      !value.cards || typeof value.cards !== 'object' || Array.isArray(value.cards)) {
    return emptyReviewSchedule();
  }

  const entries = Object.entries(value.cards)
    .filter(([key, card]) => key.length > 0 && key.length <= MAX_KEY_LENGTH &&
      card && typeof card === 'object' &&
      Number.isInteger(card.box) && card.box >= 0 && card.box <= 5 &&
      isFiniteNonNegativeInteger(card.dueAt) &&
      isFiniteNonNegativeInteger(card.lastReviewedAt) &&
      isFiniteNonNegativeInteger(card.reviews) &&
      isFiniteNonNegativeInteger(card.lapses) &&
      (card.lastResult === null || card.lastResult === 'correct' || card.lastResult === 'incorrect'))
    .sort((a, b) => b[1].lastReviewedAt - a[1].lastReviewedAt)
    .slice(0, MAX_CARDS);

  return {
    version: 1,
    cards: Object.fromEntries(entries.map(([key, card]) => [key, {
      box: card.box,
      dueAt: card.dueAt,
      lastReviewedAt: card.lastReviewedAt,
      reviews: card.reviews,
      lapses: card.lapses,
      lastResult: card.lastResult,
    }])),
  };
}

export function parseReviewSchedule(raw) {
  if (typeof raw !== 'string' || raw.length > 256_000) return emptyReviewSchedule();
  try {
    return normalizeReviewSchedule(JSON.parse(raw));
  } catch {
    return emptyReviewSchedule();
  }
}

export function readReviewSchedule() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return emptyReviewSchedule();
    return parseReviewSchedule(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    // Private mode, disabled storage, and browser security policies must not break training.
    return emptyReviewSchedule();
  }
}

function persistReviewSchedule(schedule) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(schedule));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    return true;
  } catch {
    // Keep the current session usable when storage is unavailable or full.
    return false;
  }
}

export function recordReviewAttemptInSchedule(schedule, key, correct, now = Date.now()) {
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_KEY_LENGTH ||
      typeof correct !== 'boolean' || !isFiniteNonNegativeInteger(now)) {
    return normalizeReviewSchedule(schedule);
  }

  const next = normalizeReviewSchedule(schedule);
  const previous = next.cards[key] ?? {
    box: 0, dueAt: 0, lastReviewedAt: 0, reviews: 0, lapses: 0, lastResult: null,
  };
  const box = correct ? Math.min(5, previous.box + 1) : 0;
  const dueAt = now + REVIEW_INTERVALS_MS[box];

  next.cards[key] = {
    box,
    dueAt,
    lastReviewedAt: now,
    reviews: previous.reviews + 1,
    lapses: previous.lapses + (correct ? 0 : 1),
    lastResult: correct ? 'correct' : 'incorrect',
  };

  const entries = Object.entries(next.cards)
    .sort((a, b) => b[1].lastReviewedAt - a[1].lastReviewedAt)
    .slice(0, MAX_CARDS);
  next.cards = Object.fromEntries(entries);
  return next;
}

export function recordReviewAttempt(key, correct, now = Date.now()) {
  const next = recordReviewAttemptInSchedule(readReviewSchedule(), key, correct, now);
  persistReviewSchedule(next);
  return next;
}

function categoryWeights(items) {
  const totals = new Map();
  for (const item of items) {
    const category = typeof item.category === 'string' && item.category ? item.category : 'uncategorized';
    const loss = Number.isFinite(item.loss) ? Math.max(0, Math.min(500, item.loss)) : 0;
    const current = totals.get(category) ?? { count: 0, severity: 0 };
    current.count += 1;
    current.severity += loss;
    totals.set(category, current);
  }
  for (const value of totals.values()) {
    value.score = value.count + (value.count ? value.severity / value.count / 200 : 0);
  }
  return totals;
}

export function getDueReviewQueue(items, schedule, now = Date.now()) {
  if (!Array.isArray(items) || !isFiniteNonNegativeInteger(now)) return [];
  const safeSchedule = normalizeReviewSchedule(schedule);
  const weights = categoryWeights(items);
  return items
    .filter(item => item && typeof item.key === 'string' && item.key.length > 0 && item.key.length <= MAX_KEY_LENGTH)
    .map(item => {
      const card = safeSchedule.cards[item.key];
      const dueAt = card?.dueAt ?? 0;
      const category = typeof item.category === 'string' ? item.category : 'uncategorized';
      return {
        key: item.key,
        category,
        box: card?.box ?? 0,
        dueAt,
        isNew: !card,
        overdueMs: card ? Math.max(0, now - dueAt) : 0,
        weaknessScore: weights.get(category)?.score ?? 0,
        loss: Number.isFinite(item.loss) ? item.loss : 0,
      };
    })
    .filter(item => item.isNew || item.dueAt <= now)
    .sort((a, b) =>
      b.overdueMs - a.overdueMs ||
      b.weaknessScore - a.weaknessScore ||
      b.loss - a.loss ||
      a.key.localeCompare(b.key));
}

export function getReviewScheduleSummary(items, schedule, now = Date.now()) {
  const safeSchedule = normalizeReviewSchedule(schedule);
  const validItems = Array.isArray(items)
    ? items.filter(item => item && typeof item.key === 'string')
    : [];
  const dueQueue = getDueReviewQueue(validItems, safeSchedule, now);
  const activeKeys = new Set(validItems.map(item => item.key));
  const cards = Object.entries(safeSchedule.cards)
    .filter(([key]) => activeKeys.has(key))
    .map(([, card]) => card);
  const upcoming = cards.filter(card => card.dueAt > now).map(card => card.dueAt);
  return {
    total: validItems.length,
    due: dueQueue.length,
    newCards: dueQueue.filter(item => item.isNew).length,
    scheduled: cards.length,
    mastered: cards.filter(card => card.box >= 4).length,
    reviews: cards.reduce((sum, card) => sum + card.reviews, 0),
    lapses: cards.reduce((sum, card) => sum + card.lapses, 0),
    nextDueAt: upcoming.length ? Math.min(...upcoming) : null,
  };
}
