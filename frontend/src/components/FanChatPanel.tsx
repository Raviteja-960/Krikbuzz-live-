import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { AlertTriangle, MessageSquare, Send, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage, postChatMessage } from '../services/api';
import type { ChatMessageItem } from '../types/cricket';

export function FanChatPanel({
  matchId,
  messages,
}: {
  matchId: string;
  messages: ChatMessageItem[];
}) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'rate' | 'moderation' | 'error'; text: string } | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned || sending) return;

    setNotice(null);
    setSending(true);
    try {
      await postChatMessage(matchId, cleaned);
      setText('');
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const msg = extractErrorMessage(err);
        if (status === 429) {
          setNotice({ kind: 'rate', text: msg });
        } else if (status === 422) {
          setNotice({ kind: 'moderation', text: msg });
        } else if (status === 503) {
          setNotice({
            kind: 'error',
            text: 'Live fan chat moderation is temporarily unavailable. Please try again shortly.',
          });
        } else {
          setNotice({ kind: 'error', text: msg });
        }
      } else {
        setNotice({ kind: 'error', text: extractErrorMessage(err) });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <MessageSquare className="h-4 w-4 text-emerald-400" />
          Live Fan Chat
        </div>
        <span className="text-[11px] text-slate-400">AI Moderated • Max 5 msgs / 10s</span>
      </div>

      <div className="h-72 overflow-y-auto p-3 space-y-2.5">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            No messages yet. Cheer for your team!
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-emerald-300">{m.user_name}</span>
                  {m.user_role === 'admin' && (
                    <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[9px] uppercase text-indigo-300">
                      Admin
                    </span>
                  )}
                </div>
                <span className="text-slate-500">
                  {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-200 break-words">{m.text}</p>
            </div>
          ))
        )}
        <div ref={listEndRef} />
      </div>

      {notice && (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
            notice.kind === 'moderation'
              ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
              : notice.kind === 'rate'
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
              : 'border-slate-700 bg-slate-800 text-slate-200'
          }`}
        >
          {notice.kind === 'moderation' ? (
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="border-t border-slate-800 p-3 bg-slate-950/50">
        {!user ? (
          <div className="text-center text-xs text-slate-400">
            <Link to="/login" className="font-semibold text-emerald-400 hover:underline">
              Log in
            </Link>{' '}
            to join the live fan chat.
          </div>
        ) : (
          <form onSubmit={handleSend} className="flex gap-2">
            <label htmlFor="fan-chat-input" className="sr-only">
              Chat message
            </label>
            <input
              id="fan-chat-input"
              type="text"
              maxLength={500}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Say something about the match..."
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send chat message"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? '...' : 'Send'}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
