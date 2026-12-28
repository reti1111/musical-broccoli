import { Chess } from 'chess.js';

function cleanComment(value) {
  return String(value ?? '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
}

function appendComment(game, text) {
  const value = cleanComment(text);
  if (!value) return;
  const previous = game.getComment?.();
  game.setComment(previous ? previous + ' | ' + value : value);
}

/**
 * Exports the mainline as ordinary PGN, position notes as PGN comments, and
 * saved Veyra branches as portable [%veyra-variation ...] comment directives.
 * The directives deliberately preserve branches without pretending they are
 * standard RAV variations when their exact parent ply cannot be reconstructed.
 */
export function buildStudyPgn({ mainlinePgn, notes = {}, variations = [] }) {
  const game = new Chess();
  game.loadPgn(String(mainlinePgn ?? '').trim());
  const headers = game.getHeaders();
  const sourceComments = new Map((game.getComments?.() ?? []).map(item => [item.fen, item.comment]));
  const replay = new Chess(headers.FEN || undefined);
  if (Object.keys(headers).length) replay.setHeader(...Object.entries(headers).flat());
  const history = game.history({ verbose: true });

  appendComment(replay, sourceComments.get(replay.fen()));
  appendComment(replay, notes[replay.fen()]);
  for (const move of history) {
    replay.move({ from: move.from, to: move.to, ...(move.promotion ? { promotion: move.promotion } : {}) });
    appendComment(replay, sourceComments.get(replay.fen()));
    appendComment(replay, notes[replay.fen()]);
  }

  const branchDirectives = [];
  for (const variation of variations) {
    if (!variation || typeof variation.fen !== 'string' || !Array.isArray(variation.san) || !variation.san.length) continue;
    const branch = new Chess(variation.fen);
    const san = [];
    for (const token of variation.san) {
      let move;
      try { move = branch.move(String(token)); }
      catch { throw new Error('Varyantta yasal olmayan hamle var: ' + token); }
      if (!move) throw new Error('Varyantta yasal olmayan hamle var: ' + token);
      san.push(move.san);
    }
    const payload = {
      id: String(variation.id ?? ''),
      name: cleanComment(variation.name || 'Veyra varyantı'),
      fen: variation.fen,
      san,
      parentId: variation.parentId ? String(variation.parentId) : undefined,
      branchPly: Number.isInteger(variation.branchPly) ? variation.branchPly : undefined,
    };
    branchDirectives.push('{[%veyra-variation ' + encodeURIComponent(JSON.stringify(payload)) + ']}');
  }

  const pgn = replay.pgn({ maxWidth: 100 });
  return [pgn.trim(), branchDirectives.length ? branchDirectives.join(' ') : ''].filter(Boolean).join('\n\n') + '\n';
}

export function readVeyraPgnVariations(pgn) {
  const output = [];
  const pattern = /\{\[%veyra-variation\s+([^}]+)\]\}/g;
  let match;
  while ((match = pattern.exec(String(pgn ?? '')))) {
    try {
      const value = JSON.parse(decodeURIComponent(match[1]));
      if (value && typeof value.fen === 'string' && Array.isArray(value.san)) output.push(value);
    } catch { /* Ignore malformed third-party comments. */ }
  }
  return output;
}
