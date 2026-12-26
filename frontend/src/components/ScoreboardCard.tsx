import { Link } from 'react-router-dom';
import { RefreshCw, Zap } from 'lucide-react';
import type { BallEvent, MatchDetailResponse, TeamSummary } from '../types/cricket';

function TeamCrest({ team, active }: { team: TeamSummary; active?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="flex h-10 w-10 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-inner ring-1 ring-white/15"
        style={{ background: `linear-gradient(135deg, ${team.primary_color}, ${team.secondary_color})` }}
      >
        {team.short_name}
      </div>
      <div>
        <div className="flex items-center gap-1.5 text-sm font-bold text-white">
          <span>{team.name}</span>
          {active && (
            <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
              BAT
            </span>
          )}
        </div>
        <div className="text-xs text-slate-400">{team.short_name}</div>
      </div>
    </div>
  );
}

function ballBadgeStyle(ball: BallEvent): { label: string; cls: string } {
  if (ball.is_wicket) return { label: 'W', cls: 'bg-rose-500 text-white ring-rose-400/50' };
  if (ball.extra_type === 'wide') return { label: `${ball.total_runs}Wd`, cls: 'bg-violet-500/25 text-violet-200 ring-violet-400/40' };
  if (ball.extra_type === 'noball') return { label: `${ball.total_runs}Nb`, cls: 'bg-violet-500/25 text-violet-200 ring-violet-400/40' };
  if (ball.extra_type === 'bye' || ball.extra_type === 'legbye') {
    return { label: `${ball.total_runs}${ball.extra_type === 'bye' ? 'B' : 'Lb'}`, cls: 'bg-sky-500/20 text-sky-200 ring-sky-400/40' };
  }
  if (ball.runs_batter === 6) return { label: '6', cls: 'bg-amber-400 text-slate-950 ring-amber-300 font-extrabold' };
  if (ball.runs_batter === 4) return { label: '4', cls: 'bg-emerald-500 text-slate-950 ring-emerald-300 font-extrabold' };
  if (ball.runs_batter === 0) return { label: '•', cls: 'bg-slate-800 text-slate-300 ring-slate-700' };
  return { label: String(ball.runs_batter), cls: 'bg-slate-700 text-white ring-slate-600' };
}

