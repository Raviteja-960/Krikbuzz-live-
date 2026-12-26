import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthProvider } from './context/AuthContext';
import { MatchProvider } from './context/MatchContext';
import { ThemeProvider } from './context/ThemeContext';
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
  if (!id || id === 'demo') {
    return <Layout>{children}</Layout>;
  }
  return (
    <MatchProvider matchId={id}>
      <Layout>{children}</Layout>
    </MatchProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <MatchProvider matchId="demo">
            <Routes>
              <Route
                path="/"
                element={
                  <Layout>
                    <MatchCentrePage />
                  </Layout>
                }
              />
              <Route
                path="/login"
                element={
                  <Layout>
                    <LoginPage />
                  </Layout>
                }
              />
              <Route
                path="/signup"
                element={
                  <Layout>
                    <SignupPage />
                  </Layout>
                }
              />
              <Route
                path="/admin"
                element={
                  <Layout>
                    <AdminPage />
                  </Layout>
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
          </MatchProvider>
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
