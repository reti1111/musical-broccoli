export type HumanStyleCandidate = { uci: string; scoreCp: number };
export function chooseHumanLikeMove(
  fen: string,
  candidates: HumanStyleCandidate[],
  skillLevel?: number,
  random?: () => number,
  preferredUci?: string | null
): string | null;
