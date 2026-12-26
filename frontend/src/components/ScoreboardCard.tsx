import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import type { BallEvent, MatchDetailResponse, TeamSummary } from '../types/cricket';

function TeamChip({ team, active }: { team: TeamSummary; active?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2">
      <span
        className="inline-flex h-5 w-7 items-center justify-center rounded-sm text-[10px] font-extrabold text-white shadow-xs"
        style={{ background: `linear-gradient(135deg, ${team.primary_color}, ${team.secondary_color})` }}
      >
        {team.short_name}
      </span>
      <span className={`text-xs sm:text-sm ${active ? 'font-bold text-[var(--cb-text)]' : 'font-medium text-[var(--cb-text-sec)]'}`}>
        {team.name}
      </span>
    </div>
  );
}

export function ballBadgeStyle(ball: BallEvent): { label: string; cls: string } {
  if (ball.is_wicket) return { label: 'W', cls: 'bg-[#e90b37] text-white' };
  if (ball.extra_type === 'wide') return { label: `${ball.total_runs}Wd`, cls: 'bg-amber-600 text-white' };
  if (ball.extra_type === 'noball') return { label: `${ball.total_runs}Nb`, cls: 'bg-[#a5660f] text-white' };
  if (ball.extra_type === 'bye' || ball.extra_type === 'legbye') {
    return {
      label: `${ball.total_runs}${ball.extra_type === 'bye' ? 'B' : 'Lb'}`,
      cls: 'bg-slate-500 text-white',
    };
  }
  if (ball.runs_batter === 6) return { label: '6', cls: 'bg-[#c569e6] text-white font-bold' };
  if (ball.runs_batter === 4) return { label: '4', cls: 'bg-[#0579bc] text-white font-bold' };
  return {
    label: String(ball.runs_batter),
    cls: 'bg-[var(--cb-subtle)] text-[var(--cb-text)] border border-[var(--cb-border-strong)]',
  };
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
  const { match, batting_card, bowling_card, key_stats, extras_detail } = detail;
  const activeInnings =
    match.innings.find((i) => i.innings_number === match.current_innings) ||
    match.innings[match.innings.length - 1];
  const firstInnings = match.innings.find((i) => i.innings_number === 1);

  const battingTeamId = activeInnings?.batting_team_id || match.team1.id;
  const activeBatters = batting_card.filter((b) => b.is_striker || b.is_non_striker);
  const currentBowler =
    bowling_card.find((b) => b.is_current) || bowling_card[bowling_card.length - 1];
  const recentStrip = balls.slice(-12);

  return (
    <section
      aria-label="Live Scoreboard"
      className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden"
    >
      {/* Cricbuzz Match Title & Metadata Header */}
      <div className="border-b border-[var(--cb-border)] px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-[var(--cb-text)] leading-snug">
              {match.title}, Simulated {match.format} - Live Cricket Score, Commentary
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--cb-text-sec)]">
              <span>
                <strong className="text-[var(--cb-text)]">Venue:</strong> {match.venue}
              </span>
              <span>
                <strong className="text-[var(--cb-text)]">Cycle:</strong> #{match.current_cycle}
              </span>
              <span>
                <strong className="text-[var(--cb-text)]">Innings:</strong> {activeInnings?.innings_number ?? 1} (Max {match.max_overs} ov)
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="rounded-full bg-[#e90b37]/10 px-2.5 py-0.5 text-[11px] font-bold text-[var(--cb-live)]">
              SIMULATED LIVE
            </span>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                aria-label="Refresh match data"
                className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] p-1.5 text-[var(--cb-text-sec)] hover:text-[var(--cb-text)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-4">
          <TeamChip team={match.team1} active={battingTeamId === match.team1.id} />
          <span className="text-xs font-semibold text-[var(--cb-text-muted)]">vs</span>
          <TeamChip team={match.team2} active={battingTeamId === match.team2.id} />
        </div>
      </div>

      {/* Cricbuzz Mini-Scorecard + Live Tables + Key Stats Split */}
      <div className="p-4 space-y-4">
        <div className="space-y-1">
          {firstInnings && activeInnings?.innings_number === 2 && (
            <div className="text-sm font-medium text-[var(--cb-text-sec)] font-mono-score">
              {firstInnings.batting_team_short} {firstInnings.runs}-{firstInnings.wickets} ({firstInnings.overs})
            </div>
          )}

          <div className="flex flex-wrap items-baseline gap-3">
            <div className="font-mono-score text-2xl sm:text-3xl font-extrabold text-[var(--cb-text)]">
              {activeInnings ? `${activeInnings.batting_team_short} ${activeInnings.runs}-${activeInnings.wickets}` : '0-0'}{' '}
              <span className="text-lg sm:text-xl font-bold text-[var(--cb-text-sec)]">
                ({activeInnings?.overs ?? '0.0'})
              </span>
            </div>
            <div className="text-xs sm:text-sm text-[var(--cb-text-sec)] font-mono-score">
              CRR: <strong className="text-[var(--cb-text)]">{(activeInnings?.run_rate ?? 0).toFixed(2)}</strong>
              <span className="mx-2 text-[var(--cb-border-strong)]">|</span>
              {activeInnings?.legal_balls ?? 0}{' '}
              {(activeInnings?.legal_balls ?? 0) === 1 ? 'legal ball' : 'legal balls'}
            </div>
          </div>

          {match.result_text ? (
            <div className="text-xs sm:text-sm font-semibold text-[var(--cb-complete)]">
              {match.result_text}
            </div>
          ) : activeInnings?.target_runs ? (
            <div className="text-xs sm:text-sm font-medium text-[var(--cb-live)]">
              {activeInnings.batting_team_short} need{' '}
              {Math.max(0, activeInnings.target_runs - activeInnings.runs)} runs from{' '}
              {Math.max(0, match.max_overs * 6 - activeInnings.legal_balls)} balls (Target: {activeInnings.target_runs})
            </div>
          ) : (
            <div className="text-xs sm:text-sm font-medium text-[var(--cb-live)]">
              Innings {activeInnings?.innings_number ?? 1} in progress • Over {match.current_over} of {match.max_overs}
            </div>
          )}
        </div>

        {/* Cricbuzz 60/40 Split: Live Batter/Bowler Tables + Key Stats Card */}
        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-7 space-y-3 overflow-x-auto">
            <table className="w-full text-left text-xs border border-[var(--cb-border)]">
              <thead className="bg-[var(--cb-subtle)] text-[var(--cb-text-sec)] border-b border-[var(--cb-border)]">
                <tr>
                  <th className="px-3 py-1.5 font-semibold">Batter</th>
                  <th className="px-2 py-1.5 text-right font-semibold">R</th>
                  <th className="px-2 py-1.5 text-right font-semibold">B</th>
                  <th className="px-2 py-1.5 text-right font-semibold">4s</th>
                  <th className="px-2 py-1.5 text-right font-semibold">6s</th>
                  <th className="px-3 py-1.5 text-right font-semibold">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-border)]">
                {activeBatters.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-2 text-[var(--cb-text-muted)]">
                      Waiting for batters at the crease...
                    </td>
                  </tr>
                ) : (
                  activeBatters.map((b) => (
                    <tr key={b.player_name}>
                      <td className="px-3 py-1.5 font-medium text-[var(--cb-link)]">
                        {b.player_name}
                        {b.is_striker ? ' *' : ''}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono-score font-bold">{b.runs}</td>
                      <td className="px-2 py-1.5 text-right font-mono-score text-[var(--cb-text-sec)]">{b.balls}</td>
                      <td className="px-2 py-1.5 text-right font-mono-score text-[var(--cb-text-sec)]">{b.fours}</td>
                      <td className="px-2 py-1.5 text-right font-mono-score text-[var(--cb-text-sec)]">{b.sixes}</td>
                      <td className="px-3 py-1.5 text-right font-mono-score text-[var(--cb-text-sec)]">
                        {b.strike_rate.toFixed(1)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            <table className="w-full text-left text-xs border border-[var(--cb-border)]">
              <thead className="bg-[var(--cb-subtle)] text-[var(--cb-text-sec)] border-b border-[var(--cb-border)]">
                <tr>
                  <th className="px-3 py-1.5 font-semibold">Bowler</th>
                  <th className="px-2 py-1.5 text-right font-semibold">O</th>
                  <th className="px-2 py-1.5 text-right font-semibold">M</th>
                  <th className="px-2 py-1.5 text-right font-semibold">R</th>
                  <th className="px-2 py-1.5 text-right font-semibold">W</th>
                  <th className="px-3 py-1.5 text-right font-semibold">ECO</th>
                </tr>
              </thead>
              <tbody>
                {!currentBowler ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-2 text-[var(--cb-text-muted)]">
                      Waiting for bowler...
                    </td>
                  </tr>
                ) : (
                  <tr>
                    <td className="px-3 py-1.5 font-medium text-[var(--cb-link)]">
                      {currentBowler.player_name} *
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono-score">{currentBowler.overs}</td>
                    <td className="px-2 py-1.5 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {currentBowler.maidens ?? 0}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {currentBowler.runs_conceded}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono-score font-bold">
                      {currentBowler.wickets}
                    </td>
                    <td className="px-3 py-1.5 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {currentBowler.economy.toFixed(2)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Cricbuzz Key Stats Box */}
          <div className="md:col-span-5 rounded border border-[var(--cb-border-strong)] overflow-hidden self-start">
            <div className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3 py-1.5 text-xs font-bold text-[var(--cb-text)]">
              Key Stats
            </div>
            <div className="divide-y divide-[var(--cb-border)] text-xs">
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="font-semibold text-[var(--cb-text-sec)]">Partnership</span>
                <span className="font-mono-score font-medium text-[var(--cb-text)]">
                  {key_stats?.partnership_runs ?? 0} ({key_stats?.partnership_balls ?? 0})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="font-semibold text-[var(--cb-text-sec)]">
                  {key_stats?.last_over_number ? `Over ${key_stats.last_over_number}` : 'Last Over'}
                </span>
                <span className="font-mono-score font-medium text-[var(--cb-text)]">
                  {key_stats?.last_over_runs != null ? `${key_stats.last_over_runs} runs` : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="font-semibold text-[var(--cb-text-sec)]">Extras</span>
                <span className="font-mono-score text-[var(--cb-text)]">
                  {extras_detail?.total ?? activeInnings?.extras ?? 0} (w {extras_detail?.wides ?? 0}, nb{' '}
                  {extras_detail?.noballs ?? 0})
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="font-semibold text-[var(--cb-text-sec)]">Full Card</span>
                <Link to={`/matches/${match.id}/scorecard`} className="font-semibold text-[var(--cb-link)] hover:underline">
                  View Scorecard →
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Cricbuzz Recent Deliveries Strip */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--cb-border)] pt-3">
          <span className="text-xs font-bold text-[var(--cb-text)] mr-1">Recent :</span>
          {recentStrip.length === 0 ? (
            <span className="text-xs text-[var(--cb-text-muted)]">Waiting for first delivery...</span>
          ) : (
            recentStrip.map((b) => {
              const { label, cls } = ballBadgeStyle(b);
              return (
                <span
                  key={b.seq}
                  title={`Seq #${b.seq}: ${b.commentary}`}
                  className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded px-1.5 font-mono-score text-[11px] font-semibold ${cls}`}
                >
                  {label}
                </span>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
