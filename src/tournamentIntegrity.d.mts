export type TournamentPlayerSnapshot = {
  user_id: string;
  withdrawn_at?: string | null;
  score?: number;
  wins?: number;
  draws?: number;
  losses?: number;
  byes?: number;
  buchholz?: number;
  sonneborn_berger?: number;
  progressive_score?: number;
  color_balance?: number;
};
export type TournamentMatchSnapshot = {
  id?: string;
  round_number: number;
  white_player_id: string | null;
  black_player_id: string | null;
  game_id: string | null;
  result: string | null;
  game_status?: string | null;
  game_result?: string | null;
};
export function auditTournamentSnapshot(input?: {
  tournament?: { status?: string; current_round?: number; rounds_total?: number } | null;
  players?: TournamentPlayerSnapshot[];
  matches?: TournamentMatchSnapshot[];
}): {
  valid: boolean;
  issues: string[];
  warnings: string[];
  standings: Array<TournamentPlayerSnapshot & { buchholz: number; sonneborn_berger: number; progressive_score: number; color_balance: number }>;
};
