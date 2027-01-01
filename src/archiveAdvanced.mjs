import { Chess } from 'chess.js';

function readTag(pgn, name) {
  for (const line of String(pgn ?? '').split(/\r?\n/)) {
    const match = /^\[([A-Za-z0-9_]+)\s+"((?:\\.|[^"])*)"\]\s*$/.exec(line.trim());
    if (match && match[1] === name) return match[2].replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return '';
}

function normalizeDate(value) {
  const raw = String(value ?? '').trim();
  if (/^\d{4}\.\d{2}\.\d{2}$/.test(raw)) return raw.replaceAll('.', '-');
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(raw)) {
    const [day, month, year] = raw.split('.');
    return year + '-' + month + '-' + day;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  return '';
}

export function extractArchiveMetadata(entry) {
  const pgn = String(entry?.pgn ?? '');
  const white = readTag(pgn, 'White');
  const black = readTag(pgn, 'Black');
  const eco = readTag(pgn, 'ECO').toUpperCase();
  const openingName = readTag(pgn, 'Opening') || readTag(pgn, 'Variation') || entry?.opening || '';
  const date = normalizeDate(readTag(pgn, 'UTCDate') || readTag(pgn, 'Date')) || normalizeDate(entry?.date);
  const timeControl = readTag(pgn, 'TimeControl') || readTag(pgn, 'Time') || entry?.timeControl || 'Bilinmiyor';
  const result = readTag(pgn, 'Result') || entry?.result || '*';
  const opponent = entry?.opponent || (entry?.color === 'w' ? (black || 'Rakip bilinmiyor')
    : entry?.color === 'b' ? (white || 'Rakip bilinmiyor')
    : white || black ? [white, black].filter(Boolean).join(' – ') : 'Rakip bilinmiyor');
  const opening = openingName || entry?.opening || (eco ? 'ECO ' + eco : 'Açılış etiketi yok');
  const openingKey = eco ? eco + '|' + openingName : openingName ? 'name|' + openingName.toLocaleLowerCase('tr-TR') : '';
  return { white, black, opponent, eco, opening, openingName, openingKey, dateIso: date, timeControl, pgnResult: result };
}

export function validateArchivePgn(pgn) {
  const source = String(pgn ?? '');
  let depth = 0, maxDepth = 0, braceDepth = 0, comments = 0, semicolonComments = 0;
  let malformed = '';
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (braceDepth) {
      if (char === '}') braceDepth = 0;
      continue;
    }
    if (char === '{') { braceDepth = 1; comments += 1; continue; }
    if (char === ';') { semicolonComments += 1; while (index < source.length && source[index] !== '\n') index += 1; continue; }
    if (char === '(') { depth += 1; maxDepth = Math.max(maxDepth, depth); }
    if (char === ')') { depth -= 1; if (depth < 0) malformed = 'Kapanış parantezi eşleşmiyor.'; }
  }
  if (braceDepth) malformed = 'Yorum bloğu kapatılmamış.';
  if (depth !== 0) malformed = 'Varyant parantezleri eşleşmiyor.';
  const nags = (source.match(/\$\d{1,3}\b/g) ?? []).length;
  let valid = false, parseError = '';
  try { const game = new Chess(); game.loadPgn(source); valid = true; }
  catch (error) { parseError = error instanceof Error ? error.message : 'PGN çözümlenemedi.'; }
  const warnings = [];
  if (malformed) warnings.push(malformed);
  if (!valid) warnings.push(parseError || 'PGN biçimi doğrulanamadı.');
  const headerResult = readTag(source, 'Result');
  const movetextResult = /(?:^|\s)(1-0|0-1|1\/2-1\/2|\*)\s*$/.exec(source)?.[1] ?? '';
  if (headerResult && movetextResult && headerResult !== movetextResult) warnings.push('Result etiketi ile hamle sonu sonucu farklı.');
  return { valid: valid && !malformed, comments: comments + semicolonComments, braceComments: comments, semicolonComments, nags, ravs: (source.match(/\(/g) ?? []).length, maxRavDepth: maxDepth, warnings };
}

export function buildArchivePgnExport(entries) {
  const pgns = (Array.isArray(entries) ? entries : []).map(entry => String(entry?.pgn ?? '').trim()).filter(Boolean);
  return pgns.length ? pgns.join('\n\n') + '\n' : '';
}

function foldArchiveSearch(value) {
  return String(value ?? '').trim().toLocaleLowerCase('tr-TR').replace(/ı/g, 'i');
}

