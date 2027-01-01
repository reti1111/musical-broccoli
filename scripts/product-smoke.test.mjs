import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('all account-free product pages are represented in navigation and route parsing', () => {
  const tabs = read('src/PageTabs.tsx');
  const app = read('src/App.tsx');
  const expected = ['home', 'play', 'online', 'variants', 'academy', 'openings', 'coach', 'analysis', 'records', 'awards', 'friends', 'clubs', 'settings', 'profile', 'statistics', 'messages', 'support', 'explorer', 'leaderboard', 'tv', 'vision', 'training', 'game-review'];
  for (const page of expected) {
    assert.ok(tabs.includes("'" + page + "'"), 'Missing navigation page: ' + page);
    assert.ok(app.includes("'" + page + "'"), 'Missing route handling: ' + page);
  }
});

test('Lichess linking uses PKCE and keeps its access token in tab session storage', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes('code_challenge_method'));
  assert.ok(accounts.includes('S256'));
  assert.ok(accounts.includes('sessionStorage'));
  assert.ok(accounts.includes('TOKEN_KEY'));
  assert.ok(accounts.includes('state'));
  assert.ok(!accounts.includes('type="password"'), 'The account screen must not request an external password');
});

test('Chess.com integration is explicitly based on its public profile API', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes('api.chess.com/pub'));
  assert.ok(accounts.includes('verified'));
});

test('Chess.com verification challenge survives reload and is tied to the linked username', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes('CHALLENGE_KEY'));
  assert.ok(accounts.includes('readPendingChallenge'));
  assert.ok(accounts.includes('pending.username.toLowerCase()'));
  assert.ok(accounts.includes('24 * 60 * 60 * 1000'));
  assert.ok(accounts.includes('localStorage.removeItem(CHALLENGE_KEY)'));
});

test('changing Chess.com usernames resets old ownership proof', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes('const sameProfile = previous?.username.toLowerCase() === profile.username.toLowerCase()'));
  assert.ok(accounts.includes('verified: sameProfile ? previous?.verified ?? false : false'));
  assert.ok(accounts.includes('...(sameProfile && previous?.verifiedAt'));
});

test('dual-linked accounts can choose a primary public profile', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes("primary?: 'lichess' | 'chesscom'"));
  assert.ok(accounts.includes('function choosePrimary'));
  assert.ok(accounts.includes('primary-account-select'));
  assert.ok(accounts.includes("links.primary === 'chesscom' && links.chesscom ? 'chesscom'"));
  assert.ok(accounts.includes('Lichess ve Chess.com hesaplarını birleştirmez'));
});

test('Veyra Platform Bridge reads public game archives for linked providers', () => {
  const accounts = read('src/AccountsCenter.tsx');
  const bridge = read('src/PlatformBridge.tsx');
  assert.ok(accounts.includes("import PlatformBridge from './PlatformBridge'"));
  assert.ok(accounts.includes('<PlatformBridge accounts={syncAccounts}'));
  assert.ok(bridge.includes('lichess.org/api/games/user/'));
  assert.ok(bridge.includes('api.chess.com/pub/player/'));
  assert.ok(bridge.includes('pgnInJson=true'));
  assert.ok(bridge.includes('Şimdi eşitle'));
  assert.ok(bridge.includes('Dış platform puanları Veyra Elo puanı değildir'));
});

test('settings centre exposes the full control categories and local backup safeguards', () => {
  const settings = read('src/SettingsCenter.tsx');
  const store = read('src/settingsStore.ts');
  for (const category of ['general','board','game','sound','coach','accessibility','shortcuts','privacy','advanced']) {
    assert.ok(settings.includes("id:'" + category + "'"), 'Missing settings category: ' + category);
  }
  for (const feature of ['exportAll','importBackup','clearStudy','clearAll','diagnostics','settings-search']) {
    assert.ok(settings.includes(feature), 'Missing settings workflow: ' + feature);
  }
  assert.ok(settings.includes("key.startsWith(APP_PREFIX)"));
  assert.ok(settings.includes("key.startsWith(APP_PREFIX)||typeof value!=='string'"));
  assert.ok(store.includes('highContrast'));
  assert.ok(store.includes('focusIndicators'));
  assert.ok(store.includes('soundVolume'));
});

test('Stockfish distribution remains pinned and integrity-checked', () => {
  const copier = read('scripts/copy-stockfish.mjs');
  assert.ok(copier.includes('createHash'));
  assert.ok(copier.includes('sha256'));
  assert.ok(copier.includes('stockfish-19-lite-single.wasm'));
  assert.ok(copier.includes('integrity check failed'));
});


test('game archive supports search, outcome/mode filters and portable PGN export', () => {
  const records = read('src/RecordsCenter.tsx');
  for (const feature of ['setQuery','resultFilter','modeFilter','exportAll','exportOne','application/x-chess-pgn','records-filters']) {
    assert.ok(records.includes(feature), 'Missing archive feature: ' + feature);
  }
  assert.ok(records.includes(".slice(0,20)") === false, 'Archive view must not silently mutate the stored archive');
});

test('navigation uses Veyra labels and separates the main product areas', () => {
  const tabs = read('src/PageTabs.tsx');
  for (const label of ["label: 'Veyra Coach'", "label: 'Analiz masası'", "label: 'Oyun arşivi'", "label: 'Hesap bağlantıları'"]) assert.ok(tabs.includes(label));
  for (const group of ["label: 'OYNA'", "label: 'ÖĞREN'", "label: 'ANALİZ'", "label: 'TOPLULUK'", "label: 'HESAP'"]) assert.ok(tabs.includes(group));
  assert.ok(!tabs.includes('Lichess TV'));
});


test('archive opening insights are derived only from locally saved PGN move prefixes', () => {
  const records = read('src/RecordsCenter.tsx');
  assert.ok(records.includes("import studyData from './studyData.json'"));
  assert.ok(records.includes('parsed.loadPgn(item.pgn)'));
  assert.ok(records.includes('plies>=4'));
  assert.ok(records.includes('Büyükusta verisi veya genel açılış kazanma oranı değildir'));
});

test('account linking is available as a separate optional page without forcing account creation for local play', () => {
  const app = read('src/App.tsx');
  const tabs = read('src/PageTabs.tsx');
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(app.includes("lazy(()=>import('./AccountsCenter'))"));
  assert.ok(app.includes("activePage==='accounts'"));
  assert.ok(tabs.includes("label: 'Hesap bağlantıları'"));
  assert.ok(accounts.includes('connectLichess'));
  assert.ok(accounts.includes('verifyChessCom'));
  assert.ok(app.includes("PlayerCenter archive={archive}"));
});

test('external archives auto-sync linked public profiles on account entry and retry every twelve hours', () => {
  const accounts = read('src/AccountsCenter.tsx');
  const bridge = read('src/PlatformBridge.tsx');
  assert.ok(accounts.includes('const syncAccounts = useMemo'));
  assert.ok(accounts.includes("provider: 'lichess' as const"));
  assert.ok(accounts.includes("provider: 'chesscom' as const"));
  assert.ok(accounts.includes("...(links.chesscom?.username ? [{ provider: 'chesscom' as const, username: links.chesscom.username }] : []),"));
  assert.ok(accounts.includes('<PlatformBridge accounts={syncAccounts}'));
  assert.ok(bridge.includes('AUTO_SYNC_INTERVAL = 12 * 60 * 60 * 1000'));
  assert.ok(bridge.includes('void syncAll(false)'));
  assert.ok(bridge.includes('visibilitychange'));
  assert.ok(bridge.includes('writeSyncRecord'));
  assert.ok(bridge.includes('for (const source of accounts)'));
  assert.ok(bridge.includes('importGamesRef.current(result)'));
  assert.ok(bridge.includes('tarayıcı kapalıyken arka planda çalışmaz'));
});

test('automatic external archive sync keeps API requests sequential and limits each source to fifty games', () => {
  const bridge = read('src/PlatformBridge.tsx');
  assert.ok(bridge.includes('// Keep requests sequential'));
  assert.ok(bridge.includes('?max=50&pgnInJson=true'));
  assert.ok(bridge.includes('games.length >= 50'));
  assert.ok(bridge.includes('latestArchives'));
});


test('online arena uses Supabase Auth, matchmaking Edge Function and realtime game updates', () => {
  const online = read('src/OnlinePlay.tsx');
  const client = read('src/supabase.ts');
  const pkg = JSON.parse(read('package.json'));
  assert.ok(online.includes('supabase.auth.signInAnonymously'));
  assert.ok(!online.includes('supabase.auth.signUp'));
  assert.ok(!online.includes('supabase.auth.signInWithPassword'));
  assert.ok(online.includes("action:'join_queue'"));
  assert.ok(online.includes("action:'submit_move'"));
  assert.ok(online.includes('postgres_changes'));
  assert.ok(online.includes('chess.js'));
  assert.equal(pkg.dependencies['@supabase/supabase-js'], '2.120.1');
  assert.ok(client.includes('sb_publishable_'));
  assert.ok(!client.includes('service_role'));
  assert.ok(!client.includes('SUPABASE_SECRET'));
});


test('matchmaking widens rating tolerance, excludes already-playing users, and supports realtime-first queue updates', () => {
  const online = read('src/OnlinePlay.tsx');
  const migration = read('supabase/migrations/20261229170521_improve_matchmaking_tolerance_and_cleanup.sql');
  assert.ok(online.includes("veyra-matchmaking-'+session.user.id"));
  assert.ok(online.includes("event:'INSERT',schema:'public',table:'games'"));
  assert.ok(online.includes("event:'UPDATE',schema:'public',table:'games'"));
  assert.ok(online.includes("setInterval(()=>{if(document.visibilityState==='visible')void check();},2500)"));
  assert.ok(migration.includes("pg_advisory_xact_lock"));
  assert.ok(migration.includes("interval '15 minutes'"));
  assert.ok(migration.includes("floor(extract(epoch from (pg_catalog.now() - q.queued_at)) / 15) * 100"));
  assert.ok(migration.includes("least(\n        2000,"));
  assert.ok(migration.includes("and not exists (\n      select 1 from public.games g"));
  assert.ok(migration.includes("grant execute on function public.veyra_join_matchmaking"));
  const leaseMigration = read('supabase/migrations/20261229171004_matchmaking_presence_lease.sql');
  const instantUnrated = read('supabase/migrations/20261229171324_instant_unrated_cross_rating_matchmaking.sql');
  assert.ok(instantUnrated.includes("not p_rated"));
  assert.ok(instantUnrated.includes("q.time_control_seconds = p_time_control_seconds"));
  assert.ok(instantUnrated.includes("q.increment_seconds = p_increment_seconds"));
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  assert.ok(leaseMigration.includes("last_seen_at < pg_catalog.now() - interval '90 seconds'"));
  assert.ok(leaseMigration.includes("create or replace function public.veyra_heartbeat_matchmaking"));
  assert.ok(edge.includes("'heartbeat_queue'"));
  assert.ok(edge.includes('veyra_heartbeat_matchmaking'));
  assert.ok(online.includes("action:'heartbeat_queue'"));
  assert.ok(online.includes('heartbeatTimer=window.setInterval(()=>void heartbeat(),20000)'));
  assert.ok(online.includes('await joinQueue(customSettings)'));
});


