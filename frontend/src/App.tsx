import { BrowserRouter, Navigate, Route, Routes, useMatch as useRouterMatch } from 'react-router-dom';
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

function AppRoutesWithDynamicMatch() {
  const routeMatch = useRouterMatch('/matches/:id/*');
  const directMatch = useRouterMatch('/matches/:id');
  const activeMatchId = routeMatch?.params?.id || directMatch?.params?.id || 'demo';

  return (
    <MatchProvider matchId={activeMatchId}>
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
            <Layout>
              <MatchCentrePage />
            </Layout>
          }
        />
        <Route
          path="/matches/:id/scorecard"
          element={
            <Layout>
              <MatchDetailPage />
            </Layout>
          }
        />
        <Route
          path="/matches/:id/commentary"
          element={
            <Layout>
              <CommentaryPage />
            </Layout>
          }
        />
        <Route
          path="/matches/:id/predictions"
          element={
            <Layout>
              <PredictionsPage />
            </Layout>
          }
        />
        <Route
          path="/matches/:id/leaderboard"
          element={
            <Layout>
              <LeaderboardPage />
            </Layout>
          }
        />
        <Route
          path="/matches/:id/chat"
          element={
            <Layout>
              <ChatPage />
            </Layout>
          }
        />
        <Route
          path="/matches/:id/ask"
          element={
            <Layout>
              <AskPage />
            </Layout>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MatchProvider>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <AppRoutesWithDynamicMatch />
        </AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
