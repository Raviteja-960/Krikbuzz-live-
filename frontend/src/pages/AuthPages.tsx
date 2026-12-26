import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      navigate(user.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid credentials.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] p-6 shadow-sm">
        <div className="flex items-center gap-2 text-lg font-bold text-[var(--cb-text)]">
          <LogIn className="h-5 w-5 text-[var(--cb-brand)]" />
          Sign in to Krikbuzz Live
        </div>
        <p className="mt-1 text-xs text-[var(--cb-text-sec)]">
          Predict overs, climb the live leaderboard, and join AI-moderated fan chat.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded border border-[#e90b37]/40 bg-[#e90b37]/10 px-3 py-2 text-xs text-[#e90b37]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-[var(--cb-text)] mb-1">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@example.com"
              className="w-full rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-2 text-sm text-[var(--cb-text)] focus:border-[var(--cb-brand)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-[var(--cb-text)] mb-1">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-2 text-sm text-[var(--cb-text)] focus:border-[var(--cb-brand)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded bg-[var(--cb-brand)] py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-hover)] disabled:opacity-50"
          >
            {submitting ? 'Signing in...' : 'Log in'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[var(--cb-text-sec)]">
          New to Krikbuzz Live?{' '}
          <Link to="/signup" className="font-bold text-[var(--cb-link)] hover:underline">
            Create a fan account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await signup(name.trim(), email.trim(), password);
      navigate('/');
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not create account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] p-6 shadow-sm">
        <div className="flex items-center gap-2 text-lg font-bold text-[var(--cb-text)]">
          <UserPlus className="h-5 w-5 text-[var(--cb-brand)]" />
          Create Fan Account
        </div>
        <p className="mt-1 text-xs text-[var(--cb-text-sec)]">
          All public registrations receive the verified <code className="text-[var(--cb-brand)] font-semibold">fan</code> role.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded border border-[#e90b37]/40 bg-[#e90b37]/10 px-3 py-2 text-xs text-[#e90b37]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="signup-name" className="block text-xs font-semibold text-[var(--cb-text)] mb-1">
              Display Name
            </label>
            <input
              id="signup-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cricket Fan"
              className="w-full rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-2 text-sm text-[var(--cb-text)] focus:border-[var(--cb-brand)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-semibold text-[var(--cb-text)] mb-1">
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@example.com"
              className="w-full rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-2 text-sm text-[var(--cb-text)] focus:border-[var(--cb-brand)] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-xs font-semibold text-[var(--cb-text)] mb-1">
              Password (min 6 characters)
            </label>
            <input
              id="signup-password"
              type="password"
              required
              minLength={6}
              maxLength={72}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="w-full rounded border border-[var(--cb-border-strong)] bg-[var(--cb-card)] px-3 py-2 text-sm text-[var(--cb-text)] focus:border-[var(--cb-brand)] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded bg-[var(--cb-brand)] py-2.5 text-sm font-bold text-white hover:bg-[var(--cb-brand-hover)] disabled:opacity-50"
          >
            {submitting ? 'Creating account...' : 'Sign up'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-[var(--cb-text-sec)]">
          Already registered?{' '}
          <Link to="/login" className="font-bold text-[var(--cb-link)] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
