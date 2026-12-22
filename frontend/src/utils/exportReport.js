// One-click export of session data for a clinician: CSV download + printable summary window.
const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
export function sessionsToCsv(sessions) {
  const cols = ['date', 'game', 'score', 'rom', 'balance', 'smoothness', 'tremor', 'trackingFlag', 'validPct', 'painBefore', 'painAfter'];
  const rows = sessions.map(s => [s.date, s.game, s.score, s.rom, s.balance, s.smoothness, s.tremor,
    s.trackingFlag, s.validPct, s.painBefore, s.painAfter].map(esc).join(','));
  return [cols.join(','), ...rows].join('\n');
}
export function downloadCsv(sessions, name = 'gestureheal_report.csv') {
  const blob = new Blob([sessionsToCsv(sessions)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function printReport(sessions, patientName = 'Patient') {
  const w = window.open('', '_blank'); if (!w) return;
  const rows = sessions.map(s => `<tr><td>${s.date ?? ''}</td><td>${s.game ?? ''}</td><td>${s.score ?? ''}</td><td>${s.rom ?? ''}</td><td>${s.trackingFlag ?? ''}</td><td>${s.painBefore ?? '-'} → ${s.painAfter ?? '-'}</td></tr>`).join('');
  w.document.write(`<html><head><title>GestureHeal Report</title><style>body{font-family:Arial;padding:24px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:6px;font-size:13px}th{background:#eee}small{color:#555}</style></head><body><h2>GestureHeal Session Report</h2><p>${patientName} · generated ${new Date().toLocaleString()}</p><table><tr><th>Date</th><th>Game</th><th>Score</th><th>ROM</th><th>Tracking</th><th>Pain (before → after)</th></tr>${rows}</table><p><small>Prototype data from webcam pose tracking. Not a medical diagnosis.</small></p></body></html>`);
  w.document.close(); w.focus(); w.print();
}
