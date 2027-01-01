import { useRef, useState } from 'react';
import type { Review } from '../lib/review.ts';
import { CATEGORY_COLOR, CATEGORY_LABEL } from './icons.tsx';

const W = 600, H = 140;

/** Courbe de mes chances de gain. Cliquer ou glisser amène à la position. */
export function WinChart({ review, index, onSelect }: { review: Review; index: number; onSelect: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const { myWins, moves } = review;
  const n = myWins.length - 1;
  const x = (i: number) => (n ? (i / n) * W : 0);
  const y = (w: number) => H - 4 - (w / 100) * (H - 8);
  const line = myWins.map((w, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(w).toFixed(1)}`).join('');
  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.round(Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * n);
  };
  const marks = moves.filter((m) => m.isMine && (m.category === 'gaffe' || m.category === 'manquee'));
  const tip = hover === null ? null : { i: hover, move: hover ? moves[hover - 1] : null };

  return (
    <div className="winchart">
      <div className="winchart-plot" ref={ref}
        onPointerMove={(e) => { const i = pick(e.clientX); setHover(i); if (e.buttons) onSelect(i); }}
        onPointerLeave={() => setHover(null)} onPointerDown={(e) => onSelect(pick(e.clientX))}
        role="slider" tabIndex={0} aria-label="Position dans la partie" aria-valuemin={0} aria-valuemax={n} aria-valuenow={index}
        aria-valuetext={`${Math.round(myWins[index])} % de chances de gain`}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={`${line}L${W},${H}L0,${H}Z`} className="winchart-area" />
          <line x1="0" x2={W} y1={y(50)} y2={y(50)} className="winchart-mid" />
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} className="winchart-cross" />}
          <line x1={x(index)} x2={x(index)} y1="0" y2={H} className="winchart-now" />
          <path d={line} className="winchart-line" />
        </svg>
        {marks.map((m) => (
          <i key={m.ply} className="winchart-dot" style={{ left: `${(x(m.ply + 1) / W) * 100}%`, top: `${(y(myWins[m.ply + 1]) / H) * 100}%`, background: CATEGORY_COLOR[m.category] }} />
        ))}
        {tip && (
          <div className="tip" style={{ left: `clamp(70px, ${(x(tip.i) / W) * 100}%, calc(100% - 70px))` }}>
            <strong>{Math.round(myWins[tip.i])} %</strong>
            <span>{tip.move ? `${tip.move.number}${tip.move.color === 'w' ? '.' : '…'} ${tip.move.san}` : 'Départ'}</span>
            {tip.move && <span>{CATEGORY_LABEL[tip.move.category]}</span>}
          </div>
        )}
      </div>
      <div className="winchart-axis"><span>Début</span><span>Ligne du milieu : égalité (50 %)</span><span>Fin</span></div>
    </div>
  );
}
