import React, { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  Bell,
  BellOff,
  LogOut,
  MessageSquare,
  Radio,
  Shield,
  Sparkles,
  Target,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { matchId, wsState, lastSeq, wicketAlertsEnabled, toggleWicketAlerts, wicketBanner, dismissWicketBanner } =
    useMatch();
  const location = useLocation();

  useEffect(() => {
    dismissWicketBanner();
  }, [location.pathname, dismissWicketBanner]);

  const navItems = [
    { to: '/', label: 'Match', mobileLabel: 'Match', icon: Activity },
    { to: `/matches/${matchId}/commentary`, label: 'Commentary', mobileLabel: 'Feed', icon: Radio },
    { to: `/matches/${matchId}/predictions`, label: 'Predict', mobileLabel: 'Predict', icon: Target },
    { to: `/matches/${matchId}/leaderboard`, label: 'Leaderboard', mobileLabel: 'Ranks', icon: Trophy },
    { to: `/matches/${matchId}/chat`, label: 'Chat', mobileLabel: 'Chat', icon: MessageSquare },
    { to: `/matches/${matchId}/ask`, label: 'Ask AI', mobileLabel: 'Ask AI', icon: Sparkles },
  ];

  const statusBadge = () => {
    if (wsState === 'connected') {
      return (
        <span
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-500/15 px-2 sm:px-2.5 py-1 text-[11px] font-medium text-emerald-300 ring-1 ring-emerald-500/30"
          aria-live="polite"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 animate-live-dot" />
          <span className="hidden sm:inline">Live •</span> #{lastSeq}
        </span>
      );
    }
    if (wsState === 'reconnecting' || wsState === 'connecting') {
      return (
        <span
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-500/15 px-2 sm:px-2.5 py-1 text-[11px] font-medium text-amber-300 ring-1 ring-amber-500/30"
          aria-live="polite"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400 animate-pulse" />
          {wsState === 'connecting' ? 'Connecting' : 'Syncing'}
        </span>
      );
    }
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-rose-500/15 px-2 sm:px-2.5 py-1 text-[11px] font-medium text-rose-300 ring-1 ring-rose-500/30"
        aria-live="polite"
      >
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        Offline
      </span>
    );
  };

  const formattedWicketType = wicketBanner?.wicket_type
    ? wicketBanner.wicket_type.replace(/_/g, ' ')
    : 'out';

  return (
    <div className="min-h-screen bg-[#060b14] text-slate-100 pb-28 xl:pb-10">
      {/* Top Broadcast Header */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060b14]/90 backdrop-blur-md">
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-3 py-1 text-center text-[11px] font-medium text-amber-200">
          Simulated Live Match Centre • Demo match runs continuously for real-time & AI evaluation
        </div>

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3">
          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <Link
              to="/"
              className="flex shrink-0 items-center gap-1.5 sm:gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <div className="flex h-7 w-7 sm:h-9 sm:w-9 items-center justify-center rounded-lg sm:rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-xs sm:text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20">
                KB
              </div>
              <div>
                <div className="text-xs sm:text-base font-extrabold tracking-tight text-white leading-none whitespace-nowrap">
                  Krikbuzz <span className="text-emerald-400">Live</span>
                </div>
                <div className="hidden sm:block text-[11px] text-slate-400 whitespace-nowrap">
                  AI Match Centre
                </div>
              </div>
            </Link>
            <div className="hidden sm:block">{statusBadge()}</div>
          </div>

          <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {item.label}
                </NavLink>
              );
            })}
            {user?.role === 'admin' && (
              <NavLink
                to="/admin"
                className={({ isActive }) =>
                  `inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
                    isActive
                      ? 'bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40'
                      : 'text-indigo-300 hover:bg-indigo-500/10'
                  }`
                }
              >
                <Shield className="h-3.5 w-3.5 shrink-0" />
                Admin
              </NavLink>
            )}
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="sm:hidden">{statusBadge()}</div>

            <button
              type="button"
              onClick={toggleWicketAlerts}
              aria-label={wicketAlertsEnabled ? 'Disable wicket push alerts' : 'Enable wicket push alerts'}
              title={wicketAlertsEnabled ? 'Wicket alerts ON' : 'Enable wicket push alerts'}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                wicketAlertsEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {wicketAlertsEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
              <span className="hidden 2xl:inline">{wicketAlertsEnabled ? 'Alerts On' : 'Wicket Alerts'}</span>
            </button>

            {user ? (
              <div className="flex shrink-0 items-center gap-1.5">
                <Link
                  to={user.role === 'admin' ? '/admin' : `/matches/${matchId}`}
                  className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  <span className="max-w-[88px] truncate">{user.name}</span>
                  <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] uppercase text-emerald-300">
                    {user.role}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Log out"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <LogOut className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-1.5">
                <Link
                  to="/login"
                  className="whitespace-nowrap rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="whitespace-nowrap rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Live Wicket Alert Toast */}
      {wicketBanner && (
        <div role="alert" className="mx-auto mt-3 max-w-7xl px-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs sm:text-sm text-rose-100">
            <div>
              <span className="mr-2 rounded bg-rose-500 px-1.5 py-0.5 text-[11px] font-bold text-white">WICKET</span>
              <strong>{wicketBanner.dismissed_player_name || wicketBanner.batter_name}</strong> ({formattedWicketType}) by{' '}
              {wicketBanner.bowler_name} • Score {wicketBanner.score_runs}/{wicketBanner.score_wickets} ({wicketBanner.score_overs} ov)
            </div>
            <button
              type="button"
              onClick={dismissWicketBanner}
              className="rounded px-2 py-1 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-3 sm:px-4 pt-5">{children}</main>

      {/* Mobile / Tablet Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-6 border-t border-slate-800 bg-[#080f1d]/95 backdrop-blur-md xl:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-medium whitespace-nowrap ${
                active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.mobileLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
