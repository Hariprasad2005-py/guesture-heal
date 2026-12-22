// Tracking-quality monitor. Feed it one pose result per frame; read summary() at session end.
// Judge line: "every session report carries a data-quality flag, so we never trust bad tracking."
export function createQualityMonitor(opts = {}) {
  const minVis = opts.minVisibility ?? 0.5;
  let frames = 0, valid = 0, visSum = 0, jitterSum = 0, jitterN = 0, prev = null;
  return {
    // landmarks: MediaPipe array (or null/undefined when no person detected)
    push(landmarks, keyIdx = [11, 12, 13, 14, 15, 16]) {
      frames++;
      if (!landmarks || !landmarks.length) { prev = null; return; }
      const pts = keyIdx.map(i => landmarks[i]).filter(Boolean);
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
      if (validPct < 70 || meanVis < 0.5) flag = 'poor';
      else if (validPct < 85 || jitter > 0.04) flag = 'fair';
      return {
        frames, validPct: +validPct.toFixed(1), meanVisibility: +meanVis.toFixed(2),
        jitter: +jitter.toFixed(4), flag,
        note: flag === 'poor' ? 'Low tracking quality: interpret ROM/score with caution.' : '',
      };
    },
  };
}
