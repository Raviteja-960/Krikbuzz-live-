import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { extractErrorMessage } from '../services/api';

function AuthBackdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-[calc(100vh-5.3rem)] w-full overflow-hidden bg-[#040914] flex flex-col md:flex-row md:items-center">
      {/* Desktop Full-Bleed Stadium Artwork Background positioned cleanly left of the auth card */}
      <div
        aria-hidden="true"
        className="hidden md:block absolute inset-0 bg-no-repeat md:bg-[length:auto_95%] lg:bg-[length:68%_auto] xl:bg-[length:66%_auto] md:bg-[position:4%_center]"
        style={{ backgroundImage: "url('/auth-bg.jpg')" }}
      />
      <div
        aria-hidden="true"
        className="hidden md:block absolute inset-0 bg-gradient-to-r from-transparent via-[#040914]/25 to-[#040914]/95"
      />

      {/* Mobile Hero Artwork Banner (preserves full artwork without awkward crop) */}
      <div className="relative md:hidden w-full shrink-0 bg-[#040914]">
        <img
          src="/auth-bg.jpg"
          alt="Krikbuzz Live AI — Watch, Predict, Chat, Ask AI"
          className="w-full aspect-[16/10] object-cover object-center"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#040914] to-transparent" />
      </div>

      {/* Form Container */}
      <div className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 items-start md:items-center justify-center md:justify-end px-4 sm:px-6 pb-8 pt-2 md:py-8">
        {children}
      </div>
    </div>
  );
}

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
    <AuthBackdrop>
      <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#071122]/92 backdrop-blur-md p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center gap-2 text-lg font-extrabold text-white">
          <LogIn className="h-5 w-5 text-[#00b48a]" />
          Sign in to Krikbuzz Live
        </div>
        <p className="mt-1 text-xs text-slate-300">
          Watch live matches, predict overs, climb the leaderboard, and join AI-moderated chat.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded border border-[#e90b37]/50 bg-[#e90b37]/15 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-200 mb-1">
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
              className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#009270] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-200 mb-1">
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
              className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#009270] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#009270] py-2.5 text-sm font-bold text-white shadow-lg shadow-[#009270]/25 hover:bg-[#028062] disabled:opacity-50"
          >
            {submitting ? 'Signing in...' : 'Log in'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-300">
          New to Krikbuzz Live?{' '}
          <Link to="/signup" className="font-bold text-[#00b48a] hover:underline">
            Create a fan account
          </Link>
        </p>
      </div>
    </AuthBackdrop>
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
    <AuthBackdrop>
      <div className="w-full max-w-sm rounded-xl border border-white/15 bg-[#071122]/92 backdrop-blur-md p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center gap-2 text-lg font-extrabold text-white">
          <UserPlus className="h-5 w-5 text-[#00b48a]" />
          Create My Account
        </div>
        <p className="mt-1 text-xs text-slate-300">
          Register as a verified <code className="text-[#00b48a] font-semibold">fan</code> to predict overs & join live chat.
        </p>

        {error && (
          <div role="alert" className="mt-4 rounded border border-[#e90b37]/50 bg-[#e90b37]/15 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="signup-name" className="block text-xs font-semibold text-slate-200 mb-1">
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
              className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#009270] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-xs font-semibold text-slate-200 mb-1">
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
              className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#009270] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-xs font-semibold text-slate-200 mb-1">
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
              className="w-full rounded-lg border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-[#009270] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#009270] py-2.5 text-sm font-bold text-white shadow-lg shadow-[#009270]/25 hover:bg-[#028062] disabled:opacity-50"
          >
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-300">
          Already registered?{' '}
          <Link to="/login" className="font-bold text-[#00b48a] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </AuthBackdrop>
  );
}
