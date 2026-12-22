import React, { useEffect, useRef, useState } from 'react';

// Pre-game camera check: camera works, room bright enough, not backlit. Releases the camera before the game starts.
export default function CameraReadiness({ onReady }) {
  const videoRef = useRef(null);
  const [state, setState] = useState({ cam: 'checking', light: 0, backlit: false });
  useEffect(() => {
    let stream, timer, dead = false;
    const c = document.createElement('canvas'); c.width = 64; c.height = 48;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
        if (dead) return;
        videoRef.current.srcObject = stream; await videoRef.current.play();
        setState(s => ({ ...s, cam: 'ok' }));
        timer = setInterval(() => {
          ctx.drawImage(videoRef.current, 0, 0, 64, 48);
          const d = ctx.getImageData(0, 0, 64, 48).data; let sum = 0, edge = 0, ctr = 0, nE = 0, nC = 0;
          for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) {
            const i = (y * 64 + x) * 4, l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            sum += l;
            if (x > 20 && x < 44 && y > 12 && y < 36) { ctr += l; nC++; } else if (x < 8 || x > 56) { edge += l; nE++; }
          }
          const avg = sum / (64 * 48);
          setState({ cam: 'ok', light: Math.round(avg), backlit: edge / nE - ctr / nC > 50 });
        }, 500);
      } catch { setState(s => ({ ...s, cam: 'denied' })); }
    })();
    return () => { dead = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, []);
  const lightOk = state.light >= 70 && state.light <= 220;
  const ready = state.cam === 'ok' && lightOk && !state.backlit;
  const Row = ({ ok, text }) => <li style={{ color: ok ? '#15803d' : '#b45309' }}>{ok ? '✓' : '•'} {text}</li>;
  return (
    <div style={{ maxWidth: 480, margin: '0 auto', padding: 20, textAlign: 'center' }}>
      <h3>Quick setup check</h3>
      <video ref={videoRef} muted playsInline style={{ width: '100%', borderRadius: 12, transform: 'scaleX(-1)', background: '#000' }} />
      <ul style={{ listStyle: 'none', padding: 0, textAlign: 'left', lineHeight: 1.9 }}>
        <Row ok={state.cam === 'ok'} text={state.cam === 'denied' ? 'Camera blocked: allow access in the browser' : 'Camera working'} />
        <Row ok={lightOk} text={state.light < 70 ? 'Too dark: turn on a light' : state.light > 220 ? 'Too bright: reduce glare' : 'Lighting is good'} />
        <Row ok={!state.backlit} text={state.backlit ? 'Window behind you: face the light' : 'No strong backlight'} />
        <li style={{ color: '#475569' }}>• Stand about 1.5 to 2 m back so shoulders and arms are visible</li>
      </ul>
      <button disabled={!ready} onClick={onReady} style={{ padding: '12px 24px', borderRadius: 10, border: 0, background: ready ? '#4f46e5' : '#cbd5e1', color: '#fff', fontSize: 16 }}>
        {ready ? 'Start' : 'Fix the items above'}
      </button>
      <div><button onClick={onReady} style={{ marginTop: 8, background: 'none', border: 0, color: '#64748b', textDecoration: 'underline' }}>Skip check</button></div>
    </div>
  );
}
