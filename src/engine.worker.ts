import { Chess, type Square, type Color, type Move } from 'chess.js';

type Request = { fen: string; depth: number; color: Color };
type Reply = { move?: { from: Square; to: Square; promotion?: string } };
const context = self as unknown as {
  onmessage: ((event: MessageEvent<Request>) => void) | null;
  postMessage: (message: Reply) => void;
};
const values: Record<string, number> = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };

function evaluate(game: Chess, ai: Color): number {
  if (game.isCheckmate()) return game.turn() === ai ? -100000 : 100000;
  if (game.isDraw()) return 0;
  let score = 0;
  for (const row of game.board()) for (const piece of row) {
    if (piece) score += (piece.color === ai ? 1 : -1) * values[piece.type];
  }
  // A small mobility term helps avoid passive positions without overpowering material.
  const mobility = game.moves().length;
  score += (game.turn() === ai ? 1 : -1) * mobility * 2;
  if (game.isCheck()) score += game.turn() === ai ? -35 : 35;
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) =>
    (Number(!!b.captured) * 10 + Number(!!b.promotion) * 8) -
    (Number(!!a.captured) * 10 + Number(!!a.promotion) * 8)
  );
}

function search(game: Chess, depth: number, alpha: number, beta: number, ai: Color): number {
  if (depth <= 0 || game.isGameOver()) return evaluate(game, ai);
  const maximizing = game.turn() === ai;
  let best = maximizing ? -Infinity : Infinity;
  for (const move of orderMoves(game.moves({ verbose: true }))) {
    const next = new Chess(game.fen());
    next.move({ from: move.from, to: move.to, promotion: move.promotion });
    const score = search(next, depth - 1, alpha, beta, ai);
    if (maximizing) { best = Math.max(best, score); alpha = Math.max(alpha, best); }
    else { best = Math.min(best, score); beta = Math.min(beta, best); }
    if (beta <= alpha) break;
  }
  return best;
}

context.onmessage = (event) => {
  const { fen, depth, color } = event.data;
  try {
    const game = new Chess(fen);
    const moves = orderMoves(game.moves({ verbose: true }));
    let bestScore = -Infinity;
    let bestMoves: Move[] = [];
    for (const move of moves) {
      const next = new Chess(fen);
      next.move({ from: move.from, to: move.to, promotion: move.promotion });
      const score = search(next, Math.max(0, Math.min(3, depth) - 1), -Infinity, Infinity, color);
      if (score > bestScore) { bestScore = score; bestMoves = [move]; }
      else if (score === bestScore) bestMoves.push(move);
    }
    const chosen = bestMoves[Math.floor(Math.random() * bestMoves.length)];
    context.postMessage(chosen ? { move: { from: chosen.from, to: chosen.to, ...(chosen.promotion ? { promotion: chosen.promotion } : {}) } } : {});
  } catch {
    context.postMessage({});
  }
};
