/**
 * Lightweight Web Audio API chime generator for 4s, 6s, and Wickets.
 * Requires zero external MP3 assets and stays silent unless explicitly enabled.
 */
let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq: number, startOffset: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.08) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playCricketEventSound(kind: 'four' | 'six' | 'wicket'): void {
  try {
    if (kind === 'four') {
      playTone(523.25, 0, 0.14, 'triangle', 0.07);
      playTone(659.25, 0.09, 0.18, 'triangle', 0.07);
    } else if (kind === 'six') {
      playTone(523.25, 0, 0.12, 'triangle', 0.08);
      playTone(659.25, 0.08, 0.12, 'triangle', 0.08);
      playTone(783.99, 0.16, 0.14, 'triangle', 0.09);
      playTone(1046.5, 0.24, 0.26, 'sine', 0.09);
    } else if (kind === 'wicket') {
      playTone(329.63, 0, 0.16, 'sawtooth', 0.05);
      playTone(220.0, 0.14, 0.28, 'sawtooth', 0.06);
    }
  } catch {
    // Ignore audio context restrictions
  }
}
