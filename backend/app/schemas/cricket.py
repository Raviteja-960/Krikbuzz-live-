from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field


class TeamSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    short_name: str
    primary_color: str
    secondary_color: str


class InningsSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    innings_number: int
    batting_team_id: str
    batting_team_short: str
    bowling_team_id: str
    bowling_team_short: str
    runs: int
    wickets: int
    legal_balls: int
    overs: str
    run_rate: float
    extras: int
    target_runs: Optional[int] = None
    is_completed: bool
    ai_summary: Optional[str] = None
    ai_summary_status: str = "pending"


class BatterStat(BaseModel):
    player_name: str
    runs: int
    balls: int
    fours: int
    sixes: int
    strike_rate: float
    is_out: bool
    dismissal: Optional[str] = None
    is_striker: bool = False
    is_non_striker: bool = False


class BowlerStat(BaseModel):
    player_name: str
    overs: str
    legal_balls: int
    maidens: int = 0
    runs_conceded: int
    wickets: int
    noballs: int = 0
    wides: int = 0
    economy: float
    is_current: bool = False


class ExtrasDetail(BaseModel):
    total: int = 0
    wides: int = 0
    noballs: int = 0
    byes: int = 0
    legbyes: int = 0


class FallOfWicketItem(BaseModel):
    wicket_number: int
    score: str
    over: str
    batter_name: str
    dismissal: str


class KeyStatsSummary(BaseModel):
    partnership_runs: int = 0
    partnership_balls: int = 0
    last_over_runs: Optional[int] = None
    last_over_number: Optional[int] = None


class OverSummaryItem(BaseModel):
    innings_number: int
    over_number: int
    runs: int
    wickets: int
    score_after: str
    bowler_name: str
    balls_tokens: List[str]
    is_completed: bool


class BallEvent(BaseModel):
    id: str
    match_id: str
    cycle_number: int
    seq: int
    innings_number: int
    over_number: int
    ball_in_over: int
    batter_name: str
    non_striker_name: str
    bowler_name: str
    runs_batter: int
    extra_type: Optional[str] = None
    extra_runs: int
    total_runs: int
    runs: int  # Convenience alias for total_runs in contract tests
    is_legal: bool
    is_wicket: bool
    wicket_type: Optional[str] = None
    dismissed_player_name: Optional[str] = None
    score_runs: int
    score_wickets: int
    score_legal_balls: int
    score_overs: str
    score_run_rate: float
    commentary: str
    commentary_status: str
    created_at: datetime


class MatchSummary(BaseModel):
    id: str
    title: str
    format: str
    max_overs: int
    status: str
    is_simulated: bool
    current_cycle: int
    current_innings: int
    next_seq: int
    latest_seq: int
    venue: str
    simulator_running: bool
    result_text: Optional[str] = None
    team1: TeamSummary
    team2: TeamSummary
    innings: List[InningsSummary]
    current_over: int
    next_predictable_over: Optional[int] = None


class MatchDetailResponse(BaseModel):
    match: MatchSummary
    batting_card: List[BatterStat]
    bowling_card: List[BowlerStat]
    recent_balls: List[BallEvent]
    extras_detail: ExtrasDetail = Field(default_factory=ExtrasDetail)
    fall_of_wickets: List[FallOfWicketItem] = Field(default_factory=list)
    yet_to_bat: List[str] = Field(default_factory=list)
    key_stats: KeyStatsSummary = Field(default_factory=KeyStatsSummary)
    over_summaries: List[OverSummaryItem] = Field(default_factory=list)


class BallsSinceResponse(BaseModel):
    balls: List[BallEvent]


class SimulateRequest(BaseModel):
    action: str = Field(default="step", pattern="^(step|start|stop|reset)$")
    runs_batter: Optional[int] = Field(default=None, ge=0, le=6)
    extra_type: Optional[str] = Field(default=None, pattern="^(wide|noball|bye|legbye)$")
    extra_runs: Optional[int] = Field(default=None, ge=0, le=5)
    is_wicket: Optional[bool] = None
    wicket_type: Optional[str] = Field(default=None, pattern="^(bowled|caught|lbw|run_out|stumped)$")


class SimulateResponse(BaseModel):
    status: str
    simulator_running: bool
    ball: Optional[BallEvent] = None
