export type BotStyleCandidate = {uci:string;scoreCp:number};
export function chooseBotStyleMove(fen:string,style:string,candidates:BotStyleCandidate[],maxLossCp?:number):string|null;
export function parseUciBestMove(line: string): string | null;
