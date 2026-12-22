// Pain check-in (0-10, NRS scale) before and after each session; stored locally, merged into reports.
const KEY = 'gh_pain_log';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
export function logPain({ patientId = 'guest', gameId = '', phase, score }) {
  const all = read();
  all.push({ patientId, gameId, phase, score: Number(score), at: new Date().toISOString() });
  try { localStorage.setItem(KEY, JSON.stringify(all.slice(-500))); } catch {}
}
export const getPainLog = (patientId) => read().filter(r => !patientId || r.patientId === patientId);
// Safety rule: high pre-session pain or a rise of 3+ points during the session raises a flag.
export function painFlag(before, after) {
  if (before >= 7) return 'High pain before session: consider resting or consulting your therapist.';
  if (after != null && before != null && after - before >= 3) return 'Pain increased by 3 or more points: reduce intensity next time.';
  return '';
}