test('matchmaking retries preserve original queue age unless the player changes mode', () => {
  const migration = read('supabase/migrations/20261229170711_idempotent_matchmaking_queue_retries.sql');
  assert.ok(migration.includes('on conflict (user_id) do update'));
  assert.ok(migration.includes('public.matchmaking_queue.queued_at'));
  assert.ok(migration.includes('is distinct from excluded.time_control_seconds'));
  assert.ok(migration.includes('is distinct from excluded.increment_seconds'));
  assert.ok(migration.includes('is distinct from excluded.rated'));
  assert.ok(migration.includes('delete from public.matchmaking_queue q where q.user_id in (p_user_id,v_opponent_id)'));
});


test('active-game restore and duplicate-match checks have dedicated partial indexes', () => {
  const migration = read('supabase/migrations/20261229170820_index_active_matchmaking_games.sql');
  assert.ok(migration.includes('games_white_active_started_idx'));
  assert.ok(migration.includes('games_black_active_started_idx'));
  assert.equal((migration.match(/where status = 'in_progress'/g) ?? []).length, 2);
});

test('online timeout claims respect the authoritative server clock and are throttled under clock drift', () => {
  const online = read('src/OnlinePlay.tsx');
  assert.ok(online.includes('timeoutRetryAfter=useRef(0)'));
  assert.ok(online.includes('timeoutRetryGameId=useRef<string|null>(null)'));
  assert.ok(online.includes('Date.now()<timeoutRetryAfter.current'));
  assert.ok(online.includes('Number(data.remaining_ms??500)'));
  assert.ok(online.includes('Math.min(3000,serverRemaining+150)'));
  assert.ok(online.includes('timeoutRetryAfter.current=Date.now()+2000'));
});

test('private online rooms and completed-game history are integrated into the arena', () => {
  const online = read('src/OnlinePlay.tsx');
  const rooms = read('src/PrivateRoomPanel.tsx');
  const history = read('src/OnlineHistoryPanel.tsx');
  assert.ok(online.includes("import PrivateRoomPanel from './PrivateRoomPanel'"));
  assert.ok(online.includes("import OnlineHistoryPanel from './OnlineHistoryPanel'"));
  assert.ok(rooms.includes("action: 'create_private_room'"));
  assert.ok(rooms.includes("action: 'join_private_room'"));
  assert.ok(rooms.includes("action: 'private_room_snapshot'"));
  assert.ok(rooms.includes("action: 'cancel_private_room'"));
  assert.ok(rooms.includes('encodeURIComponent(created.invite_token ?? \'\')'));
  assert.ok(history.includes(".eq('status', 'completed')"));
  assert.ok(history.includes('.limit(12)'));
});

test('tournament discovery and live tournament viewing are available in a read-only Guest session', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const center = read('src/TournamentCenter.tsx');
  const spectator = read('src/FriendSpectator.tsx');
  assert.ok(api.includes("'tournament_public_snapshot'"));
  assert.ok(api.includes("'spectator_snapshot'"));
  assert.ok(api.includes('publicTournamentGame'));
  assert.ok(api.includes('.in("status", ["active","completed"])'));
  assert.ok(center.includes('supabase.auth.signInAnonymously()'));
  assert.ok(center.includes("session?.user.is_anonymous?'tournament_public_snapshot':'tournament_snapshot'"));
  assert.ok(center.includes('readOnly={isGuest}'));
  assert.ok(center.includes('(registered||host||isGuest)'));
  assert.ok(spectator.includes('readOnly?:boolean'));
  assert.ok(spectator.includes('{!readOnly&&<LiveGameSocial'));
});

test('board preferences include premoves, three auto-queen modes and original move/capture sound themes', () => {
  const store = read('src/settingsStore.ts');
  const settings = read('src/SettingsCenter.tsx');
  const app = read('src/App.tsx');
  const audio = read('src/chessAudio.ts');
  assert.ok(store.includes("autoQueen:'never'|'when-premove'|'always'"));
  assert.ok(store.includes("soundTheme:'default'|'wood'|'classic'|'soft'"));
  assert.ok(store.includes('premoves:boolean'));
  assert.ok(settings.includes("toggle('premoves')"));
  assert.ok(settings.includes("update('autoQueen'"));
  assert.ok(settings.includes('playChessSound(true'));
  assert.ok(app.includes('function queuePremove'));
  assert.ok(app.includes('Ön hamle otomatik oynandı.'));
  assert.ok(app.includes("userSettings.autoQueen==='always'"));
  assert.ok(app.includes('playChessSound(capture,userSettings.soundTheme,userSettings.soundVolume)'));
  assert.ok(audio.includes('createOscillator'));
  assert.ok(audio.includes('capture'));
});

test('Veyra awards unlock original board cosmetics from archived game milestones', () => {
  const awards = read('src/AwardsCenter.tsx');
  const store = read('src/settingsStore.ts');
  assert.ok(awards.includes('İlk Hamle'));
  assert.ok(awards.includes('Yüz Oyun Kulübü'));
  assert.ok(awards.includes('Tahtaya uygula'));
  assert.ok(awards.includes("board:'royal'"));
  assert.ok(awards.includes("mode==='external'"));
  assert.ok(store.includes("'walnut'|'marble'|'royal'|'dusk'"));
});

test('board and sound settings include Veyra collections and a default move sound', () => {
  const store = read('src/settingsStore.ts');
  const settings = read('src/SettingsCenter.tsx');
  const audio = read('src/chessAudio.ts');
  assert.ok(store.includes("soundTheme:'default'|'wood'|'classic'|'soft'"));
  assert.ok(store.includes("soundTheme:'default'"));
  assert.ok(settings.includes("label:'Veyra Default · kısa ve net'"));
  assert.ok(settings.includes("label:'Kraliyet · zümrüt ve altın'"));
  assert.ok(audio.includes("default: { base: capture ? 390 : 515"));
});

test('online matchmaking uses automatic Guest sessions without account registration', () => {
  const friends = read('src/FriendsCenter.tsx');
  const online = read('src/OnlinePlay.tsx');
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(friends.includes("action:'social_snapshot'"));
  assert.ok(friends.includes("'send_friend_request'"));
  assert.ok(friends.includes("'send_challenge'"));
  assert.ok(!friends.includes('Doğrulanmış hesap gerekli'));
  assert.ok(!online.includes('online-verified-gate'));
  assert.ok(online.includes("rated:!isGuest&&rated,rating_range:ratingRange"));
  assert.ok(online.includes("if(isGuest)setRated(false);else if(session)setRated(true)"));
  assert.ok(online.includes("Dereceli maç · Veyra puanım etkilensin"));
  assert.ok(online.includes("Derecesiz maçlar puan farkına bakmadan eşleşir"));
  assert.ok(online.includes('GEÇİCİ MİSAFİR OTURUMU'));
  assert.ok(!online.includes('Veyra hesabı hazır'));
  assert.ok(!online.includes('Hızlı eşleştir · Dereceli'));
  assert.ok(online.includes("get('quick')==='1'"));
  assert.ok(online.includes('void joinQueue(false)'));
  assert.ok(accounts.includes("action: 'verify_platform'"));
});

test('main play page links to quick online matchmaking', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('Hızlı eşleştirme'));
  assert.ok(app.includes('navigateToQuickMatch'));
  assert.ok(app.includes("activePage==='friends'"));
  assert.ok(app.includes("activePage==='awards'"));
});

test('online play offers both Veyra guest matchmaking and the optional Lichess server', () => {
  const app = read('src/App.tsx');
  const online = read('src/OnlinePlay.tsx');
  assert.ok(app.includes("activePage==='online'"));
  assert.ok(online.includes("useState<'veyra'|'lichess'>"));
  assert.ok(online.includes('supabase.auth.signInAnonymously'));
  assert.ok(online.includes("LichessServerPlay"));
  assert.ok(online.includes('Veyra\'nın misafir eşleşmesi'));
  assert.ok(app.includes("activePage==='play'"));
});


test('new player and discovery sections are routed and use real data sources', () => {
  const features = read('src/VeyraFeatures.tsx');
  const app = read('src/App.tsx');
  const tabs = read('src/PageTabs.tsx');
  for (const page of ['profile','statistics','messages','support','explorer','leaderboard','tv','vision']) {
    assert.ok(features.includes("page==='" + page + "'"), 'Missing feature page: ' + page);
    assert.ok(app.includes("'" + page + "'"), 'Missing app route: ' + page);
    assert.ok(tabs.includes("id: '" + page + "'"), 'Missing navigation item: ' + page);
  }
  assert.ok(features.includes("from('messages')"));
  assert.ok(features.includes("from('support_tickets')"));
  assert.ok(features.includes('explorer.lichess.ovh/masters'));
  assert.ok(features.includes("from('profiles')"));
  assert.ok(features.includes('lichess.org/broadcast'));
});

test('profile messaging and support do not expose privileged keys or bypass authentication', () => {
  const features = read('src/VeyraFeatures.tsx');
  const client = read('src/supabase.ts');
  assert.ok(features.includes('sender_id:session.user.id'));
  assert.ok(features.includes('user_id:session.user.id'));
  assert.ok(features.includes('social_snapshot'));
  assert.ok(client.includes('sb_publishable_'));
  assert.ok(!client.includes('service_role'));
});


test('Veyra training hub is routed and includes courses, analysis class, practice and game insights', () => {
  const training = read('src/TrainingHub.tsx');
  const app = read('src/App.tsx');
  const tabs = read('src/PageTabs.tsx');
  const study = JSON.parse(read('src/studyData.json'));
  const lessons = study.tracks.reduce((sum, track) => sum + track.lessons.length, 0);
  assert.ok(lessons >= 55, 'Academy should provide at least 55 lessons');
  assert.ok(app.includes("activePage==='training'"));
  assert.ok(tabs.includes("id: 'training', label: 'Antrenman'"));
  for (const label of ['Satranç kursları','Analiz sınıfı','Taktik antrenmanı','Veyra Insights']) assert.ok(training.includes(label));
  assert.ok(training.includes("onNavigate('analysis')"));
  assert.ok(training.includes("onNavigate('records')"));
  assert.ok(training.includes('Aimchess benzeri gelişim özeti'));
});

test('Veyra training mate puzzle has a legal one-move checkmate solution', async () => {
  const { Chess } = await import('chess.js');
  const training = read('src/TrainingHub.tsx');
  const fen = training.match(/const PUZZLE_FEN='([^']+)'/)?.[1];
  assert.ok(fen, 'Missing training puzzle FEN');
  const game = new Chess(fen);
  const mate = game.moves({ verbose: true }).find(move => move.san === 'Qxf7#');
  assert.ok(mate, 'Expected Qxf7# to be legal in the training puzzle');
  game.move({ from: mate.from, to: mate.to, promotion: 'q' });
  assert.equal(game.isCheckmate(), true);
});

