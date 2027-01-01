import type { Digest } from '../../shared/types.ts';
import { reasonsFor } from './mistakes.ts';
import { isBig, type Review } from './review.ts';

/** À augmenter si le classement ou les explications changent. */
export const DIGEST_VERSION = 1;

export function makeDigest(r: Review): Digest {
  return {
    v: DIGEST_VERSION,
    accuracy: r.myAccuracy,
    opponentAccuracy: r.opponentAccuracy,
    wins: r.myWins.map(Math.round),
    moves: r.moves.filter((m) => m.isMine).map((m) => {
      const reason = isBig(m.category) ? reasonsFor(m)[0]?.kind : undefined;
      return { ply: m.ply, category: m.category, phase: m.phase, loss: Math.round(m.loss * 10) / 10, ...(reason ? { reason } : {}) };
    }),
  };
}
