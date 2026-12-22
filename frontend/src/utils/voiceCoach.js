// Voice coaching via the browser's built-in speech synthesis (no API, works offline).
const KEY = 'gh_voice_coach';
export const isVoiceSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
export const isVoiceOn = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const setVoiceOn = (v) => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch {} if (!v && isVoiceSupported()) window.speechSynthesis.cancel(); };

let lastText = '', lastAt = 0;
// speak('Raise your arm a little higher') — throttled so cues never pile up.
export function speak(text, { minGapMs = 2500, rate = 0.95 } = {}) {
  if (!isVoiceSupported() || !isVoiceOn()) return;
  const now = Date.now();
  if (text === lastText && now - lastAt < 8000) return;
  if (now - lastAt < minGapMs) return;
  lastText = text; lastAt = now;
  const u = new SpeechSynthesisUtterance(text);
  u.rate = rate; u.lang = 'en-IN';
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}
export const CUES = {
  start: 'Get ready. Stand where I can see your shoulders and arms.',
  higher: 'Reach a little higher.',
  slow: 'Nice and slow. Control the movement.',
  good: 'Great reach!',
  rest: 'Take a short rest and breathe.',
  lost: 'I lost you. Step back into the frame.',
  done: 'Well done. Session complete.',
};
