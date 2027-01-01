import { Chess } from 'chess.js';

const MAX_SHARE_LENGTH = 2600;
const ID = 'shared-' + 'rift';

export function validateCustomRift(input) {
  const title = String(input.title ?? '').trim().slice(0, 48);
  const story = String(input.story ?? '').trim().slice(0, 180);
  const objective = String(input.objective ?? '').trim().slice(0, 100);
  const fen = String(input.fen ?? '').trim();
  const solution = String(input.solution ?? '').trim().toLowerCase();
  if (!title || !story || !objective) throw new Error('Başlık, hikâye ve hedef alanları boş bırakılamaz.');
  if (fen.length > 120) throw new Error('FEN konumu çok uzun.');
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(solution)) throw new Error('Hamle UCI biçiminde olmalı. Örnek: e2e4 veya a7a8q.');
  let game;
  try { game = new Chess(fen); } catch { throw new Error('FEN geçersiz. Taş yerleşimini ve sıra bilgisini kontrol et.'); }
  const startingFen = game.fen();
  try {
    const move = game.move({
      from: solution.slice(0, 2),
      to: solution.slice(2, 4),
      ...(solution.length === 5 ? { promotion: solution[4] } : {}),
    });
    if (!move) throw new Error('Hamle yasal değil.');
  } catch {
    throw new Error('Belirttiğin çözüm hamlesi bu FEN konumunda yasal değil.');
  }
  return {
    id: ID,
    chapter: 'OYUNCU YARATIMI',
    title,
    subtitle: 'Topluluk tarafından oluşturulan zaman yarığı.',
    story,
    objective,
    fen: startingFen,
    solution,
    solutionLabel: solution.toUpperCase(),
    success: 'Harika! Oluşturulan yarığın hedefini tamamladın.',
    shard: 'Yaratıcı Yankısı',
    difficulty: 'Özel',
  };
}

export function buildRiftShareUrl(input, baseUrl) {
  const trial = validateCustomRift(input);
  const payload = {
    title: trial.title,
    story: trial.story,
    objective: trial.objective,
    fen: trial.fen,
    solution: trial.solution,
  };
  const url = new URL(baseUrl);
  url.searchParams.set('rift', JSON.stringify(payload));
  const result = url.toString();
  if (result.length > MAX_SHARE_LENGTH) throw new Error('Paylaşım bağlantısı çok uzun.');
  return result;
}

export function readSharedRift(search) {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('rift');
    if (!raw || raw.length > MAX_SHARE_LENGTH) return null;
    const payload = JSON.parse(raw);
    return validateCustomRift(payload);
  } catch {
    return null;
  }
}
