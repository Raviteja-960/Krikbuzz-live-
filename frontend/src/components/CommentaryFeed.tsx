import { useState } from 'react';
import { Bot, Sparkles } from 'lucide-react';
import { ballBadgeStyle } from './ScoreboardCard';
import type { BallEvent, InningsSummary, OverSummaryItem } from '../types/cricket';

export function OverSummaryCard({ over }: { over: OverSummaryItem }) {
  return (
    <div className="my-2 rounded-lg border border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-[var(--cb-text)]">
          Over {over.over_number} | {over.score_after}{' '}
          <span className="font-medium text-[var(--cb-text-sec)]">({over.runs} runs)</span>
        </div>
        <div className="font-mono-score text-[11px] text-[var(--cb-text-sec)]">
          Bowler: <strong className="text-[var(--cb-text)]">{over.bowler_name}</strong>
        </div>
      </div>
      <hr className="my-2 border-dashed border-[var(--cb-border-strong)]" />
      <div className="flex flex-wrap items-center gap-1.5">
        {over.balls_tokens.map((tok, i) => (
          <span
            key={i}
            className="inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-1.5 font-mono-score text-[11px] font-semibold text-[var(--cb-text)]"
          >
            {tok}
          </span>
        ))}
      </div>
    </div>
  );
}

export function CommentaryFeed({
  balls,
  innings = [],
  overSummaries = [],
}: {
  balls: BallEvent[];
  innings?: InningsSummary[];
  overSummaries?: OverSummaryItem[];
}) {
  const [filter, setFilter] = useState<'all' | 'boundaries' | 'wickets' | 'extras'>('all');

  const ordered = [...balls].reverse().filter((b) => {
    if (filter === 'boundaries') return b.runs_batter === 4 || b.runs_batter === 6;
    if (filter === 'wickets') return b.is_wicket;
    if (filter === 'extras') return Boolean(b.extra_type);
    return true;
  });

  const overSummaryMap = new Map<string, OverSummaryItem>();
  for (const ov of overSummaries) {
    if (ov.is_completed) {
      overSummaryMap.set(`${ov.innings_number}-${ov.over_number}`, ov);
    }
  }

  const completedWithSummaries = innings.filter((i) => i.is_completed && i.ai_summary);

  return (
    <div className="space-y-4">
      {completedWithSummaries.map((inn) => (
        <div
          key={`summary-${inn.innings_number}`}
          className="rounded border border-[var(--cb-brand)]/30 bg-[var(--cb-brand-tint)] p-3.5"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--cb-brand)]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" />
              Innings {inn.innings_number} AI Highlights ({inn.batting_team_short}: {inn.runs}-{inn.wickets})
            </span>
            <span className="rounded bg-[var(--cb-brand)] px-2 py-0.5 text-[10px] uppercase text-white">
              {inn.ai_summary_status}
            </span>
          </div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-[var(--cb-text)]">
            {inn.ai_summary}
          </pre>
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cb-border)] pb-2.5">
        <h3 className="text-sm font-bold text-[var(--cb-text)]">Ball-by-Ball Commentary</h3>
        <div className="flex gap-1" role="group" aria-label="Filter commentary">
          {(['all', 'boundaries', 'wickets', 'extras'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition ${
                filter === key
                  ? 'bg-[var(--cb-brand)] text-white'
                  : 'bg-[var(--cb-subtle)] text-[var(--cb-text-sec)] border border-[var(--cb-border)] hover:text-[var(--cb-text)]'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className="rounded border border-dashed border-[var(--cb-border-strong)] p-8 text-center text-sm text-[var(--cb-text-muted)]">
          No deliveries match this view yet. Live balls stream automatically every ~2.5s.
        </div>
      ) : (
        <div className="divide-y divide-[var(--cb-border)] max-h-[600px] overflow-y-auto pr-1">
          {ordered.map((b, index) => {
            const { label, cls } = ballBadgeStyle(b);
            const showOutcomePill = b.is_wicket || b.runs_batter === 4 || b.runs_batter === 6 || Boolean(b.extra_type);
            const prevBall = index > 0 ? ordered[index - 1] : null;
            const isOverBoundaryEnd =
              filter === 'all' &&
              b.is_legal &&
              b.ball_in_over === 6 &&
              (!prevBall || prevBall.over_number !== b.over_number || prevBall.innings_number !== b.innings_number);
            const overBox = isOverBoundaryEnd
              ? overSummaryMap.get(`${b.innings_number}-${b.over_number}`)
              : undefined;

            return (
              <div key={b.seq}>
                {overBox && <OverSummaryCard over={overBox} />}

                <article className="flex items-start gap-3 py-3">
                  {/* Cricbuzz Left Gutter: Over.Ball + Outcome Circle */}
                  <div className="flex w-11 shrink-0 flex-col items-center gap-1 pt-0.5">
                    <span className="font-mono-score text-xs font-bold text-[var(--cb-text)]">
                      {b.over_number - 1}.{b.ball_in_over}
                    </span>
                    {showOutcomePill && (
                      <span
                        className={`inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full px-1.5 font-mono-score text-[11px] font-bold ${cls}`}
                      >
                        {label}
                      </span>
                    )}
                  </div>

                  {/* Cricbuzz Commentary Body */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm leading-relaxed text-[var(--cb-text)]">{b.commentary}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--cb-text-muted)]">
                      <span>
                        Inn {b.innings_number} • Score {b.score_runs}-{b.score_wickets} ({b.score_overs})
                      </span>
                      <span>• seq #{b.seq}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          b.commentary_status === 'generated'
                            ? 'bg-[var(--cb-brand-tint)] text-[var(--cb-brand)]'
                            : b.commentary_status === 'pending'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-[var(--cb-subtle)] text-[var(--cb-text-sec)] border border-[var(--cb-border)]'
                        }`}
                      >
                        <Bot className="h-3 w-3" />
                        {b.commentary_status === 'generated'
                          ? 'Gemini AI'
                          : b.commentary_status === 'pending'
                          ? 'AI Pending'
                          : 'Stats Feed'}
                      </span>
                    </div>
                  </div>
                </article>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
