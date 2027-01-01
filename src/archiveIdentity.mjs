import { Chess } from 'chess.js';

function hashText(value) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Stable identity for a game's mainline; PGN headers and whitespace do not affect it. */
export function fingerprintArchiveGame(pgn) {
  const source = String(pgn ?? '').trim();
  if (!source) return 'empty';
  try {
    const game = new Chess();
    game.loadPgn(source);
    const headers = game.getHeaders();
    const startFen = headers.FEN ? new Chess(headers.FEN).fen() : new Chess().fen();
    const moves = game.history({ verbose: true });
    if (!moves.length) return 'raw:' + hashText(source.replace(/\s+/g, ' '));
    const uci = moves.map(move => move.from + move.to + (move.promotion ?? '')).join(' ');
    const result = ['1-0', '0-1', '1/2-1/2', '*'].includes(headers.Result) ? headers.Result : '*';
    return 'mainline:' + hashText(startFen + '|' + uci + '|' + result);
  } catch {
    return 'raw:' + hashText(source.replace(/\s+/g, ' '));
  }
}

/**
 * Removes duplicate games by provider key or canonical mainline.
 * If two copies have the same mainline, retain the richer PGN text and merge known metadata.
 */
export function dedupeArchiveEntries(entries) {
  const output = [];
  const indexByKey = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || typeof entry.pgn !== 'string' || !entry.pgn.trim()) continue;
    const providerKey = entry.provider && entry.externalKey ? 'external:' + entry.provider + ':' + entry.externalKey : '';
    const key = providerKey || fingerprintArchiveGame(entry.pgn);
    const existingIndex = indexByKey.get(key);
    if (existingIndex === undefined) {
      indexByKey.set(key, output.length);
      output.push({ ...entry });
      continue;
    }
    const existing = output[existingIndex];
    const richerPgn = entry.pgn.length > existing.pgn.length ? entry.pgn : existing.pgn;
    output[existingIndex] = {
      ...entry,
      ...existing,
      pgn: richerPgn,
      provider: existing.provider ?? entry.provider,
      externalKey: existing.externalKey ?? entry.externalKey,
      color: existing.color ?? entry.color,
      outcome: existing.outcome ?? entry.outcome,
      mode: existing.mode ?? entry.mode,
      flagged: existing.flagged ?? entry.flagged,
      botId: existing.botId ?? entry.botId,
      assisted: existing.assisted ?? entry.assisted,
      rivalLeague: existing.rivalLeague ?? entry.rivalLeague,
      opponent: existing.opponent ?? entry.opponent,
      timeControl: existing.timeControl ?? entry.timeControl,
      opening: existing.opening ?? entry.opening,
    };
  }
  return output;
}
