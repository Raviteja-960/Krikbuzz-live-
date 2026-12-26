import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AskMatchPanel } from '../components/AskMatchPanel';
import { CommentaryFeed } from '../components/CommentaryFeed';
import { FanChatPanel } from '../components/FanChatPanel';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { PredictionsPanel } from '../components/PredictionsPanel';
import { ScoreboardCard } from '../components/ScoreboardCard';
import { ScorecardTables } from '../components/ScorecardTables';
import { useMatch } from '../context/MatchContext';

function MatchSectionShell({ title, children }: { title: string; children: React.ReactNode }) {
  const { matchId, detail, balls, loading, refreshMatch } = useMatch();

  if (loading && !detail) {
    return <div className="h-64 animate-pulse rounded border border-[var(--cb-border)] bg-[var(--cb-card)]" />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          to={matchId === 'demo' ? '/' : `/matches/${matchId}`}
          className="inline-flex items-center gap-1.5 rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-1.5 text-xs font-semibold text-[var(--cb-text)] hover:border-[var(--cb-brand)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Match Centre
        </Link>
        <h2 className="text-sm sm:text-base font-bold text-[var(--cb-text)]">{title}</h2>
      </div>

      {detail && <ScoreboardCard detail={detail} balls={balls} onRefresh={refreshMatch} />}
      {children}
    </div>
  );
}

export function MatchDetailPage() {
  const { detail } = useMatch();
  const activeInnings = detail
    ? detail.match.innings.find((i) => i.innings_number === detail.match.current_innings) ||
      detail.match.innings[detail.match.innings.length - 1]
    : undefined;
  const battingTeam =
    detail && activeInnings
      ? activeInnings.batting_team_id === detail.match.team1.id
        ? detail.match.team1
        : detail.match.team2
      : undefined;

  return (
    <MatchSectionShell title="Full Scorecard & Match Facts">
      {detail ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {detail.match.innings.map((inn) => (
              <div
                key={inn.innings_number}
                className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] p-4"
              >
                <div className="flex items-center justify-between text-xs font-bold text-[var(--cb-text)]">
                  <span>
                    Innings {inn.innings_number}: {inn.batting_team_short} vs {inn.bowling_team_short}
                  </span>
                  <span className="font-mono-score text-[var(--cb-brand)]">
                    {inn.runs}-{inn.wickets} ({inn.overs})
                  </span>
                </div>
                <div className="mt-1.5 text-xs text-[var(--cb-text-sec)]">
                  Run Rate: {inn.run_rate.toFixed(2)} • Extras: {inn.extras}
                  {inn.target_runs ? ` • Target: ${inn.target_runs}` : ''}
                </div>
                {inn.ai_summary && (
                  <pre className="mt-2.5 whitespace-pre-wrap rounded border border-[var(--cb-border)] bg-[var(--cb-subtle)] p-2.5 font-sans text-xs text-[var(--cb-text)]">
                    {inn.ai_summary}
                  </pre>
                )}
              </div>
            ))}
          </div>

          <ScorecardTables
            batting={detail.batting_card}
            bowling={detail.bowling_card}
            activeInnings={activeInnings}
            teamName={battingTeam?.name}
            extrasDetail={detail.extras_detail}
            fallOfWickets={detail.fall_of_wickets}
            yetToBat={detail.yet_to_bat}
          />
        </div>
      ) : null}
    </MatchSectionShell>
  );
}

export function CommentaryPage() {
  const { detail, balls } = useMatch();
  return (
    <MatchSectionShell title="Ball-by-Ball Commentary">
      <div className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] p-4">
        <CommentaryFeed
          balls={balls}
          innings={detail?.match.innings || []}
          overSummaries={detail?.over_summaries || []}
        />
      </div>
    </MatchSectionShell>
  );
}

export function PredictionsPage() {
  const { detail } = useMatch();
  return (
    <MatchSectionShell title="Over Predictions">
      {detail && (
        <div className="mx-auto max-w-xl">
          <PredictionsPanel match={detail.match} />
        </div>
      )}
    </MatchSectionShell>
  );
}

export function LeaderboardPage() {
  const { leaderboard } = useMatch();
  return (
    <MatchSectionShell title="Live Prediction Leaderboard">
      <div className="mx-auto max-w-3xl">
        <LeaderboardPanel entries={leaderboard} />
      </div>
    </MatchSectionShell>
  );
}

export function ChatPage() {
  const { matchId, chatMessages } = useMatch();
  return (
    <MatchSectionShell title="AI-Moderated Fan Chat">
      <div className="mx-auto max-w-2xl">
        <FanChatPanel matchId={matchId} messages={chatMessages} />
      </div>
    </MatchSectionShell>
  );
}

export function AskPage() {
  const { matchId } = useMatch();
  return (
    <MatchSectionShell title="Ask the Match AI">
      <div className="mx-auto max-w-2xl">
        <AskMatchPanel matchId={matchId} />
      </div>
    </MatchSectionShell>
  );
}
