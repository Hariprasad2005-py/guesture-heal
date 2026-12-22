// Research metrics from raw wrist trajectories. Input: pts = [{t (seconds), x, y}] with x,y normalised 0..1 (MediaPipe).
// All functions are pure, dependency-free and unit-testable.

const mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);


// 0) Smoothing. Landmark jitter is amplified by differentiation (jerk is a 3rd derivative), so smooth first.
// One Euro filter (Casiez et al. 2012): low lag on fast moves, strong smoothing when nearly still.
export function oneEuro(pts, { minCutoff = 1.0, beta = 0.05, dCutoff = 1.0 } = {}) {
  const alpha = (fc, dt) => 1 / (1 + (1 / (2 * Math.PI * fc)) / dt);
  const out = []; let px, py, dx = 0, dy = 0;
  pts.forEach((p, i) => {
    if (i === 0) { px = p.x; py = p.y; out.push({ ...p }); return; }
    const dt = Math.max(1e-3, p.t - pts[i - 1].t), ad = alpha(dCutoff, dt);
    dx = ad * ((p.x - px) / dt) + (1 - ad) * dx; dy = ad * ((p.y - py) / dt) + (1 - ad) * dy;
    const sp = Math.hypot(dx, dy), a = alpha(minCutoff + beta * sp, dt);
    px = a * p.x + (1 - a) * px; py = a * p.y + (1 - a) * py;
    out.push({ t: p.t, x: px, y: py });
  });
  return out;
}

// Offline zero-lag smoothing: filter forward, then backward (removes the filter's phase lag).
export function smoothOffline(pts, opts = { minCutoff: 0.5, beta: 0.01 }) {
  const fwd = oneEuro(pts, opts);
  const rev = oneEuro(fwd.map(p => ({ ...p })).reverse().map((p, i, a) => ({ ...p, t: -p.t })), opts).reverse();
  return rev.map(p => ({ ...p, t: -p.t }));
}

// Noise floor: record ~5 s with the hand held still; returns jitter RMS (normalised units) before and after smoothing.
export function noiseFloor(stillPts) {
  const rms = a => { const mx = mean(a.map(p => p.x)), my = mean(a.map(p => p.y)); return Math.sqrt(mean(a.map(p => (p.x - mx) ** 2 + (p.y - my) ** 2))); };
  return { rawRms: +rms(stillPts).toFixed(5), smoothedRms: +rms(smoothOffline(stillPts)).toFixed(5) };
}

// 1) Reach heatmap: 2D occupancy histogram + workspace coverage (share of grid cells visited).
export function reachHeatmap(pts, cols = 24, rows = 18) {
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(0));
  pts.forEach(p => {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(p.x * cols)));
    const r = Math.min(rows - 1, Math.max(0, Math.floor(p.y * rows)));
    grid[r][c]++;
  });
  const visited = grid.flat().filter(v => v > 0).length;
  const max = Math.max(1, ...grid.flat());
  // bounding workspace area (fraction of the frame) from 5th-95th percentile envelope
  const q = (arr, f) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(f * (s.length - 1))] ?? 0; };
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const area = (q(xs, .95) - q(xs, .05)) * (q(ys, .95) - q(ys, .05));
  return { grid, max, coveragePct: +(100 * visited / (cols * rows)).toFixed(1), workspaceArea: +area.toFixed(3) };
}

// Central-difference velocity (units/s).
export function velocity(pts) {
  const v = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const dt = pts[i + 1].t - pts[i - 1].t || 1e-3;
    v.push({ t: pts[i].t, vx: (pts[i + 1].x - pts[i - 1].x) / dt, vy: (pts[i + 1].y - pts[i - 1].y) / dt });
  }
  return v;
}

// 2) Smoothness: dimensionless normalised jerk (lower = smoother) and speed-peak count.
export function smoothness(pts) {
  if (pts.length < 8) return { normJerk: 0, speedPeaks: 0 };
  const v = velocity(pts), sp = v.map(a => Math.hypot(a.vx, a.vy));
  const dt = mean(v.slice(1).map((a, i) => a.t - v[i].t)) || 0.04;
  const acc = sp.slice(1).map((s, i) => (s - sp[i]) / dt);
  const jerk = acc.slice(1).map((a, i) => (a - acc[i]) / dt);
  const T = v[v.length - 1].t - v[0].t || 1;
  const L = v.reduce((s, a) => s + Math.hypot(a.vx, a.vy) * dt, 0) || 1e-6;   // path length
  const j2 = jerk.reduce((s, j) => s + j * j, 0) * dt;
  const normJerk = Math.log10(1 + (Math.pow(T, 5) * j2) / (L * L));            // log-scaled for readability
  const thr = 0.2 * Math.max(...sp), gap = Math.max(1, Math.round(0.25 / dt));
  let peaks = 0, last = -gap;
  for (let i = 1; i < sp.length - 1; i++) if (sp[i] > sp[i - 1] && sp[i] >= sp[i + 1] && sp[i] > thr && i - last >= gap) { peaks++; last = i; }
  return { normJerk: +normJerk.toFixed(3), speedPeaks: peaks };
}

