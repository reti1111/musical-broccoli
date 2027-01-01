import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

test('standard starting position uses the canonical FEN', () => {
  const game = new Chess();
  assert.equal(
    game.fen(),
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  );
});

test('legal opening moves preserve SAN and turn order', () => {
  const game = new Chess();
  for (const san of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']) game.move(san);
  assert.deepEqual(game.history(), ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
  assert.equal(game.turn(), 'b');
});

test('illegal moves are rejected instead of silently changing the board', () => {
  const game = new Chess();
  assert.throws(() => game.move('e5'));
  assert.equal(game.history().length, 0);
});

test('checkmate and stalemate are distinguished', () => {
  const mate = new Chess();
  for (const san of ['f3', 'e5', 'g4', 'Qh4#']) mate.move(san);
  assert.equal(mate.isCheckmate(), true);

  const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(stalemate.isStalemate(), true);
  assert.equal(stalemate.isCheckmate(), false);
});

test('castling updates both king and rook squares', () => {
  const game = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  game.move('O-O');
  assert.equal(game.get('g1')?.type, 'k');
  assert.equal(game.get('f1')?.type, 'r');
  assert.equal(game.get('e1'), undefined);
  assert.equal(game.get('h1'), undefined);
});

test('en passant removes the captured pawn from its original square', () => {
  const game = new Chess();
  for (const san of ['e4', 'a6', 'e5', 'd5']) game.move(san);
  const capture = game.move('exd6');
  assert.equal(capture.captured, 'p');
  assert.equal(game.get('d5'), undefined);
  assert.equal(game.get('d6')?.type, 'p');
});

test('promotion allows an underpromotion to a knight', () => {
  const game = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1');
  const move = game.move({ from: 'a7', to: 'a8', promotion: 'n' });
  assert.equal(move.promotion, 'n');
  assert.equal(game.get('a8')?.type, 'n');
});

test('PGN round-trip reconstructs the exact final position', () => {
  const game = new Chess();
  for (const san of ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4']) game.move(san);
  const restored = new Chess();
  restored.loadPgn(game.pgn());
  assert.equal(restored.fen(), game.fen());
  assert.deepEqual(restored.history(), game.history());
});

test('threefold repetition is detected after the same position occurs three times', () => {
  const game = new Chess();
  for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) game.move(san);
  assert.equal(game.isThreefoldRepetition(), true);
});

test('king versus king and one bishop is insufficient material', () => {
  const game = new Chess('4k3/8/8/8/8/8/8/4K1B1 w - - 0 1');
  assert.equal(game.isInsufficientMaterial(), true);
});


test('the academy contains exactly 25 distinct opening repertoires', () => {
  const data = JSON.parse(readFileSync(new URL('../src/studyData.json', import.meta.url), 'utf8'));
  assert.equal(data.openings.length, 25);
  assert.equal(new Set(data.openings.map((opening) => opening.id)).size, 25);
  assert.equal(new Set(data.openings.map((opening) => opening.name)).size, 25);
});

test('every curated opening main line is legal from the standard starting position', () => {
  const data = JSON.parse(readFileSync(new URL('../src/studyData.json', import.meta.url), 'utf8'));
  for (const opening of data.openings) {
    const game = new Chess();
    for (const san of opening.moves) {
      assert.doesNotThrow(
        () => game.move(san),
        opening.name + ' (' + opening.eco + ') has an illegal SAN move: ' + san + ' after ' + game.history().join(' '),
      );
    }
  }
});

test('academy learning paths and searchable themes are populated', () => {
  const data = JSON.parse(readFileSync(new URL('../src/studyData.json', import.meta.url), 'utf8'));
  assert.equal(data.tracks.length, 4);
  assert.ok(data.tracks.reduce((sum, track) => sum + track.lessons.length, 0) >= 25);
  assert.ok(data.themeGroups.reduce((sum, group) => sum + group.topics.length, 0) >= 50);
});


test('FEN export and import preserve the complete position after a legal sequence', () => {
  const game = new Chess();
  for (const san of ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4']) game.move(san);
  const restored = new Chess(game.fen());
  assert.equal(restored.fen(), game.fen());
  assert.deepEqual(restored.moves().sort(), game.moves().sort());
});

test('a pinned piece cannot expose its own king to check', () => {
  const game = new Chess('4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1');
  assert.equal(game.moves({ square: 'e2' }).includes('Rd2'), false);
  assert.throws(() => game.move({ from: 'e2', to: 'd2' }));
});

test('check state is detected and can be resolved with a legal king move', () => {
  const game = new Chess('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1');
  assert.equal(game.isCheck(), true);
  assert.ok(game.moves().length > 0);
  const move = game.moves({ verbose: true }).find(candidate => candidate.piece === 'k');
  assert.ok(move);
  game.move(move);
  assert.equal(game.isCheck(), false);
});

test('queenside castling moves the rook to d1', () => {
  const game = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  game.move('O-O-O');
  assert.equal(game.get('c1')?.type, 'k');
  assert.equal(game.get('d1')?.type, 'r');
  assert.equal(game.get('a1'), undefined);
  assert.equal(game.get('e1'), undefined);
});

test('the academy opening metadata is complete and each line ends in a legal position', () => {
  const data = JSON.parse(readFileSync(new URL('../src/studyData.json', import.meta.url), 'utf8'));
  for (const opening of data.openings) {
    assert.ok(opening.eco, opening.name + ' is missing an ECO code');
    assert.ok(opening.idea, opening.name + ' is missing its strategic idea');
    assert.ok(opening.plan, opening.name + ' is missing the white-side plan');
    assert.ok(opening.blackPlan, opening.name + ' is missing the black-side plan');
    const game = new Chess();
    for (const san of opening.moves) game.move(san);
    assert.doesNotThrow(() => new Chess(game.fen()));
  }
});

test('every academy lesson has a unique id and actionable content', () => {
  const data = JSON.parse(readFileSync(new URL('../src/studyData.json', import.meta.url), 'utf8'));
  const lessons = data.tracks.flatMap(track => track.lessons);
  assert.equal(new Set(lessons.map(lesson => lesson.id)).size, lessons.length);
  for (const lesson of lessons) {
    assert.ok(lesson.title, 'lesson is missing a title');
    assert.ok(lesson.content, lesson.title + ' is missing lesson content');
    assert.ok(lesson.task, lesson.title + ' is missing an exercise');
  }
});


test('release metadata and offline shell cache use the same package version', () => {
  const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const settings = readFileSync(new URL('../src/SettingsCenter.tsx', import.meta.url), 'utf8');
  const serviceWorker = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

  assert.ok(app.includes('SÜRÜM · ' + packageJson.version), 'home footer version must match package.json');
  assert.ok(settings.includes('VEYRA CHESS ' + packageJson.version), 'settings diagnostics version must match package.json');
  assert.ok(serviceWorker.includes('veyra-chess-shell-v' + packageJson.version), 'offline shell cache must rotate with the app version');
});

test('settings accurately distinguishes rated Veyra matches from unrated Guest matches', () => {
  const settings = readFileSync(new URL('../src/SettingsCenter.tsx', import.meta.url), 'utf8');
  assert.ok(settings.includes('Guest oturumlarıyla çevrim içi maçlar sunucu tarafından her zaman derecesiz tutulur.'));
  assert.ok(settings.includes('Kayıtlı Veyra hesaplarında hızlı maç varsayılan olarak derecelidir'));
  assert.ok(!settings.includes('Tüm maçlar derecesizdir'));
});
