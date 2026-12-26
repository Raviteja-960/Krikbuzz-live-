import { useState } from 'react';
import { Mic, MicOff, Sparkles } from 'lucide-react';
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

  const submitQuestion = async (qText: string) => {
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
        submitQuestion(transcript);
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
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-400" />
          <h3 className="text-sm font-bold text-white">Ask the Match AI</h3>
        </div>
        <span className="rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
          Grounded in Live DB
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {SAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => submitQuestion(q)}
            className="rounded-lg border border-slate-700 bg-slate-950/70 px-2.5 py-1 text-[11px] text-slate-300 hover:border-indigo-500/50 hover:text-white disabled:opacity-50"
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
        className="flex gap-2"
      >
        <label htmlFor="ask-match-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-match-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about top scorer, run rate, wickets..."
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleVoiceInput}
          aria-label="Voice Ask the Match"
          title="Ask using your voice"
          className={`inline-flex items-center justify-center rounded-xl border px-3 py-2 text-xs transition ${
            listening
              ? 'border-rose-400 bg-rose-500/20 text-rose-200 animate-pulse'
              : 'border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading || question.trim().length < 2}
          className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-45"
        >
          {loading ? 'Analyzing...' : 'Ask'}
        </button>
      </form>

      {error && (
        <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border border-indigo-500/20 bg-indigo-500/5 p-3 text-xs text-indigo-200 animate-pulse">
          Querying match database and formatting grounded answer...
        </div>
      )}

      {history.length === 0 && !loading ? (
        <div className="text-xs text-slate-400">
          Ask any factual match question. Out-of-scope or missing stats are honestly refused.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {history.map((item, idx) => (
            <div key={idx} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5">
              <div className="font-semibold text-indigo-300">Q: {item.question}</div>
              <p className="text-slate-200 leading-relaxed">{item.answer}</p>
              <div className="text-[10px] text-slate-500">Source: {item.source}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
