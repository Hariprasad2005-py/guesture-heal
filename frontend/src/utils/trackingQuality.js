// Tracking-quality monitor. Feed it one pose result per frame; read summary() at session end.
// Accepts GestureHeal's named-landmark object ({leftShoulder:{x,y,visibility}, ...}) or a MediaPipe array.
const DEFAULT_KEYS = ['leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftWrist', 'rightWrist'];
const DEFAULT_IDX = [11, 12, 13, 14, 15, 16];

function pick(lm, keys) {
  if (!lm) return [];
  if (Array.isArray(lm)) return DEFAULT_IDX.map(i => lm[i]).filter(p => p && typeof p.x === 'number');
  let pts = (keys || DEFAULT_KEYS).map(k => lm[k]).filter(p => p && typeof p.x === 'number');
  if (!pts.length) pts = Object.values(lm).filter(p => p && typeof p === 'object' && typeof p.x === 'number');   // unknown key names: use all points
  return pts;
}

export function createQualityMonitor(opts = {}) {
  const minVis = opts.minVisibility ?? 0.5;
  let frames = 0, valid = 0, visSum = 0, jitterSum = 0, jitterN = 0, prev = null;
  return {
    push(landmarks, keys) {
      frames++;
      const pts = pick(landmarks, keys);
      if (!pts.length) { prev = null; return; }
      const vis = pts.reduce((s, p) => s + (p.visibility ?? 1), 0) / pts.length;
      visSum += vis;
      if (vis >= minVis) valid++;
      if (prev && prev.length === pts.length) {
        let d = 0;
        pts.forEach((p, i) => { d += Math.hypot(p.x - prev[i].x, p.y - prev[i].y); });
        jitterSum += d / pts.length; jitterN++;
      }
      prev = pts.map(p => ({ x: p.x, y: p.y }));
    },
    summary() {
      const validPct = frames ? (valid / frames) * 100 : 0;
      const meanVis = frames ? visSum / frames : 0;
      const jitter = jitterN ? jitterSum / jitterN : 0;
      let flag = 'good';
      if (frames < 30) flag = 'unknown';
      else if (validPct < 70 || meanVis < 0.5) flag = 'poor';
      else if (validPct < 85 || jitter > 0.04) flag = 'fair';
      return {
        frames, validPct: +validPct.toFixed(1), meanVisibility: +meanVis.toFixed(2),
        jitter: +jitter.toFixed(4), flag,
        note: flag === 'poor' ? 'Low tracking quality: interpret ROM/score with caution.' : '',
      };
    },
  };
}
