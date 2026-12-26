import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, Target } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage, fetchMyPredictions, submitPrediction } from '../services/api';
import type { BucketOption, MatchSummary, PredictionItem } from '../types/cricket';

const BUCKETS: { value: BucketOption; label: string; hint: string }[] = [
  { value: '0-5', label: '0 – 5 Runs', hint: 'Tight over' },
  { value: '6-10', label: '6 – 10 Runs', hint: 'Balanced over' },
  { value: '11+', label: '11+ Runs', hint: 'Big hitting' },
];

export function PredictionsPanel({ match }: { match: MatchSummary }) {
  const { user } = useAuth();
  const [selectedInnings, setSelectedInnings] = useState<number>(match.current_innings);
  const [selectedOver, setSelectedOver] = useState<number>(match.next_predictable_over || match.current_over);
  const [bucket, setBucket] = useState<BucketOption>('6-10');
  const [myPredictions, setMyPredictions] = useState<PredictionItem[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const prevCycleRef = useRef<number>(match.current_cycle);

  const isOverLocked = useCallback(
    (inn: number, over: number): boolean => {
      if (match.status === 'completed') return true;
      if (inn < match.current_innings) return true;
      if (inn === match.current_innings) {
        if (match.next_predictable_over == null) return true;
        return over < match.next_predictable_over;
      }
      return false;
    },
    [match.status, match.current_innings, match.next_predictable_over]
  );

  useEffect(() => {
    const cycleChanged = prevCycleRef.current !== match.current_cycle;
    prevCycleRef.current = match.current_cycle;

    if (cycleChanged) {
      setSelectedInnings(match.current_innings);
      setSelectedOver(match.next_predictable_over || 1);
      return;
    }

    // If current selection became locked (or innings finished), move to next available open slot
    if (isOverLocked(selectedInnings, selectedOver)) {
      if (match.next_predictable_over != null) {
        setSelectedInnings(match.current_innings);
        setSelectedOver(match.next_predictable_over);
      } else if (match.current_innings === 1 && match.status !== 'completed') {
        setSelectedInnings(2);
        setSelectedOver(1);
      }
    }
  }, [
    match.current_cycle,
    match.current_innings,
    match.next_predictable_over,
    match.status,
    selectedInnings,
    selectedOver,
    isOverLocked,
  ]);

  const loadPredictions = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    setLoadingList(true);
    try {
      const items = await fetchMyPredictions(match.id);
      setMyPredictions(items);
    } catch {
      // ignore initial error
    } finally {
      setLoadingList(false);
    }
  }, [match.id, user]);

  useEffect(() => {
    loadPredictions();
  }, [loadPredictions, match.latest_seq]);

  const alreadyPredicted = myPredictions.some(
    (p) => p.innings_number === selectedInnings && p.over_number === selectedOver
  );
  const locked = isOverLocked(selectedInnings, selectedOver);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await submitPrediction(match.id, {
        innings: selectedInnings,
        over: selectedOver,
        bucket,
      });
      setFeedback({
        type: 'ok',
        text: `Prediction locked in: Innings ${selectedInnings}, Over ${selectedOver} → ${bucket}`,
      });
      await loadPredictions();
    } catch (err) {
      setFeedback({ type: 'err', text: extractErrorMessage(err, 'Could not save prediction.') });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Over Runs Predictor</h3>
          </div>
          <span className="text-[11px] text-slate-400">Exact = +10 pts • Adjacent = +3 pts</span>
        </div>

        {!user ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-300">
            <Link to="/login" className="font-semibold text-emerald-400 hover:underline">
              Log in
            </Link>{' '}
            or{' '}
            <Link to="/signup" className="font-semibold text-emerald-400 hover:underline">
              Sign up
            </Link>{' '}
            to predict upcoming overs and climb the leaderboard.
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pred-innings" className="block text-[11px] font-medium text-slate-400 mb-1">
                  Innings
                </label>
                <select
                  id="pred-innings"
                  value={selectedInnings}
                  onChange={(e) => setSelectedInnings(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                >
                  <option value={1} disabled={match.current_innings > 1}>
                    Innings 1 {match.current_innings > 1 ? '(Ended)' : ''}
                  </option>
                  <option value={2}>Innings 2</option>
                </select>
              </div>
              <div>
                <label htmlFor="pred-over" className="block text-[11px] font-medium text-slate-400 mb-1">
                  Over Number
                </label>
                <select
                  id="pred-over"
                  value={selectedOver}
                  onChange={(e) => setSelectedOver(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                >
                  {Array.from({ length: match.max_overs }, (_, i) => i + 1).map((ov) => {
                    const ovLocked = isOverLocked(selectedInnings, ov);
                    return (
                      <option key={ov} value={ov}>
                        Over {ov} {ovLocked ? '🔒 Locked' : '• Open'}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {locked && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
              >
                <Lock className="h-3.5 w-3.5 shrink-0" />
                Over {selectedOver} has already started or completed and is locked. Select an upcoming open over.
              </div>
            )}

            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Select runs bucket">
              {BUCKETS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => setBucket(b.value)}
                  className={`rounded-xl border px-2 py-2.5 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    bucket === b.value
                      ? 'border-emerald-400 bg-emerald-500/20 text-white'
                      : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <div className="font-mono-score text-xs font-bold">{b.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{b.hint}</div>
                </button>
              ))}
            </div>

            {feedback && (
              <div
                role="alert"
                className={`rounded-lg px-3 py-2 text-xs ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || locked || alreadyPredicted}
              className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-400 disabled:border disabled:border-slate-700 disabled:hover:bg-slate-800"
            >
              {submitting
                ? 'Submitting...'
                : alreadyPredicted
                ? `Already Predicted Over ${selectedOver}`
                : locked
                ? `Over ${selectedOver} Locked`
                : `Lock Prediction (${bucket})`}
            </button>
          </form>
        )}
      </div>

      {/* User's Current Cycle Predictions */}
      {user && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
            Your Predictions (Cycle #{match.current_cycle})
          </h4>
          {loadingList && myPredictions.length === 0 ? (
            <div className="text-xs text-slate-400">Loading predictions...</div>
          ) : myPredictions.length === 0 ? (
            <div className="text-xs text-slate-400">No predictions placed yet this cycle.</div>
          ) : (
            <div className="space-y-2">
              {myPredictions.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">
                      Inn {p.innings_number} • Over {p.over_number}
                    </span>
                    <span className="ml-2 rounded bg-slate-800 px-1.5 py-0.5 font-mono-score text-emerald-300">
                      Pick: {p.bucket}
                    </span>
                  </div>
                  {p.is_scored ? (
                    <span className="inline-flex items-center gap-1.5 font-mono-score">
                      <span className="text-slate-400">
                        Actual: {p.actual_runs} ({p.actual_bucket})
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-bold ${
                          (p.points_awarded || 0) >= 10
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : (p.points_awarded || 0) > 0
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        +{p.points_awarded ?? 0}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Pending over end
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
