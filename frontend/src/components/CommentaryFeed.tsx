import { useState } from 'react';
import { Bot, Sparkles } from 'lucide-react';
import type { BallEvent, InningsSummary } from '../types/cricket';

export function CommentaryFeed({
  balls,
  innings = [],
}: {
  balls: BallEvent[];
  innings?: InningsSummary[];
}) {
  const [filter, setFilter] = useState<'all' | 'boundaries' | 'wickets' | 'extras'>('all');

  const ordered = [...balls].reverse().filter((b) => {
    if (filter === 'boundaries') return b.runs_batter === 4 || b.runs_batter === 6;
    if (filter === 'wickets') return b.is_wicket;
    if (filter === 'extras') return Boolean(b.extra_type);
    return true;
  });

  const completedWithSummaries = innings.filter((i) => i.is_completed && i.ai_summary);

  return (
    <div className="space-y-4">
      {completedWithSummaries.map((inn) => (
        <div
          key={`summary-${inn.innings_number}`}
          className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold text-indigo-200">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-indigo-300" />
              Innings {inn.innings_number} AI Highlights ({inn.batting_team_short}: {inn.runs}/{inn.wickets})
            </span>
            <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] uppercase">
              {inn.ai_summary_status}
            </span>
          </div>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-200">
            {inn.ai_summary}
          </pre>
        </div>
      ))}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-white">Ball-by-Ball Commentary</h3>
        <div className="flex gap-1" role="group" aria-label="Filter commentary">
          {(['all', 'boundaries', 'wickets', 'extras'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition ${
                filter === key
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'bg-slate-800/80 text-slate-400 hover:text-white'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {ordered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-400">
          No deliveries match this view yet. Live balls stream automatically every ~2.5s.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
          {ordered.map((b) => (
            <article
              key={b.seq}
              className={`rounded-xl border p-3.5 transition ${
                b.is_wicket
                  ? 'border-rose-500/40 bg-rose-500/10'
                  : b.runs_batter >= 4
                  ? 'border-emerald-500/30 bg-emerald-500/5'
                  : 'border-slate-800/90 bg-slate-900/50'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono-score font-bold text-emerald-300">
                    Inn {b.innings_number} • {b.over_number - 1}.{b.ball_in_over}
                  </span>
                  <span className="font-mono-score text-[11px] text-slate-500">seq #{b.seq}</span>
                  <span className="font-semibold text-slate-200">
                    {b.bowler_name} to {b.batter_name}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1 ${
                      b.commentary_status === 'generated'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : b.commentary_status === 'pending'
                        ? 'bg-amber-500/15 text-amber-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    <Bot className="h-3 w-3" />
                    {b.commentary_status === 'generated'
                      ? 'Gemini AI'
                      : b.commentary_status === 'pending'
                      ? 'AI Pending'
                      : 'Stats Feed'}
                  </span>
                  <span className="rounded bg-slate-950 px-2 py-0.5 font-mono-score text-xs font-bold text-white">
                    {b.is_wicket
                      ? 'OUT'
                      : b.extra_type
                      ? `${b.total_runs} ${b.extra_type.toUpperCase()}`
                      : `${b.total_runs} run${b.total_runs === 1 ? '' : 's'}`}
                  </span>
                </div>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-200">{b.commentary}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
