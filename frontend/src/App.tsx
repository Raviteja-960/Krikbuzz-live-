import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { MatchProvider } from './context/MatchContext';
import { AdminPage } from './pages/AdminPage';
import { LoginPage, SignupPage } from './pages/AuthPages';
import { MatchCentrePage } from './pages/MatchCentrePage';
import {
  AskPage,
  ChatPage,
  CommentaryPage,
  LeaderboardPage,
  MatchDetailPage,
  PredictionsPage,
} from './pages/SubPages';

function MatchRouteShell({ children }: { children: React.ReactNode }) {
  const { id } = useParams();
  return (
    <MatchProvider matchId={id || 'demo'}>
      <Layout>{children}</Layout>
    </MatchProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route
            path="/"
            element={
              <MatchProvider matchId="demo">
                <Layout>
                  <MatchCentrePage />
                </Layout>
              </MatchProvider>
            }
          />
          <Route
            path="/login"
            element={
              <MatchProvider matchId="demo">
                <Layout>
                  <LoginPage />
                </Layout>
              </MatchProvider>
            }
          />
          <Route
            path="/signup"
            element={
              <MatchProvider matchId="demo">
                <Layout>
                  <SignupPage />
                </Layout>
              </MatchProvider>
            }
          />
          <Route
            path="/admin"
            element={
              <MatchProvider matchId="demo">
                <Layout>
                  <AdminPage />
                </Layout>
              </MatchProvider>
            }
          />
          <Route
            path="/matches/:id"
            element={
              <MatchRouteShell>
                <MatchDetailPage />
              </MatchRouteShell>
            }
          />
          <Route
            path="/matches/:id/commentary"
            element={
              <MatchRouteShell>
                <CommentaryPage />
              </MatchRouteShell>
            }
          />
          <Route
            path="/matches/:id/predictions"
            element={
              <MatchRouteShell>
                <PredictionsPage />
              </MatchRouteShell>
            }
          />
          <Route
            path="/matches/:id/leaderboard"
            element={
              <MatchRouteShell>
                <LeaderboardPage />
              </MatchRouteShell>
            }
          />
          <Route
            path="/matches/:id/chat"
            element={
              <MatchRouteShell>
                <ChatPage />
              </MatchRouteShell>
            }
          />
          <Route
            path="/matches/:id/ask"
            element={
              <MatchRouteShell>
                <AskPage />
              </MatchRouteShell>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
