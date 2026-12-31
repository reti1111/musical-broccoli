export type RiftTrial = {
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
export const RIFT_TRIALS: RiftTrial[];
export function getRiftTrial(id: string): RiftTrial;