// 3) Tremor spectrum: DFT of the detrended position magnitude. Returns power by frequency and band share.
// Note: webcam ~25 FPS gives a Nyquist limit of ~12 Hz, enough for 4-8 Hz physiological tremor screening only.
export function tremorSpectrum(pts, fmax = 10) {
  if (pts.length < 32) return { bins: [], tremorBandPct: 0, peakHz: 0 };
  const T = pts[pts.length - 1].t - pts[0].t, fs = (pts.length - 1) / T;
  const s = pts.map(p => Math.hypot(p.x, p.y)), m = mean(s);
  const x = s.map((v, i) => (v - m) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (s.length - 1))));   // Hann window
  const N = x.length, bins = [];
  for (let f = 0.5; f <= Math.min(fmax, fs / 2); f += 0.25) {
    let re = 0, im = 0;
    for (let n = 0; n < N; n++) { const a = 2 * Math.PI * f * n / fs; re += x[n] * Math.cos(a); im -= x[n] * Math.sin(a); }
    bins.push({ hz: f, power: (re * re + im * im) / N });
  }
  const tot = bins.reduce((a, b) => a + b.power, 0) || 1;
  const tr = bins.filter(b => b.hz >= 4 && b.hz <= 8).reduce((a, b) => a + b.power, 0);
  const peak = bins.reduce((a, b) => (b.power > a.power ? b : a), bins[0]);
  return { bins, tremorBandPct: +(100 * tr / tot).toFixed(1), peakHz: peak.hz, fs: +fs.toFixed(1) };
}

// 4) Repetition amplitudes (ROM per rep) from the dominant axis, using local extrema.
export function repAmplitudes(pts, axis = 'y', minSwing = 0.05) {
  const s = pts.map(p => p[axis]); const out = []; let lo = s[0], hi = s[0], dir = 0;
  for (let i = 1; i < s.length; i++) {
    if (s[i] > hi) hi = s[i]; if (s[i] < lo) lo = s[i];
    if (dir >= 0 && hi - s[i] > minSwing) { out.push(hi - lo); lo = s[i]; hi = s[i]; dir = -1; }
    else if (dir <= 0 && s[i] - lo > minSwing) { out.push(hi - lo); lo = s[i]; hi = s[i]; dir = 1; }
  }
  return out.slice(2);   // drop the partial first swing
}

// 5) Fatigue: linear regression of rep amplitude vs rep index. Negative slope = declining range.
export function trend(values) {
  const n = values.length; if (n < 3) return { slope: 0, r2: 0, dropPct: 0 };
  const xs = values.map((_, i) => i), mx = mean(xs), my = mean(values);
  const sxy = xs.reduce((s, x, i) => s + (x - mx) * (values[i] - my), 0), sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const slope = sxy / sxx, b = my - slope * mx;
  const ssr = values.reduce((s, y, i) => s + (y - (slope * i + b)) ** 2, 0), sst = values.reduce((s, y) => s + (y - my) ** 2, 0) || 1e-9;
  const k = Math.max(1, Math.floor(n / 4));
  const first = mean(values.slice(0, k)), last = mean(values.slice(-k));
  return { slope: +slope.toFixed(5), r2: +(1 - ssr / sst).toFixed(2), dropPct: +(100 * (first - last) / (first || 1)).toFixed(1), fit: xs.map(x => slope * x + b) };
}

// 6) Left/right symmetry index (%): 0 = perfectly symmetric. SI = |L-R| / (0.5(L+R)) * 100
export const symmetryIndex = (left, right) => +(100 * Math.abs(left - right) / ((left + right) / 2 || 1)).toFixed(1);

// 7) Speed-accuracy (Fitts): index of difficulty ID=log2(D/W+1); regress movement time on ID. trials=[{dist,width,mt}]
export function fitts(trials) {
  if (trials.length < 3) return null;
  const ids = trials.map(t => Math.log2(t.dist / t.width + 1)), mts = trials.map(t => t.mt);
  const mx = mean(ids), my = mean(mts);
  const b = ids.reduce((s, x, i) => s + (x - mx) * (mts[i] - my), 0) / (ids.reduce((s, x) => s + (x - mx) ** 2, 0) || 1);
  return { a: +(my - b * mx).toFixed(3), b: +b.toFixed(3), throughput: +(1 / (b || 1e-9)).toFixed(2) };
}

// One call -> everything the dashboard needs.
export function analyseSession(raw, { left = null, right = null, smooth: doSmooth = true } = {}) {
  const pts = doSmooth ? smoothOffline(raw) : raw;
  const amps = repAmplitudes(pts);
  return {
    heat: reachHeatmap(pts), smooth: smoothness(pts), tremor: tremorSpectrum(raw),  // spectrum uses unsmoothed signal so 4-8 Hz isn't filtered away
    reps: amps, fatigue: trend(amps), symmetry: left != null && right != null ? symmetryIndex(left, right) : null,
  };
}

// Synthetic trajectory for demos/tests: reaching oscillation + optional tremor + fatigue decay.
export function demoTrajectory({ seconds = 60, fs = 25, tremorHz = 5.5, tremorAmp = 0.004, fatigue = 0.35 } = {}) {
  const pts = [];
  for (let i = 0; i < seconds * fs; i++) {
    const t = i / fs, decay = 1 - fatigue * t / seconds;
    pts.push({ t,
      x: 0.5 + 0.18 * decay * Math.sin(2 * Math.PI * t / 6) + tremorAmp * Math.sin(2 * Math.PI * tremorHz * t),
      y: 0.55 - 0.25 * decay * (0.5 + 0.5 * Math.sin(2 * Math.PI * t / 4)) + tremorAmp * Math.cos(2 * Math.PI * tremorHz * t) });
  }
  return pts;
}
