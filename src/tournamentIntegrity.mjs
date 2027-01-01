const VALID_RESULTS = new Set(['1-0', '0-1', '1/2-1/2']);

function numeric(value) {
  const result = Number(value);
  return Number.isFinite(result) ? result : 0;
}

function makeStats(id) {
  return { id, score: 0, wins: 0, draws: 0, losses: 0, byes: 0, color_balance: 0, progressive_score: 0, opponents: [] };
}

function addResult(white, black, result) {
  white.color_balance += 1;
  black.color_balance -= 1;
  if (result === '1-0') {
    white.score += 1; white.wins += 1; black.losses += 1;
    white.opponents.push({ id: black.id, points: 1 });
    black.opponents.push({ id: white.id, points: 0 });
  } else if (result === '0-1') {
    black.score += 1; black.wins += 1; white.losses += 1;
    white.opponents.push({ id: black.id, points: 0 });
    black.opponents.push({ id: white.id, points: 1 });
  } else {
    white.score += 0.5; black.score += 0.5; white.draws += 1; black.draws += 1;
    white.opponents.push({ id: black.id, points: 0.5 });
    black.opponents.push({ id: white.id, points: 0.5 });
  }
}

function closeEnough(a, b) {
  return Math.abs(numeric(a) - b) < 0.011;
}

function processMatch(match, stats, issues, appearances, opponentsSeen, byeRecipients, byesByRound) {
  const round = Number(match?.round_number);
  const whiteId = match?.white_player_id ? String(match.white_player_id) : '';
  const blackId = match?.black_player_id ? String(match.black_player_id) : '';
  if (!Number.isInteger(round) || round < 1) { issues.push('Geçersiz tur numarası bulundu.'); return; }

  for (const id of [whiteId, blackId].filter(Boolean)) {
    const key = round + ':' + id;
    if (appearances.has(key)) issues.push('Bir oyuncu aynı turda birden fazla eşleşmeye yazılmış · Tur ' + round);
    appearances.add(key);
  }

  if (match.result === 'bye') {
    const byeCount = (byesByRound.get(round) ?? 0) + 1;
    byesByRound.set(round, byeCount);
    if (byeCount > 1) issues.push('Aynı turda birden fazla BYE kaydı var: Tur ' + round);
    if (!whiteId || blackId || match.game_id) issues.push('BYE kaydı oyuncu/maç alanları bakımından tutarsız.');
    if (whiteId && byeRecipients.has(whiteId)) issues.push('Aynı oyuncuya birden fazla BYE verilmiş.');
    if (whiteId) byeRecipients.add(whiteId);
    const byePlayer = stats.get(whiteId);
    if (!byePlayer) issues.push('BYE verilen oyuncu puan tablosunda bulunmuyor.');
    else { byePlayer.score += 1; byePlayer.wins += 1; byePlayer.byes += 1; }
    return;
  }

  if (!whiteId || !blackId || whiteId === blackId) {
    issues.push('Normal eşleşmede iki farklı oyuncu bulunmalı.');
    return;
  }
  if (!stats.has(whiteId) || !stats.has(blackId)) issues.push('Eşleşmedeki oyunculardan biri turnuva katılımcı listesinde bulunmuyor.');
  const pairKey = [whiteId, blackId].sort().join(':');
  if (opponentsSeen.has(pairKey)) issues.push('İsviçre eşleştirmesinde aynı rakipler tekrar karşılaşmış.');
  opponentsSeen.add(pairKey);

  if (match.game_status === 'completed') {
    if (!VALID_RESULTS.has(match.game_result)) {
      issues.push('Tamamlanmış maçın geçerli bir sonucu yok: Tur ' + round);
      return;
    }
    if (match.result && match.result !== match.game_result) {
      issues.push('Turnuva eşleşme sonucu ile sunucu oyun sonucu çelişiyor: Tur ' + round);
      return;
    }
    const white = stats.get(whiteId), black = stats.get(blackId);
    if (white && black) addResult(white, black, match.game_result);
  } else {
    if (match.result && match.result !== 'bye') issues.push('Maç henüz tamamlanmadan turnuva sonucuna yazılmış.');
    if (match.game_result && VALID_RESULTS.has(match.game_result)) issues.push('Oyun sonucu var ancak maç durumu tamamlandı değil.');
  }
}

