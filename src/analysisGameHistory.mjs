import { Chess } from 'chess.js';

const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/**
 * Rebuild a Chess instance from its declared starting position and move stack.
 * The returned FEN timeline is the single source for history navigation,
 * graph positions and undo availability; it retains all six FEN fields.
 */
export function replayGameWithHistory(game, defaultFen = STANDARD_START_FEN) {
  const headers = game.getHeaders();
  const history = game.history({ verbose: true });
  const startFen = headers.FEN || defaultFen || (history.length ? STANDARD_START_FEN : game.fen());
  const replay = new Chess(startFen);

  if (startFen !== defaultFen) {
    replay.setHeader('SetUp', '1');
    replay.setHeader('FEN', startFen);
  }
  for (const [name, value] of Object.entries(headers)) {
    if (name !== 'FEN' && name !== 'SetUp') replay.setHeader(name, value);
  }

  const comments = new Map((game.getComments?.() ?? []).map(item => [item.fen, item.comment]));
  const positions = [replay.fen()];
  const openingComment = comments.get(replay.fen());
  if (openingComment) replay.setComment(openingComment);

  for (const move of history) {
    const played = replay.move({
      from: move.from,
      to: move.to,
      ...(move.promotion ? { promotion: move.promotion } : {})
    });
    if (!played) throw new Error('Could not replay a previously legal chess move: ' + move.san);
    positions.push(replay.fen());
    const comment = comments.get(replay.fen());
    if (comment) replay.setComment(comment);
  }

  return { game: replay, positions, startFen };
}
