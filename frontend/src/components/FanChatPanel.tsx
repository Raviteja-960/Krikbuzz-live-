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
    <div className="flex flex-col rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3.5 py-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--cb-text)]">
          <MessageSquare className="h-4 w-4 text-[var(--cb-brand)]" />
          Live Fan Chat
        </div>
        <span className="text-[11px] text-[var(--cb-text-muted)]">AI Moderated • 5/10s</span>
      </div>

      <div className="h-60 overflow-y-auto p-3 space-y-2 bg-[var(--cb-card)]">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-[var(--cb-text-muted)]">
            No messages yet. Cheer for your team!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded border border-[var(--cb-border)] bg-[var(--cb-subtle)] px-3 py-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[var(--cb-brand)]">{m.user_name}</span>
                  {m.user_role === 'admin' && (
                    <span className="rounded bg-[var(--cb-brand)] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                      Admin
                    </span>
                  )}
                </div>
                <span className="text-[var(--cb-text-muted)]">
                  {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--cb-text)] break-words">{m.text}</p>
            </div>
          ))
        )}
        <div ref={listEndRef} />
      </div>

      {notice && (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded border px-3 py-2 text-xs ${
            notice.kind === 'moderation'
              ? 'border-[#e90b37]/40 bg-[#e90b37]/10 text-[#e90b37]'
              : notice.kind === 'rate'
              ? 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              : 'border-[var(--cb-border-strong)] bg-[var(--cb-subtle)] text-[var(--cb-text)]'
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

      <div className="border-t border-[var(--cb-border)] p-2.5 bg-[var(--cb-subtle)]">
        {!user ? (
          <div className="text-center text-xs text-[var(--cb-text-sec)]">
            <Link to="/login" className="font-bold text-[var(--cb-link)] hover:underline">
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
              placeholder="Have your say..."
              className="flex-1 rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-1.5 text-xs text-[var(--cb-text)] placeholder-[var(--cb-text-muted)] focus:border-[var(--cb-brand)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="Send chat message"
              className="inline-flex items-center gap-1 rounded bg-[var(--cb-brand)] px-3 py-1.5 text-xs font-bold text-white hover:bg-[var(--cb-brand-hover)] disabled:opacity-45"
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
