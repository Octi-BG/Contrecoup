import { describe, expect, it } from 'vitest';
import type { Digest, DigestMove } from '../shared/types.ts';
import { diagnose, movingAverage, openingStats, phaseStats } from '../src/lib/stats.ts';
import { fakeGame } from './helpers.ts';

const move = (over: Partial<DigestMove>): DigestMove => ({ ply: 0, loss: 0, category: 'bon', phase: 'ouverture', ...over });
const played = (moves: DigestMove[], wins: number[] = [50], outcome: 'win' | 'loss' = 'win') => ({
  game: { ...fakeGame('', 'w'), outcome }, digest: { v: 1, accuracy: 50, opponentAccuracy: 50, wins, moves } satisfies Digest,
});

describe('statistiques', () => {
  it('ramène les gaffes à 100 coups par phase', () => {
    const [ouverture, milieu, finale] = phaseStats([played([move({ category: 'gaffe' }), move({}), move({ phase: 'finale' })])]);
    expect(ouverture).toMatchObject({ blunders: 1, moves: 2, per100: 50 });
    expect(milieu).toMatchObject({ moves: 0, per100: 0 });
    expect(finale).toMatchObject({ blunders: 0, moves: 1 });
  });
  it('diagnostic : pièces en prise et avantages gâchés', () => {
    const d = diagnose([
      played([move({ category: 'gaffe', reason: 'prise' }), move({ category: 'manquee', reason: 'occasion' })], [50, 90, 10], 'loss'),
      played([], [50, 95]), played([], [50, 60], 'loss'),
    ]);
    expect(d).toMatchObject({ big: 2, hanging: 1, missed: 1, winning: 2, winningLost: 1 });
  });
  it('regroupe les résultats par ouverture, la plus jouée en premier', () => {
    const g = (opening: string, outcome: 'win' | 'loss') => ({ ...fakeGame('', 'w'), opening, outcome });
    expect(openingStats([g('A', 'win'), g('B', 'win'), g('B', 'loss')])).toEqual([
      { opening: 'B', total: 2, win: 1, draw: 0, loss: 1 }, { opening: 'A', total: 1, win: 1, draw: 0, loss: 0 },
    ]);
  });
  it('moyenne glissante', () => expect(movingAverage([10, 20, 60], 2)).toEqual([10, 15, 40]));
});
