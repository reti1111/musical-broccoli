export type CustomRiftInput = {
  title: string;
  story: string;
  objective: string;
  fen: string;
  solution: string;
};
export type SharedRift = {
  id: string;
  chapter: string;
  title: string;
  subtitle: string;
  story: string;
  objective: string;
  fen: string;
  solution: string;
  solutionLabel: string;
  success: string;
  shard: string;
  difficulty: string;
};
export function validateCustomRift(input: CustomRiftInput): SharedRift;
export function buildRiftShareUrl(input: CustomRiftInput, baseUrl: string): string;
export function readSharedRift(search: string): SharedRift | null;
