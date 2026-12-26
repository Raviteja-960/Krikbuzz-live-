import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, RotateCcw, Shield, Square, StepForward } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { extractErrorMessage, simulateMatchAction } from '../services/api';

export function AdminPage() {
  const { user } = useAuth();
  const { allMatches, detail, refreshMatch } = useMatch();
  const [targetMatchId, setTargetMatchId] = useState<string>('demo');
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] p-6 text-center space-y-3">
        <Shield className="mx-auto h-8 w-8 text-[var(--cb-brand)]" />
        <h1 className="text-lg font-bold text-[var(--cb-text)]">Admin Dashboard</h1>
        <p className="text-xs text-[var(--cb-text-sec)]">Please log in with an administrator account.</p>
        <Link to="/login" className="inline-block rounded bg-[var(--cb-brand)] px-4 py-2 text-xs font-bold text-white">
          Log in
        </Link>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg rounded border border-[#e90b37]/40 bg-[#e90b37]/10 p-6 text-center space-y-2">
        <Shield className="mx-auto h-8 w-8 text-[#e90b37]" />
        <h1 className="text-lg font-bold text-[var(--cb-text)]">Access Denied (403)</h1>
        <p className="text-xs text-[#e90b37]">
          Your account has role <code>{user.role}</code>. Admin simulation controls are enforced on the server.
        </p>
      </div>
    );
  }

  const runAction = async (
    payload: Parameters<typeof simulateMatchAction>[1],
    label: string
  ) => {
    setBusy(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await simulateMatchAction(targetMatchId, payload);
      setStatusMsg(
        `[${targetMatchId}] ${label} succeeded (Auto simulator: ${res.simulator_running ? 'Running' : 'Paused'}).`
      );
      await refreshMatch();
    } catch (err) {
      setError(extractErrorMessage(err, 'Admin command failed.'));
    } finally {
      setBusy(false);
    }
  };

  const selectedMatch = allMatches.find((m) => m.id === targetMatchId) || detail?.match;
  const simRunning = selectedMatch?.simulator_running ?? false;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[var(--cb-brand)] px-5 py-3 text-white">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            <h1 className="text-base font-bold">Admin Match Simulator Console</h1>
          </div>
          <span className="rounded-full bg-white/20 px-3 py-0.5 text-xs font-bold">
            Auto Simulator: {simRunning ? 'RUNNING' : 'PAUSED'}
          </span>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--cb-text-sec)]">
              Target endpoint: <code className="text-[var(--cb-link)] font-semibold">POST /api/matches/{targetMatchId}/simulate</code>
            </p>
            <div>
              <label htmlFor="admin-match-select" className="sr-only">
                Select match to simulate
              </label>
              <select
                id="admin-match-select"
                value={targetMatchId}
                onChange={(e) => setTargetMatchId(e.target.value)}
                className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-1.5 text-xs font-semibold text-[var(--cb-text)] focus:border-[var(--cb-brand)] focus:outline-none"
              >
                {(allMatches.length > 0 ? allMatches : detail?.match ? [detail.match] : []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.format})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {statusMsg && (
            <div role="status" className="rounded border border-[var(--cb-brand)]/30 bg-[var(--cb-brand-tint)] px-3 py-2 text-xs text-[var(--cb-brand)]">
              {statusMsg}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded border border-[#e90b37]/40 bg-[#e90b37]/10 px-3 py-2 text-xs text-[#e90b37]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction({ action: 'start' }, 'Start auto simulator')}
              className="inline-flex items-center gap-1.5 rounded bg-[var(--cb-brand)] px-3.5 py-2 text-xs font-bold text-white hover:bg-[var(--cb-brand-hover)] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" /> Start Auto Loop
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction({ action: 'stop' }, 'Pause auto simulator')}
              className="inline-flex items-center gap-1.5 rounded bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
            >
              <Square className="h-3.5 w-3.5" /> Pause Auto Loop
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction({ action: 'step' }, 'Step random delivery')}
              className="inline-flex items-center gap-1.5 rounded bg-[#1866db] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
            >
              <StepForward className="h-3.5 w-3.5" /> Step 1 Ball
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction({ action: 'reset' }, 'Start new match cycle')}
              className="inline-flex items-center gap-1.5 rounded border border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] px-3.5 py-2 text-xs font-bold text-[var(--cb-text)] hover:border-[var(--cb-brand)] disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset New Cycle
            </button>
          </div>

          <div className="border-t border-[var(--cb-border)] pt-4">
            <div className="text-xs font-bold text-[var(--cb-text)] mb-2">Inject Specific Delivery Outcome</div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Dot (0)', payload: { action: 'step' as const, runs_batter: 0 } },
                { label: 'Single (1)', payload: { action: 'step' as const, runs_batter: 1 } },
                { label: 'Four (4)', payload: { action: 'step' as const, runs_batter: 4 } },
                { label: 'Six (6)', payload: { action: 'step' as const, runs_batter: 6 } },
                { label: 'Wide (+1)', payload: { action: 'step' as const, extra_type: 'wide', extra_runs: 1 } },
                { label: 'No-Ball (+1)', payload: { action: 'step' as const, extra_type: 'noball', extra_runs: 1, runs_batter: 0 } },
                { label: 'Wicket!', payload: { action: 'step' as const, runs_batter: 0, is_wicket: true, wicket_type: 'bowled' } },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  disabled={busy}
                  onClick={() => runAction(btn.payload, `Injected ${btn.label}`)}
                  className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--cb-text)] hover:border-[var(--cb-brand)] hover:text-[var(--cb-brand)] disabled:opacity-50"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
