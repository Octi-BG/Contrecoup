import type { Color } from 'chess.js';
import type { Analysis, Game, PositionEval } from '../../shared/types.ts';
import { frenchSan, phaseOf, replayPgn, tryMove, uciOf, type OpeningBook, type Phase } from './chess.ts';
import { Chess } from 'chess.js';
import { classifyMove, gameAccuracy, winFor, winLoss, type Category } from './scoring.ts';

export interface ReviewedMove {
  /** Index du demi-coup, à partir de 0. */
  ply: number;
  number: number;
  color: Color;
  isMine: boolean;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  before: PositionEval;
  after: PositionEval;
  bestUci: string | null;
  bestSan: string | null;
  /** Chances de gain du joueur qui a joué, avant et après son coup. */
  winBefore: number;
  winAfter: number;
  loss: number;
  category: Category;
  phase: Phase;
}

export interface Review {
  game: Game;
  depth: number;
  startFen: string;
  moves: ReviewedMove[];
  /** Mes chances de gain à chaque position (n + 1 valeurs). */
  myWins: number[];
  myAccuracy: number | null;
  opponentAccuracy: number | null;
}

export const MISTAKES: Category[] = ['gaffe', 'manquee', 'erreur', 'imprecision'];
export const BIG_MISTAKES: Category[] = ['gaffe', 'manquee'];
export const isMistake = (c: Category) => MISTAKES.includes(c);
export const isBig = (c: Category) => BIG_MISTAKES.includes(c);

export function buildReview(game: Game, analysis: Analysis, book: OpeningBook): Review {
  const { moves, fens } = replayPgn(game.pgn);
  const { evals } = analysis;
  if (evals.length !== fens.length) throw new Error('Analyse incomplète');

  const sideAt = (i: number): Color => fens[i].split(' ')[1] as Color;
  const losses: number[] = [];
  let inBook = true;
  const reviewed = moves.map((m, ply): ReviewedMove => {
    const before = evals[ply];
    const after = evals[ply + 1];
    const uci = uciOf(m);
    const bestUci = before.lines[0]?.pv[0] ?? null;
    const isBest = uci === bestUci || after.terminal === 'checkmate';
    const loss = isBest ? 0 : winLoss(before, after);
    inBook = inBook && book.has(m.after);
    const winBefore = winFor(before, m.color, m.color);
    const winAfter = winFor(after, sideAt(ply + 1), m.color);
    const category = classifyMove({
      loss, isBest, inBook, winAfter,
      previous: ply > 0
        ? { loss: losses[ply - 1], myWinBefore: winFor(evals[ply - 1], sideAt(ply - 1), m.color) }
        : undefined,
    });
    losses.push(loss);
    const best = bestUci ? tryMove(new Chess(m.before), bestUci) : null;
    return {
      ply, number: Math.floor(ply / 2) + 1, color: m.color, isMine: m.color === game.color,
      san: frenchSan(m.san), uci, from: m.from, to: m.to, fenBefore: m.before, fenAfter: m.after,
      before, after, bestUci, bestSan: best && frenchSan(best.san),
      winBefore, winAfter, loss, category, phase: phaseOf(m.before, ply),
    };
  });

  const wins = (c: Color) => evals.map((e, i) => winFor(e, sideAt(i), c));
  const accuracy = gameAccuracy(wins('w'), reviewed);
  return {
    game, depth: analysis.depth, startFen: fens[0], moves: reviewed, myWins: wins(game.color),
    myAccuracy: accuracy[game.color], opponentAccuracy: accuracy[game.color === 'w' ? 'b' : 'w'],
  };
}
