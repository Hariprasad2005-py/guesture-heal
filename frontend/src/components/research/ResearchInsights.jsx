import React, { useMemo } from 'react';
import { analyseSession } from '../../utils/researchMetrics';

// <ResearchInsights pts={[{t,x,y}]} left={romL} right={romR} title="CloudReach, 12 Oct" />
// Pure SVG, no chart library. Heatmap, rep-amplitude trend, tremor spectrum and metric cards.
const C = { ink: '#0f172a', mute: '#64748b', line: '#e2e8f0', a: '#4f46e5', b: '#0ea5e9', warn: '#d97706' };

function Card({ label, value, sub }) {
  return <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, background: '#fff' }}>
    <div style={{ fontSize: 12, color: C.mute }}>{label}</div>
    <div style={{ fontSize: 24, fontWeight: 700, color: C.ink }}>{value}</div>
    {sub && <div style={{ fontSize: 11, color: C.mute }}>{sub}</div>}
  </div>;
}
const Panel = ({ title, note, children }) => <div style={{ border: `1px solid ${C.line}`, borderRadius: 12, padding: 12, background: '#fff' }}>
  <div style={{ fontWeight: 600, color: C.ink }}>{title}</div>
  <div style={{ fontSize: 11, color: C.mute, marginBottom: 6 }}>{note}</div>{children}</div>;

function Heat({ heat }) {
  const { grid, max } = heat, R = grid.length, K = grid[0].length, w = 240 / K, h = 180 / R;
  return <svg viewBox="0 0 240 180" style={{ width: '100%', borderRadius: 8, background: '#f1f5f9' }} role="img" aria-label="Reach heatmap">
    {grid.map((row, r) => row.map((v, c) => v > 0 && <rect key={r + '-' + c} x={c * w} y={r * h} width={w} height={h}
      fill={C.a} opacity={0.12 + 0.88 * Math.sqrt(v / max)} />))}
  </svg>;
}
function Line({ values, fit, color = C.a, unit = '' }) {
  if (!values.length) return <div style={{ fontSize: 12, color: C.mute }}>Not enough repetitions</div>;
  const W = 240, H = 120, mx = Math.max(...values) * 1.1, X = i => 10 + (i / Math.max(1, values.length - 1)) * (W - 20), Y = v => H - 12 - (v / mx) * (H - 24);
  const path = vs => vs.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(' ');
  return <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%' }} role="img" aria-label="Repetition amplitude trend">
    <line x1="10" x2={W - 10} y1={H - 12} y2={H - 12} stroke={C.line} />
    <path d={path(values)} fill="none" stroke={color} strokeWidth="2" />
    {values.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="2.5" fill={color} />)}
    {fit && <path d={path(fit)} fill="none" stroke={C.warn} strokeDasharray="4 3" strokeWidth="1.5" />}
    <text x={W - 10} y="10" textAnchor="end" fontSize="9" fill={C.mute}>rep amplitude{unit}</text>
  </svg>;
}
function Spectrum({ tremor }) {
  const b = tremor.bins; if (!b.length) return <div style={{ fontSize: 12, color: C.mute }}>Session too short</div>;
  const W = 240, H = 120, mx = Math.max(...b.map(x => x.power)) || 1, bw = (W - 20) / b.length;
  return <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%' }} role="img" aria-label="Movement frequency spectrum">
    <rect x={10 + ((4 - 0.5) / 0.25) * bw} width={(4 / 0.25) * bw} y="4" height={H - 20} fill={C.warn} opacity=".12" />
    {b.map((x, i) => <rect key={i} x={10 + i * bw} width={bw - 1} y={H - 16 - (x.power / mx) * (H - 24)} height={(x.power / mx) * (H - 24)} fill={C.b} />)}
    <text x="10" y={H - 3} fontSize="9" fill={C.mute}>0.5 Hz</text><text x={W - 10} y={H - 3} textAnchor="end" fontSize="9" fill={C.mute}>10 Hz</text>
    <text x={W / 2} y="12" textAnchor="middle" fontSize="9" fill={C.warn}>4–8 Hz band</text>
  </svg>;
}

export default function ResearchInsights({ pts, left = null, right = null, title = 'Session analytics' }) {
  const m = useMemo(() => (pts?.length > 30 ? analyseSession(pts, { left, right }) : null), [pts, left, right]);
  if (!m) return <div style={{ padding: 16, color: C.mute }}>Not enough tracked frames for analysis.</div>;
  return <section style={{ display: 'grid', gap: 12, padding: 12, fontFamily: 'system-ui, sans-serif' }}>
    <h3 style={{ margin: 0, color: C.ink }}>{title}</h3>
    <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(130px,1fr))' }}>
      <Card label="Workspace coverage" value={`${m.heat.coveragePct}%`} sub="grid cells reached" />
      <Card label="Smoothness (log jerk)" value={m.smooth.normJerk} sub="lower = smoother" />
      <Card label="Speed peaks" value={m.smooth.speedPeaks} sub="fewer = more fluent" />
      <Card label="Fatigue drop" value={`${m.fatigue.dropPct}%`} sub={`slope ${m.fatigue.slope}, R² ${m.fatigue.r2}`} />
      <Card label="4–8 Hz power" value={`${m.tremor.tremorBandPct}%`} sub={`peak ${m.tremor.peakHz} Hz @ ${m.tremor.fs} FPS`} />
      {m.symmetry != null && <Card label="Symmetry index" value={`${m.symmetry}%`} sub="0 = symmetric" />}
    </div>
    <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit,minmax(240px,1fr))' }}>
      <Panel title="Reach heatmap" note="Where the wrist spent time in the camera frame"><Heat heat={m.heat} /></Panel>
      <Panel title="Range per repetition" note="Dashed line = linear fit (fatigue trend)"><Line values={m.reps} fit={m.fatigue.fit} /></Panel>
      <Panel title="Movement spectrum" note="Screening only: webcam FPS limits resolution"><Spectrum tremor={m.tremor} /></Panel>
    </div>
    <div style={{ fontSize: 11, color: C.mute }}>Research prototype metrics from webcam pose tracking. Not a diagnosis.</div>
  </section>;
}
