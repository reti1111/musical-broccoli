import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REVIEW_INTERVALS_MS,
  emptyReviewSchedule,
  getDueReviewQueue,
  getReviewScheduleSummary,
  normalizeReviewSchedule,
  parseReviewSchedule,
  recordReviewAttemptInSchedule,
} from '../src/personalTrainingScheduler.mjs';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2027, 0, 1, 12);

test('new cards are due immediately and queue prioritizes the most repeated weakness', () => {
  const items = [
    { key: 'positional-1', category: 'positional', loss: 90 },
    { key: 'check-1', category: 'missed-check', loss: 220 },
    { key: 'check-2', category: 'missed-check', loss: 140 },
  ];
  const queue = getDueReviewQueue(items, emptyReviewSchedule(), NOW);
  assert.deepEqual(queue.map(item => item.key), ['check-1', 'check-2', 'positional-1']);
  assert.equal(queue.every(item => item.isNew), true);
});

test('correct answers advance Leitner boxes with gradually longer intervals', () => {
  let schedule = emptyReviewSchedule();
  schedule = recordReviewAttemptInSchedule(schedule, 'puzzle-a', true, NOW);
  assert.equal(schedule.cards['puzzle-a'].box, 1);
  assert.equal(schedule.cards['puzzle-a'].dueAt, NOW + DAY);
  schedule = recordReviewAttemptInSchedule(schedule, 'puzzle-a', true, NOW + DAY);
  assert.equal(schedule.cards['puzzle-a'].box, 2);
  assert.equal(schedule.cards['puzzle-a'].dueAt, NOW + DAY + 3 * DAY);
  schedule = recordReviewAttemptInSchedule(schedule, 'puzzle-a', true, NOW + 4 * DAY);
  assert.equal(schedule.cards['puzzle-a'].box, 3);
  assert.equal(schedule.cards['puzzle-a'].dueAt, NOW + 11 * DAY);
});

test('incorrect answer resets the card to the learning box and records a lapse', () => {
  let schedule = emptyReviewSchedule();
  schedule = recordReviewAttemptInSchedule(schedule, 'puzzle-a', true, NOW);
  schedule = recordReviewAttemptInSchedule(schedule, 'puzzle-a', true, NOW + DAY);
  schedule = recordReviewAttemptInSchedule(schedule, 'puzzle-a', false, NOW + 4 * DAY);
  assert.equal(schedule.cards['puzzle-a'].box, 0);
  assert.equal(schedule.cards['puzzle-a'].dueAt, NOW + 4 * DAY + REVIEW_INTERVALS_MS[0]);
  assert.equal(schedule.cards['puzzle-a'].lapses, 1);
  assert.equal(schedule.cards['puzzle-a'].lastResult, 'incorrect');
});

test('not-yet-due cards are excluded while overdue cards remain in the queue', () => {
  let schedule = emptyReviewSchedule();
  schedule = recordReviewAttemptInSchedule(schedule, 'due', true, NOW - 2 * DAY);
  schedule = recordReviewAttemptInSchedule(schedule, 'future', true, NOW);
  const queue = getDueReviewQueue([{ key: 'due' }, { key: 'future' }, { key: 'new' }], schedule, NOW);
  assert.deepEqual(queue.map(item => item.key), ['due', 'new']);
  assert.equal(queue[0].overdueMs, DAY);
});

test('malformed and oversized storage payloads fail closed to an empty schedule', () => {
  assert.deepEqual(parseReviewSchedule('{broken'), emptyReviewSchedule());
  assert.deepEqual(parseReviewSchedule('x'.repeat(256_001)), emptyReviewSchedule());
  assert.deepEqual(parseReviewSchedule(JSON.stringify({ version: 2, cards: {} })), emptyReviewSchedule());
  const normalized = normalizeReviewSchedule({ version: 1, cards: {
    valid: { box: 2, dueAt: NOW, lastReviewedAt: NOW, reviews: 2, lapses: 0, lastResult: 'correct' },
    invalid: { box: 99, dueAt: -1, lastReviewedAt: 0, reviews: 0, lapses: 0, lastResult: 'nope' },
  } });
  assert.deepEqual(Object.keys(normalized.cards), ['valid']);
});

test('summary reports due, new, mastered and lapse counts without inventing progress', () => {
  let schedule = emptyReviewSchedule();
  for (let i = 0; i < 4; i++) schedule = recordReviewAttemptInSchedule(schedule, 'mastered', true, NOW + i * 31 * DAY);
  schedule = recordReviewAttemptInSchedule(schedule, 'lapsed', false, NOW + 5 * 31 * DAY);
  const items = [{ key: 'mastered' }, { key: 'lapsed' }, { key: 'new' }];
  const summary = getReviewScheduleSummary(items, schedule, NOW + 6 * 31 * DAY);
  assert.equal(summary.total, 3);
  assert.equal(summary.due, 3);
  assert.equal(summary.newCards, 1);
  assert.equal(summary.mastered, 1);
  assert.equal(summary.reviews, 5);
  assert.equal(summary.lapses, 1);
});

test('summary ignores scheduled cards whose source mistake is no longer available', () => {
  let schedule = emptyReviewSchedule();
  schedule = recordReviewAttemptInSchedule(schedule, 'still-available', true, NOW);
  schedule = recordReviewAttemptInSchedule(schedule, 'pruned-from-archive', true, NOW);
  const summary = getReviewScheduleSummary([{ key: 'still-available' }], schedule, NOW);
  assert.equal(summary.total, 1);
  assert.equal(summary.scheduled, 1);
  assert.equal(summary.reviews, 1);
  assert.equal(summary.mastered, 0);
  assert.equal(summary.nextDueAt, NOW + DAY);
});
