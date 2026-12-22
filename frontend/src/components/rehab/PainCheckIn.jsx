import React, { useState } from 'react';
import { logPain, painFlag } from '../../utils/painLog';

// <PainCheckIn phase="before" patientId gameId before={n} onDone={(score)=>...} />
export default function PainCheckIn({ phase = 'before', patientId, gameId, before = null, onDone }) {
  const [score, setScore] = useState(0);
  const warn = phase === 'before' ? painFlag(score, null) : painFlag(before, score);
  const submit = () => { logPain({ patientId, gameId, phase, score }); onDone?.(score); };
  return (
    <div role="dialog" aria-label="Pain check-in" style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'grid', placeItems: 'center', background: 'rgba(15,23,42,.6)' }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: 24, width: 'min(92vw,420px)', color: '#0f172a' }}>
        <h3 style={{ margin: 0, fontSize: 20 }}>{phase === 'before' ? 'How is your pain right now?' : 'How is your pain after the session?'}</h3>
        <p style={{ color: '#475569', fontSize: 14 }}>0 = no pain, 10 = worst imaginable</p>
        <div style={{ fontSize: 44, fontWeight: 700, textAlign: 'center' }}>{score}</div>
        <input type="range" min="0" max="10" value={score} onChange={e => setScore(+e.target.value)} style={{ width: '100%' }} aria-label="Pain score" />
        {warn && <p style={{ background: '#fef3c7', padding: 10, borderRadius: 8, fontSize: 13 }}>{warn}</p>}
        <button onClick={submit} style={{ marginTop: 14, width: '100%', padding: 12, borderRadius: 10, border: 0, background: '#4f46e5', color: '#fff', fontSize: 16 }}>
          {phase === 'before' ? 'Continue' : 'Save'}
        </button>
      </div>
    </div>
  );
}
