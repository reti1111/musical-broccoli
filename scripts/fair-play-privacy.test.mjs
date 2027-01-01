import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('anti-cheat tables are inaccessible to browser roles and protected by RLS', () => {
  const sql = read('supabase/migrations/20261220220000_anti_cheat_foundation.sql');
  for (const table of ['anti_cheat_events', 'anti_cheat_reports', 'anti_cheat_sanctions', 'anti_cheat_move_rate_limits']) {
    assert.ok(sql.includes('alter table public.' + table + ' enable row level security'));
  }
  assert.ok(sql.includes('revoke all on public.anti_cheat_events,public.anti_cheat_reports,public.anti_cheat_sanctions,public.anti_cheat_move_rate_limits from public,anon,authenticated'));
});

test('security events are limited to game request integrity and user reports', () => {
  const sql = read('supabase/migrations/20261220220000_anti_cheat_foundation.sql');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  for (const kind of ['malformed_move_request','foreign_game_move','turn_violation','illegal_move','move_request_flood','player_report']) {
    assert.ok(sql.includes("'" + kind + "'"));
    assert.ok(api.includes('"' + kind + '"'));
  }
  assert.ok(!['navigator.userAgent','navigator.deviceMemory','navigator.hardwareConcurrency','getBattery(','getUserMedia(','clipboard.'].some(token => api.includes(token)));
});

test('engine comparison can only be submitted after a completed game and is labelled preliminary', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const online = read('src/OnlinePlay.tsx');
  assert.ok(online.includes("gameRow.status!=='completed'"));
  assert.ok(online.includes('doğrulanmamış ön inceleme sinyalidir'));
  assert.ok(online.includes('otomatik yaptırım uygulanmadı'));
  assert.ok(api.includes('engine_analysis_status: "not_run"'));
});

test('player reports are game-scoped, deduplicated, and have bounded details', () => {
  const sql = read('supabase/migrations/20261220220000_anti_cheat_foundation.sql');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  assert.ok(sql.includes('unique(game_id,reporter_id)'));
  assert.ok(sql.includes('char_length(details) <= 500'));
  assert.ok(api.includes('Yalnızca kendi oynadığın maçtaki rakibi bildirebilirsin.'));
  assert.ok(api.includes('Bu maç için zaten bildirim gönderdin.'));
});

test('Fair Play settings explain privacy boundaries and avoid treating engine scores as verdicts', () => {
  const settings = read('src/SettingsCenter.tsx');
  const docs = read('docs/FAIR_PLAY_PRIVACY.md');
  assert.ok(settings.includes('cihaz parmak izi, klavye/ekran kaydı, kamera veya mikrofon verisi toplamaz'));
  assert.ok(settings.includes('yalnızca maç bittikten sonra sen başlattığında'));
  assert.ok(docs.includes('No automatic permanent ban'));
  assert.ok(docs.includes('not proof of engine use'));
});