test('Chess.com is a read-only optional public profile and never asks for a password', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes('api.chess.com/pub'));
  assert.ok(accounts.includes('sahiplik kanıtı değildir'));
  assert.ok(accounts.includes('Veyra çevrim içi özellikleri için artık bu doğrulama gerekli değil'));
  assert.ok(!accounts.includes('Ayarlar → Profil → Details'));
  assert.ok(!accounts.includes('type="password"'));
});;


test('Veyra awards include at least thirty-five original progress achievements', () => {
  const awards = read('src/AwardsCenter.tsx');
  const ids = [...awards.matchAll(/\{id:'([^']+)'/g)].map(match => match[1]);
  assert.ok(ids.length >= 35, 'Expected an expanded awards catalogue');
  assert.equal(new Set(ids).size, ids.length, 'Award IDs must be unique');
  for (const id of ['five-win-streak','castling-first','promotion-first','hundred-external']) assert.ok(ids.includes(id));
});

test('FIDE profile lookup uses the documented public Lichess FIDE API without claiming ownership', () => {
  const panel = read('src/FideProfilePanel.tsx');
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes("import FideProfilePanel from './FideProfilePanel'"));
  assert.ok(panel.includes('https://lichess.org/api/fide/player?q='));
  assert.ok(panel.includes('standard'));
  assert.ok(panel.includes('rapid'));
  assert.ok(panel.includes('blitz'));
  assert.ok(panel.includes('Sahiplik doğrulaması yapılmadı'));
});


test('online arena restores the authenticated player active game after a page reload', () => {
  const online = read('src/OnlinePlay.tsx');
  assert.ok(online.includes('const restoreActiveGame=async()=>'));
  assert.ok(online.includes(".or('white_player_id.eq.'+session.user.id+',black_player_id.eq.'+session.user.id)"));
  assert.ok(online.includes(".eq('status','in_progress')"));
  assert.ok(online.includes("if(requestedGameId)lookup=lookup.eq('id',requestedGameId)"));
  assert.ok(online.includes('setQueueState(\'matched\')'));
  assert.ok(online.includes('Aktif maçın geri yüklendi'));
});


test('online arena automatically claims an expired clock through the server', () => {
  const online = read('src/OnlinePlay.tsx');
  assert.ok(online.includes("action:'claim_timeout'"));
  assert.ok(online.includes('const myClock=myColor==='));
  assert.ok(online.includes('timeoutClaimed.current===gameId'));
  assert.ok(online.includes("if(data?.status==='active')"));
});


test('online arena supports secure resignation, draw negotiation, and rematch invitations', () => {
  const online = read('src/OnlinePlay.tsx');
  assert.ok(online.includes("action:'resign_game'"));
  assert.ok(online.includes("action:'offer_draw'"));
  assert.ok(online.includes("action:'respond_draw'"));
  assert.ok(online.includes("action:'request_rematch'"));
  assert.ok(online.includes('Beraberlik teklif et'));
  assert.ok(online.includes('Rakibin beraberlik teklif etti.'));
  assert.ok(online.includes('Maçı terk et'));
  assert.ok(online.includes('Aynı rakiple rövanş iste'));
  assert.ok(online.includes('draw_offer_by'));
  assert.ok(online.includes('window.confirm('));
  const friends = read('src/FriendsCenter.tsx');
  assert.ok(friends.includes('incomingChallenges'));
  assert.ok(friends.includes('Bekleyen davetler'));
});


test('Analysis Studio reuses bounded, expiring Stockfish analysis cache entries', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  const cache = read('src/engineAnalysisCache.ts');
  assert.ok(analysis.includes("import { readEngineAnalysisCache, writeEngineAnalysisCache } from './engineAnalysisCache'"));
  assert.ok(analysis.includes("const cacheKey=['analysis-studio-uci-v2',positionFen,depth,seconds,multiPv,engineMode,threads,hashSize].join"));
  assert.ok(analysis.includes('readEngineAnalysisCache<Candidate[]>(cacheKey)'));
  assert.ok(analysis.includes('writeEngineAnalysisCache(cacheKey,completed)'));
  assert.ok(cache.includes('CACHE_TTL=7*24*60*60*1000'));
  assert.ok(cache.includes('CACHE_LIMIT=80'));
  assert.ok(cache.includes('now-entry.savedAt>CACHE_TTL'));
  assert.ok(cache.includes('slice(0,CACHE_LIMIT)'));
  assert.ok(cache.includes('catch{return {};}'));
});


test('Analysis Studio stores linked variation branches and can continue from any preview ply', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  assert.ok(analysis.includes('parentId?:string;branchPly?:number'));
  assert.ok(analysis.includes('const branchFromPreview='));
  assert.ok(analysis.includes('setBranchOrigin({parentId:parent.id,ply:previewPly'));
  assert.ok(analysis.includes('parentId:branchOrigin.parentId,branchPly:branchOrigin.ply'));
  assert.ok(analysis.includes('Bu konumdan dal aç'));
  assert.ok(analysis.includes('const removeVariation='));
  assert.ok(analysis.includes('analysis-variation-child'));
});


test('Veyra Game Review uses the shared managed Stockfish worker and MultiPV candidates', () => {
  const review = read('src/GameReview.tsx');
  const app = read('src/App.tsx');
  const tabs = read('src/PageTabs.tsx');
  assert.ok(review.includes("new Worker(new URL('./stockfish-engine.worker.ts',import.meta.url),{type:'module'})"));
  assert.ok(review.includes("worker.postMessage('veyra-engine auto')"));
  assert.ok(review.includes("worker.postMessage('uci')"));
  assert.ok(review.includes("setoption name MultiPV value '+multiPv"));
  assert.ok(review.includes('candidateLines'));
  assert.ok(review.includes("worker.postMessage('go depth '+searchDepth)"));
  assert.ok(review.includes("verificationDepthForLoss(loss,runDepth)"));
  assert.ok(review.includes("verification=false;searchDepth=runDepth;index++"));
  assert.ok(review.includes('loadPgn'));
  assert.ok(review.includes('bestSan'));
  assert.ok(review.includes('Blunder'));
  assert.ok(app.includes("activePage==='game-review'"));
  assert.ok(tabs.includes("id: 'game-review'"));
});


test('Game Review can resume a cancelled Stockfish run from the last completed ply without discarding its partial report', () => {
  const review = read('src/GameReview.tsx');
  assert.ok(review.includes('reportSourceRef'));
  assert.ok(review.includes('reportDepthRef'));
  assert.ok(review.includes('const canResume=resume&&reportSourceRef.current===sourcePgn'));
  assert.ok(review.includes('index=seedEntries.length'));
  assert.ok(review.includes("search(positions[index],'before')"));
  assert.ok(review.includes('Kaldığın yerden sürdür'));
  assert.ok(review.includes('setReport(seedEntries)'));
});


test('Game Review 2.0 provides interactive board, evaluation graph, move retry, opening match and side reports', () => {
  const review = read('src/GameReview.tsx');
  assert.ok(review.includes('İnteraktif analiz tahtası'));
  assert.ok(review.includes('DEĞERLENDİRME GRAFİĞİ'));
  assert.ok(review.includes('Doğru hamleyi kendin bul'));
  assert.ok(review.includes('AÇILIŞ KİTABI KARŞILAŞTIRMASI'));
  assert.ok(review.includes('Beyaz ve Siyah raporu'));
  assert.ok(review.includes('bestUci'));
  assert.ok(review.includes('studyData.json'));
});


test('online quick-match completion offers quick analysis and full Game Review with the saved PGN', () => {
  const online = read('src/OnlinePlay.tsx');
  const review = read('src/GameReview.tsx');
  assert.ok(online.includes("setReviewMode('quick')"));
  assert.ok(online.includes("setReviewMode('full')"));
  assert.ok(online.includes('autoStartDepth={reviewMode===\'quick\'||reviewMode===\'guard\'?8:12}'));
  assert.ok(online.includes('gameRow.pgn.replace(/\\*\\s*$/'));
  assert.ok(online.includes('MAÇ TAMAMLANDI · MAÇ SONU RAPORU'));
  assert.ok(review.includes('initialPgn?:string;onInitialPgnConsumed?:()=>void;autoStartDepth?:number'));
});

test('Game Review exposes engine presets, configurable evaluation bar and move feedback controls', () => {
  const review = read('src/GameReview.tsx');
  assert.ok(review.includes('Analiz ayarları'));
  assert.ok(review.includes('Hızlı · 8'));
  assert.ok(review.includes('Standart · 12'));
  assert.ok(review.includes('Derin · 15'));
  assert.ok(review.includes('Değerlendirme çubuğu'));
  assert.ok(review.includes('showMoveFeedback'));
  assert.ok(review.includes('showMoveLabels'));
  assert.ok(review.includes('showEvalGraph'));
});


test('Game Review teaches missed moves with real Stockfish principal variations and guided retry', () => {
  const review = read('src/GameReview.tsx');
  const helper = read('src/moveFeedback.mjs');
  assert.ok(review.includes('bestLine:string[];replyLine:string[]'));
  assert.ok(helper.includes('const pvMatch = line.match(/\\bpv (.+)$/)'));
  assert.ok(review.includes('pvToSan(positions[index],bestPv)'));
  assert.ok(review.includes('pvToSan(after.fen(),replyPv)'));
  assert.ok(review.includes('Motor varyantları · MultiPV {multiPv}'));
  assert.ok(review.includes('Partideki hamleye karşı en güçlü cevap'));
  assert.ok(review.includes('Doğru hamleyi kendin bul'));
  assert.ok(review.includes('İpucu 1:'));
  assert.ok(review.includes('İpucu 2:'));
  assert.ok(review.includes('uciKey(move)===selectedEntry.bestUci'));
});


test('completed Game Review analyses persist engine-scored mistakes for personalized training', () => {
  const review = read('src/GameReview.tsx');
  const insights = read('src/mistakeInsights.ts');
  const training = read('src/TrainingHub.tsx');
  assert.ok(review.includes("import { saveAnalyzedMistakes } from './mistakeInsights'"));
  assert.ok(review.includes('saveAnalyzedMistakes(sourcePgn,entries)'));
  assert.ok(insights.includes("const STORAGE_KEY='veyra:review-mistake-insights:v1'"));
  assert.ok(insights.includes('move.loss>60'));
  assert.ok(insights.includes('classify(move.bestSan)'));
  assert.ok(insights.includes('games.slice(-50)'));
  assert.ok(training.includes('readMistakeInsights'));
  assert.ok(training.includes('Tekrarlayan hata örüntülerin'));
  assert.ok(training.includes('STOCKFISH İNCELEMELERİNDEN'));
  assert.ok(training.includes('mistakeInsights.categories.map'));
  assert.ok(training.includes('ÖNERİLEN ÇALIŞMA'));
});





