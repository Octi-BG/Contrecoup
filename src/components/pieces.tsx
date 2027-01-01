import type { ReactNode } from 'react';
import type { PieceRenderObject } from 'react-chessboard';

/**
 * Jeu de pièces original. Le pion est nettement plus petit, et chaque tête a sa silhouette :
 * créneaux (tour), museau (cavalier), mitre fendue (fou), couronne (dame), croix (roi).
 */
const base = <rect x="22" y="75" width="56" height="14" rx="6" />;
const SHAPES: Record<string, (d: string) => ReactNode> = {
  P: () => <><path d="M44 56 38 78h24l-6-22z" /><circle cx="50" cy="45" r="12.500" /><rect x="29" y="76" width="42" height="13" rx="6" /></>,
  R: (d) => <><path d="M25 19h12v9h7v-9h12v9h7v-9h12v20l-9 8 3 28H31l3-28-9-8z" /><path d="M35 47h30" stroke={d} />{base}</>,
  N: (d) => <><path d="M34 75c-1-14 12-19 13-28l-12 9c-5 4-13 1-14-5 0-3 2-6 4-9l9-16 2-12 10 7c19-1 30 14 30 32 0 9-2 16-4 22z" /><circle cx="42" cy="34" r="3" fill={d} stroke="none" /><path d="M59 31c7 6 9 15 8 26" stroke={d} fill="none" />{base}</>,
  B: (d) => <><path d="M41 58 33 77h34l-8-19z" /><path d="M50 13C35 25 24 38 28 50c2 5 6 8 11 9h22c5-1 9-4 11-9 4-12-7-25-22-37z" /><path d="M67 27 50 45" stroke={d} strokeWidth="6.500" fill="none" /><circle cx="50" cy="12" r="5.500" /><rect x="31" y="55" width="38" height="9" rx="4.500" />{base}</>,
  Q: (d) => <><path d="M32 75 20 32l17 14 5-26 8 23 8-23 5 26 17-14-12 43z" /><circle cx="20" cy="29" r="5.500" /><circle cx="42" cy="17" r="5.500" /><circle cx="58" cy="17" r="5.500" /><circle cx="80" cy="29" r="5.500" /><path d="M34 63h32" stroke={d} fill="none" />{base}</>,
  K: (d) => <><path d="M50 9v20M42 17h16" fill="none" strokeWidth="7" /><path d="M50 40c6-15 30-14 30 4 0 12-11 18-12 31H32c-1-13-12-19-12-31 0-18 24-19 30-4z" /><path d="M50 41v14M35 64h30" stroke={d} fill="none" />{base}</>,
};

const SKIN = {
  w: { fill: '#fff8ec', line: '#2b1a3d', detail: '#a487c2' },
  b: { fill: '#3b2453', line: '#1a0e27', detail: '#c9b0ea' },
};

export function PieceArt({ code }: { code: string }) {
  const s = SKIN[code[0] as 'w' | 'b'];
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" style={{ display: 'block' }}
      fill={s.fill} stroke={s.line} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      {SHAPES[code[1]](s.detail)}
    </svg>
  );
}

export const PIECES: PieceRenderObject = Object.fromEntries(
  ['w', 'b'].flatMap((c) => Object.keys(SHAPES).map((p) => [c + p, () => <PieceArt code={c + p} />])),
);

export type Mood = 'calme' | 'content' | 'oups' | 'pense';
const FACE: Record<Mood, ReactNode> = {
  calme: <><circle cx="43" cy="35" r="3.200" fill="#21142f" /><circle cx="58" cy="35" r="3.200" fill="#21142f" /><path d="M45 44q5.500 4.500 11 0" /></>,
  content: <><path d="M39 36q4-6 8 0M54 36q4-6 8 0" /><path d="M43 41.500q7.500 11 15 0z" fill="#21142f" /></>,
  oups: <><circle cx="43" cy="35" r="3.200" fill="#21142f" /><circle cx="58" cy="35" r="3.200" fill="#21142f" /><path d="M45 47q5.500-5 11 0M38 28l6-2M63 28l-6-2" /></>,
  pense: <><circle cx="45" cy="32" r="3.200" fill="#21142f" /><circle cx="60" cy="32" r="3.200" fill="#21142f" /><path d="M47 45h8" /></>,
};

/** Pionnier, la mascotte : un pion qui réagit à ce que tu fais. */
export function Mascot({ size = 72, mood = 'calme' }: { size?: number; mood?: Mood }) {
  return (
    <svg className={`mascot ${mood}`} viewBox="16 12 68 80" width={size} height={size * 80 / 68} aria-hidden="true" fill="#e4f25a">
      <path d="M41 50 32 78h36l-9-28z" /><circle cx="50" cy="36" r="21" /><rect x="32" y="53" width="36" height="8" rx="4" /><rect x="22" y="76" width="56" height="14" rx="6" />
      <g fill="none" stroke="#21142f" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round" className="face">{FACE[mood]}</g>
    </svg>
  );
}
