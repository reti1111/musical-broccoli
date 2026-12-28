import { Chess } from 'chess.js';

/** Match archived PGNs against the local opening catalogue and find the first deviation. */
export function analyzeOpeningRepertoire(archive = [], openings = []) {
  const rows = new Map();
  let analyzed = 0;
  let unmatched = 0;
  for (const item of archive) {
    if (!item?.pgn) continue;
    let moves;
    try {
      const game = new Chess();
      game.loadPgn(item.pgn);
      moves = game.history();
    } catch { continue; }
    if (!moves.length) continue;
    analyzed += 1;
    let best = null;
    for (const opening of openings) {
      const expected = Array.isArray(opening.moves) ? opening.moves : [];
      if (!expected.length) continue;
      let matched = 0;
      while (matched < expected.length && matched < moves.length && expected[matched] === moves[matched]) matched += 1;
      if (matched > 0 && (!best || matched > best.matched || (matched === best.matched && expected.length > best.opening.moves.length))) {
        best = { opening, matched, expected };
      }
    }
    if (!best) { unmatched += 1; continue; }
    const key = best.opening.id;
    const row = rows.get(key) ?? { id:key, name:best.opening.name, eco:best.opening.eco, games:0, completeLines:0, deviations:0, firstDeviationPly:null, expectedNextMove:null, playedNextMove:null };
    row.games += 1;
    if (best.matched >= best.expected.length) row.completeLines += 1;
    else {
      row.deviations += 1;
      if (row.firstDeviationPly === null || best.matched + 1 < row.firstDeviationPly) {
        row.firstDeviationPly = best.matched + 1;
        row.expectedNextMove = best.expected[best.matched] ?? null;
        row.playedNextMove = moves[best.matched] ?? null;
      }
    }
    rows.set(key,row);
  }
  const repertoire = [...rows.values()].sort((a,b)=>b.games-a.games || a.name.localeCompare(b.name));
  return { analyzed, unmatched, matchedGames:analyzed-unmatched, repertoire, mostPlayed:repertoire[0] ?? null };
}
