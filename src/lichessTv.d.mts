export type LichessTvChannel = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'chess960';
export const LICHESS_TV_CHANNELS: readonly { key: LichessTvChannel; label: string }[];
export function buildLichessTvEmbedUrl(channel?: LichessTvChannel): string;
