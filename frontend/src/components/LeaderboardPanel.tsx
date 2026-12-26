import { Trophy } from 'lucide-react';
import type { LeaderboardRow } from '../types/cricket';

export function LeaderboardPanel({ entries }: { entries: LeaderboardRow[] }) {
  return (
    <div className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3.5 py-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--cb-text)]">
          <Trophy className="h-4 w-4 text-amber-500" />
          Leaderboard
        </div>
        <span className="text-[11px] text-[var(--cb-text-muted)]">Live after each over</span>
      </div>

      {entries.length === 0 ? (
        <div className="p-6 text-center text-xs text-[var(--cb-text-muted)]">
          No scored predictions yet. Predict the next over to take #1!
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] text-[var(--cb-text-sec)]">
              <tr>
                <th className="px-3.5 py-2 font-semibold">Pos</th>
                <th className="px-2.5 py-2 font-semibold">Fan</th>
                <th className="px-2.5 py-2 text-right font-semibold">Picks</th>
                <th className="px-2.5 py-2 text-right font-semibold">Exact</th>
                <th className="px-3.5 py-2 text-right font-semibold">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cb-border)]">
              {entries.map((row) => (
                <tr key={row.user_id} className={row.rank === 1 ? 'bg-[var(--cb-brand-tint)]/50' : ''}>
                  <td className="px-3.5 py-2 font-mono-score font-bold">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] ${
                        row.rank === 1
                          ? 'bg-[var(--cb-brand)] text-white'
                          : row.rank === 2
                          ? 'bg-slate-400 text-white'
                          : row.rank === 3
                          ? 'bg-amber-600 text-white'
                          : 'bg-[var(--cb-subtle)] text-[var(--cb-text-sec)] border border-[var(--cb-border)]'
                      }`}
                    >
                      {row.rank}
                    </span>
                  </td>
                  <td className="px-2.5 py-2 font-semibold text-[var(--cb-text)]">{row.name}</td>
                  <td className="px-2.5 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                    {row.predictions_count}
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono-score text-[var(--cb-brand)] font-semibold">
                    {row.exact_hits}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono-score font-extrabold text-[var(--cb-text)]">
                    {row.total_points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
