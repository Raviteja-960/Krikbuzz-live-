import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, MessageSquare, Radio, Sparkles, Target, Trophy } from 'lucide-react';
import { AskMatchPanel } from '../components/AskMatchPanel';
import { CommentaryFeed } from '../components/CommentaryFeed';
import { FanChatPanel } from '../components/FanChatPanel';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { PredictionsPanel } from '../components/PredictionsPanel';
import { ScoreboardCard } from '../components/ScoreboardCard';
import { ScorecardTables } from '../components/ScorecardTables';
import { useMatch } from '../context/MatchContext';

type MobileTab = 'commentary' | 'scorecard' | 'predict' | 'leaderboard' | 'chat' | 'ask';

export function MatchCentrePage() {
  const { detail, balls, leaderboard, chatMessages, loading, error, refreshMatch } = useMatch();
  const [tab, setTab] = useState<MobileTab>('commentary');

  if (loading && !detail) {
    return (
      <div className="space-y-4">
        <div className="h-52 animate-pulse rounded-2xl bg-slate-900 border border-slate-800" />
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="h-80 animate-pulse rounded-2xl bg-slate-900 border border-slate-800 lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-2xl bg-slate-900 border border-slate-800" />
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
        <p className="text-sm text-rose-200">{error || 'Unable to load live match.'}</p>
        <button
          type="button"
          onClick={refreshMatch}
          className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950"
        >
          Retry
        </button>
      </div>
    );
  }

  const tabs: { id: MobileTab; label: string; icon: typeof Radio }[] = [
    { id: 'commentary', label: 'Commentary', icon: Radio },
    { id: 'scorecard', label: 'Scorecard', icon: Activity },
    { id: 'predict', label: 'Predict', icon: Target },
    { id: 'leaderboard', label: 'Ranks', icon: Trophy },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'ask', label: 'Ask AI', icon: Sparkles },
  ];

  return (
    <div className="space-y-5">
      {error && (
        <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          {error}
        </div>
      )}

      <ScoreboardCard detail={detail} balls={balls} onRefresh={refreshMatch} />

      {/* Mobile & Tablet Tab Strip */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 lg:hidden" role="tablist" aria-label="Match views">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                active
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 border border-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Mobile Single-Panel View */}
      <div className="lg:hidden">
        {tab === 'commentary' && <CommentaryFeed balls={balls} innings={detail.match.innings} />}
        {tab === 'scorecard' && (
          <ScorecardTables batting={detail.batting_card} bowling={detail.bowling_card} />
        )}
        {tab === 'predict' && <PredictionsPanel match={detail.match} />}
        {tab === 'leaderboard' && <LeaderboardPanel entries={leaderboard} />}
        {tab === 'chat' && <FanChatPanel matchId={detail.match.id} messages={chatMessages} />}
        {tab === 'ask' && <AskMatchPanel matchId={detail.match.id} />}
      </div>

      {/* Desktop Full Broadcast Grid */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-5">
        <div className="lg:col-span-5 space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
            <CommentaryFeed balls={balls} innings={detail.match.innings} />
          </div>
          <ScorecardTables batting={detail.batting_card} bowling={detail.bowling_card} />
        </div>

        <div className="lg:col-span-4 space-y-5">
          <PredictionsPanel match={detail.match} />
          <div className="space-y-2">
            <LeaderboardPanel entries={leaderboard.slice(0, 6)} />
            <div className="text-right">
              <Link
                to={`/matches/${detail.match.id}/leaderboard`}
                className="text-xs font-medium text-emerald-400 hover:underline"
              >
                View full leaderboard →
              </Link>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3 space-y-5">
          <FanChatPanel matchId={detail.match.id} messages={chatMessages} />
          <AskMatchPanel matchId={detail.match.id} />
        </div>
      </div>
    </div>
  );
}
