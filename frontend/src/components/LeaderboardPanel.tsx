import { Trophy } from 'lucide-react';
import type { LeaderboardRow } from '../types/cricket';

export function LeaderboardPanel({ entries }: { entries: LeaderboardRow[] }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Trophy className="h-4 w-4 text-amber-400" />
          Prediction Leaderboard
        </div>
        <span className="text-[11px] text-slate-400">Updates live after each over</span>
      </div>

      {entries.length === 0 ? (
        <div className="p-8 text-center text-sm text-slate-400">
          No scored predictions yet. Predict the next over to claim #1!
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Rank</th>
                <th className="px-3 py-2.5">Fan</th>
                <th className="px-3 py-2.5 text-right">Picks</th>
                <th className="px-3 py-2.5 text-right">Exact</th>
                <th className="px-4 py-2.5 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {entries.map((row) => (
                <tr key={row.user_id} className={row.rank === 1 ? 'bg-amber-500/5' : ''}>
                  <td className="px-4 py-2.5 font-mono-score font-bold">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${
                        row.rank === 1
                          ? 'bg-amber-400 text-slate-950'
                          : row.rank === 2
                          ? 'bg-slate-300 text-slate-950'
                          : row.rank === 3
                          ? 'bg-amber-700 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {row.rank}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-white">{row.name}</td>
                  <td className="px-3 py-2.5 text-right font-mono-score text-slate-300">
                    {row.predictions_count}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-score text-emerald-300">
                    {row.exact_hits}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-score font-extrabold text-amber-300">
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
