import axios from 'axios';
import type {
  AskMatchResponse,
  AuthResponse,
  BallEvent,
  BucketOption,
  ChatMessageItem,
  LeaderboardRow,
  MatchDetailResponse,
  MatchSummary,
  PredictionItem,
  User,
} from '../types/cricket';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const api = axios.create({
  baseURL: API_BASE,
  timeout: 12000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('krikbuzz_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg);
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export async function healthCheck(): Promise<{ status: string }> {
  const { data } = await api.get('/api/health');
  return data;
}

export async function signupUser(payload: { name: string; email: string; password: string }): Promise<AuthResponse> {
  const { data } = await api.post('/api/auth/signup', payload);
  return data;
}

export async function loginUser(payload: { email: string; password: string }): Promise<AuthResponse> {
  const { data } = await api.post('/api/auth/login', payload);
  return data;
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get('/api/auth/me');
  return data;
}

export async function fetchMatches(): Promise<MatchSummary[]> {
  const { data } = await api.get('/api/matches');
  return data.matches;
}

export async function fetchMatchDetail(matchId: string): Promise<MatchDetailResponse> {
  const { data } = await api.get(`/api/matches/${encodeURIComponent(matchId)}`);
  return data;
}

export async function fetchBallsSince(matchId: string, sinceSeq: number): Promise<BallEvent[]> {
  const { data } = await api.get(`/api/matches/${encodeURIComponent(matchId)}/balls`, {
    params: { since: sinceSeq },
  });
  return data.balls;
}

export async function submitPrediction(
  matchId: string,
  payload: { innings: number; over: number; bucket: BucketOption }
): Promise<PredictionItem> {
  const { data } = await api.post(`/api/matches/${encodeURIComponent(matchId)}/predictions`, payload);
  return data;
}

export async function fetchMyPredictions(matchId: string): Promise<PredictionItem[]> {
  const { data } = await api.get(`/api/matches/${encodeURIComponent(matchId)}/predictions`);
  return data.predictions;
}

export async function fetchLeaderboard(matchId: string): Promise<LeaderboardRow[]> {
  const { data } = await api.get(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`);
  return data.leaderboard;
}

export async function fetchChatHistory(matchId: string): Promise<ChatMessageItem[]> {
  const { data } = await api.get(`/api/matches/${encodeURIComponent(matchId)}/chat`);
  return data.messages;
}

export async function postChatMessage(matchId: string, text: string): Promise<ChatMessageItem> {
  const { data } = await api.post(`/api/matches/${encodeURIComponent(matchId)}/chat`, { text });
  return data;
}

export async function askMatchAI(matchId: string, question: string): Promise<AskMatchResponse> {
  const { data } = await api.post(`/api/matches/${encodeURIComponent(matchId)}/ask`, { question });
  return data;
}

export async function simulateMatchAction(
  matchId: string,
  payload: {
    action: 'step' | 'start' | 'stop' | 'reset';
    runs_batter?: number;
    extra_type?: string;
    extra_runs?: number;
    is_wicket?: boolean;
    wicket_type?: string;
  }
) {
  const { data } = await api.post(`/api/matches/${encodeURIComponent(matchId)}/simulate`, payload);
  return data;
}
