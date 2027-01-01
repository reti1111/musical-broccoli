export function createUciHandshake() {
  let phase = 'idle';
  return {
    start() {
      phase = 'uci';
    },
    accept(line) {
      const response = String(line ?? '').trim();
      if (phase === 'uci' && response === 'uciok') {
        phase = 'ready';
        return { command: 'isready', ready: false };
      }
      if (phase === 'ready' && response === 'readyok') {
        phase = 'done';
        return { ready: true };
      }
      return null;
    },
    reset() {
      phase = 'idle';
    },
  };
}
