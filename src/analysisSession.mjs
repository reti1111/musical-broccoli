import { Chess } from 'chess.js';

const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function safeInteger(value, fallback = 0) {
  const number = Number(value);
  return Number.isInteger(number) ? number : fallback;
}

function replayVariation(variation) {
  if (!variation || typeof variation.fen !== 'string' || !Array.isArray(variation.san)) return null;
  try {
    const game = new Chess(variation.fen);
    const san = [];
    for (const token of variation.san) {
      if (typeof token !== 'string' || !token.trim()) return null;
      const move = game.move(token);
      if (!move) return null;
      san.push(move.san);
    }
    return { ...variation, san, finalFen: game.fen() };
  } catch {
    return null;
  }
}

/**
 * Canonical, immutable projection of a PGN mainline.
 * Ply N is the position after N half-moves; move N is played from positions[N-1].
 * Reports are attached only when their before/after FENs match this exact timeline.
 */
export function buildAnalysisSession(game, options = {}) {
  if (!game || typeof game.history !== 'function' || typeof game.getHeaders !== 'function') {
    throw new TypeError('A valid chess.js game is required.');
  }

  const headers = game.getHeaders();
  const history = game.history({ verbose: true });
  const startFen = headers.FEN || history[0]?.before || (history.length ? STANDARD_START_FEN : game.fen());
  const replay = new Chess(startFen);
  const positions = [replay.fen()];
  const moves = [];

  for (let index = 0; index < history.length; index += 1) {
    const item = history[index];
    const beforeFen = replay.fen();
    const played = replay.move({
      from: item.from,
      to: item.to,
      ...(item.promotion ? { promotion: item.promotion } : {})
    });
    if (!played) throw new Error('Could not replay PGN move at ply ' + (index + 1) + '.');
    const afterFen = replay.fen();
    positions.push(afterFen);
    moves.push({
      ply: index + 1,
      san: played.san,
      uci: played.from + played.to + (played.promotion || ''),
      color: played.color,
      beforeFen,
      afterFen
    });
  }

  const validReport = [];
  const rejectedReportPlies = [];
  for (const entry of Array.isArray(options.report) ? options.report : []) {
    const ply = safeInteger(entry?.ply, -1);
    if (ply < 1 || ply > moves.length || entry.fen !== positions[ply - 1] ||
        (entry.afterFen && entry.afterFen !== positions[ply])) {
      rejectedReportPlies.push(ply);
      continue;
    }
    validReport.push(entry);
  }

  const reportByPly = new Map(validReport.map(entry => [entry.ply, entry]));
  const evaluationByPly = new Map();
  for (const evaluation of Array.isArray(options.evaluations) ? options.evaluations : []) {
    const ply = safeInteger(evaluation?.ply, -1);
    if (ply < 0 || ply >= positions.length || evaluation.fen !== positions[ply] ||
        !(evaluation.scoreWhite === null || Number.isFinite(evaluation.scoreWhite))) continue;
    evaluationByPly.set(ply, evaluation.scoreWhite);
  }
  const evaluationGraph = positions.map((fen, ply) => {
    const report = reportByPly.get(ply) || null;
    const reportScore = report && Number.isFinite(report.evalWhite) ? report.evalWhite : null;
    return {
      ply,
      fen,
      scoreWhite: reportScore ?? evaluationByPly.get(ply) ?? null,
      report
    };
  });

  const variations = [];
  const validVariationIds = new Set();
  for (const candidate of Array.isArray(options.variations) ? options.variations : []) {
    if (candidate?.parentId && !validVariationIds.has(candidate.parentId)) continue;
    if (candidate?.id && validVariationIds.has(candidate.id)) continue;
    const valid = replayVariation(candidate);
    if (!valid) continue;
    variations.push(valid);
    if (candidate.id) validVariationIds.add(candidate.id);
  }
  const requestedPly = safeInteger(options.selectedPly, moves.length);
  const selectedPly = Math.max(0, Math.min(moves.length, requestedPly));

  return {
    version: 1,
    startFen: positions[0],
    positions,
    moves,
    selectedPly,
    selectedFen: positions[selectedPly],
    selectedMove: selectedPly ? moves[selectedPly - 1] : null,
    report: validReport,
    rejectedReportPlies,
    evaluationGraph,
    variations
  };
}

export function selectAnalysisSessionPly(session, ply) {
  if (!session || !Array.isArray(session.positions)) throw new TypeError('A valid analysis session is required.');
  const selectedPly = Math.max(0, Math.min(session.positions.length - 1, safeInteger(ply, 0)));
  return {
    ...session,
    selectedPly,
    selectedFen: session.positions[selectedPly],
    selectedMove: selectedPly ? session.moves[selectedPly - 1] ?? null : null
  };
}

export function analysisReportMatchesSession(session, report) {
  if (!session || !Array.isArray(report)) return false;
  return report.every(entry => {
    const ply = safeInteger(entry?.ply, -1);
    return ply >= 1 && ply < session.positions.length &&
      entry.fen === session.positions[ply - 1] &&
      (!entry.afterFen || entry.afterFen === session.positions[ply]);
  });
}
