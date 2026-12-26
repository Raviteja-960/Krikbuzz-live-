import { Link } from 'react-router-dom';
import type { MatchSummary } from '../types/cricket';

interface MatchCardsStripProps {
  matches: MatchSummary[];
  activeMatchId: string;
  selectedFormat: string;
  onSelectFormat: (fmt: string) => void;
}

const FORMAT_FILTERS = [
  { id: 'ALL', label: 'All Live' },
  { id: 'IPL T20', label: 'National / IPL' },
  { id: 'T20I', label: 'T20I' },
  { id: 'ODI', label: 'One Day' },
  { id: 'TEST', label: 'Test' },
];

export function MatchCardsStrip({
  matches,
  activeMatchId,
  selectedFormat,
  onSelectFormat,
}: MatchCardsStripProps) {
  const filtered =
    selectedFormat === 'ALL'
      ? matches
      : matches.filter((m) => m.format.toUpperCase() === selectedFormat.toUpperCase());

  return (
    <section aria-label="Live Matches Carousel" className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#e90b37] animate-live-dot" />
          <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[var(--cb-text)]">
            Live Matches ({filtered.length})
          </h2>
        </div>

        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto" role="group" aria-label="Filter match formats">
          {FORMAT_FILTERS.map((f) => {
            const active = selectedFormat === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectFormat(f.id)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  active
                    ? 'bg-[var(--cb-brand)] text-white'
                    : 'border border-[var(--cb-border-strong)] bg-[var(--cb-card)] text-[var(--cb-text-sec)] hover:border-[var(--cb-brand)]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal Cricbuzz Live Match Cards */}
      <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
        {filtered.map((m) => {
          const isSelected = m.id === activeMatchId;
          const inn1 = m.innings.find((i) => i.innings_number === 1);
          const inn2 = m.innings.find((i) => i.innings_number === 2);
          const activeInn =
            m.innings.find((i) => i.innings_number === m.current_innings) || inn1;
          const matchRoute = m.id === 'demo' ? '/' : `/matches/${m.id}`;

          const getTeamScore = (teamId: string) => {
            if (inn2 && inn2.batting_team_id === teamId) {
              return `${inn2.runs}-${inn2.wickets} (${inn2.overs})`;
            }
            if (inn1 && inn1.batting_team_id === teamId) {
              return `${inn1.runs}-${inn1.wickets} (${inn1.overs})`;
            }
            return 'Yet to bat';
          };

          const isTeamBatting = activeInn?.batting_team_id;

          return (
            <div
              key={m.id}
              className={`w-[255px] sm:w-[270px] shrink-0 rounded border bg-[var(--cb-card)] overflow-hidden transition ${
                isSelected
                  ? 'border-[var(--cb-brand)] ring-2 ring-[var(--cb-brand)]/25'
                  : 'border-[var(--cb-border-strong)] hover:border-[var(--cb-brand)]/60'
              }`}
            >
              <Link to={matchRoute} className="block p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-medium text-[var(--cb-text-muted)]">
                    {m.venue.split(',')[0]}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white ${
                      m.format === 'TEST'
                        ? 'bg-[#e90b37]'
                        : m.format === 'IPL T20'
                        ? 'bg-[#009270]'
                        : m.format === 'ODI'
                        ? 'bg-[#0579bc]'
                        : 'bg-indigo-600'
                    }`}
                  >
                    {m.format}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  {[m.team1, m.team2].map((team) => {
                    const battingNow = isTeamBatting === team.id;
                    return (
                      <div key={team.id} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="inline-flex h-4 w-6 shrink-0 items-center justify-center rounded-xs text-[9px] font-extrabold text-white"
                            style={{
                              background: `linear-gradient(135deg, ${team.primary_color}, ${team.secondary_color})`,
                            }}
                          >
                            {team.short_name}
                          </span>
                          <span
                            className={`truncate ${
                              battingNow
                                ? 'font-bold text-[var(--cb-text)]'
                                : 'font-medium text-[var(--cb-text-sec)]'
                            }`}
                          >
                            {team.short_name}
                          </span>
                        </div>
                        <span
                          className={`font-mono-score shrink-0 ${
                            battingNow
                              ? 'font-bold text-[var(--cb-text)]'
                              : 'font-medium text-[var(--cb-text-sec)]'
                          }`}
                        >
                          {getTeamScore(team.id)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div
                  className={`truncate text-[11px] font-medium ${
                    m.result_text ? 'text-[var(--cb-complete)]' : 'text-[var(--cb-live)]'
                  }`}
                >
                  {m.result_text
                    ? m.result_text
                    : activeInn?.target_runs
                    ? `${activeInn.batting_team_short} need ${Math.max(0, activeInn.target_runs - activeInn.runs)} runs`
                    : `Live • Inn ${m.current_innings} • Ov ${m.current_over}/${m.max_overs}`}
                </div>
              </Link>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--cb-border)] bg-[var(--cb-footer)] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--cb-text-sec)]">
                <span className={`whitespace-nowrap ${isSelected ? 'text-[var(--cb-brand)]' : ''}`}>
                  {isSelected ? '● Active' : 'Watch Live'}
                </span>
                <div className="flex items-center gap-2.5">
                  <Link to={`/matches/${m.id}/commentary`} className="hover:text-[var(--cb-link)]">
                    Commentary
                  </Link>
                  <Link to={`/matches/${m.id}/scorecard`} className="hover:text-[var(--cb-link)]">
                    Scorecard
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
