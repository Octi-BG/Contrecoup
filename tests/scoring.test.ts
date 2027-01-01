import { describe, expect, it } from 'vitest';
import type { PositionEval } from '../shared/types.ts';
import {
  categoryFromLoss, classifyMove, gameAccuracy, moveAccuracy, scoreToWin, sideToMoveWin, winFor, winLoss, winPercent,
} from '../src/lib/scoring.ts';

const cp = (n: number): PositionEval => ({ lines: [{ score: { cp: n }, pv: ['e2e4'] }] });
const mate = (n: number): PositionEval => ({ lines: [{ score: { mate: n }, pv: ['e2e4'] }] });
const over = (terminal: PositionEval['terminal']): PositionEval => ({ lines: [], terminal });

describe('Win%', () => {
  it('suit la formule demandée', () => {
    expect(winPercent(0)).toBe(50);
    expect(winPercent(100)).toBeCloseTo(59.10, 2);
    expect(winPercent(300)).toBeCloseTo(75.11, 2);
  });
  it('est symétrique entre les deux camps', () => {
    for (const x of [15, 120, 480, 2000]) expect(winPercent(x) + winPercent(-x)).toBeCloseTo(100, 10);
  });
  it('mat pour moi = 100, contre moi = 0, quelle que soit la distance', () => {
    expect(scoreToWin({ mate: 1 })).toBe(100);
    expect(scoreToWin({ mate: 12 })).toBe(100);
    expect(scoreToWin({ mate: -3 })).toBe(0);
    expect(scoreToWin({ mate: 0 })).toBe(0);
  });
  it('fins de partie : maté = 0, pat et nulle = 50', () => {
    expect(sideToMoveWin(over('checkmate'))).toBe(0);
    expect(sideToMoveWin(over('stalemate'))).toBe(50);
    expect(sideToMoveWin(over('draw'))).toBe(50);
  });
  it('se lit du côté Noir', () => {
    // +300 pour les Blancs, au trait : les Noirs sont à 24,9 %.
    expect(winFor(cp(300), 'w', 'b')).toBeCloseTo(24.89, 2);
    // +300 pour les Noirs, au trait.
    expect(winFor(cp(300), 'b', 'b')).toBeCloseTo(75.11, 2);
    expect(winFor(mate(-2), 'w', 'b')).toBe(100);
  });
});

describe('perte de chances de gain (point de vue de celui qui joue)', () => {
  it('ne perd rien si l’évaluation reste la même', () => {
    // J'ai +100 au trait ; après mon coup, l'adversaire au trait voit -100.
    expect(winLoss(cp(100), cp(-100))).toBeCloseTo(0, 10);
  });
  it('une dame donnée par les Noirs est une gaffe des Noirs', () => {
    // Noirs au trait, égalité ; ensuite les Blancs au trait voient +900.
    const loss = winLoss(cp(0), cp(900));
    expect(loss).toBeCloseTo(46.5, 1);
    expect(categoryFromLoss(loss)).toBe('gaffe');
  });
  it('un coup des Noirs qui améliore leur position ne coûte rien', () => {
    expect(winLoss(cp(0), cp(-500))).toBe(0);
  });
  it('se faire mater depuis l’égalité coûte 50', () => {
    expect(winLoss(cp(0), mate(1))).toBe(50);
  });
  it('mater : aucune perte, même si le moteur voyait un mat plus long', () => {
    expect(winLoss(mate(3), over('checkmate'))).toBe(0);
  });
  it('mat gardé mais plus lent : aucune perte', () => {
    expect(winLoss(mate(2), mate(-6))).toBe(0);
  });
  it('mat gagnant transformé en pat : 50', () => {
    expect(winLoss(mate(1), over('stalemate'))).toBe(50);
  });
  it('déjà maté de force : on ne peut plus rien perdre', () => {
    expect(winLoss(mate(-4), mate(1))).toBe(0);
  });
  it('sauver un pat dans une position perdue ne coûte rien', () => {
    expect(winLoss(mate(-2), over('stalemate'))).toBe(0);
  });
});

describe('classement', () => {
  const base = { isBest: false, inBook: false, winAfter: 40 };
  it.each([
    [0, 'excellent'], [1.99, 'excellent'], [2, 'bon'], [4.99, 'bon'], [5, 'imprecision'],
    [9.99, 'imprecision'], [10, 'erreur'], [20, 'erreur'], [20.01, 'gaffe'], [100, 'gaffe'],
  ])('perte %s → %s', (loss, expected) => {
    expect(categoryFromLoss(loss)).toBe(expected);
    expect(classifyMove({ ...base, loss })).toBe(expected);
  });
  it('coup n°1 du moteur → meilleur', () => {
    expect(classifyMove({ ...base, loss: 0, isBest: true })).toBe('meilleur');
  });
  it('théorique passe devant, sauf si le coup connu est une vraie erreur', () => {
    expect(classifyMove({ ...base, loss: 0, isBest: true, inBook: true })).toBe('theorique');
    expect(classifyMove({ ...base, loss: 3, inBook: true })).toBe('theorique');
    expect(classifyMove({ ...base, loss: 50, inBook: true })).toBe('gaffe');
  });
  it('cadeau adverse rendu → occasion manquée', () => {
    // J'étais à 50, l'adversaire gaffe (je monte à 90), je redescends à 52.
    expect(classifyMove({ ...base, loss: 38, winAfter: 52, previous: { loss: 40, myWinBefore: 50 } })).toBe('manquee');
  });
  it('si je finis bien plus mal qu’avant le cadeau, c’est ma gaffe', () => {
    expect(classifyMove({ ...base, loss: 80, winAfter: 10, previous: { loss: 40, myWinBefore: 50 } })).toBe('gaffe');
  });
  it('sans erreur adverse juste avant, pas d’occasion manquée', () => {
    expect(classifyMove({ ...base, loss: 30, winAfter: 60, previous: { loss: 4, myWinBefore: 60 } })).toBe('gaffe');
  });
});

describe('précision', () => {
  it('va de 100 (parfait) à 0', () => {
    expect(moveAccuracy(0)).toBe(100);
    expect(moveAccuracy(10)).toBeGreaterThan(60);
    expect(moveAccuracy(100)).toBe(0);
  });
  it('se calcule séparément pour chaque camp', () => {
    const wins = [50, 50, 90, 90, 95, 95, 99];
    const moves = [0, 40, 0, 5, 0, 4].map((loss, i) => ({ color: i % 2 ? 'b' as const : 'w' as const, loss }));
    const acc = gameAccuracy(wins, moves);
    expect(acc.w).toBeCloseTo(100, 5);
    expect(acc.b!).toBeLessThan(75);
    expect(acc.b!).toBeGreaterThan(0);
  });
  it('reste entre 0 et 100 même avec des coups catastrophiques', () => {
    const acc = gameAccuracy([50, 0, 100, 0], [{ color: 'w', loss: 50 }, { color: 'b', loss: 100 }, { color: 'w', loss: 100 }]);
    for (const v of [acc.w!, acc.b!]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
  });
  it('aucun coup joué → pas de précision', () => {
    expect(gameAccuracy([50], [])).toEqual({ w: null, b: null });
  });
});
