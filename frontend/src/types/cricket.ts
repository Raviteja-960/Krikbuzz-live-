export interface User {
  id: string;
  name: string;
  email: string;
  role: 'fan' | 'admin';
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface TeamSummary {
  id: string;
  name: string;
  short_name: string;
  primary_color: string;
  secondary_color: string;
}

export interface InningsSummary {
  innings_number: number;
  batting_team_id: string;
  batting_team_short: string;
  bowling_team_id: string;
  bowling_team_short: string;
  runs: number;
  wickets: number;
  legal_balls: number;
  overs: string;
  run_rate: number;
  extras: number;
  target_runs?: number | null;
  is_completed: boolean;
  ai_summary?: string | null;
  ai_summary_status: string;
}

export interface BatterStat {
  player_name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strike_rate: number;
  is_out: boolean;
  dismissal?: string | null;
  is_striker: boolean;
  is_non_striker: boolean;
}

export interface BowlerStat {
  player_name: string;
  overs: string;
  legal_balls: number;
  maidens: number;
  runs_conceded: number;
  wickets: number;
  noballs: number;
  wides: number;
  economy: number;
  is_current: boolean;
}

export interface ExtrasDetail {
  total: number;
  wides: number;
  noballs: number;
  byes: number;
  legbyes: number;
}

export interface FallOfWicketItem {
  wicket_number: number;
  score: string;
  over: string;
  batter_name: string;
  dismissal: string;
}

export interface KeyStatsSummary {
  partnership_runs: number;
  partnership_balls: number;
  last_over_runs?: number | null;
  last_over_number?: number | null;
}

export interface OverSummaryItem {
  innings_number: number;
  over_number: number;
  runs: number;
  wickets: number;
  score_after: string;
  bowler_name: string;
  balls_tokens: string[];
  is_completed: boolean;
}

export interface BallEvent {
  id: string;
  match_id: string;
  cycle_number: number;
  seq: number;
  innings_number: number;
  over_number: number;
  ball_in_over: number;
  batter_name: string;
  non_striker_name: string;
  bowler_name: string;
  runs_batter: number;
  extra_type?: string | null;
  extra_runs: number;
  total_runs: number;
  runs: number;
  is_legal: boolean;
  is_wicket: boolean;
  wicket_type?: string | null;
  dismissed_player_name?: string | null;
  score_runs: number;
  score_wickets: number;
  score_legal_balls: number;
  score_overs: string;
  score_run_rate: number;
  commentary: string;
  commentary_status: string;
  created_at: string;
}

export interface MatchSummary {
  id: string;
  title: string;
  format: string;
  max_overs: number;
  status: string;
  is_simulated: boolean;
  current_cycle: number;
  current_innings: number;
  next_seq: number;
  latest_seq: number;
  venue: string;
  simulator_running: boolean;
  result_text?: string | null;
  team1: TeamSummary;
  team2: TeamSummary;
  innings: InningsSummary[];
  current_over: number;
  next_predictable_over?: number | null;
}

export interface MatchDetailResponse {
  match: MatchSummary;
  batting_card: BatterStat[];
  bowling_card: BowlerStat[];
  recent_balls: BallEvent[];
  extras_detail: ExtrasDetail;
  fall_of_wickets: FallOfWicketItem[];
  yet_to_bat: string[];
  key_stats: KeyStatsSummary;
  over_summaries: OverSummaryItem[];
}

export type BucketOption = '0-5' | '6-10' | '11+';

export interface PredictionItem {
  id: string;
  user_id: string;
  match_id: string;
  cycle_number: number;
  innings_number: number;
  over_number: number;
  bucket: BucketOption;
  actual_runs?: number | null;
  actual_bucket?: string | null;
  points_awarded?: number | null;
  is_scored: boolean;
  created_at: string;
}

export interface LeaderboardRow {
  rank: number;
  user_id: string;
  name: string;
  total_points: number;
  predictions_count: number;
  exact_hits: number;
  adjacent_hits: number;
}

export interface ChatMessageItem {
  id: string;
  match_id: string;
  user_id: string;
  user_name: string;
  user_role: string;
  text: string;
  moderation_status: string;
  created_at: string;
}

export interface AskMatchResponse {
  answer: string;
  grounded_source: string;
  model?: string | null;
}
