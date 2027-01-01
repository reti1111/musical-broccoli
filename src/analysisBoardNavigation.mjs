const FILES = 'abcdefgh';

/**
 * Resolve an arrow-key destination in the board's visual orientation.
 * Returns null at an edge or for an unsupported key/square.
 */
export function getBoardNavigationTarget(square, key, flipped = false) {
  if (!/^[a-h][1-8]$/.test(String(square))) return null;
  const fileIndex = FILES.indexOf(square[0]);
  const rank = Number(square[1]);
  let row = flipped ? rank - 1 : 8 - rank;
  let column = flipped ? 7 - fileIndex : fileIndex;

  if (key === 'ArrowUp') row -= 1;
  else if (key === 'ArrowDown') row += 1;
  else if (key === 'ArrowLeft') column -= 1;
  else if (key === 'ArrowRight') column += 1;
  else return null;

  if (row < 0 || row > 7 || column < 0 || column > 7) return null;
  const nextFile = flipped ? 7 - column : column;
  const nextRank = flipped ? row + 1 : 8 - row;
  return FILES[nextFile] + String(nextRank);
}
