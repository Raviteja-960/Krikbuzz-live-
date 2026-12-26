import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, RotateCcw, Shield, Square, StepForward } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { extractErrorMessage, simulateMatchAction } from '../services/api';

export function AdminPage() {
  const { user } = useAuth();
  const { detail, refreshMatch } = useMatch();
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center space-y-3">
        <Shield className="mx-auto h-8 w-8 text-indigo-400" />
        <h1 className="text-lg font-bold text-white">Admin Dashboard</h1>
        <p className="text-xs text-slate-400">Please log in with an administrator account.</p>
        <Link to="/login" className="inline-block rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950">
          Log in
        </Link>
      </div>
    );
  }

  if (user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-2">
        <Shield className="mx-auto h-8 w-8 text-rose-400" />
        <h1 className="text-lg font-bold text-white">Access Denied (403)</h1>
        <p className="text-xs text-rose-200">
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
      const res = await simulateMatchAction('demo', payload);
      setStatusMsg(
        `${label} succeeded (Auto simulator: ${res.simulator_running ? 'Running' : 'Paused'}).`
      );
      await refreshMatch();
    } catch (err) {
      setError(extractErrorMessage(err, 'Admin command failed.'));
    } finally {
      setBusy(false);
    }
  };

  const simRunning = detail?.match.simulator_running ?? false;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/70 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-indigo-400" />
            <h1 className="text-lg font-extrabold text-white">Admin Match Simulator Console</h1>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              simRunning
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            Auto Simulator: {simRunning ? 'RUNNING' : 'PAUSED'}
          </span>
        </div>

        <p className="text-xs text-slate-400">
          All controls invoke <code className="text-indigo-300">POST /api/matches/demo/simulate</code> protected by server-side JWT admin role verification.
        </p>

        {statusMsg && (
          <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
            {statusMsg}
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction({ action: 'start' }, 'Start auto simulator')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" /> Start Auto Loop
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction({ action: 'stop' }, 'Pause auto simulator')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <Square className="h-3.5 w-3.5" /> Pause Auto Loop
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction({ action: 'step' }, 'Step random delivery')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-50"
          >
            <StepForward className="h-3.5 w-3.5" /> Step 1 Ball
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => runAction({ action: 'reset' }, 'Start new match cycle')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset New Cycle
          </button>
        </div>

        <div className="border-t border-slate-800 pt-4">
          <div className="text-xs font-semibold text-slate-300 mb-2">Inject Specific Delivery Outcome</div>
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
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300 disabled:opacity-50"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
