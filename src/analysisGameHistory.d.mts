import type { Chess } from 'chess.js';
export function replayGameWithHistory(
  game: Chess,
  defaultFen?: string
): { game: Chess; positions: string[]; startFen: string };
