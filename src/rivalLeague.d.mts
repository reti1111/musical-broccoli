export type RivalStage = {
  id: string;
  name: string;
  rating: number;
  tier: string;
  avatar: string;
  motto: string;
};
export type RivalRecord = RivalStage & {
  wins: number;
  losses: number;
  draws: number;
  played: number;
  cleared: boolean;
};
export type RivalArchiveEntry = {
  rivalLeague?: boolean;
  mode?: string;
  botId?: string;
  outcome?: 'win' | 'loss' | 'draw';
  assisted?: boolean;
};
export type RivalLeagueState = {
  records: RivalRecord[];
  clearedCount: number;
  totalStages: number;
  nextStage: number | null;
  complete: boolean;
  eligibleMatches: number;
  points: number;
};
export const RIVAL_STAGES: RivalStage[];
export function getRivalLeagueState(archive?: RivalArchiveEntry[]): RivalLeagueState;
