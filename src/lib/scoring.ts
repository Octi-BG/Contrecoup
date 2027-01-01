import type { Color, PositionEval, Score } from '../../shared/types.ts';

export type Category =
  | 'theorique' | 'meilleur' | 'excellent' | 'bon'
  | 'imprecision' | 'erreur' | 'gaffe' | 'manquee';

/** Chances de gain (0-100) pour une évaluation en centipions. */
export function winPercent(centipawns: number): number {
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * centipawns)) - 1);
}

/** Chances de gain du camp auquel appartient le score. Un mat forcé vaut 100 ou 0. */
export function scoreToWin(score: Score): number {
  // « mate 0 » : le camp au trait est déjà maté.
  if (score.mate !== undefined) return score.mate > 0 ? 100 : 0;
  return winPercent(score.cp ?? 0);
}

/** Chances de gain du camp AU TRAIT dans une position évaluée. */
export function sideToMoveWin(e: PositionEval): number {
  if (e.terminal === 'checkmate') return 0;
  if (e.terminal) return 50; // pat, matériel insuffisant, répétition…
  return e.lines[0] ? scoreToWin(e.lines[0].score) : 50;
}

/** Chances de gain de `color`, quel que soit le camp au trait. */
export function winFor(e: PositionEval, sideToMove: Color, color: Color): number {
  const win = sideToMoveWin(e);
  return sideToMove === color ? win : 100 - win;
}

/** Perte de chances de gain du joueur qui vient de jouer (jamais négative). */
export function winLoss(before: PositionEval, after: PositionEval): number {
  // Après le coup, c'est à l'adversaire de jouer : on inverse son point de vue.
  return Math.max(0, sideToMoveWin(before) - (100 - sideToMoveWin(after)));
}

export function categoryFromLoss(loss: number): Category {
  if (loss < 2) return 'excellent';
  if (loss < 5) return 'bon';
  if (loss < 10) return 'imprecision';
  if (loss <= 20) return 'erreur';
  return 'gaffe';
}

export interface ClassifyInput {
  loss: number;
  isBest: boolean;
  inBook: boolean;
  /** Chances de gain du joueur après son coup. */
  winAfter: number;
  /** Coup adverse précédent : sa perte, et mes chances de gain avant ce coup. */
  previous?: { loss: number; myWinBefore: number };
}

/** Marge de bruit : revenir à peu près au niveau d'avant l'erreur adverse. */
const MISSED_MARGIN = 5;

export function classifyMove({ loss, isBest, inBook, winAfter, previous }: ClassifyInput): Category {
  // Un coup « connu » mais franchement mauvais (mat du sot…) reste une erreur.
  if (inBook && loss < 10) return 'theorique';
  if (isBest) return 'meilleur';
  const category = categoryFromLoss(loss);
  if (
    (category === 'erreur' || category === 'gaffe') &&
    previous && previous.loss >= 10 &&
    // L'adversaire m'a fait un cadeau et je l'ai juste rendu, sans me retrouver plus mal qu'avant.
    winAfter >= previous.myWinBefore - MISSED_MARGIN
  ) return 'manquee';
  return category;
}

/** Précision d'un seul coup, sur 100 (formule publiée par Lichess). */
export function moveAccuracy(loss: number): number {
  const raw = 103.1668 * Math.exp(-0.04354 * loss) - 3.1669 + 1;
  return Math.min(100, Math.max(0, raw));
}

function stdev(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length);
}

/**
 * Précision d'une partie pour chaque joueur (méthode Lichess) : les coups joués
 * quand la partie bascule comptent davantage, et les grosses erreurs pèsent lourd.
 * `whiteWins` contient les chances de gain des Blancs à chaque position (n + 1 valeurs).
 */
export function gameAccuracy(whiteWins: number[], moves: { color: Color; loss: number }[]): Record<Color, number | null> {
  const size = Math.min(8, Math.max(2, Math.floor(moves.length / 10)));
  const weights = moves.map((_, i) => {
    const start = Math.min(Math.max(0, i + 2 - size), Math.max(0, whiteWins.length - size));
    return Math.min(12, Math.max(0.5, stdev(whiteWins.slice(start, start + size))));
  });
  const forColor = (color: Color): number | null => {
    const mine = moves.flatMap((m, i) => (m.color === color ? [{ acc: moveAccuracy(m.loss), w: weights[i] }] : []));
    if (!mine.length) return null;
    const weighted = mine.reduce((s, m) => s + m.acc * m.w, 0) / mine.reduce((s, m) => s + m.w, 0);
    const harmonic = mine.length / mine.reduce((s, m) => s + 1 / Math.max(m.acc, 0.1), 0);
    return (weighted + harmonic) / 2;
  };
  return { w: forColor('w'), b: forColor('b') };
}