export function ScoreboardCard({
  detail,
  balls,
  onRefresh,
}: {
  detail: MatchDetailResponse;
  balls: BallEvent[];
  onRefresh?: () => void;
}) {
  const { match, batting_card, bowling_card } = detail;
  const activeInnings =
    match.innings.find((i) => i.innings_number === match.current_innings) ||
    match.innings[match.innings.length - 1];
  const firstInnings = match.innings.find((i) => i.innings_number === 1);

  const battingTeamId = activeInnings?.batting_team_id || match.team1.id;
  const recentStrip = balls.slice(-12);
  const striker = batting_card.find((b) => b.is_striker);
  const nonStriker = batting_card.find((b) => b.is_non_striker);
  const currentBowler = bowling_card.find((b) => b.is_current);

  return (
    <section
      aria-label="Live Scoreboard"
      className="relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-[#0d182b] via-[#0a1322] to-[#070d18] p-5 shadow-2xl"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
            <Zap className="h-3 w-3" />
            {match.format} • Cycle #{match.current_cycle}
          </span>
          <span className="text-xs text-slate-400">{match.venue}</span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to={`/matches/${match.id}`}
            className="rounded-lg bg-slate-800/80 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            Full Details
          </Link>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh match data"
              className="rounded-lg bg-slate-800/80 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Teams & Score Row */}
      <div className="mt-4 grid gap-5 md:grid-cols-[1fr_auto_1fr] md:items-center">
        <div className="space-y-3">
          <TeamCrest team={match.team1} active={battingTeamId === match.team1.id} />
          <TeamCrest team={match.team2} active={battingTeamId === match.team2.id} />
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-slate-950/60 px-6 py-4 text-center">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Innings {activeInnings?.innings_number ?? 1} • Over {match.current_over} of {match.max_overs}
          </div>
          <div className="mt-1 font-mono-score text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            {activeInnings ? `${activeInnings.runs}/${activeInnings.wickets}` : '0/0'}
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-300">
            <span className="rounded-md bg-slate-900/90 px-2 py-0.5">
              Overs:{' '}
              <strong className="font-mono-score text-white">
                {activeInnings?.overs ?? '0.0'}
              </strong>{' '}
              ({activeInnings?.legal_balls ?? 0}{' '}
              {(activeInnings?.legal_balls ?? 0) === 1 ? 'legal ball' : 'legal balls'})
            </span>
            <span className="rounded-md bg-slate-900/90 px-2 py-0.5">
              CRR:{' '}
              <strong className="font-mono-score text-emerald-300">
                {(activeInnings?.run_rate ?? 0).toFixed(2)}
              </strong>
            </span>
            <span className="rounded-md bg-slate-900/90 px-2 py-0.5">
              Extras: <strong className="font-mono-score text-white">{activeInnings?.extras ?? 0}</strong>
            </span>
          </div>

          {activeInnings?.target_runs && (
            <div className="mt-2 rounded-lg bg-indigo-500/15 px-3 py-1 text-xs font-medium text-indigo-200 ring-1 ring-indigo-500/30">
              Target: {activeInnings.target_runs} • Need{' '}
              {Math.max(0, activeInnings.target_runs - activeInnings.runs)} runs from{' '}
              {Math.max(0, match.max_overs * 6 - activeInnings.legal_balls)} balls
            </div>
          )}

          {firstInnings && activeInnings?.innings_number === 2 && (
            <div className="mt-1.5 text-[11px] text-slate-400">
              1st Innings ({firstInnings.batting_team_short}): {firstInnings.runs}/{firstInnings.wickets} ({firstInnings.overs})
            </div>
          )}

          {match.result_text && (
            <div className="mt-2 rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300 ring-1 ring-emerald-500/40">
              {match.result_text}
            </div>
          )}
        </div>

        {/* Crease Summary */}
        <div className="space-y-2 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3.5 text-xs">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            At the Crease
          </div>
          {striker ? (
            <div className="flex items-center justify-between text-slate-100">
              <span className="font-semibold text-emerald-300">{striker.player_name} *</span>
              <span className="font-mono-score">
                {striker.runs} ({striker.balls})
              </span>
            </div>
          ) : (
            <div className="text-slate-400">Waiting for batters...</div>
          )}
          {nonStriker && (
            <div className="flex items-center justify-between text-slate-300">
              <span>{nonStriker.player_name}</span>
              <span className="font-mono-score">
                {nonStriker.runs} ({nonStriker.balls})
              </span>
            </div>
          )}
          <div className="border-t border-slate-800 pt-2 flex items-center justify-between gap-3 text-slate-300">
            <span className="text-slate-400 truncate">Bowling: {currentBowler?.player_name || '—'}</span>
            {currentBowler && (
              <span className="shrink-0 font-mono-score text-amber-300 whitespace-nowrap">
                {currentBowler.wickets}-{currentBowler.runs_conceded} ({currentBowler.overs})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Recent Deliveries Timeline */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-1">
          Recent:
        </span>
        {recentStrip.length === 0 ? (
          <span className="text-xs text-slate-500">Waiting for first delivery...</span>
        ) : (
          recentStrip.map((b) => {
            const { label, cls } = ballBadgeStyle(b);
            return (
              <span
                key={b.seq}
                title={`Seq #${b.seq}: ${b.commentary}`}
                className={`inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-lg px-1.5 font-mono-score text-xs font-bold ring-1 ${cls}`}
              >
                {label}
              </span>
            );
          })
        )}
      </div>
    </section>
  );
}