export function filterArchiveEntries(rows, filters = {}, reviewedKeys = new Set()) {
  const query = foldArchiveSearch(filters.query);
  const opponent = foldArchiveSearch(filters.opponent);
  const opening = foldArchiveSearch(filters.opening);
  return (Array.isArray(rows) ? rows : []).filter(row => {
    const item = row.entry ?? row;
    const meta = row.metadata ?? extractArchiveMetadata(item);
    const reviewed = reviewedKeys.has(String(item.pgn ?? '').trim());
    const haystack = foldArchiveSearch([meta.opponent, meta.opening, meta.eco, meta.timeControl, meta.dateIso, item.result, item.date, item.pgn, item.provider, item.mode].join(' '));
    if (query && !haystack.includes(query)) return false;
    if (opponent && !foldArchiveSearch(meta.opponent).includes(opponent)) return false;
    if (opening && !foldArchiveSearch(meta.opening + ' ' + meta.eco).includes(opening)) return false;
    if (filters.result && filters.result !== 'all' && item.outcome !== filters.result) return false;
    if (filters.mode && filters.mode !== 'all' && item.mode !== filters.mode) return false;
    if (filters.color && filters.color !== 'all' && item.color !== filters.color) return false;
    if (filters.timeControl && filters.timeControl !== 'all' && meta.timeControl !== filters.timeControl) return false;
    if (filters.dateFrom && (!meta.dateIso || meta.dateIso < filters.dateFrom)) return false;
    if (filters.dateTo && (!meta.dateIso || meta.dateIso > filters.dateTo)) return false;
    if (filters.collection === 'wins' && item.outcome !== 'win') return false;
    if (filters.collection === 'losses' && item.outcome !== 'loss') return false;
    if (filters.collection === 'draws' && item.outcome !== 'draw') return false;
    if (filters.collection === 'white' && item.color !== 'w') return false;
    if (filters.collection === 'black' && item.color !== 'b') return false;
    if (filters.collection === 'external' && item.mode !== 'external') return false;
    if (filters.collection === 'unreviewed' && reviewed) return false;
    if (filters.collection === 'reviewed' && !reviewed) return false;
    if (filters.collection === 'assisted' && item.assisted !== true) return false;
    return true;
  });
}

export function compareArchiveGames(firstPgn, secondPgn) {
  const first = new Chess(), second = new Chess();
  first.loadPgn(String(firstPgn ?? ''));
  second.loadPgn(String(secondPgn ?? ''));
  const firstMoves = first.history();
  const secondMoves = second.history();
  let commonPlies = 0;
  while (commonPlies < firstMoves.length && commonPlies < secondMoves.length && firstMoves[commonPlies] === secondMoves[commonPlies]) commonPlies += 1;
  return {
    commonPlies,
    firstDivergence: commonPlies < firstMoves.length || commonPlies < secondMoves.length
      ? { ply: commonPlies + 1, first: firstMoves[commonPlies] ?? 'Oyun burada bitiyor', second: secondMoves[commonPlies] ?? 'Oyun burada bitiyor' }
      : null,
    firstMoves: firstMoves.slice(0, 24),
    secondMoves: secondMoves.slice(0, 24),
    firstResult: first.getHeaders().Result ?? '*',
    secondResult: second.getHeaders().Result ?? '*',
  };
}

export function buildSmartCollections(rows, reviewedKeys = new Set()) {
  const entries = Array.isArray(rows) ? rows : [];
  const count = predicate => entries.filter(row => predicate(row.entry ?? row, row.metadata ?? extractArchiveMetadata(row.entry ?? row), reviewedKeys.has(String((row.entry ?? row).pgn ?? '').trim()))).length;
  return [
    { id: 'all', label: 'Tüm oyunlar', count: entries.length },
    { id: 'wins', label: 'Galibiyetler', count: count(item => item.outcome === 'win') },
    { id: 'losses', label: 'Mağlubiyetler', count: count(item => item.outcome === 'loss') },
    { id: 'draws', label: 'Beraberlikler', count: count(item => item.outcome === 'draw') },
    { id: 'white', label: 'Beyaz taşlarla', count: count(item => item.color === 'w') },
    { id: 'black', label: 'Siyah taşlarla', count: count(item => item.color === 'b') },
    { id: 'external', label: 'Dış platform', count: count(item => item.mode === 'external') },
    { id: 'unreviewed', label: 'İncelenmemiş', count: count((item, _meta, reviewed) => !reviewed) },
    { id: 'reviewed', label: 'İncelenmiş', count: count((_item, _meta, reviewed) => reviewed) },
    { id: 'assisted', label: 'Yardım kullanılmış', count: count(item => item.assisted === true) },
  ];
}
