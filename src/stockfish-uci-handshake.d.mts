export type UciHandshakeTransition = { command?: 'isready'; ready: boolean };
export function createUciHandshake(): {
  start(): void;
  accept(line: string): UciHandshakeTransition | null;
  reset(): void;
};
