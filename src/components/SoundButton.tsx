import { useState } from 'react';
import { setSound, soundOn } from '../lib/sound.ts';
import { Icon } from './icons.tsx';

export function SoundButton() {
  const [on, setOn] = useState(soundOn);
  return (
    <button className="icon-btn plain" aria-pressed={on} aria-label="Sons" title={on ? 'Couper les sons' : 'Activer les sons'}
      onClick={() => { setSound(!on); setOn(!on); }}>
      <Icon name={on ? 'son' : 'muet'} size={22} />
    </button>
  );
}
