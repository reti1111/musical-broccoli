import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const data = JSON.parse(readFileSync(new URL('../src/studyData.json', import.meta.url), 'utf8'));

test('opening repertoire has 25 uniquely identified, searchable catalogue entries', () => {
  assert.equal(data.openings.length, 25);
  const ids = data.openings.map(opening => opening.id);
  assert.equal(new Set(ids).size, ids.length, 'opening IDs must be unique');
  for (const opening of data.openings) {
    assert.ok(opening.name?.trim(), 'opening name is required');
    assert.match(opening.eco, /^[A-E][0-9]{2}$/);
    assert.ok(['Beyaz', 'Siyah'].includes(opening.side), opening.id + ' must identify the study side');
    assert.ok(Array.isArray(opening.moves) && opening.moves.length >= 8, opening.id + ' needs a usable study line');
    assert.ok(opening.idea?.trim() && opening.plan?.trim() && opening.blackPlan?.trim() && opening.mistake?.trim(),
      opening.id + ' must include explanation, plans and a common-mistake note');
  }
});

test('every opening repertoire line replays as legal SAN from the initial position', () => {
  for (const opening of data.openings) {
    const game = new Chess();
    for (let index = 0; index < opening.moves.length; index += 1) {
      const san = opening.moves[index];
      assert.doesNotThrow(
        () => game.move(san),
        opening.id + ' (' + opening.name + ') has illegal SAN at ply ' + (index + 1) + ': ' + san,
      );
    }
    assert.ok(game.history().length >= 8, opening.id + ' should produce a complete study position');
  }
});

test('learning paths contain 57 lessons with unique IDs and complete teaching prompts', () => {
  assert.equal(data.tracks.length, 4);
  const lessons = data.tracks.flatMap(track => track.lessons);
  assert.equal(lessons.length, 57);
  const ids = lessons.map(lesson => lesson.id);
  assert.equal(new Set(ids).size, ids.length, 'lesson IDs must be unique across all tracks');
  for (const lesson of lessons) {
    for (const field of ['title', 'category', 'summary', 'content', 'task']) {
      assert.ok(typeof lesson[field] === 'string' && lesson[field].trim(), lesson.id + ' is missing ' + field);
    }
    assert.ok(Number.isFinite(lesson.minutes) && lesson.minutes > 0, lesson.id + ' needs a positive duration');
  }
});
