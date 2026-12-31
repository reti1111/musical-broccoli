export function chess960Fen(index) {
  if (!Number.isInteger(index) || index < 0 || index > 959) {
    throw new RangeError('Chess960 index must be an integer from 0 to 959.');
  }

  let n = index;
  const rank = Array(8).fill('');
  const lightBishop = (n % 4) * 2 + 1;
  n = Math.floor(n / 4);
  const darkBishop = (n % 4) * 2;
  n = Math.floor(n / 4);
  rank[lightBishop] = 'B';
  rank[darkBishop] = 'B';

  const emptySlots = () => rank.map((piece, file) => piece ? -1 : file).filter(file => file >= 0);
  let slots = emptySlots();
  rank[slots[n % 6]] = 'Q';
  n = Math.floor(n / 6);

  slots = emptySlots();
  const knightPairs = [
    [0, 1], [0, 2], [0, 3], [0, 4], [1, 2],
    [1, 3], [1, 4], [2, 3], [2, 4], [3, 4],
  ];
  const pair = knightPairs[n % 10];
  rank[slots[pair[0]]] = 'N';
  rank[slots[pair[1]]] = 'N';

  slots = emptySlots();
  rank[slots[0]] = 'R';
  rank[slots[1]] = 'K';
  rank[slots[2]] = 'R';
  const leftRook = slots[0];
  const rightRook = slots[2];
  const rights = String.fromCharCode(65 + rightRook)
    + String.fromCharCode(65 + leftRook)
    + String.fromCharCode(97 + rightRook)
    + String.fromCharCode(97 + leftRook);
  const backRank = rank.join('');
  return backRank.toLowerCase() + '/pppppppp/8/8/8/8/PPPPPPPP/' + backRank
    + ' w ' + rights + ' - 0 1';
}
