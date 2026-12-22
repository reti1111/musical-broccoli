declare module '@lichess-org/stockfish-web/sf_dev.js' {
  interface StockfishDevEngine {
    uci(command: string): void;
    setNnueBuffer(data: Uint8Array, index?: number): void;
    getRecommendedNnue(index?: number): string | undefined;
    listen: (data: string) => void;
    onError: (message: string) => void;
  }

  const createStockfish: (options?: unknown) => Promise<StockfishDevEngine>;
  export default createStockfish;
}
