import { dedupeArchiveEntries } from './archiveIdentity.mjs';
const DEFAULT_MAX_ENTRIES = 1000;
const DEFAULT_MAX_CHARACTERS = 1800000;
const MAX_PGN_CHARACTERS = 80000;

function normalizeEntry(value) {
  if (!value || typeof value !== 'object') return null;
  const row = value;
  if (!Number.isFinite(row.id) || typeof row.pgn !== 'string' || !row.pgn.trim() ||
      row.pgn.length > MAX_PGN_CHARACTERS || typeof row.result !== 'string' ||
      typeof row.date !== 'string' || !Number.isFinite(row.moves) || row.moves < 0) return null;
  const entry = {
    id: row.id,
    pgn: row.pgn,
    result: row.result.slice(0, 240),
    date: row.date.slice(0, 80),
    moves: Math.floor(row.moves),
  };
  if (['win', 'loss', 'draw'].includes(row.outcome)) entry.outcome = row.outcome;
  if (['computer', 'local', 'external'].includes(row.mode)) entry.mode = row.mode;
  if (['w', 'b'].includes(row.color)) entry.color = row.color;
  if (['w', 'b'].includes(row.flagged)) entry.flagged = row.flagged;
  if (typeof row.botId === 'string') entry.botId = row.botId.slice(0, 80);
  if (typeof row.assisted === 'boolean') entry.assisted = row.assisted;
  if (['lichess', 'chesscom'].includes(row.provider)) entry.provider = row.provider;
  if (typeof row.externalKey === 'string') entry.externalKey = row.externalKey.slice(0, 180);
  if (typeof row.rivalLeague === 'boolean') entry.rivalLeague = row.rivalLeague;
  if (typeof row.opponent === 'string') entry.opponent = row.opponent.slice(0, 120);
  if (typeof row.timeControl === 'string') entry.timeControl = row.timeControl.slice(0, 40);
  if (typeof row.opening === 'string') entry.opening = row.opening.slice(0, 120);
  return entry;
}

export function compactArchive(entries, maxEntries = DEFAULT_MAX_ENTRIES, maxCharacters = DEFAULT_MAX_CHARACTERS) {
  if (!Array.isArray(entries)) return [];
  const normalized = dedupeArchiveEntries(entries.map(normalizeEntry).filter(Boolean));
  const output = [];
  let used = 2;
  for (const raw of normalized) {
    if (output.length >= maxEntries) break;
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    const size = JSON.stringify(entry).length + 1;
    if (used + size > maxCharacters) break;
    output.push(entry);
    used += size;
  }
  return output;
}

export function readArchive(storage, key) {
  try {
    const raw = storage.getItem(key);
    return compactArchive(raw ? JSON.parse(raw) : []);
  } catch {
    return [];
  }
}

export function writeArchive(storage, key, entries) {
  const uniqueCount = dedupeArchiveEntries((Array.isArray(entries) ? entries : []).map(normalizeEntry).filter(Boolean)).length;
  const primary = compactArchive(entries);
  try {
    storage.setItem(key, JSON.stringify(primary));
    return { entries: primary, persisted: true, truncated: primary.length < uniqueCount };
  } catch {
    const fallback = compactArchive(entries, 350, 650000);
    try {
      storage.setItem(key, JSON.stringify(fallback));
      return { entries: fallback, persisted: true, truncated: fallback.length < uniqueCount };
    } catch {
      return { entries: primary, persisted: false, truncated: primary.length < uniqueCount };
    }
  }
}