test('personal mistake trainer stores replayable engine positions and offers validated best-move puzzles', () => {
  const insights = read('src/mistakeInsights.ts');
  const trainer = read('src/PersonalMistakeTrainer.tsx');
  const training = read('src/TrainingHub.tsx');
  assert.ok(insights.includes("color?:'w'|'b';fen?:string;bestUci?:string;bestLine?:string[];replyLine?:string[]"));
  assert.ok(insights.includes('fen:move.fen,bestUci:move.bestUci,bestLine:move.bestLine,replyLine:move.replyLine'));
  assert.ok(insights.includes('readPersonalMistakePuzzles'));
  assert.ok(trainer.includes('return !!game.moves({verbose:true}).find(candidate=>uciKey(candidate)===item.bestUci);'));
  assert.ok(trainer.includes('readPersonalMistakePuzzles'));
  assert.ok(trainer.includes('uciKey(move)===active.bestUci'));
  assert.ok(trainer.includes('Hata arşivinden taktik akademisi'));
  assert.ok(training.includes('<PersonalMistakeTrainer/>'));
});


test('personal puzzle academy provides deterministic daily missions, difficulty bands, progress and streaks', () => {
  const trainer = read('src/PersonalMistakeTrainer.tsx');
  const progress = read('src/personalTrainingProgress.ts');
  assert.ok(trainer.includes("useState<Mode>('daily')"));
  assert.ok(trainer.includes("slice(0,3)"));
  assert.ok(trainer.includes("item.loss<=100?'easy':item.loss<=200?'medium':'hard'"));
  assert.ok(trainer.includes("recordDailySolve(today,puzzleKey(active),dailyGoal)"));
  assert.ok(trainer.includes('GÜNLÜK SERİ'));
  assert.ok(trainer.includes('Tüm bulmacalar'));
  assert.ok(trainer.includes("(['all','easy','medium','hard'] as Difficulty[])"));
  assert.ok(progress.includes("veyra:personal-training-progress:v1"));
  assert.ok(progress.includes('getTrainingStats'));
  assert.ok(progress.includes('completedDays'));
  assert.ok(progress.includes('localDayKey'));
  assert.ok(progress.includes('localStorage.setItem'));
});


test('Veyra weekly academy challenge calculates weekly goals, XP and lifetime levels from completed local missions', () => {
 const progress=read('src/personalTrainingProgress.ts');
 const weekly=read('src/WeeklyTrainingChallenge.tsx');
 const hub=read('src/TrainingHub.tsx');
 assert.ok(progress.includes('getWeeklyTrainingStats'));
 assert.ok(progress.includes('veyra:training-progress'));
 assert.ok(weekly.includes('stats.completedDays}'));
 assert.ok(weekly.includes('stats.xp}'));
 assert.ok(weekly.includes('stats.lifetimeXp'));
 assert.ok(weekly.includes('storage'));
 assert.ok(hub.includes('<WeeklyTrainingChallenge/>'));
});


test('Veyra weekly league displays authenticated standings from server-verified rated games', () => {
 const league=read('src/WeeklyLeague.tsx');
 const hub=read('src/TrainingHub.tsx');
 assert.ok(league.includes("action:'weekly_league_snapshot'"));
 assert.ok(league.includes('my_standing'));
 assert.ok(league.includes('Yalnızca tamamlanan dereceli çevrim içi maçlar'));
 assert.ok(league.includes('3 puan'));
 assert.ok(hub.includes('<WeeklyLeague/>'));
});


