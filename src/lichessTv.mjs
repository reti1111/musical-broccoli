export const LICHESS_TV_CHANNELS = Object.freeze([
  { key: 'bullet', label: 'Bullet' },
  { key: 'blitz', label: 'Blitz' },
  { key: 'rapid', label: 'Rapid' },
  { key: 'classical', label: 'Classical' },
  { key: 'chess960', label: 'Chess960' },
]);
const CHANNEL_KEYS = new Set(LICHESS_TV_CHANNELS.map(channel => channel.key));
export function buildLichessTvEmbedUrl(channel = 'blitz') {
  if (typeof channel !== 'string' || !CHANNEL_KEYS.has(channel)) {
    throw new TypeError('Unsupported Lichess TV channel');
  }
  const url = new URL('https://lichess.org/tv/frame');
  url.searchParams.set('bg', 'dark');
  url.searchParams.set('theme', 'green');
  url.searchParams.set('channel', channel);
  return url.toString();
}
