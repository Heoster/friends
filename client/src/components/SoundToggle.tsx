import { useState } from 'react';
import { isSoundEnabled, playSfx, setSoundEnabled } from '../lib/sfx';

export default function SoundToggle() {
  const [enabled, setEnabled] = useState(isSoundEnabled);
  const toggle = () => {
    const next = !enabled; setEnabled(next); setSoundEnabled(next);
    if (next) playSfx('toggle');
  };
  return <button className={`sfx-toggle ${enabled ? 'on' : ''}`} type="button" aria-pressed={enabled} onClick={toggle} title={enabled ? 'Sound effects band karo' : 'Soft sound effects on karo'}><span aria-hidden="true">{enabled ? '♫' : '♪'}</span><span>SFX {enabled ? 'ON' : 'OFF'}</span></button>;
}
