import test from 'node:test';
import assert from 'node:assert/strict';
import { getBoardNavigationTarget } from '../src/analysisBoardNavigation.mjs';

test('keyboard navigation follows screen directions with White at the bottom', () => {
  assert.equal(getBoardNavigationTarget('d4', 'ArrowUp'), 'd5');
  assert.equal(getBoardNavigationTarget('d4', 'ArrowDown'), 'd3');
  assert.equal(getBoardNavigationTarget('d4', 'ArrowLeft'), 'c4');
  assert.equal(getBoardNavigationTarget('d4', 'ArrowRight'), 'e4');
});

test('keyboard navigation follows the reversed visual orientation when the board is flipped', () => {
  assert.equal(getBoardNavigationTarget('d4', 'ArrowUp', true), 'd3');
  assert.equal(getBoardNavigationTarget('d4', 'ArrowDown', true), 'd5');
  assert.equal(getBoardNavigationTarget('d4', 'ArrowLeft', true), 'e4');
  assert.equal(getBoardNavigationTarget('d4', 'ArrowRight', true), 'c4');
});

test('keyboard navigation stops at board edges and ignores invalid input', () => {
  assert.equal(getBoardNavigationTarget('a8', 'ArrowUp'), null);
  assert.equal(getBoardNavigationTarget('a8', 'ArrowLeft'), null);
  assert.equal(getBoardNavigationTarget('h1', 'ArrowDown'), null);
  assert.equal(getBoardNavigationTarget('e4', 'Enter'), null);
  assert.equal(getBoardNavigationTarget('z9', 'ArrowUp'), null);
});
