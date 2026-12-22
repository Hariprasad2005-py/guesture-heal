import React, { useState } from 'react';
import { isVoiceSupported, isVoiceOn, setVoiceOn, speak } from '../../utils/voiceCoach';

// Small on/off switch for spoken coaching cues. Remembers the choice in the browser.
export default function VoiceToggle() {
  const [on, setOn] = useState(() => isVoiceOn());
  if (!isVoiceSupported()) return null;
  const toggle = () => {
    const next = !on;
    setVoiceOn(next);
    setOn(next);
    if (next) speak('Voice coaching on.', { minGapMs: 0 });
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label="Voice coaching"
      className="rounded-lg bg-white/15 px-2 text-xs font-bold hover:bg-white/25"
    >
      Voice {on ? 'on' : 'off'}
    </button>
  );
}