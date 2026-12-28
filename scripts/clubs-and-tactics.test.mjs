import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { detectTacticalMotif } from '../src/tacticalInsights.mjs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('clubs are reachable through the existing community navigation and route', () => {
  const tabs = read('src/PageTabs.tsx');
  const app = read('src/App.tsx');
  assert.ok(tabs.includes("id: 'clubs', label: 'Kulüpler'"));
  assert.ok(app.includes("lazy(()=>import('./ClubsCenter'))"));
  assert.ok(app.includes("activePage==='clubs'"));
  assert.ok(app.includes("'awards','friends','clubs','settings'"));
});

test('club UI calls server RPCs and exposes discovery, approvals and moderation', () => {
  const ui = read('src/ClubsCenter.tsx');
  for (const action of ['veyra_club_snapshot','veyra_club_create','veyra_club_join','veyra_club_members','veyra_club_decide_member','veyra_club_leave','veyra_club_set_admin','veyra_club_close']) {
    assert.ok(ui.includes(action), 'Missing RPC ' + action);
  }
  assert.ok(ui.includes('signInAnonymously'));
  assert.ok(ui.includes('Kulüpleri keşfet'));
  assert.ok(ui.includes('Yönetici yap'));
});

test('club migration protects tables and restricts management to authenticated owners/admins', () => {
  const sql = read('supabase/migrations/20261228202045_veyra_clubs.sql');
  const hardening = read('supabase/migrations/20261228202213_harden_veyra_club_rls.sql');
  assert.ok(sql.includes('enable row level security'));
  assert.ok(sql.includes('revoke all on public.veyra_clubs from anon, authenticated'));
  assert.ok(sql.includes('revoke all on public.veyra_club_members from anon, authenticated'));
  assert.ok(sql.includes('auth.uid()'));
  assert.ok(sql.includes("coalesce(v_role,'') not in ('owner','admin')"));
  assert.ok(sql.includes('p_user_id=v_user'));
  assert.ok(sql.includes('Kulübü yalnızca kurucusu kapatabilir'));
  assert.ok(sql.includes('>= 200'));
  assert.ok(hardening.includes('security invoker'));
  assert.ok(hardening.includes('create schema if not exists private'));
  assert.ok(hardening.includes('private.veyra_club_can_read_members'));
});

test('Game Review recognizes a verified pin and skewer without misclassifying blocked rays', () => {
  assert.equal(detectTacticalMotif('4k3/4n3/8/8/8/8/R7/7K w - - 0 1', 'a2e2').motif, 'Açmaz');
  assert.equal(detectTacticalMotif('4r1k1/4q3/8/8/8/8/R7/7K w - - 0 1', 'a2e2').motif, 'Şiş');
  const blocked = detectTacticalMotif('4k3/4n3/8/4p3/8/8/R7/7K w - - 0 1', 'a2e2');
  assert.notEqual(blocked.motif, 'Açmaz');
  assert.notEqual(blocked.motif, 'Şiş');
});

test('club writes are RPC-only and quota checks are serialized',()=>{
  const writes=read('supabase/migrations/20261228210000_veyra_clubs_rpc_only_writes.sql');
  assert.ok(writes.includes('revoke insert,update,delete on public.veyra_clubs from anon, authenticated'));
  assert.ok(writes.includes('revoke insert,update,delete on public.veyra_club_members from anon, authenticated'));
  assert.ok(writes.includes('private.veyra_club_lock_user'));
  assert.ok(writes.includes('private.veyra_club_lock_club'));
  assert.ok(writes.includes('security invoker'));
  assert.ok(writes.includes('private.veyra_club_create(p_name,p_description,p_join_mode)'));
  assert.ok(writes.includes('private.veyra_club_join(p_club_id)'));
});

test('latest club mutation migration removes direct table writes',()=>{
  const sql=read('supabase/migrations/20261228210000_veyra_clubs_rpc_only_writes.sql');
  assert.ok(sql.includes('revoke insert,update,delete on public.veyra_clubs from anon, authenticated'));
  assert.ok(sql.includes('revoke insert,update,delete on public.veyra_club_members from anon, authenticated'));
  assert.ok(sql.includes('pg_advisory_xact_lock'));
  assert.ok(sql.includes('private.veyra_club_decide_member(p_club_id,p_user_id,p_accept)'));
});

test('club privileged helpers use hardened search paths and hide advisory locks',()=>{
  const sql=read('supabase/migrations/20261228211000_veyra_club_lock_path_hardening.sql');
  assert.ok(sql.includes('set search_path = pg_catalog, public, pg_temp'));
  assert.ok(sql.includes('revoke all on function private.veyra_club_lock_user() from public, anon, authenticated'));
  assert.ok(sql.includes('revoke all on function private.veyra_club_lock_club(uuid) from public, anon, authenticated'));
  assert.ok(sql.includes('perform private.veyra_club_lock_user()'));
  assert.ok(sql.includes('perform private.veyra_club_lock_club(p_club_id)'));
});
