import { useEffect, useState } from 'react';
import { Mic, MicOff, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { askMatchAI, extractErrorMessage } from '../services/api';

const SAMPLE_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current score and run rate?',
  'Who is the leading wicket-taker?',
  'How many boundaries and extras so far?',
];

interface QAItem {
  question: string;
  answer: string;
  source: string;
}

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QAItem[]>([]);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState<boolean>(false);

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      if (canSpeak) {
        window.speechSynthesis.cancel();
      }
    };
  }, [canSpeak]);

  const speakText = (text: string) => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  };

  const submitQuestion = async (qText: string, forceSpeak = false) => {
    const cleaned = qText.trim();
    if (!cleaned || loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await askMatchAI(matchId, cleaned);
      setHistory((prev) => [
        { question: cleaned, answer: res.answer, source: res.grounded_source },
        ...prev,
      ]);
      setQuestion('');
      if (forceSpeak || speakReplies) {
        speakText(res.answer);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to query Ask the Match AI.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceInput = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => any;
      webkitSpeechRecognition?: new () => any;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setError('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    setError(null);

    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setQuestion(transcript);
        submitQuestion(transcript, true);
      }
    };
    recognition.onerror = () => {
      setError('Could not capture voice input. Please check microphone permissions.');
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <div className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3.5 py-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--cb-text)]">
          <Sparkles className="h-4 w-4 text-[var(--cb-brand)]" />
          Ask the Match AI
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {canSpeak && (
            <button
              type="button"
              onClick={() => {
                if (speakReplies) window.speechSynthesis.cancel();
                setSpeakReplies((v) => !v);
              }}
              aria-label={speakReplies ? 'Disable auto voice readout' : 'Enable auto voice readout'}
              title={speakReplies ? 'Voice Read-Aloud ON' : 'Enable Voice Read-Aloud'}
              className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${
                speakReplies
                  ? 'bg-[var(--cb-brand)] text-white'
                  : 'border border-[var(--cb-border-strong)] bg-[var(--cb-card)] text-[var(--cb-text-sec)]'
              }`}
            >
              {speakReplies ? <Volume2 className="h-3 w-3 shrink-0" /> : <VolumeX className="h-3 w-3 shrink-0" />}
              <span>{speakReplies ? 'Voice On' : 'Read'}</span>
            </button>
          )}
          <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--cb-brand-tint)] px-2 py-0.5 text-[10px] font-semibold text-[var(--cb-brand)]">
            DB Grounded
          </span>
        </div>
      </div>

      <div className="p-3.5 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => submitQuestion(q)}
              className="rounded-full border border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--cb-link)] hover:border-[var(--cb-brand)] disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="flex gap-1.5"
        >
          <label htmlFor="ask-match-input" className="sr-only">
            Ask a question about the match
          </label>
          <input
            id="ask-match-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask top scorer, CRR, wickets..."
            className="flex-1 rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-1.5 text-xs text-[var(--cb-text)] placeholder-[var(--cb-text-muted)] focus:border-[var(--cb-brand)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleVoiceInput}
            aria-label="Voice Ask the Match"
            title="Ask using your voice"
            className={`inline-flex items-center justify-center rounded border px-2.5 py-1.5 text-xs transition ${
              listening
                ? 'border-[#e90b37] bg-[#e90b37]/15 text-[#e90b37] animate-pulse'
                : 'border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] text-[var(--cb-text-sec)] hover:text-[var(--cb-text)]'
            }`}
          >
            {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
          </button>
          <button
            type="submit"
            disabled={loading || question.trim().length < 2}
            className="rounded bg-[var(--cb-brand)] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[var(--cb-brand-hover)] disabled:opacity-45"
          >
            {loading ? '...' : 'Ask'}
          </button>
        </form>

        {error && (
          <div role="alert" className="rounded border border-[#e90b37]/30 bg-[#e90b37]/10 px-3 py-2 text-xs text-[#e90b37]">
            {error}
          </div>
        )}

        {loading && (
          <div className="rounded border border-[var(--cb-brand)]/30 bg-[var(--cb-brand-tint)] p-3 text-xs text-[var(--cb-brand)] animate-pulse">
            Querying stored match stats and formatting grounded answer...
          </div>
        )}

        {history.length === 0 && !loading ? (
          <div className="text-xs text-[var(--cb-text-muted)]">
            Answers strictly from stored deliveries and scorecards. Out-of-scope questions are refused.
          </div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {history.map((item, idx) => (
              <div
                key={idx}
                className="rounded border border-[var(--cb-border)] bg-[var(--cb-subtle)] p-2.5 text-xs space-y-1"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-[var(--cb-link)]">Q: {item.question}</div>
                  {canSpeak && (
                    <button
                      type="button"
                      onClick={() => speakText(item.answer)}
                      aria-label="Listen to answer"
                      title="Speak answer"
                      className="shrink-0 rounded p-1 text-[var(--cb-text-sec)] hover:text-[var(--cb-brand)]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <p className="text-[var(--cb-text)] leading-relaxed">{item.answer}</p>
                <div className="text-[10px] text-[var(--cb-text-muted)]">Source: {item.source}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
