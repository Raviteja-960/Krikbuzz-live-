export function buildMatchWebSocketUrl(matchId: string, sinceSeq: number): string {
  const explicitWs = (import.meta.env.VITE_WS_BASE_URL || '').replace(/\/+$/, '');
  if (explicitWs) {
    return `${explicitWs}/ws?matchId=${encodeURIComponent(matchId)}&since=${sinceSeq}`;
  }

  const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
  if (apiBase) {
    const wsBase = apiBase.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
    return `${wsBase}/ws?matchId=${encodeURIComponent(matchId)}&since=${sinceSeq}`;
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${sinceSeq}`;
}
