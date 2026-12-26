import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AskMatchPanel } from '../components/AskMatchPanel';
import { CommentaryFeed, ManhattanChart, OverSummaryCard } from '../components/CommentaryFeed';
import { FanChatPanel } from '../components/FanChatPanel';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { MatchCardsStrip } from '../components/MatchCardsStrip';
import { PredictionsPanel } from '../components/PredictionsPanel';
import { ScoreboardCard } from '../components/ScoreboardCard';
import { ScorecardTables } from '../components/ScorecardTables';
import { useMatch } from '../context/MatchContext';

type CentreTab = 'live' | 'scorecard' | 'overs' | 'predict' | 'leaderboard' | 'chat' | 'ask';

export function MatchCentrePage() {
  const { matchId, allMatches, detail, balls, leaderboard, chatMessages, loading, error, refreshMatch } = useMatch();
  const [tab, setTab] = useState<CentreTab>('live');
  const [selectedFormat, setSelectedFormat] = useState<string>('ALL');

  if (loading && !detail) {
    return (
      <div className="space-y-4">
        <div className="h-52 animate-pulse rounded border border-[var(--cb-border)] bg-[var(--cb-card)]" />
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="h-80 animate-pulse rounded border border-[var(--cb-border)] bg-[var(--cb-card)] lg:col-span-8" />
          <div className="h-80 animate-pulse rounded border border-[var(--cb-border)] bg-[var(--cb-card)] lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="rounded border border-[#e90b37]/30 bg-[#e90b37]/10 p-6 text-center space-y-3">
        <p className="text-sm text-[#e90b37]">{error || 'Unable to load live match.'}</p>
        <button
          type="button"
          onClick={refreshMatch}
          className="rounded bg-[var(--cb-brand)] px-4 py-2 text-xs font-bold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const activeInnings =
    detail.match.innings.find((i) => i.innings_number === detail.match.current_innings) ||
    detail.match.innings[detail.match.innings.length - 1];
  const battingTeam =
    activeInnings?.batting_team_id === detail.match.team1.id ? detail.match.team1 : detail.match.team2;

  const desktopTabs: { id: CentreTab; label: string }[] = [
    { id: 'live', label: 'Live' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'overs', label: 'Overs' },
  ];

  const mobileTabs: { id: CentreTab; label: string }[] = [
    { id: 'live', label: 'Live' },
    { id: 'scorecard', label: 'Scorecard' },
    { id: 'overs', label: 'Overs' },
    { id: 'predict', label: 'Predict' },
    { id: 'leaderboard', label: 'Ranks' },
    { id: 'chat', label: 'Chat' },
    { id: 'ask', label: 'Ask AI' },
  ];

  const overSummariesDesc = [...(detail.over_summaries || [])].reverse();

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="status"
          className="rounded border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-200"
        >
          {error}
        </div>
      )}

      {allMatches.length > 0 && (
        <MatchCardsStrip
          matches={allMatches}
          activeMatchId={matchId}
          selectedFormat={selectedFormat}
          onSelectFormat={setSelectedFormat}
        />
      )}

      <ScoreboardCard detail={detail} balls={balls} onRefresh={refreshMatch} />

      {/* Mobile Tabbed View (< 1024px) */}
      <div className="lg:hidden rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden">
        <div
          className="no-scrollbar flex border-b border-[var(--cb-border)] overflow-x-auto px-2"
          role="tablist"
          aria-label="Match views"
        >
          {mobileTabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`shrink-0 px-3 py-2.5 text-xs transition whitespace-nowrap ${
                  active
                    ? 'border-b-[3px] border-[var(--cb-brand)] font-bold text-[var(--cb-brand)]'
                    : 'font-medium text-[var(--cb-text-sec)] hover:text-[var(--cb-text)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-3.5">
          {tab === 'live' && (
            <CommentaryFeed
              balls={balls}
              innings={detail.match.innings}
              overSummaries={detail.over_summaries}
            />
          )}
          {tab === 'scorecard' && (
            <ScorecardTables
              batting={detail.batting_card}
              bowling={detail.bowling_card}
              activeInnings={activeInnings}
              teamName={battingTeam.name}
              extrasDetail={detail.extras_detail}
              fallOfWickets={detail.fall_of_wickets}
              yetToBat={detail.yet_to_bat}
            />
          )}
          {tab === 'overs' && (
            <div className="space-y-2">
              <ManhattanChart overs={detail.over_summaries || []} />
              {overSummariesDesc.length === 0 ? (
                <div className="p-6 text-center text-xs text-[var(--cb-text-muted)]">
                  No overs bowled yet in this cycle.
                </div>
              ) : (
                overSummariesDesc.map((ov) => (
                  <OverSummaryCard key={`${ov.innings_number}-${ov.over_number}`} over={ov} />
                ))
              )}
            </div>
          )}
          {tab === 'predict' && <PredictionsPanel match={detail.match} />}
          {tab === 'leaderboard' && <LeaderboardPanel entries={leaderboard} />}
          {tab === 'chat' && <FanChatPanel matchId={detail.match.id} messages={chatMessages} />}
          {tab === 'ask' && <AskMatchPanel matchId={detail.match.id} />}
        </div>
      </div>

      {/* Desktop Cricbuzz 2-Column Match Body (67% Left Main / 33% Right Sidebar) */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-4 items-start">
        <div className="lg:col-span-8 rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden">
          <div className="flex border-b border-[var(--cb-border)] px-4" role="tablist" aria-label="Main match panels">
            {desktopTabs.map((t) => {
              const active = (tab === 'scorecard' || tab === 'overs' ? tab : 'live') === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`px-4 py-2.5 text-sm transition ${
                    active
                      ? 'border-b-[3px] border-[var(--cb-brand)] font-bold text-[var(--cb-brand)]'
                      : 'font-medium text-[var(--cb-text-sec)] hover:text-[var(--cb-text)]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="p-4">
            {tab === 'scorecard' ? (
              <ScorecardTables
                batting={detail.batting_card}
                bowling={detail.bowling_card}
                activeInnings={activeInnings}
                teamName={battingTeam.name}
                extrasDetail={detail.extras_detail}
                fallOfWickets={detail.fall_of_wickets}
                yetToBat={detail.yet_to_bat}
              />
            ) : tab === 'overs' ? (
              <div className="space-y-2">
                <ManhattanChart overs={detail.over_summaries || []} />
                {overSummariesDesc.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[var(--cb-text-muted)]">
                    No overs bowled yet in this cycle.
                  </div>
                ) : (
                  overSummariesDesc.map((ov) => (
                    <OverSummaryCard key={`${ov.innings_number}-${ov.over_number}`} over={ov} />
                  ))
                )}
              </div>
            ) : (
              <CommentaryFeed
                balls={balls}
                innings={detail.match.innings}
                overSummaries={detail.over_summaries}
              />
            )}
          </div>
        </div>

        {/* Cricbuzz Right Sidebar */}
        <aside className="lg:col-span-4 space-y-4">
          <PredictionsPanel match={detail.match} />
          <div className="space-y-1.5">
            <LeaderboardPanel entries={leaderboard.slice(0, 6)} />
            <div className="text-right">
              <Link
                to={`/matches/${detail.match.id}/leaderboard`}
                className="text-xs font-semibold text-[var(--cb-link)] hover:underline"
              >
                View full leaderboard →
              </Link>
            </div>
          </div>
          <AskMatchPanel matchId={detail.match.id} />
          <FanChatPanel matchId={detail.match.id} messages={chatMessages} />
        </aside>
      </div>
    </div>
  );
}
