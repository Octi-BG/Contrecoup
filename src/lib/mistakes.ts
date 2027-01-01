import { explainMyMistake, explainOpponentMistake, type Reason } from './explain.ts';
import { isMistake, type Review, type ReviewedMove } from './review.ts';

const cache = new WeakMap<ReviewedMove, Reason[]>();

export function reasonsFor(m: ReviewedMove): Reason[] {
  if (!isMistake(m.category)) return [];
  let r = cache.get(m);
  if (!r) {
    const input = { fenBefore: m.fenBefore, playedUci: m.uci, before: m.before, after: m.after };
    r = m.isMine ? explainMyMistake(input, m.category === 'manquee') : explainOpponentMistake(input);
    cache.set(m, r);
  }
  return r;
}

/** Mes erreurs les plus coûteuses, dans l'ordre d'importance. */
export function biggestMistakes(review: Review, max: number): ReviewedMove[] {
  return review.moves
    .filter((m) => m.isMine && isMistake(m.category) && m.category !== 'imprecision')
    .sort((a, b) => b.loss - a.loss)
    .slice(0, max);
}

export const moveLabel = (m: ReviewedMove) => `${m.number}${m.color === 'w' ? '.' : '…'} ${m.san}`;
