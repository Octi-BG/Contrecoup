import type { ReactNode } from 'react';
import { Icon } from './icons.tsx';
import { Mascot, type Mood } from './pieces.tsx';
import { SoundButton } from './SoundButton.tsx';

/** Mise en page commune : titre, échiquier, puis consigne et boutons. */
export function Exercise({ back, title, extra, board, children }: { back: string; title: string; extra?: ReactNode; board?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="ex-head">
        <a className="icon-btn" href={back} aria-label="Retour"><Icon name="retour" /></a>
        <h1>{title}</h1>
        {extra && <span className="ex-extra">{extra}</span>}
        <span className="phone"><SoundButton /></span>
      </div>
      <div className={board ? 'practice' : 'practice alone'}>
        {board && <section className="practice-board" aria-label="Échiquier">{board}</section>}
        <section className="practice-side">{children}</section>
      </div>
    </>
  );
}

export type Tone = 'idle' | 'thinking' | 'wrong' | 'right' | 'shown';
const MOOD: Record<Tone, Mood> = { idle: 'calme', thinking: 'pense', wrong: 'oups', right: 'content', shown: 'pense' };

/** La mascotte donne la consigne, puis le verdict. */
export function Feedback({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <div className={`feedback ${tone}`}>
      <Mascot key={tone} size={44} mood={MOOD[tone]} />
      <div role="status">{children}</div>
    </div>
  );
}
