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
  const { detail, balls, loading, refreshMatch } = useMatch();

  if (loading && !detail) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-900 border border-slate-800" />;
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Match Centre
        </Link>
        <h1 className="text-base font-extrabold text-white">{title}</h1>
      </div>

      {detail && <ScoreboardCard detail={detail} balls={balls} onRefresh={refreshMatch} />}
      {children}
    </div>
  );
}

export function MatchDetailPage() {
  const { detail } = useMatch();
  return (
    <MatchSectionShell title="Match Details & Full Scorecard">
      {detail ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {detail.match.innings.map((inn) => (
              <div key={inn.innings_number} className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span>
                    Innings {inn.innings_number}: {inn.batting_team_short} vs {inn.bowling_team_short}
                  </span>
                  <span className="font-mono-score text-emerald-300">
                    {inn.runs}/{inn.wickets} ({inn.overs})
                  </span>
                </div>
                <div className="mt-2 text-xs text-slate-400">
                  Run Rate: {inn.run_rate.toFixed(2)} • Extras: {inn.extras}
                  {inn.target_runs ? ` • Target: ${inn.target_runs}` : ''}
                </div>
                {inn.ai_summary && (
                  <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-950/70 p-3 font-sans text-xs text-slate-200">
                    {inn.ai_summary}
                  </pre>
                )}
              </div>
            ))}
          </div>
          <ScorecardTables batting={detail.batting_card} bowling={detail.bowling_card} />
        </div>
      ) : null}
    </MatchSectionShell>
  );
}

export function CommentaryPage() {
  const { detail, balls } = useMatch();
  return (
    <MatchSectionShell title="Ball-by-Ball Commentary">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
        <CommentaryFeed balls={balls} innings={detail?.match.innings || []} />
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
