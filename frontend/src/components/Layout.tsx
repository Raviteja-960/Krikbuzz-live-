import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  Bell,
  BellOff,
  Download,
  LogOut,
  MessageSquare,
  Moon,
  Radio,
  Shield,
  Sparkles,
  Sun,
  Target,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { useTheme } from '../context/ThemeContext';

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const {
    matchId,
    allMatches,
    detail,
    wsState,
    lastSeq,
    wicketAlertsEnabled,
    toggleWicketAlerts,
    wicketBanner,
    dismissWicketBanner,
  } = useMatch();
  const location = useLocation();
  const isAuthPage = location.pathname === '/login' || location.pathname === '/signup';
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  useEffect(() => {
    dismissWicketBanner();
  }, [location.pathname, dismissWicketBanner]);

  const navItems = [
    { to: matchId === 'demo' ? '/' : `/matches/${matchId}`, label: 'Match', mobileLabel: 'Match', icon: Activity },
    { to: `/matches/${matchId}/commentary`, label: 'Commentary', mobileLabel: 'Feed', icon: Radio },
    { to: `/matches/${matchId}/scorecard`, label: 'Scorecard', mobileLabel: 'Score', icon: Target },
    { to: `/matches/${matchId}/predictions`, label: 'Predict', mobileLabel: 'Predict', icon: Target },
    { to: `/matches/${matchId}/leaderboard`, label: 'Ranks', mobileLabel: 'Ranks', icon: Trophy },
    { to: `/matches/${matchId}/chat`, label: 'Chat', mobileLabel: 'Chat', icon: MessageSquare },
    { to: `/matches/${matchId}/ask`, label: 'Ask AI', mobileLabel: 'Ask AI', icon: Sparkles },
  ];

  const mobileNavItems = [
    { to: matchId === 'demo' ? '/' : `/matches/${matchId}`, label: 'Match', icon: Activity },
    { to: `/matches/${matchId}/commentary`, label: 'Feed', icon: Radio },
    { to: `/matches/${matchId}/predictions`, label: 'Predict', icon: Target },
    { to: `/matches/${matchId}/leaderboard`, label: 'Ranks', icon: Trophy },
    { to: `/matches/${matchId}/chat`, label: 'Chat', icon: MessageSquare },
    { to: `/matches/${matchId}/ask`, label: 'Ask AI', icon: Sparkles },
  ];

  const activeMatch = detail?.match;
  const activeInnings = activeMatch
    ? activeMatch.innings.find((i) => i.innings_number === activeMatch.current_innings) ||
      activeMatch.innings[activeMatch.innings.length - 1]
    : undefined;

  const statusBadge = () => {
    if (wsState === 'connected') {
      return (
        <span
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/15 px-2 sm:px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/25"
          aria-live="polite"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#e90b37] ring-2 ring-white/80 animate-live-dot" />
          <span className="hidden sm:inline">Live •</span> #{lastSeq}
        </span>
      );
    }
    if (wsState === 'reconnecting' || wsState === 'connecting') {
      return (
        <span
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-400/25 px-2 sm:px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-amber-200/40"
          aria-live="polite"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-300 animate-pulse" />
          {wsState === 'connecting' ? 'Connecting' : 'Syncing'}
        </span>
      );
    }
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-rose-600/80 px-2 sm:px-2.5 py-0.5 text-[11px] font-semibold text-white"
        aria-live="polite"
      >
        <WifiOff className="h-3 w-3 shrink-0" />
        Offline
      </span>
    );
  };

  const formattedWicketType = wicketBanner?.wicket_type
    ? wicketBanner.wicket_type.replace(/_/g, ' ')
    : 'out';

  return (
    <div className="min-h-screen bg-[var(--cb-page)] text-[var(--cb-text)] pb-24 xl:pb-10 transition-colors">
      {/* Row 1: Classic Cricbuzz #009270 Top Header */}
      <header className="sticky top-0 z-40 shadow-sm">
        <div className="bg-[var(--cb-brand)] text-white">
          <div className="mx-auto flex h-12 max-w-7xl items-center justify-between gap-2 px-3 sm:px-4">
            <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
              <Link
                to="/"
                className="flex shrink-0 items-center gap-1.5 rounded px-0.5 sm:px-1 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span className="text-base sm:text-xl font-extrabold tracking-tight lowercase leading-none">
                  krikbuzz
                </span>
                <span className="hidden sm:inline rounded bg-white/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  Live
                </span>
              </Link>
              <div className="hidden sm:block">{statusBadge()}</div>
            </div>

            <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-0.5">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/' || item.to === `/matches/${matchId}`}
                  className={({ isActive }) =>
                    `shrink-0 whitespace-nowrap rounded px-2.5 py-1.5 text-[13px] font-medium transition ${
                      isActive
                        ? 'bg-[var(--cb-brand-hover)] text-white font-semibold underline underline-offset-4'
                        : 'text-white/95 hover:bg-[var(--cb-brand-hover)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
              {user?.role === 'admin' && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2.5 py-1.5 text-[13px] font-medium transition ${
                      isActive
                        ? 'bg-white text-[#009270] font-bold'
                        : 'text-white hover:bg-[var(--cb-brand-hover)]'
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
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to Cricbuzz Light theme' : 'Switch to Dark theme'}
                title={theme === 'dark' ? 'Cricbuzz Classic Light' : 'Dark Sports Mode'}
                className="inline-flex shrink-0 items-center justify-center rounded-full bg-white/15 p-1.5 text-white hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={toggleWicketAlerts}
                aria-label={wicketAlertsEnabled ? 'Disable wicket push alerts' : 'Enable wicket push alerts'}
                title={wicketAlertsEnabled ? 'Wicket alerts ON' : 'Enable wicket push alerts'}
                className={`inline-flex shrink-0 items-center justify-center rounded-full p-1.5 text-white transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                  wicketAlertsEnabled ? 'bg-white/30 ring-1 ring-white/60' : 'bg-white/15 hover:bg-white/25'
                }`}
              >
                {wicketAlertsEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
              </button>

              {user ? (
                <div className="flex shrink-0 items-center gap-1.5">
                  <Link
                    to={user.role === 'admin' ? '/admin' : `/matches/${matchId}`}
                    className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#111827] hover:bg-white/90"
                  >
                    <span className="max-w-[84px] truncate">{user.name}</span>
                    <span className="rounded bg-[#e6f5ef] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#009270]">
                      {user.role}
                    </span>
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    aria-label="Log out"
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden sm:inline">Logout</span>
                  </button>
                </div>
              ) : (
                <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                  <Link
                    to="/login"
                    className="whitespace-nowrap rounded-full bg-white px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-bold text-[#111827] hover:bg-white/90"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/signup"
                    className="whitespace-nowrap rounded-full border border-white/60 px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold text-white hover:bg-white/15"
                  >
                    Sign up
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Row 2: Cricbuzz #333333 Charcoal Match-Ticker Bar */}
        <div className="bg-[var(--cb-ticker)] text-white text-xs border-b border-black/20">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 sm:px-4 h-9 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="bg-[#222] px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase text-white/90">
                MATCHES
              </span>
              {(allMatches.length > 0 ? allMatches : activeMatch ? [activeMatch] : []).map((m) => {
                const mInn =
                  m.innings.find((i) => i.innings_number === m.current_innings) ||
                  m.innings[m.innings.length - 1];
                const isSelected = m.id === matchId;
                return (
                  <Link
                    key={m.id}
                    to={m.id === 'demo' ? '/' : `/matches/${m.id}`}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded whitespace-nowrap transition ${
                      isSelected
                        ? 'bg-[#009270] text-white font-semibold'
                        : 'text-white/90 hover:bg-white/10'
                    }`}
                  >
                    <span className="font-bold">
                      {m.team1.short_name} vs {m.team2.short_name}
                    </span>
                    <span className="font-mono-score text-[11px] text-emerald-200">
                      {mInn ? `${mInn.batting_team_short} ${mInn.runs}-${mInn.wickets}` : m.format}
                    </span>
                  </Link>
                );
              })}
            </div>
            <div className="hidden lg:flex items-center gap-2 shrink-0 text-[11px] text-white/80 whitespace-nowrap">
              {installPrompt && (
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="inline-flex items-center gap-1 rounded bg-[#009270] px-2 py-0.5 text-[11px] font-bold text-white hover:bg-[#028062]"
                >
                  <Download className="h-3 w-3" />
                  Install App
                </button>
              )}
              <span className="rounded bg-white/10 px-2 py-0.5">
                Simulated • {activeMatch?.format || 'IPL T20'} • Cycle #{activeMatch?.current_cycle ?? 1}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Live Wicket Alert Toast */}
      {wicketBanner && (
        <div role="alert" className="mx-auto mt-3 max-w-7xl px-3 sm:px-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#e90b37]/40 bg-[#e90b37]/10 px-4 py-2.5 text-xs sm:text-sm text-[var(--cb-text)]">
            <div>
              <span className="mr-2 rounded bg-[#e90b37] px-1.5 py-0.5 text-[11px] font-bold text-white">
                WICKET
              </span>
              <strong>{wicketBanner.dismissed_player_name || wicketBanner.batter_name}</strong> ({formattedWicketType}) by{' '}
              {wicketBanner.bowler_name} • Score {wicketBanner.score_runs}-{wicketBanner.score_wickets} ({wicketBanner.score_overs} ov)
            </div>
            <button
              type="button"
              onClick={dismissWicketBanner}
              className="rounded px-2 py-1 text-xs font-semibold text-[#e90b37] hover:bg-[#e90b37]/10"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className={isAuthPage ? 'w-full' : 'mx-auto max-w-7xl px-2.5 sm:px-4 pt-3 sm:pt-4'}>
        {children}
      </main>

      {/* Mobile / Tablet Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-6 border-t border-[var(--cb-border-strong)] bg-[var(--cb-card)] xl:hidden"
      >
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium whitespace-nowrap ${
                active ? 'text-[var(--cb-brand)] font-bold' : 'text-[var(--cb-text-sec)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
