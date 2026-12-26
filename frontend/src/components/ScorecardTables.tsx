import type { BatterStat, BowlerStat } from '../types/cricket';

export function ScorecardTables({
  batting,
  bowling,
}: {
  batting: BatterStat[];
  bowling: BowlerStat[];
}) {
  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50">
        <div className="border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-300">
          Batting Scorecard
        </div>
        {batting.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">No batting data yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Batter</th>
                  <th className="px-3 py-2.5 text-right">R</th>
                  <th className="px-3 py-2.5 text-right">B</th>
                  <th className="px-3 py-2.5 text-right">4s</th>
                  <th className="px-3 py-2.5 text-right">6s</th>
                  <th className="px-4 py-2.5 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {batting.map((b) => (
                  <tr key={b.player_name} className={b.is_striker ? 'bg-emerald-500/5' : ''}>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-white">
                        {b.player_name}
                        {b.is_striker ? ' *' : ''}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {b.is_out ? b.dismissal : b.is_striker || b.is_non_striker ? 'not out' : 'not out'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-score font-bold text-white">{b.runs}</td>
                    <td className="px-3 py-2.5 text-right font-mono-score text-slate-300">{b.balls}</td>
                    <td className="px-3 py-2.5 text-right font-mono-score text-slate-300">{b.fours}</td>
                    <td className="px-3 py-2.5 text-right font-mono-score text-slate-300">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right font-mono-score text-emerald-300">
                      {b.strike_rate.toFixed(1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900/50">
        <div className="border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-300">
          Bowling Figures
        </div>
        {bowling.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-400">No bowling data yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800/80 text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Bowler</th>
                  <th className="px-3 py-2.5 text-right">O</th>
                  <th className="px-3 py-2.5 text-right">R</th>
                  <th className="px-3 py-2.5 text-right">W</th>
                  <th className="px-4 py-2.5 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {bowling.map((bw) => (
                  <tr key={bw.player_name} className={bw.is_current ? 'bg-indigo-500/5' : ''}>
                    <td className="px-4 py-2.5 font-semibold text-white">
                      {bw.player_name}
                      {bw.is_current && (
                        <span className="ml-2 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] text-indigo-300">
                          BOWLING
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-score text-slate-300">{bw.overs}</td>
                    <td className="px-3 py-2.5 text-right font-mono-score text-slate-300">{bw.runs_conceded}</td>
                    <td className="px-3 py-2.5 text-right font-mono-score font-bold text-emerald-300">
                      {bw.wickets}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-score text-slate-300">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
