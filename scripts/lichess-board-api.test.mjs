import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Lichess integration uses the official Board API and its board:play authorization', () => {
  const accounts = read('src/AccountsCenter.tsx');
  const play = read('src/LichessServerPlay.tsx');
  assert.ok(accounts.includes('board:play'));
  assert.ok(play.includes('https://lichess.org/api/account'));
  assert.ok(play.includes('/api/stream/event'));
  assert.ok(play.includes('/api/board/seek'));
  assert.ok(play.includes('/api/board/game/stream/'));
  assert.ok(play.includes('/api/board/game/'));
});

test('Lichess account token remains in tab session storage, not local storage', () => {
  const accounts = read('src/AccountsCenter.tsx');
  const play = read('src/LichessServerPlay.tsx');
  assert.ok(accounts.includes('sessionStorage.setItem(TOKEN_KEY'));
  assert.ok(play.includes("sessionStorage.getItem(TOKEN_KEY)"));
  assert.ok(!accounts.includes('localStorage.setItem(TOKEN_KEY'));
  assert.ok(!play.includes('localStorage.setItem(TOKEN_KEY'));
});

test('Board API event stream opens before seek and both NDJSON streams are consumed', () => {
  const play = read('src/LichessServerPlay.tsx');
  const eventStream = play.indexOf("fetch('https://lichess.org/api/stream/event'");
  const seek = play.indexOf("fetch('https://lichess.org/api/board/seek'");
  assert.ok(eventStream >= 0 && seek > eventStream, 'event stream must be opened before creating the seek');
  assert.ok(play.includes('consumeNdjson(eventResponse'));
  assert.ok(play.includes('consumeNdjson(seekResponse'));
  assert.ok(play.includes("event.type === 'gameStart'"));
});

test('Lichess seek exposes only Board API-compatible Rapid time controls', () => {
  const play = read('src/LichessServerPlay.tsx');
  assert.ok(play.includes("{ label: '10 + 0 · Rapid', time: 10, increment: 0 }"));
  assert.ok(play.includes("{ label: '15 + 10 · Rapid', time: 15, increment: 10 }"));
  assert.ok(play.includes("variant: 'standard'"));
});

test('moves are checked against the current legal position and sent only on the player turn', () => {
  const play = read('src/LichessServerPlay.tsx');
  assert.ok(play.includes('if (!game || !token || !myTurn || busy) return;'));
  assert.ok(play.includes('candidate.move({ from, to'));
  assert.ok(play.includes('position.moves({ square: selected, verbose: true })'));
  const game = new Chess();
  assert.throws(() => game.move({ from: 'e2', to: 'e5' }));
  assert.doesNotThrow(() => game.move({ from: 'e2', to: 'e4' }));
});

test('Lichess live games trigger the fair-play navigation guard and disable outside assistance', () => {
  const app = read('src/App.tsx');
  const play = read('src/LichessServerPlay.tsx');
  assert.ok(app.includes("localStorage.getItem('veyra-lichess-live-game-id')"));
  assert.ok(app.includes('Lichess maçın devam ediyor'));
  assert.ok(play.includes('motor ve hamle yardımı kapalıdır'));
  assert.ok(play.includes('Lichess maçı devam ederken Veyra analiz ekranlarına geçiş kapalı'));
});

test('active game ID is persisted for reconnect and removed when the game ends or is resigned', () => {
  const play = read('src/LichessServerPlay.tsx');
  assert.ok(play.includes("localStorage.setItem('veyra-lichess-live-game-id', gameId)"));
  assert.ok(play.includes("localStorage.removeItem('veyra-lichess-live-game-id')"));
  assert.ok(play.includes('const reconnectActiveGame = () =>'));
  assert.ok(play.includes('const resign = async () =>'));
});

test('Lichess server game does not invoke Veyra engine or hint services', () => {
  const play = read('src/LichessServerPlay.tsx');
  for (const forbidden of ['Stockfish', 'engineWorker', 'requestHint', 'analyzePosition', 'showThreatArrows']) {
    assert.ok(!play.includes(forbidden), 'Lichess server play must not include ' + forbidden);
  }
});

test('Supabase identity-link OAuth callbacks are separated from Lichess PKCE callbacks', () => {
  const accounts = read('src/AccountsCenter.tsx');
  assert.ok(accounts.includes("const pendingIdentityProvider = sessionStorage.getItem('veyra-pending-identity-link')"));
  assert.ok(accounts.includes('if (code && pendingIdentityProvider)'));
  assert.ok(accounts.includes("sessionStorage.removeItem('veyra-pending-identity-link')"));
  assert.ok(accounts.includes("authorize.searchParams.set('scope', 'board:play')"));
  assert.ok(accounts.includes('sessionStorage.removeItem(\'veyra-pending-identity-link\');\n    setError(\'\');'));
});

test('Analysis Studio uses Lichess Cloud Eval and both opening database sources', () => {
  const analysis = read('src/AnalysisStudio.tsx');
  assert.ok(analysis.includes('https://lichess.org/api/cloud-eval?fen='));
  assert.ok(analysis.includes('previewCloudLine'));
  assert.ok(analysis.includes("explorerSource==='lichess'"));
  assert.ok(analysis.includes('explorer.lichess.ovh/lichess?variant=standard'));
  assert.ok(analysis.includes('Lichess Masters Opening Explorer'));
});

test('Lichess server board inherits Veyra board and piece appearance settings', () => {
  const css = read('src/experience.css');
  const settings = read('src/settingsStore.ts');
  for (const theme of ['tournament','carbon','ice','rose','forest','classic','blue','walnut','marble','royal','dusk']) {
    assert.ok(css.includes('data-board-theme="' + theme + '"'), 'Missing Lichess board palette: ' + theme);
  }
  for (const style of ['minimal','neo','merida','pixel','alpha']) {
    assert.ok(css.includes('data-piece-style="' + style + '"'), 'Missing Lichess piece style: ' + style);
  }
  assert.ok(settings.includes("'tournament','carbon','ice','rose'"));
  assert.ok(settings.includes("'classic','minimal','neo','merida','pixel','alpha'"));
});

test('Lichess game stream automatically reconnects after EOF and browser connectivity changes', () => {
  const play = read('src/LichessServerPlay.tsx');
  assert.ok(play.includes('scheduleGameReconnect'));
  assert.ok(play.includes('Math.min(30_000, 1_000 * (2 ** Math.min(attempt - 1, 5)))'));
  assert.ok(play.includes("window.addEventListener('offline', onOffline)"));
  assert.ok(play.includes("window.addEventListener('online', resume)"));
  assert.ok(play.includes("document.addEventListener('visibilitychange', onVisible)"));
  assert.ok(play.includes('if (!controller.signal.aborted && !gameEnded)'));
  assert.ok(play.includes("message.includes('(HTTP 404)')"));
  assert.ok(play.includes("message.includes('(HTTP 401)')"));
});