test('Veyra Academy 2.0 includes 25 searchable gambits, opening trap lessons, improvement habits and interactive quizzes', () => {
  const academy = read('src/AcademyLibrary.tsx');
  const hub = read('src/TrainingHub.tsx');
  const css = read('src/training.css');
  assert.ok((academy.match(/\{name:'/g) || []).length >= 25, 'Expected at least 25 gambit entries');
  for (const label of ['Şah Gambiti','Evans Gambiti','Danimarka Gambiti','Smith–Morra Gambiti','Benko Gambiti','Marshall Saldırısı']) assert.ok(academy.includes(label));
  for (const label of ['Legal Tuzağı','Fried Liver Saldırısı','Blackburne–Shilling Tuzağı','Englund Vezir Tuzağı']) assert.ok(academy.includes(label));
  assert.ok(academy.includes('Nasıl önlersin?'));
  assert.ok(academy.includes('Her hamleden önce rakibin tehdidi'));
  assert.ok(academy.includes('Örnek 25 dakikalık çalışma'));
  assert.ok(academy.includes('Bulmacaları sıfırla'));
  assert.ok(hub.includes("tabButton('academy','Açılış laboratuvarı')"));
  assert.ok(hub.includes('<AcademyLibrary/>'));
  assert.ok(css.includes('.academy-library-hero'));
  assert.ok(css.includes('@media(max-width:760px)'));
});

test('Veyra Academy places the gambit and trap library inside the dedicated Academy page', () => {
  const study = read('src/StudyCenter.tsx');
  assert.ok(study.includes("import AcademyLibrary from './AcademyLibrary'"));
  assert.ok(study.includes("id:'gambits',label:'Gambitler & tuzaklar'"));
  assert.ok(study.includes("tab==='gambits'"));
  assert.ok(study.includes('<AcademyLibrary/>'));
});


test('interactive gambit academy offers legal chess.js replay, free board moves and persistent lesson completion', async () => {
  const trainer = read('src/GambitBoardTrainer.tsx');
  const library = read('src/AcademyLibrary.tsx');
  const css = read('src/training.css');
  const { Chess } = await import('chess.js');
  const courses = [
    ['e4','e5','f4','exf4','Nf3','g5','Bc4','g4','O-O'],
    ['e4','e5','Nf3','Nc6','Bc4','Bc5','b4','Bxb4','c3','Ba5','d4'],
    ['e4','e5','d4','exd4','c3','dxc3','Bc4','cxb2','Bxb2'],
    ['e4','c5','d4','cxd4','c3','dxc3','Nxc3','Nc6','Nf3','d6','Bc4'],
    ['d4','Nf6','c4','c5','d5','b5','cxb5','a6','bxa6','Bxa6']
  ];
  for (const line of courses) {
    const game = new Chess();
    for (const san of line) assert.ok(game.move(san), 'Illegal gambit lesson move: '+san);
  }
  assert.ok(trainer.includes("from 'chess.js'"));
  assert.ok(trainer.includes('moves({square:selected,verbose:true})'));
  assert.ok(trainer.includes('veyra:academy-gambit-lessons:v1'));
  assert.ok(trainer.includes('Çizgiyi göster'));
  assert.ok(trainer.includes('aria-live="polite"'));
  assert.ok(library.includes('<GambitBoardTrainer/>'));
  assert.ok(library.includes("'♜ Tahta üzerinde çalış'"));
  assert.ok(css.includes('.gambit-board'));
  assert.ok(css.includes('@media(max-width:720px)'));
});


test('Veyra Tactics Arena validates classic mates and the multi-move Opera Game combination', async () => {
  const { Chess } = await import('chess.js');
  const arena = read('src/GambitTacticsArena.tsx');
  const puzzles = [
    { setup: ['e4','e5','Nf3','d6','Bc4','Bg4','Nc3','g6'], line: ['Nxe5','Bxd1','Bxf7+','Ke7','Nd5#'] },
    { setup: ['e4','e5','Bc4','Nc6','Qh5','Nf6'], line: ['Qxf7#'] },
    { setup: ['f3','e5','g4'], line: ['Qh4#'] },
    { fen: '7k/6pp/5Q2/8/8/8/8/6RK w - - 0 1', line: ['Qxg7#'] },
    { fen: 'k7/8/1QK5/8/8/8/8/8 w - - 0 1', line: ['Qb7#'] },
    { setup: ['e4','e5','Nf3','d6','d4','Bg4','dxe5','Bxf3','Qxf3','dxe5','Bc4','Nf6','Qb3','Qe7','Nc3','c6','Bg5','b5','Nxb5','cxb5','Bxb5+','Nbd7','O-O-O','Rd8'], line: ['Rxd7','Rxd7','Rd1','Qe6','Bxd7+','Nxd7','Qb8+','Nxb8','Rd8#'] }
  ];
  for (const puzzle of puzzles) {
    const game = puzzle.fen ? new Chess(puzzle.fen) : new Chess();
    for (const san of puzzle.setup ?? []) assert.ok(game.move(san), 'Illegal tactic setup move: '+san);
    for (const san of puzzle.line) assert.ok(game.move(san), 'Illegal tactic solution move: '+san);
    assert.equal(game.isCheckmate(), true, 'Every curated tactical line should end in checkmate');
  }
  assert.ok(arena.includes("veyra:tactics-arena:v2"));
  assert.ok(arena.includes('Rakibin cevabı otomatik oynandı'));
  assert.ok(arena.includes('hintLevel+1'));
  assert.ok(arena.includes('dailyIndex()'));
  assert.ok(arena.includes('dailySolvedDates'));
  assert.ok(arena.includes('stockfish/stockfish-19-lite-single.js'));
  assert.ok(arena.includes("worker.postMessage('go depth 12')"));
  assert.ok(arena.includes('Stockfish değerlendirmesi'));
  assert.ok(arena.includes("'Başlangıç'|'Orta'|'İleri'"));
  assert.ok(arena.includes('correct:progress.correct+1'));
  assert.ok(arena.includes('aria-live="polite"'));
  const academy = read('src/AcademyLibrary.tsx');
  const css = read('src/training.css');
  assert.ok(academy.includes("id==='tactics'?'◆ Taktik Arenası'"));
  assert.ok(academy.includes('<GambitTacticsArena/>'));
  assert.ok(css.includes('.tactics-arena'));
  assert.ok(css.includes('@media(max-width:760px){.tactics-layout'));
});


test('Veyra friend tactical duels are server-validated and integrated into the training hub', async () => {
  const duel = read('src/TacticalDuelCenter.tsx');
  const hub = read('src/TrainingHub.tsx');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const migration = read('supabase/migrations/20261220100000_create_friend_tactics_duels.sql');
  const css = read('src/training.css');
  assert.ok(hub.includes("tabButton('duels','Arkadaş düellosu')"));
  assert.ok(hub.includes('<TacticalDuelCenter/>'));
  assert.ok(duel.includes("action:'tactics_duel_snapshot'"));
  assert.ok(duel.includes("act('create_tactics_duel'"));
  assert.ok(duel.includes("act('respond_tactics_duel'"));
  assert.ok(duel.includes("act('solve_tactics_duel'"));
  assert.ok(api.includes('tactics_duel_snapshot'));
  assert.ok(api.includes('create_tactics_duel'));
  assert.ok(api.includes('respond_tactics_duel'));
  assert.ok(api.includes('solve_tactics_duel'));
  assert.ok(api.includes("claim_tactics_duel_win"));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(migration.includes('Participants can view their tactics duels'));
  assert.ok(migration.includes('challenger_id <> opponent_id'));
  assert.ok(css.includes('.tactics-duel-board'));
});


test('Veyra tactical duels award atomic weekly points, streaks and persistent achievements', () => {
  const duel = read('src/TacticalDuelCenter.tsx');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const migration = read('supabase/migrations/20261220110000_add_tactics_duel_league_rewards.sql');
  const css = read('src/training.css');
  assert.ok(duel.includes('Veyra Taktik Ligi'));
  assert.ok(duel.includes('weekly.me.allTime.current_streak'));
  assert.ok(duel.includes('AWARD_META'));
  assert.ok(duel.includes('İlk 10 oyuncu'));
  assert.ok(api.includes('tactics_duel_weekly_scores'));
  assert.ok(api.includes('claim_tactics_duel_win'));
  assert.ok(api.includes('points_awarded: 3'));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(migration.includes('grant execute on function public.claim_tactics_duel_win'));
  assert.ok(migration.includes("'streak_10'" ));
  assert.ok(migration.includes("'weekly_60'" ));
  assert.ok(migration.includes('for update'));
  assert.ok(css.includes('.tactics-duel-scoreboard'));
  assert.ok(css.includes('.tactics-duel-award'));
});


test('friend centre exposes private friend profiles, head-to-head history and guarded rematches', () => {
  const friends = read('src/FriendsCenter.tsx');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const css = read('src/social.css');
  assert.ok(friends.includes("action:'social_profile_snapshot'"));
  assert.ok(friends.includes('Profili gör'));
  assert.ok(friends.includes('İKİLİ MAÇ GEÇMİŞİ'));
  assert.ok(friends.includes("request_rematch"));
  assert.ok(friends.includes("source_duel_id"));
  assert.ok(api.includes('if (action === "social_profile_snapshot")'));
  assert.ok(api.includes('Bu oyuncunun ayrıntılı profili yalnızca arkadaşlarına açıktır.'));
  assert.ok(api.includes('Yalnızca tamamlanmış kendi düellolarına rövanş gönderebilirsin.'));
  assert.ok(api.includes('my_result'));
  assert.ok(css.includes('.social-profile-card'));
  assert.ok(css.includes('.social-profile-history'));
});


test('bot and coach profiles expose contextual chat, with voice controls reserved for coaches', () => {
  const app = read('src/App.tsx');
  const companion = read('src/OpponentCompanion.tsx');
  assert.ok(app.includes('<OpponentCompanion mode="bot"'));
  assert.ok(app.includes('<OpponentCompanion mode="coach"'));
  assert.ok(companion.includes("mode==='coach'"));
  assert.ok(companion.includes('Konuşarak sor'));
  assert.ok(companion.includes('speak(message.text)'));
  assert.ok(companion.includes('veyra:companion-chat:'));
  assert.ok(companion.includes('motor değerlendirmesi değildir'));
});

test('friend presence is server-stamped and live spectator reads are friendship- or tournament-gated and read-only', () => {
  const friends = read('src/FriendsCenter.tsx');
  const spectator = read('src/FriendSpectator.tsx');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const migration = read('supabase/migrations/20261220120000_add_friend_presence_tracking.sql');
  assert.ok(friends.includes("action:'presence_ping'"));
  assert.ok(friends.includes('last_seen_at'));
  assert.ok(friends.includes('Maçı izle'));
  assert.ok(friends.includes('<FriendSpectator'));
  assert.ok(spectator.includes("action:'spectator_snapshot'"));
  assert.ok(spectator.includes('2,5 saniyede bir'));
  assert.ok(api.includes('action === "presence_ping"'));
  assert.ok(api.includes('action === "spectator_snapshot"'));
  assert.ok(api.includes('kabul edilmiş arkadaşlar ve herkese açık turnuva izleyicileri'));
  assert.ok(api.includes('isTournamentParticipant'));
  assert.ok(api.includes('Your own game is available'));
  assert.ok(migration.includes('last_seen_at timestamptz'));
});

test('private rooms use one-time hashed invite codes, short-lived links and server-side atomic joining', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const friends = read('src/FriendsCenter.tsx');
  const migration = read('supabase/migrations/20261220133000_create_private_game_rooms.sql');
  assert.ok(api.includes('action === "create_private_room"'));
  assert.ok(api.includes('action === "join_private_room"'));
  assert.ok(api.includes('action === "private_room_snapshot"'));
  assert.ok(api.includes('action === "cancel_private_room"'));
  assert.ok(api.includes('crypto.subtle.digest("SHA-256"'));
  assert.ok(api.includes('invite_token_hash'));
  assert.ok(api.includes('invite_code_hash'));
  assert.ok(api.includes('30 * 60 * 1000'));
  assert.ok(api.includes('veyra_join_private_room'));
  assert.ok(friends.includes('create_private_room'));
  assert.ok(friends.includes('join_private_room'));
  assert.ok(friends.includes('Davet bağlantısını kopyala'));
  assert.ok(friends.includes('Oda koduyla katıl'));
  assert.ok(friends.includes('veyra:private-room'));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(migration.includes('revoke all on public.private_game_rooms from anon, authenticated'));
  assert.ok(migration.includes('revoke all on function public.veyra_join_private_room'));
});


test('live game social keeps chat and reactions scoped to players and accepted friend spectators', () => {
  const migration = read('supabase/migrations/20261220150000_add_live_game_social.sql');
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  const social = read('src/LiveGameSocial.tsx');
  const online = read('src/OnlinePlay.tsx');
  const spectator = read('src/FriendSpectator.tsx');
  assert.ok(migration.includes('veyra_can_access_game_social'));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(migration.includes('grant select on public.game_chat_messages to authenticated'));
  assert.ok(migration.includes('revoke all on public.game_chat_messages from anon, authenticated'));
  assert.ok(migration.includes('alter publication supabase_realtime add table public.game_chat_messages'));
  assert.ok(edge.includes('"game_social_snapshot"'));
  assert.ok(edge.includes('action === "send_game_chat"'));
  assert.ok(edge.includes('action === "send_game_reaction"'));
  assert.ok(edge.includes('action === "spectator_ping"'));
  assert.ok(edge.includes('message.length > 280'));
  assert.ok(edge.includes('new Date(Date.now() - 1100)'));
  assert.ok(social.includes("table:'game_chat_messages'"));
  assert.ok(social.includes("table:'game_live_reactions'"));
  assert.ok(social.includes('maxLength={280}'));
  assert.ok(social.includes("action:'spectator_leave'"));
  assert.ok(online.includes("import LiveGameSocial from './LiveGameSocial'"));
  assert.ok(online.includes('<LiveGameSocial gameId={gameRow.id}/>'));
  assert.ok(online.includes("setNotice('Rakibin '+(lastSan??'hamle')"));
  assert.ok(spectator.includes('<LiveGameSocial gameId={gameId} isSpectator/>'));
});


test('Swiss tournament center uses server-validated registration, pairings, match games and standings', () => {
  const app = read('src/App.tsx');
  const tabs = read('src/PageTabs.tsx');
  const center = read('src/TournamentCenter.tsx');
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  const migration = read('supabase/migrations/20261220120307_create_swiss_tournament_system.sql');
  const swissEngine = read('supabase/migrations/20261220121910_veyra_swiss_engine_2.sql');
  const online = read('src/OnlinePlay.tsx');
  assert.ok(app.includes("lazy(()=>import('./TournamentCenter'))"));
  assert.ok(app.includes("activePage==='tournaments'"));
  assert.ok(tabs.includes("id: 'tournaments'"));
  assert.ok(center.includes("tournament_create"));
  assert.ok(center.includes("tournament_join"));
  assert.ok(center.includes("tournament_start_round"));
  assert.ok(center.includes("Buchholz"));
  assert.ok(center.includes("İsviçre"));
  assert.ok(edge.includes('action === "tournament_create"'));
  assert.ok(edge.includes('action === "tournament_join"'));
  assert.ok(edge.includes('veyra_join_tournament'));
  assert.ok(swissEngine.includes("where g.status='in_progress'"));
  assert.ok(edge.includes('game_result:'));
  assert.ok(edge.includes('action === "tournament_snapshot"'));
  assert.ok(edge.includes('action === "tournament_start_round"'));
  assert.ok(edge.includes('action === "tournament_my_match"'));
  assert.ok(swissEngine.includes('1000000'));
  assert.ok(swissEngine.includes('least(v_forward,v_reverse)'));
  assert.ok(edge.includes('buchholz'));
  assert.ok(migration.includes('create table if not exists public.tournaments'));
  assert.ok(migration.includes('create table if not exists public.tournament_players'));
  assert.ok(migration.includes('create table if not exists public.tournament_matches'));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(online.includes("get('game')"));
});


test('tournament registration capacity is serialized and callable only by the service role', () => {
  const migration = read('supabase/migrations/20261220120600_atomic_tournament_registration.sql');
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  assert.ok(migration.includes('for update'));
  assert.ok(migration.includes('current_count >= t.max_players'));
  assert.ok(migration.includes('revoke all on function public.veyra_join_tournament'));
  assert.ok(migration.includes('to service_role'));
  assert.ok(edge.includes('admin.rpc("veyra_join_tournament"'));
});


test('tournament championship archive exposes season standings, hall of fame and auto-refresh', () => {
  const center = read('src/TournamentCenter.tsx');
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  const migration = read('supabase/migrations/20261220121245_tournament_championship_archive.sql');
  for (const feature of ['SEZON LİDERLİĞİ','VEYRA ONUR LİSTESİ','seasonStandings','hallOfFame','tournamentResults','window.setInterval']) {
    assert.ok(center.includes(feature), 'Missing championship UI: ' + feature);
  }
  assert.ok(edge.includes('season_standings'));
  assert.ok(edge.includes('hall_of_fame'));
  assert.ok(edge.includes('award_points'));
  assert.ok(migration.includes('create table if not exists public.tournament_results'));
  assert.ok(migration.includes('enable row level security'));
});


test('tournament UI shows the configured increment and hides start controls for closed events', () => {
  const center = read('src/TournamentCenter.tsx');
  assert.ok(center.includes('clockLabel=(seconds:number,increment=0)'));
  assert.ok(center.includes('clockLabel(selected.time_control_seconds,selected.increment_seconds)'));
  assert.ok(center.includes("['registration','active'].includes(selected.status)"));
  assert.ok(!center.includes("setRounds(Number(e.target.value)>=600?5:5)"));
});


test('online timeout logic preserves a real zero clock instead of resetting to the initial time', () => {
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  assert.equal((edge.match(/const rawClock = side === "w" \? game\.white_clock_ms : game\.black_clock_ms;/g) ?? []).length, 2);
  assert.equal((edge.match(/rawClock == null \? Number\(game\.time_control_seconds \?\? 300\) \* 1000 : Number\(rawClock\)/g) ?? []).length, 2);
  assert.ok(!edge.includes('Number(game.white_clock_ms) || Number(game.time_control_seconds)'));
});


test('Swiss Engine 2.0 uses a database-locked atomic round transaction, balances colors and exposes explicit host adjudication', () => {
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  const migration = read('supabase/migrations/20261220121910_veyra_swiss_engine_2.sql');
  const center = read('src/TournamentCenter.tsx');
  assert.ok(edge.includes('admin.rpc("veyra_finalize_and_start_tournament_round"'));
  assert.ok(edge.includes('admin.rpc("veyra_adjudicate_tournament_match"'));
  assert.ok(migration.includes('for update'));
  assert.ok(/abs\(\(v_first_white/.test(migration));
  assert.ok(migration.includes('1000000'));
  assert.ok(migration.includes('least(v_forward,v_reverse)'));
  assert.ok(migration.includes('grant execute on function public.veyra_start_tournament_round'));
  assert.ok(migration.includes('revoke all on function public.veyra_adjudicate_tournament_match'));
  assert.ok(/termination\s*=\s*'tournament_adjudication'/.test(migration));
  assert.ok(center.includes('tournament_adjudicate_match'));
  assert.ok(center.includes('Sonuç kararı…'));
  assert.ok(center.includes('FIDE Dutch eşleştirme sertifikası iddiasında bulunmaz'));
});


test('Puzzle Rush combines the tactical arena with all 730 validated daily mate puzzles',()=>{const rush=read('src/PuzzleRushCenter.tsx');assert.ok(rush.includes("import {DAILY_PUZZLES} from './dailyPuzzleBank'"));assert.ok(rush.includes('const RUSH_PUZZLES:TacticsPuzzle[]=[...TACTICS_PUZZLES,...DAILY_RUSH_PUZZLES]'));assert.ok(rush.includes('RUSH_PUZZLES.length} doğrulanmış konum'));});

test('Daily puzzle calendar covers all 730 days and every bank position has a legal one-move solution', () => {
  const source = read('src/dailyPuzzleBank.ts');
  const match = source.match(/DAILY_PUZZLES:DailyPuzzle\[\]=(\[[\s\S]*?\]);\nexport const DAILY_START/);
  assert.ok(match, 'Daily puzzle bank must be a literal, testable puzzle list');
  const puzzles = JSON.parse(match[1]);
  assert.equal(puzzles.length, 730);
  assert.equal(new Set(puzzles.map(p=>p.fen)).size, 730, 'Each calendar day must have a distinct position');
  for (const puzzle of puzzles) {
    const game = new Chess(puzzle.fen);
    const move = game.move({ from: puzzle.solution.slice(0,2), to: puzzle.solution.slice(2,4), ...(puzzle.solution.length===5?{promotion:puzzle.solution[4]}:{}) });
    assert.ok(move, 'Illegal solution in ' + puzzle.key);
    assert.equal(move.from + move.to + (move.promotion ?? ''), puzzle.solution);
    if (puzzle.goal !== 'tactic') {
      assert.ok(game.isCheckmate(), 'Puzzle must end in checkmate: ' + puzzle.key);
      const matingMoves = new Chess(puzzle.fen).moves({ verbose: true }).filter(candidate => {
        const position = new Chess(puzzle.fen);
        position.move({ from: candidate.from, to: candidate.to, ...(candidate.promotion?{promotion:candidate.promotion}:{}) });
        return position.isCheckmate();
      });
      assert.equal(matingMoves.length, 1, 'Puzzle must have exactly one mating solution: ' + puzzle.key);
    } else {
      assert.ok(['Çatal','Açmaz','Hat saldırısı','Oyunsonu'].some(theme => puzzle.theme.includes(theme)), 'Tactical puzzle must name its motif: ' + puzzle.key);
    }
  }
  const migration = read('supabase/migrations/20261220200000_daily_puzzle_calendar.sql');
  assert.ok(migration.includes("date '2026-01-01'"));
  assert.ok(migration.includes("date '2027-12-31'"));
  assert.ok(migration.includes('generate_series'));
  assert.ok(migration.includes('daily_puzzle_completions'));
  const center = read('src/DailyPuzzleCenter.tsx');
  assert.ok(center.includes('730 GÜNLÜK TAKVİM'));
  assert.ok(center.includes('GÜNCEL SERİ'));
  assert.ok(center.includes('Arşiv modu'));
  const api = read('supabase/functions/veyra-game-api/index.ts');
  assert.ok(api.includes('daily_puzzle_solve'));
  assert.ok(api.includes('validationGame.isCheckmate()'));
  assert.ok(api.includes('longest_streak'));
});

test('Tournament Live 2.0 allows registered tournament players to spectate and shows live match controls', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const center = read('src/TournamentCenter.tsx');
  const spectator = read('src/FriendSpectator.tsx');
  assert.ok(api.includes('async function isTournamentParticipant'));
  assert.ok(api.includes('const tournamentViewer = await isTournamentParticipant(gameId, userId)'));
  assert.ok(center.includes("import FriendSpectator from './FriendSpectator'"));
  assert.ok(center.includes('Canlı izle'));
  assert.ok(center.includes('CANLI TUR VE EŞLEŞMELER'));
  assert.ok(spectator.includes('salt okunur') || spectator.includes('Salt okunur'));
});

test('Tournament check-in is time-boxed, server-validated and preserves no-show player history', () => {
  const migration = read('supabase/migrations/20261220124908_tournament_checkin_and_withdrawals.sql');
  const atomicMigration = read('supabase/migrations/20261220125101_atomic_tournament_checkin_start.sql');
  const joinMigration = read('supabase/migrations/20261220125254_close_tournament_registration_on_checkin.sql');
  const center = read('src/TournamentCenter.tsx');
  assert.ok(migration.includes('veyra_open_tournament_checkin'));
  assert.ok(migration.includes('veyra_checkin_tournament'));
  assert.ok(migration.includes('veyra_finalize_tournament_checkin'));
  assert.ok(atomicMigration.includes('veyra_finalize_and_start_tournament_round'));
  assert.ok(joinMigration.includes('t.check_in_opened_at is not null'));
  assert.ok(center.includes("!selected.check_in_opened_at&&!registered"));
  assert.ok(migration.includes('withdrawn_at'));
  assert.ok(migration.includes('and withdrawn_at is null'));
  assert.ok(center.includes('tournament_open_checkin'));
  assert.ok(center.includes('tournament_checkin'));
  assert.ok(center.includes('90 saniyelik check-in'));
});

test('Fair Play anti-cheat records server evidence, rate-limits move floods and never auto-bans on weak signals', () => {
  const migration = read('supabase/migrations/20261220220000_anti_cheat_foundation.sql');
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  const online = read('src/OnlinePlay.tsx');
  const settings = read('src/SettingsCenter.tsx');
  assert.ok(migration.includes('anti_cheat_events'));
  assert.ok(migration.includes('anti_cheat_reports'));
  assert.ok(migration.includes('anti_cheat_sanctions'));
  assert.ok(migration.includes('veyra_anticheat_consume_move_request'));
  assert.ok(migration.includes("interval '30 seconds'"));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(edge.includes('activeAntiCheatSanction'));
  assert.ok(edge.includes('move_request_flood'));
  assert.ok(edge.includes('report_player'));
  assert.ok(edge.includes('temporary_match_lock'));
  assert.ok(online.includes('Rakibi Fair Play’e bildir'));
  assert.ok(settings.includes('otomatik kalıcı ban uygulanmaz'));
});

test('Tournament standings use Sonneborn-Berger, progressive score and color balance tie-breakers', () => {
  const migration = read('supabase/migrations/20261220130404_tournament_advanced_tiebreakers.sql');
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  const center = read('src/TournamentCenter.tsx');
  assert.ok(migration.includes('sonneborn_berger'));
  assert.ok(migration.includes('progressive_score'));
  assert.ok(migration.includes('color_balance'));
  assert.ok(edge.includes('sonnebornBerger'));
  assert.ok(edge.includes('progressiveScore'));
  assert.ok(center.includes('<th>S-B</th>'));
  assert.ok(center.includes('<th>Renk</th>'));
});

test('Veyra Engine Guard audits completed server PGN integrity without claiming engine-cheat detection', () => {
  const migration = read('supabase/migrations/20261220223000_veyra_engine_guard_audits.sql');
  const edge = read('supabase/functions/veyra-game-api/index.ts');
  const online = read('src/OnlinePlay.tsx');
  const settings = read('src/SettingsCenter.tsx');
  assert.ok(migration.includes('anti_cheat_game_audits'));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(migration.includes('revoke all'));
  assert.ok(edge.includes('auditCompletedGameRecord'));
  assert.ok(edge.includes('audit_completed_game'));
  assert.ok(edge.includes('crypto.subtle.digest'));
  assert.ok(edge.includes('final_fen_matches'));
  assert.ok(edge.includes('from("game_moves")'));
  assert.ok(edge.includes('move_log_matches'));
  assert.ok(edge.includes('fast_move_count'));
  assert.ok(edge.includes('engine_analysis_status: "not_run"'));
  assert.ok(online.includes('Güvenlik kaydını denetle'));
  assert.ok(settings.includes('maç kayıt denetimi'));
  assert.ok(settings.includes('hamle günlüğü:'));
  assert.ok(settings.includes('tarayıcıda üretilen motor verileri bağımsız sunucu motoruyla doğrulanmadığı'));
});

test('GitHub Pages deployment uses a unique artifact name for every workflow attempt', () => {
  const workflow = read('.github/workflows/deploy.yml');
  assert.ok(workflow.includes('name: github-pages-${{ github.run_attempt }}'));
  assert.ok(workflow.includes('artifact_name: github-pages-${{ github.run_attempt }}'));
});

test('Veyra Engine Guard records MultiPV Stockfish comparisons as unverified triage-only evidence', () => {
  const migration = read('supabase/migrations/20261220224000_veyra_engine_guard_engine_reviews.sql');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const review = read('src/GameReview.tsx');
  const online = read('src/OnlinePlay.tsx');
  const settings = read('src/SettingsCenter.tsx');
  assert.ok(migration.includes('anti_cheat_engine_reviews'));
  assert.ok(migration.includes('enable row level security'));
  assert.ok(migration.includes('revoke all'));
  assert.ok(migration.includes('unverified_client'));
  assert.ok(api.includes('engine_guard_submit'));
  assert.ok(api.includes('top1_matches'));
  assert.ok(api.includes('top3_match_rate_percent'));
  assert.ok(api.includes('legalMoveCount <= 2'));
  assert.ok(api.includes('automatic_sanction: false'));
  assert.ok(api.includes('trust_level: "unverified_client"'));
  assert.ok(review.includes('MultiPV value'));
  assert.ok(review.includes('onEngineGuardReport'));
  assert.ok(review.includes('topCandidates'));
  assert.ok(online.includes('Stockfish Fair Play taraması'));
  assert.ok(online.includes('engine_guard_submit'));
  assert.ok(settings.includes('bağımsız doğrulanmadı'));
});

test('platform integrity migration indexes remaining foreign keys and consolidates game read access', () => {
  const migration = read('supabase/migrations/20261220225000_veyra_platform_integrity_indexes_and_policy.sql');
  const indexes = [
    'anti_cheat_engine_reviews_analyzed_by_idx',
    'anti_cheat_move_rate_limits_game_id_idx',
    'anti_cheat_reports_reporter_id_idx',
    'anti_cheat_sanctions_reviewed_by_idx',
    'daily_puzzle_completions_puzzle_date_idx',
    'daily_puzzle_completions_puzzle_id_idx',
    'daily_puzzles_puzzle_id_idx',
    'games_draw_offer_by_idx',
    'private_game_rooms_game_id_idx',
    'private_game_rooms_guest_id_idx',
    'tactics_duels_winner_id_idx'
  ];
  for (const index of indexes) assert.ok(migration.includes(index), 'Missing foreign-key index: ' + index);
  assert.ok(migration.includes('drop policy if exists "Accepted friends can spectate live games"'));
  assert.ok(migration.includes('drop policy if exists "Players can read their own games"'));
  assert.ok(migration.includes('create policy "Players and accepted friends can read games"'));
  assert.ok(migration.includes("status = 'in_progress'"));
  assert.ok(migration.includes("f.status = 'accepted'"));
  assert.ok(migration.includes('(select auth.uid()) = white_player_id'));
  assert.ok(migration.includes('(select auth.uid()) = black_player_id'));
});


test('active tournament withdrawal is atomic, preserves existing pairings, and excludes the player from future rounds', () => {
  const migration = read('supabase/migrations/20261220133505_veyra_active_tournament_withdrawal.sql');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const ui = read('src/TournamentCenter.tsx');
  assert.ok(migration.includes('for update'));
  assert.ok(migration.includes("v_tournament.status <> 'active'"));
  assert.ok(migration.includes('v_tournament.host_id = p_user_id'));
  assert.ok(migration.includes('set withdrawn_at = now()'));
  assert.ok(migration.includes('current_round_match_preserved'));
  assert.ok(migration.includes('effective_from_round'));
  assert.ok(migration.includes('revoke all on function public.veyra_withdraw_from_tournament'));
  assert.ok(migration.includes('to service_role'));
  assert.ok(api.includes('action === "tournament_withdraw"'));
  assert.ok(api.includes('veyra_withdraw_from_tournament'));
  assert.ok(ui.includes("act('tournament_withdraw'"));
  assert.ok(ui.includes('Önceki sonuçların ve devam eden turun eşleşmen korunur'));
});


test('game archive exposes color-based performance summaries and responsive filters', () => {
  const records = read('src/RecordsCenter.tsx');
  const styles = read('src/features.css');
  assert.ok(records.includes('whiteSummary'));
  assert.ok(records.includes('blackSummary'));
  assert.ok(records.includes('Taş rengine göre filtrele'));
  assert.ok(records.includes('color:colorFilter'));
  assert.ok(records.includes('filterArchiveEntries(rows,filters,reviewedPgns)'));
  assert.ok(styles.includes('.records-color-grid'));
  assert.ok(styles.includes('@media(max-width:680px)'));
});


test('archive analytics stay bounded, personal opening exploration is local, and storage writes survive quota pressure', () => {
  const app = read('src/App.tsx');
  const features = read('src/VeyraFeatures.tsx');
  const archive = read('src/RecordsCenter.tsx');
  const insights = read('src/archiveInsights.mjs');
  const storage = read('src/archiveStorage.mjs');
  assert.ok(app.includes('createArchiveRepository({indexedDBFactory:'));
  assert.ok(app.includes("key:'checkmate-arena-archive-v1'"));
  assert.ok(app.includes('repository.save(safe)'));
  assert.ok(app.includes('persistArchiveEntries'));
  assert.ok(features.includes('deriveArchiveStats'));
  assert.ok(features.includes('buildPersonalExplorerMoves'));
  assert.ok(features.includes('loadArchiveExplorer'));
  assert.ok(features.includes("explorerSource==='archive'"));
  assert.ok(insights.includes('Math.min(300, maxGames)'));
  assert.ok(insights.includes('entry.pgn.length > 80000'));
  assert.ok(storage.includes('MAX_DEFAULT_CHARACTERS') || storage.includes('DEFAULT_MAX_CHARACTERS'));
  assert.ok(storage.includes('650000'));
  assert.ok(archive.includes('archive.slice(0,120)'));
  assert.ok(archive.includes('const topOpenings=useMemo'));
  assert.ok(archive.includes('records-pagination'));
  assert.ok(archive.includes('{archive.length} kayıt'));
});

test('Swiss tournament pairing rejects repeat opponents and records why a player withdrew', () => {
  const migration = read('supabase/migrations/20261220135237_veyra_swiss_no_repeat_and_withdrawal_reasons.sql');
  const center = read('src/TournamentCenter.tsx');
  assert.ok(migration.includes("withdrawal_reason='checkin_no_show'"));
  assert.ok(migration.includes("withdrawal_reason='voluntary'"));
  assert.ok(migration.includes('if v_repeat = 0 and (v_best_cost is null or v_cost < v_best_cost) then'));
  assert.ok(migration.includes('if v_best is null then'));
  assert.ok(center.includes("withdrawal_reason?:'voluntary'|'checkin_no_show'|null"));
  assert.ok(center.includes("myPlayer.withdrawal_reason==='checkin_no_show'"));
});


test('main game screen renders only a small recent archive preview and links to the paginated archive', () => {
  const app = read('src/App.tsx');
  assert.ok(app.includes('archive.slice(0,8)'));
  assert.ok(app.includes("navigateToPage('records')"));
  assert.ok(app.includes('SÜRÜM · 0.28.0'));
});


test('optional product pages load on demand rather than in the initial app bundle', () => {
  const app = read('src/App.tsx');
  for (const page of ['StudyCenter','AnalysisStudio','SettingsCenter','PlayerCenter','OnlinePlay','TournamentCenter','FriendsCenter','VeyraFeatures','GameReview','RecordsCenter']) {
    assert.ok(app.includes("lazy(()=>import('./" + page + "'))"), 'Expected on-demand page chunk: ' + page);
  }
  assert.ok(app.includes('<Suspense fallback={pageFallback}>'));
  assert.ok(app.includes('const pageFallback='));
});


test('tournament organizer decisions require a reason and retain an immutable audit trail', () => {
  const migration = read('supabase/migrations/20261220140656_veyra_tournament_adjudication_audit.sql');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const ui = read('src/TournamentCenter.tsx');
  assert.ok(migration.includes('create table if not exists public.tournament_match_adjudications'));
  assert.ok(migration.includes('reason_code text not null'));
  assert.ok(migration.includes('host_id uuid'));
  assert.ok(migration.includes('unique references public.tournament_matches'));
  assert.ok(migration.includes("v_match.round_number <> v_tournament.current_round"));
  assert.ok(migration.includes("v_tournament.status <> 'active'"));
  assert.ok(migration.includes('revoke all on function public.veyra_adjudicate_tournament_match'));
  assert.ok(migration.includes('to service_role'));
  assert.ok(api.includes('body.reason_code'));
  assert.ok(api.includes('p_reason_code: reasonCode'));
  assert.ok(api.includes('tournament_match_adjudications'));
  assert.ok(api.includes('adjudication:adjudicationMap.get(m.id)'));
  assert.ok(ui.includes('Karar nedeni'));
  assert.ok(ui.includes('adjudicationReasonLabel'));
  assert.ok(ui.includes('Organizatör kararı'));
});


test('tournament snapshots calculate live standings without writing every player on every poll', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const start = api.indexOf('if (action === "tournament_snapshot")');
  const end = api.indexOf('if (action === "tournament_open_checkin")', start);
  const snapshot = api.slice(start, end);
  assert.ok(snapshot.includes('liveStandingStats'));
  assert.ok(snapshot.includes('upsert(finalStatsRows'));
  assert.ok(snapshot.includes('players: enrichedPlayers'));
  assert.ok(!snapshot.includes('await admin.from("tournament_players").update({'));
});

test('account management supports optional OAuth identities while guest matchmaking remains available', () => {
  const app = read('src/App.tsx');
  const tabs = read('src/PageTabs.tsx');
  const accounts = read('src/AccountsCenter.tsx');
  const online = read('src/OnlinePlay.tsx');
  assert.ok(app.includes("lazy(()=>import('./AccountsCenter'))"));
  assert.ok(app.includes("activePage==='accounts'"));
  assert.ok(tabs.includes("label: 'Hesap bağlantıları'"));
  assert.ok(accounts.includes('supabase.auth.linkIdentity'));
  assert.ok(accounts.includes("provider: 'lichess'" ) || accounts.includes("scope', 'board:play'"));
  assert.ok(online.includes('supabase.auth.signInAnonymously'));
  assert.ok(!online.includes('supabase.auth.signInWithPassword'));
  assert.ok(!online.includes('supabase.auth.signUp'));
  assert.ok(!app.includes("import('./AuthCenter')"));
});

test('local checkmate, stalemate, timeout and draw results use an accessible Veyra result overlay', () => {
  const app = read('src/App.tsx');
  const overlay = read('src/GameEndOverlay.tsx');
  const styles = read('src/game-end.css');
  const store = read('src/settingsStore.ts');
  const settings = read('src/SettingsCenter.tsx');
  assert.ok(app.includes("game.isCheckmate()?'checkmate'"));
  assert.ok(app.includes("game.isStalemate()?'stalemate'"));
  assert.ok(app.includes('showGameResult'));
  assert.ok(app.includes('<GameEndOverlay'));
  assert.ok(overlay.includes('aria-modal="true"'));
  assert.ok(overlay.includes('onNewGame'));
  assert.ok(overlay.includes('onReview'));
  assert.ok(styles.includes('@keyframes veyra-confetti'));
  assert.ok(store.includes('resultAnimations:boolean'));
  assert.ok(store.includes('resultAnimations:true'));
  assert.ok(settings.includes("toggle('resultAnimations')"));
});

test('anonymous Guest players receive a random six-digit display name and are always matched unrated', () => {
  const online = read('src/OnlinePlay.tsx');
  assert.ok(online.includes('supabase.auth.signInAnonymously'));
  assert.ok(online.includes("const guestName='Guest'+String((random[0]??0)%900000+100000)"));
  assert.ok(online.includes("rated:!isGuest&&rated,rating_range:ratingRange"));
  assert.ok(online.includes('Hesap veya parola gerekmiyor'));
  assert.ok(online.includes('Çevrim içi maçların derecesizdir'));
  assert.ok(online.includes("opponentProfile?.display_name"));
  assert.ok(online.includes('Misafir oturumu için sunucuda anonim oturum izni açık olmalı'));
});

test('settings copy accurately separates cloud accounts and online matches from local browser data', () => {
  const settings = read('src/SettingsCenter.tsx');
  assert.ok(settings.includes('Çevrim içi profiller ve tamamlanan çevrim içi maç kayıtları Supabase üzerinde tutulur'));
  assert.ok(settings.includes('Guest oturumlarıyla çevrim içi maçlar sunucu tarafından her zaman derecesiz tutulur.'));
  assert.ok(settings.includes('Kayıtlı Veyra hesaplarında hızlı maç varsayılan olarak derecelidir'));
  assert.ok(!settings.includes('Bu sürümde VEYRA CHESS bulut hesabı'));
});

test('Guest access verifies the Supabase Auth JWT explicitly and is server-limited to live unrated game actions', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const online = read('src/OnlinePlay.tsx');
  assert.ok(api.includes('{ auth: "none" }'));
  assert.ok(api.includes('admin.auth.getUser(accessToken)'));
  assert.ok(api.includes('authenticatedUser.is_anonymous === true'));
  assert.ok(!api.includes('ctx.userClaims'));
  assert.ok(api.includes('guestAllowedActions'));
  for (const action of ['join_queue','leave_queue','heartbeat_queue','submit_move','claim_timeout','resign_game','offer_draw','respond_draw','game_social_snapshot','send_game_chat','send_game_reaction','social_snapshot']) {
    assert.ok(api.includes("'" + action + "'"), 'Guest whitelist should include ' + action);
  }
  assert.ok(api.includes('Guest oturumu yalnızca çevrim içi maç özelliklerini kullanabilir'));
  assert.ok(online.includes('!isGuest&&<button className="online-secondary"'));
});


test('Edge Function manually verifies Supabase Auth sessions when gateway JWT verification is disabled', () => {
  const config = read('supabase/config.toml');
  const api = read('supabase/functions/veyra-game-api/index.ts');
  assert.ok(config.includes('[functions.veyra-game-api]'));
  assert.ok(config.includes('verify_jwt = false'));
  assert.ok(api.includes('{ auth: "none" }'));
  assert.ok(api.includes('admin.auth.getUser(accessToken)'));
  assert.ok(api.includes('authenticatedUser.is_anonymous === true'));
  assert.ok(!api.includes('ctx.userClaims'));
});

test('online games recover after realtime interruptions using bounded state resynchronization', () => {
  const online = read('src/OnlinePlay.tsx');
  assert.ok(online.includes("status==='CHANNEL_ERROR'"));
  assert.ok(online.includes("status==='TIMED_OUT'"));
  assert.ok(online.includes('const syncLatest=async()=>'));
  assert.ok(online.includes('},5000)'));
  assert.ok(online.includes("window.addEventListener('online',onOnline)"));
  assert.ok(online.includes("document.addEventListener('visibilitychange',onVisible)"));
});

test('completed Stockfish game reviews are cached by PGN fingerprint and depth without caching Fair Play submissions', () => {
  const review = read('src/GameReview.tsx');
  assert.ok(review.includes('readEngineAnalysisCache<MoveRecord[]>'));
  assert.ok(review.includes('writeEngineAnalysisCache(cacheKeyFor(engineIdentity),entries)'));
  assert.ok(review.includes('hashPgn(sourcePgn.trim())'));
  assert.ok(review.includes('cached?.length===moves.length'));
  assert.ok(review.includes('!onEngineGuardReport'));
});

test('personal mistake puzzles can be filtered by tactical theme as well as difficulty', () => {
  const trainer = read('src/PersonalMistakeTrainer.tsx');
  assert.ok(trainer.includes('const categories=useMemo'));
  assert.ok(trainer.includes("category==='Tümü'||item.category===category"));
  assert.ok(trainer.includes('Taktik teması'));
});

test('opening explorer displays white, draw and black outcome percentages for each continuation', () => {
  const explorer = read('src/VeyraFeatures.tsx');
  const styles = read('src/features.css');
  assert.ok(explorer.includes('const whiteRate=total?Math.round(m.white/total*100):0'));
  assert.ok(explorer.includes('vf-explorer-rate-labels'));
  assert.ok(styles.includes('.vf-explorer-rates'));
});

test('Academy opening repertoire supports saved favorites and per-opening personal notes', () => {
  const study = read('src/StudyCenter.tsx');
  assert.ok(study.includes('OPENING_FAVORITES_KEY'));
  assert.ok(study.includes('toggleOpeningFavorite'));
  assert.ok(study.includes('OPENING_NOTES_KEY'));
  assert.ok(study.includes('KİŞİSEL AÇILIŞ NOTUM'));
});

test('analysis searches and saves variations against the displayed historical position',()=>{
  const analysis=read('src/AnalysisStudio.tsx');
  assert.ok(analysis.includes("const positionFen=board.fen()"));
  assert.ok(analysis.includes("worker.postMessage('position fen '+positionFen)"));
  assert.ok(analysis.includes("const cacheKey=['analysis-studio-uci-v2',positionFen,depth,seconds,multiPv,engineMode,threads,hashSize].join('|')"));
  assert.ok(analysis.includes("setSavedNotes(current=>({...current,[positionFen]:note}))"));
  assert.ok(analysis.includes("fen:positionFen,san:candidate.pv"));
  assert.ok(analysis.includes("},[positionFen])"), 'Position data must reset when the displayed board position changes');
});
test('Game Review board displays the pre-move position with distinct played and best-move arrows',()=>{
  const review=read('src/GameReview.tsx');
  assert.ok(review.includes('analysisSession.moves[selectedEntry.ply-1]??null'));
  assert.ok(review.includes('veyra-review-best-arrow'));
  assert.ok(review.includes('veyra-review-played-arrow'));
  assert.ok(review.includes('tacticalInsight?.targets'));
  assert.ok(review.includes('Tahta seçili hamlenin öncesini gösterir'));
});
test('diagnostics report the selected engine preference and current release',()=>{
  const settings=read('src/SettingsCenter.tsx');
  assert.ok(settings.includes("settingsVersion:'0.28.0'"));
  assert.ok(settings.includes("Stockfish 20 Dev → Stockfish 19 Lite yedek"));
  assert.ok(settings.includes('VEYRA CHESS 0.28.0'));
});

test('Game Review reports real ACPL and lets the evaluation graph select moves',()=>{
  const review=read('src/GameReview.tsx');
  assert.ok(review.includes('overallAcpl'));
  assert.ok(review.includes('acpl:list.length?Math.round'));
  assert.ok(review.includes("inaccuracies:list.filter(item=>item.loss>60&&item.loss<=110).length"));
  assert.ok(review.includes("phaseStats"));
  assert.ok(review.includes("onClick={event=>{const rect=event.currentTarget.getBoundingClientRect()"));
  assert.ok(review.includes("event.key==='ArrowLeft'||event.key==='ArrowRight'"));
  assert.ok(review.includes('analysisSession.moves[selectedEntry.ply-1]??null'), 'Review board must show the position before the selected move');
});

test('Veyra Coach uses the shared Dev-to-Lite engine and accurately labels local chat',()=>{
  const coach=read('src/VeyraCoach.tsx');
  assert.ok(coach.includes("new Worker(new URL('./stockfish-engine.worker.ts',import.meta.url)"));
  assert.ok(coach.includes("worker.postMessage('veyra-engine auto')"));
  assert.ok(coach.includes('parseUciInfoLine'));
  assert.ok(!coach.includes('speechSynthesis'));
  assert.ok(!coach.includes('startVoice'));
  assert.ok(coach.includes('gerçek üretken yapay zekâ bağlantısı yapılandırılmamıştır'));
});
test('daily puzzle client uses the scheduled Supabase puzzle metadata for the current day',()=>{
  const daily=read('src/DailyPuzzleCenter.tsx');
  assert.ok(daily.includes("data.puzzle.puzzle_key"));
  assert.ok(daily.includes("DAILY_PUZZLES.find(item=>item.id===cloudPuzzle.id)"));
  assert.ok(daily.includes("selectedDay===today&&cloudPuzzle"));
});


test('desktop and mobile chess layouts retain responsive boards and native touch gestures',()=>{
 const styles=read('src/style.css');
 const experience=read('src/experience.css');
 const online=read('src/online.css');
 const challenge=read('src/challenge-modes.css');
 const app=read('src/App.tsx');
 assert.ok(styles.includes('@media(max-width:800px){.app-shell{padding:0 17px}.game-layout{grid-template-columns:1fr;max-width:620px'));
 assert.ok(styles.includes('.board{touch-action:none;}'));
 assert.ok(experience.includes('@media(max-width:640px)'));
 assert.ok(experience.includes('.analysis-controls-panel{grid-template-columns:minmax(0,1fr)}'));
 assert.ok(online.includes('@media(max-width:760px)'));
 assert.ok(online.includes('.online-board-layout{grid-template-columns:1fr}'));
 assert.ok(challenge.includes('@media(max-width:720px){.challenge-shell{padding:14px}'));
 assert.ok(app.includes('onPointerDown='));
 assert.ok(app.includes('onPointerUp='));
});

test('Analysis Studio and Game Review expose bounded mobile-friendly engine workloads',()=>{
 const analysis=read('src/AnalysisStudio.tsx');
 const review=read('src/GameReview.tsx');
 assert.ok(analysis.includes('getBrowserEngineResourceProfile'));
 assert.ok(analysis.includes('engineResources.threads'));
 assert.ok(analysis.includes('engineResources.hashMb'));
 assert.ok(review.includes('getBrowserEngineResourceProfile'));
 assert.ok(review.includes('engineResources.defaultMultiPv'));
 assert.ok(review.includes('disabled={running} onChange={e=>{const next=Number(e.target.value);setMultiPv(next);setReport([])'));
 assert.ok(review.includes('5 varyant daha fazla işlem gücü ve süre kullanır.'));
});

test('guest online API validates Bearer JWT and reconstructs full PGN from the authoritative move log', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  assert.ok(api.includes('authorization.match(/^Bearer\\s+(.+)$/i)'));
  assert.ok(api.includes('authenticatedUser.is_anonymous === true'));
  assert.ok(api.includes("'join_queue','leave_queue','heartbeat_queue','submit_move'"));
  assert.ok(api.includes('select("uci").eq("game_id", gameId).order("ply", { ascending: true })'));
  assert.ok(api.includes('status,current_fen,pgn,time_control_seconds,increment_seconds,white_clock_ms'));
  assert.ok(api.includes('chess.fen() !== game.current_fen'));
  assert.ok(api.includes('p_pgn: chess.pgn()'));
});


test('server forces anonymous Guest matchmaking to remain unrated even when the request asks for rated play', () => {
  const api = read('supabase/functions/veyra-game-api/index.ts');
  const start = api.indexOf('if (action === "join_queue")');
  const end = api.indexOf('if (action === "leave_queue")', start);
  const joinQueue = api.slice(start, end);
  assert.ok(joinQueue.includes('const rated = isAnonymousUser ? false : body.rated !== false;'));
  assert.ok(joinQueue.includes('p_rated: rated'));
  assert.ok(api.includes('const isAnonymousUser = authenticatedUser.is_anonymous === true;'));
});

test('variant board uses the current Veyra Chess brand', () => {
  const variantBoard = read('src/VariantBoard.tsx');
  assert.ok(variantBoard.includes('VEYRA <em>CHESS</em>'));
  assert.ok(!variantBoard.includes('CHECKMATE ARENA'));
});


test('all Swiss tournament migration sources use their applied remote version identifiers', () => {
  const sources = [
    '20261220120307_create_swiss_tournament_system.sql',
    '20261220120600_atomic_tournament_registration.sql',
    '20261220121245_tournament_championship_archive.sql',
    '20261220121910_veyra_swiss_engine_2.sql',
    '20261220124908_tournament_checkin_and_withdrawals.sql',
    '20261220125024_allow_tournament_checkin_reopen.sql',
    '20261220125101_atomic_tournament_checkin_start.sql',
    '20261220125254_close_tournament_registration_on_checkin.sql',
    '20261220130404_tournament_advanced_tiebreakers.sql',
    '20261220133505_veyra_active_tournament_withdrawal.sql',
    '20261220135237_veyra_swiss_no_repeat_and_withdrawal_reasons.sql',
    '20261220140656_veyra_tournament_adjudication_audit.sql'
  ];
  for (const source of sources) assert.ok(read('supabase/migrations/' + source).length > 0, source);
});
