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
    <div className="space-y-3">
      <div className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3.5 py-2">
          <div className="flex items-center gap-1.5">
            <Target className="h-4 w-4 text-[var(--cb-brand)]" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--cb-text)]">
              Over Runs Predictor
            </h3>
          </div>
          <span className="text-[11px] font-medium text-[var(--cb-text-sec)]">
            Exact +10 • Close +3
          </span>
        </div>

        <div className="p-3.5">
          {!user ? (
            <div className="rounded border border-dashed border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] p-4 text-center text-xs text-[var(--cb-text-sec)]">
              <Link to="/login" className="font-bold text-[var(--cb-link)] hover:underline">
                Log in
              </Link>{' '}
              or{' '}
              <Link to="/signup" className="font-bold text-[var(--cb-link)] hover:underline">
                Sign up
              </Link>{' '}
              to predict upcoming overs and climb the leaderboard.
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="pred-innings" className="block text-[11px] font-semibold text-[var(--cb-text-sec)] mb-1">
                    Innings
                  </label>
                  <select
                    id="pred-innings"
                    value={selectedInnings}
                    onChange={(e) => setSelectedInnings(Number(e.target.value))}
                    className="w-full rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-2.5 py-1.5 text-xs text-[var(--cb-text)] focus:border-[var(--cb-brand)] focus:outline-none"
                  >
                    <option value={1} disabled={match.current_innings > 1}>
                      Innings 1 {match.current_innings > 1 ? '(Ended)' : ''}
                    </option>
                    <option value={2}>Innings 2</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="pred-over" className="block text-[11px] font-semibold text-[var(--cb-text-sec)] mb-1">
                    Over Number
                  </label>
                  <select
                    id="pred-over"
                    value={selectedOver}
                    onChange={(e) => setSelectedOver(Number(e.target.value))}
                    className="w-full rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-2.5 py-1.5 text-xs text-[var(--cb-text)] focus:border-[var(--cb-brand)] focus:outline-none"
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
                  className="flex items-center gap-2 rounded border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  Over {selectedOver} has started or completed and is locked. Pick an open over.
                </div>
              )}

              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Select runs bucket">
                {BUCKETS.map((b) => (
                  <button
                    key={b.value}
                    type="button"
                    onClick={() => setBucket(b.value)}
                    className={`rounded border px-2 py-2 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--cb-brand)] ${
                      bucket === b.value
                        ? 'border-[var(--cb-brand)] bg-[var(--cb-brand-tint)] text-[var(--cb-text)] ring-1 ring-[var(--cb-brand)]'
                        : 'border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] text-[var(--cb-text-sec)] hover:border-[var(--cb-brand)]/50'
                    }`}
                  >
                    <div className="font-mono-score text-xs font-bold">{b.label}</div>
                    <div className="text-[10px] text-[var(--cb-text-muted)] mt-0.5">{b.hint}</div>
                  </button>
                ))}
              </div>

              {feedback && (
                <div
                  role="alert"
                  className={`rounded border px-3 py-2 text-xs ${
                    feedback.type === 'ok'
                      ? 'bg-[var(--cb-brand-tint)] text-[var(--cb-brand)] border-[var(--cb-brand)]/30'
                      : 'bg-[#e90b37]/10 text-[#e90b37] border-[#e90b37]/30'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || locked || alreadyPredicted}
                className="w-full rounded bg-[var(--cb-brand)] py-2 text-xs font-bold text-white transition hover:bg-[var(--cb-brand-hover)] disabled:cursor-not-allowed disabled:bg-[var(--cb-subtle)] disabled:text-[var(--cb-text-muted)] disabled:border disabled:border-[var(--cb-border-strong)]"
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
      </div>

      {user && (
        <div className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden">
          <div className="border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[var(--cb-text)]">
            Your Picks (Cycle #{match.current_cycle})
          </div>
          <div className="p-3">
            {loadingList && myPredictions.length === 0 ? (
              <div className="text-xs text-[var(--cb-text-muted)]">Loading predictions...</div>
            ) : myPredictions.length === 0 ? (
              <div className="text-xs text-[var(--cb-text-muted)]">No predictions placed yet this cycle.</div>
            ) : (
              <div className="space-y-2">
                {myPredictions.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded border border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3 py-1.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[var(--cb-text)]">
                        Inn {p.innings_number} • Ov {p.over_number}
                      </span>
                      <span className="ml-2 rounded bg-[var(--cb-brand-tint)] px-1.5 py-0.5 font-mono-score font-bold text-[var(--cb-brand)]">
                        {p.bucket}
                      </span>
                    </div>
                    {p.is_scored ? (
                      <span className="inline-flex items-center gap-1.5 font-mono-score">
                        <span className="text-[var(--cb-text-sec)]">
                          Actual: {p.actual_runs} ({p.actual_bucket})
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 font-bold ${
                            (p.points_awarded || 0) >= 10
                              ? 'bg-[var(--cb-brand)] text-white'
                              : (p.points_awarded || 0) > 0
                              ? 'bg-amber-500 text-white'
                              : 'bg-[var(--cb-card)] text-[var(--cb-text-muted)] border border-[var(--cb-border)]'
                          }`}
                        >
                          +{p.points_awarded ?? 0}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[var(--cb-text-sec)]">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[var(--cb-brand)]" />
                        Pending
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
