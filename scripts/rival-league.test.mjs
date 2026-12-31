import test from 'node:test';
import assert from 'node:assert/strict';
import { getRivalLeagueState, RIVAL_STAGES } from '../src/rivalLeague.mjs';

const game = (botId, outcome, extra = {}) => ({ rivalLeague: true, mode: 'computer', botId, outcome, assisted: false, ...extra });

test('rival league starts with only the first opponent unlocked', () => {
  const state = getRivalLeagueState([]);
  assert.equal(state.nextStage, 0);
  assert.equal(state.clearedCount, 0);
  assert.equal(state.complete, false);
});

test('a clean win clears one stage and unlocks the next opponent', () => {
  const state = getRivalLeagueState([game('efe-250', 'win')]);
  assert.equal(state.records[0].cleared, true);
  assert.equal(state.nextStage, 1);
  assert.equal(state.clearedCount, 1);
  assert.equal(state.points, 3);
});

test('losses and draws do not unlock a stage; draws still earn one point', () => {
  const state = getRivalLeagueState([game('efe-250', 'loss'), game('efe-250', 'draw')]);
  assert.equal(state.nextStage, 0);
  assert.equal(state.records[0].losses, 1);
  assert.equal(state.records[0].draws, 1);
  assert.equal(state.points, 1);
});

test('ordinary bot wins outside the league do not count as league results', () => {
  const state = getRivalLeagueState([{ mode: 'computer', botId: 'efe-250', outcome: 'win', assisted: false }]);
  assert.equal(state.clearedCount, 0);
  assert.equal(state.nextStage, 0);
});

test('assisted, external and local games never count toward the competitive ladder', () => {
  const state = getRivalLeagueState([
    game('efe-250', 'win', { assisted: true }),
    game('mert-550', 'win', { mode: 'external' }),
    game('deniz-950', 'win', { mode: 'local' }),
  ]);
  assert.equal(state.eligibleMatches, 0);
  assert.equal(state.nextStage, 0);
});

test('the league completes only after a clean win against every rival', () => {
  const archive = RIVAL_STAGES.map(stage => game(stage.id, 'win'));
  const state = getRivalLeagueState(archive);
  assert.equal(state.complete, true);
  assert.equal(state.nextStage, null);
  assert.equal(state.clearedCount, RIVAL_STAGES.length);
  assert.equal(state.points, RIVAL_STAGES.length * 3);
});