/**
 * Audits a server tournament snapshot without mutating the database.
 * Recomputes points and tie-breaks from completed game results, then compares
 * them with the standings returned by the server.
 */
export function auditTournamentSnapshot({ tournament, players = [], matches = [] } = {}) {
  const issues = [];
  const warnings = [];
  const playerRows = Array.isArray(players) ? players : [];
  const matchRows = Array.isArray(matches) ? matches : [];
  const stats = new Map();
  const playerMap = new Map();

  for (const player of playerRows) {
    const id = String(player?.user_id ?? '');
    if (!id) { issues.push('Oyuncu kaydında kullanıcı kimliği eksik.'); continue; }
    if (playerMap.has(id)) issues.push('Puan tablosunda aynı oyuncu birden fazla kez bulunuyor.');
    playerMap.set(id, player);
    stats.set(id, makeStats(id));
  }

  const rounds = [...new Set(matchRows.map(match => Number(match?.round_number)).filter(Number.isInteger))].sort((a,b)=>a-b);
  const activePlayerCount = playerRows.filter(player => !player?.withdrawn_at).length;
  const configuredRounds = Number(tournament?.rounds_total);
  if (activePlayerCount >= 4 && Number.isInteger(configuredRounds)) {
    const noRepeatRoundCapacity = activePlayerCount % 2 === 0 ? activePlayerCount - 1 : activePlayerCount;
    if (configuredRounds > noRepeatRoundCapacity) {
      warnings.push('Kayıtlı oyuncu sayısı (' + activePlayerCount + ') bu tur sayısında tekrarsız eşleşmeyi garanti etmiyor; ' + noRepeatRoundCapacity + ' turdan sonrası için rakip tekrarı riski var.');
    }
  }
  const appearances = new Set();
  const opponentsSeen = new Set();
  const byeRecipients = new Set();
  const byesByRound = new Map();
  const sortedMatches = [...matchRows].sort((a,b)=>Number(a.round_number)-Number(b.round_number) || String(a.id??'').localeCompare(String(b.id??'')));

  for (const round of rounds) {
    for (const match of sortedMatches) {
      if (Number(match?.round_number) === round) {
        processMatch(match, stats, issues, appearances, opponentsSeen, byeRecipients, byesByRound);
      }
    }
    for (const value of stats.values()) value.progressive_score += value.score;
  }

  for (const value of stats.values()) {
    value.buchholz = value.opponents.reduce((sum, opponent) => sum + (stats.get(opponent.id)?.score ?? 0), 0);
    value.sonneborn_berger = value.opponents.reduce((sum, opponent) => sum + (stats.get(opponent.id)?.score ?? 0) * opponent.points, 0);
  }

  for (const [id, row] of playerMap) {
    const expected = stats.get(id);
    for (const field of ['score','wins','draws','losses','byes','buchholz','sonneborn_berger','progressive_score','color_balance']) {
      if (row[field] !== undefined && row[field] !== null && !closeEnough(row[field], expected[field] ?? 0)) {
        issues.push('Puan tablosu ile maç kayıtları uyuşmuyor · ' + field);
      }
    }
  }

  if (tournament?.status === 'completed') {
    if (matchRows.length === 0) issues.push('Tamamlanmış turnuvada hiçbir eşleşme kaydı bulunmuyor.');
    for (const match of matchRows) {
      if (match.result === 'bye') continue;
      if (match.game_status !== 'completed' || !VALID_RESULTS.has(match.game_result) ||
          (match.result && match.result !== match.game_result)) {
        issues.push('Tamamlanmış turnuvada sonuçlanmamış veya tutarsız maç var.');
        break;
      }
    }
  }
  if (tournament && Number(tournament.current_round) > Number(tournament.rounds_total)) {
    issues.push('Mevcut tur, toplam tur sayısını aşmış.');
  }

  return {
    valid: issues.length === 0,
    issues: [...new Set(issues)],
    warnings: [...new Set(warnings)],
    standings: [...stats.values()].map(({ opponents, ...row }) => ({ ...row, user_id: row.id }))
  };
}
