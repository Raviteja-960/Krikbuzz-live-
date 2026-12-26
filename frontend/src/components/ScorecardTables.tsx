import type {
  BatterStat,
  BowlerStat,
  ExtrasDetail,
  FallOfWicketItem,
  InningsSummary,
} from '../types/cricket';

export function ScorecardTables({
  batting,
  bowling,
  activeInnings,
  teamName,
  extrasDetail,
  fallOfWickets = [],
  yetToBat = [],
}: {
  batting: BatterStat[];
  bowling: BowlerStat[];
  activeInnings?: InningsSummary;
  teamName?: string;
  extrasDetail?: ExtrasDetail;
  fallOfWickets?: FallOfWicketItem[];
  yetToBat?: string[];
}) {
  return (
    <div className="space-y-5">
      {/* Cricbuzz Solid #009270 Innings Header Strip */}
      <div className="overflow-hidden rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)]">
        <div className="flex items-center justify-between bg-[var(--cb-brand)] px-4 py-2 text-xs sm:text-sm font-bold text-white">
          <span>{teamName || activeInnings?.batting_team_short || 'Batting'} Innings</span>
          <span className="font-mono-score">
            {activeInnings ? `${activeInnings.runs}-${activeInnings.wickets} (${activeInnings.overs} Ov)` : '0-0 (0.0 Ov)'}
          </span>
        </div>

        {batting.length === 0 ? (
          <div className="p-6 text-center text-sm text-[var(--cb-text-muted)]">No batting data yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] text-[var(--cb-text-sec)]">
                <tr>
                  <th className="px-4 py-2 font-semibold">Batter</th>
                  <th className="px-3 py-2 text-right font-semibold">R</th>
                  <th className="px-3 py-2 text-right font-semibold">B</th>
                  <th className="px-3 py-2 text-right font-semibold">4s</th>
                  <th className="px-3 py-2 text-right font-semibold">6s</th>
                  <th className="px-4 py-2 text-right font-semibold">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-border)]">
                {batting.map((b) => (
                  <tr key={b.player_name} className={b.is_striker ? 'bg-[var(--cb-brand-tint)]/50' : ''}>
                    <td className="px-4 py-2">
                      <div className="font-medium text-[var(--cb-link)]">
                        {b.player_name}
                        {b.is_striker ? ' *' : ''}
                      </div>
                      <div className="text-[11px] text-[var(--cb-text-muted)]">
                        {b.is_out ? (b.dismissal || 'out').replace(/_/g, ' ') : 'not out'}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono-score font-bold text-[var(--cb-text)]">
                      {b.runs}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {b.balls}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {b.fours}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {b.sixes}
                    </td>
                    <td className="px-4 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {b.strike_rate.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Extras, Total & Yet to Bat rows */}
        <div className="divide-y divide-[var(--cb-border)] border-t border-[var(--cb-border)] text-xs">
          <div className="flex items-center justify-between px-4 py-2">
            <span className="font-semibold text-[var(--cb-text)]">Extras</span>
            <span className="font-mono-score text-[var(--cb-text)]">
              <strong>{extrasDetail?.total ?? activeInnings?.extras ?? 0}</strong>{' '}
              <span className="text-[var(--cb-text-sec)]">
                (b {extrasDetail?.byes ?? 0}, lb {extrasDetail?.legbyes ?? 0}, w {extrasDetail?.wides ?? 0}, nb{' '}
                {extrasDetail?.noballs ?? 0})
              </span>
            </span>
          </div>
          <div className="flex items-center justify-between bg-[var(--cb-subtle)] px-4 py-2">
            <span className="font-bold text-[var(--cb-text)]">Total</span>
            <span className="font-mono-score font-bold text-[var(--cb-text)]">
              {activeInnings ? `${activeInnings.runs}-${activeInnings.wickets}` : '0-0'}{' '}
              <span className="font-normal text-[var(--cb-text-sec)]">
                ({activeInnings?.overs ?? '0.0'} Ov, RR: {(activeInnings?.run_rate ?? 0).toFixed(2)})
              </span>
            </span>
          </div>
          {yetToBat.length > 0 && (
            <div className="px-4 py-2.5">
              <span className="font-semibold text-[var(--cb-text)] mr-2">Yet to Bat:</span>
              <span className="text-[var(--cb-link)]">{yetToBat.join(', ')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bowling Figures */}
      <div className="overflow-hidden rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)]">
        <div className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--cb-text)]">
          Bowling
        </div>
        {bowling.length === 0 ? (
          <div className="p-6 text-center text-sm text-[var(--cb-text-muted)]">No bowling data yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] text-[var(--cb-text-sec)]">
                <tr>
                  <th className="px-4 py-2 font-semibold">Bowler</th>
                  <th className="px-2.5 py-2 text-right font-semibold">O</th>
                  <th className="px-2.5 py-2 text-right font-semibold">M</th>
                  <th className="px-2.5 py-2 text-right font-semibold">R</th>
                  <th className="px-2.5 py-2 text-right font-semibold">W</th>
                  <th className="px-2.5 py-2 text-right font-semibold">NB</th>
                  <th className="px-2.5 py-2 text-right font-semibold">WD</th>
                  <th className="px-4 py-2 text-right font-semibold">ECO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-border)]">
                {bowling.map((bw) => (
                  <tr key={bw.player_name} className={bw.is_current ? 'bg-[var(--cb-brand-tint)]/50' : ''}>
                    <td className="px-4 py-2 font-medium text-[var(--cb-link)]">
                      {bw.player_name}
                      {bw.is_current && (
                        <span className="ml-2 rounded bg-[var(--cb-brand)] px-1.5 py-0.5 text-[9px] font-bold text-white">
                          BOWLING
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono-score text-[var(--cb-text)]">{bw.overs}</td>
                    <td className="px-2.5 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {bw.maidens ?? 0}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {bw.runs_conceded}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono-score font-bold text-[var(--cb-text)]">
                      {bw.wickets}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {bw.noballs ?? 0}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {bw.wides ?? 0}
                    </td>
                    <td className="px-4 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Fall of Wickets */}
      {fallOfWickets.length > 0 && (
        <div className="overflow-hidden rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)]">
          <div className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[var(--cb-text)]">
            Fall of Wickets
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] text-[var(--cb-text-sec)]">
                <tr>
                  <th className="px-4 py-2 font-semibold">Batter</th>
                  <th className="px-3 py-2 text-center font-semibold">Score</th>
                  <th className="px-4 py-2 text-right font-semibold">Over</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cb-border)]">
                {fallOfWickets.map((f) => (
                  <tr key={`${f.wicket_number}-${f.over}`}>
                    <td className="px-4 py-2">
                      <span className="font-medium text-[var(--cb-link)]">{f.batter_name}</span>
                      <span className="ml-2 text-[11px] text-[var(--cb-text-muted)]">({f.dismissal})</span>
                    </td>
                    <td className="px-3 py-2 text-center font-mono-score font-bold text-[var(--cb-text)]">
                      {f.score}
                    </td>
                    <td className="px-4 py-2 text-right font-mono-score text-[var(--cb-text-sec)]">{f.over}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
