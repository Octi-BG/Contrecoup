import type { Digest, Game, Outcome } from '../../shared/types.ts';
import type { Phase } from './chess.ts';

export const PHASES: Phase[] = ['ouverture', 'milieu', 'finale'];

/** Une partie analysée et son résumé. */
export interface Played { game: Game; digest: Digest }
export interface PhaseStat { phase: Phase; blunders: number; moves: number; per100: number }
export interface OpeningStat extends Record<Outcome, number> { opening: string; total: number }

/** Gaffes ramenées à 100 de mes coups : sinon la phase la plus longue paraît toujours la pire. */
export function phaseStats(played: Played[]): PhaseStat[] {
  const mine = played.flatMap((p) => p.digest.moves);
  return PHASES.map((phase) => {
    const moves = mine.filter((m) => m.phase === phase);
    const blunders = moves.filter((m) => m.category === 'gaffe').length;
    return { phase, blunders, moves: moves.length, per100: moves.length ? (100 * blunders) / moves.length : 0 };
  });
}

export const countIn = (d: Digest, category: string) => d.moves.filter((m) => m.category === category).length;

export function openingStats(games: Game[]): OpeningStat[] {
  const map = new Map<string, OpeningStat>();
  for (const g of games) {
    const s = map.get(g.opening) ?? { opening: g.opening, total: 0, win: 0, draw: 0, loss: 0 };
    s.total++;
    s[g.outcome]++;
    map.set(g.opening, s);
  }
  return [...map.values()].sort((a, b) => b.total - a.total || a.opening.localeCompare(b.opening, 'fr'));
}

/** Moyenne des `size` dernières valeurs, à chaque point. */
export function movingAverage(values: number[], size: number): number[] {
  return values.map((_, i) => {
    const w = values.slice(Math.max(0, i - size + 1), i + 1);
    return w.reduce((a, b) => a + b, 0) / w.length;
  });
}

export const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export interface Diagnosis {
  games: number;
  /** Mes grosses erreurs (gaffes et occasions manquées). */
  big: number;
  /** Dont : pièce que l'adversaire pouvait simplement prendre. */
  hanging: number;
  missed: number;
  worstPhase: PhaseStat | null;
  /** Parties où j'ai eu au moins 85 % de chances de gain, et combien je n'ai pas gagnées. */
  winning: number;
  winningLost: number;
}

export function diagnose(played: Played[]): Diagnosis {
  const big = played.flatMap((p) => p.digest.moves).filter((m) => m.category === 'gaffe' || m.category === 'manquee');
  const phases = phaseStats(played).filter((p) => p.moves >= 40);
  const ahead = played.filter((p) => p.digest.wins.some((w) => w >= 85));
  return {
    games: played.length,
    big: big.length,
    hanging: big.filter((m) => m.reason === 'prise').length,
    missed: big.filter((m) => m.category === 'manquee').length,
    worstPhase: phases.length ? phases.reduce((a, b) => (b.per100 > a.per100 ? b : a)) : null,
    winning: ahead.length,
    winningLost: ahead.filter((p) => p.game.outcome !== 'win').length,
  };
}
