import { Chess } from 'chess.js';
import { afterAll, describe, expect, it } from 'vitest';
import type { PositionEval } from '../shared/types.ts';
import puzzles from '../src/data/puzzles.json';
import { terminalOf, tryMove } from '../src/lib/chess.ts';
import { LESSONS } from '../src/lib/lessons.ts';
import { winLoss } from '../src/lib/scoring.ts';
import { dayKey, emptyCoach, nextRating, pickPuzzle, piecesInDanger, streak, THEMES } from '../src/lib/training.ts';
import { NodeEngine } from './helpers.ts';

const engine = new NodeEngine();
afterAll(() => engine.close());

describe('leçons vérifiées par le moteur', () => {
  const asks = LESSONS.flatMap((l) => l.steps.filter((s) => s.ask).map((s) => ({ name: `${l.id} : ${s.ask!.prompt}`, fen: s.fen!, accept: s.ask!.accept })));
  it.each(asks)('$name', async ({ fen, accept }) => {
    const before = await engine.evaluate(fen, 12);
    for (const uci of accept) {
      const chess = new Chess(fen);
      expect(tryMove(chess, uci), uci).not.toBeNull();
      const terminal = terminalOf(chess);
      const after: PositionEval = terminal ? { lines: [], terminal } : await engine.evaluate(chess.fen(), 12);
      expect(winLoss(before, after), uci).toBeLessThan(10);
    }
  });
});

describe('puzzles', () => {
  it('tous les coups sont légaux, tous les thèmes ont un nom', () => {
    expect(puzzles.length).toBeGreaterThan(600);
    for (const [, fen, moves, , theme] of puzzles as [string, string, string, number, string, number][]) {
      expect(THEMES[theme]).toBeDefined();
      const chess = new Chess(fen);
      for (const m of moves.split(' ')) expect(tryMove(chess, m)).not.toBeNull();
    }
  });
  it('propose un puzzle proche du niveau, jamais déjà fait', () => {
    const p = (id: string, rating: number) => ({ id, rating, fen: '', moves: [], theme: 'fork', middlegame: false });
    const state = { ...emptyCoach(), puzzles: { a: 1 as const } };
    expect(pickPuzzle([p('a', 500), p('b', 520), ...Array.from({ length: 20 }, (_, i) => p(`x${i}`, 900 + i))], state, null, () => 0)?.id).toBe('b');
    expect(pickPuzzle([p('a', 500)], state, 'pin')).toBeNull();
  });
  it('le niveau monte et descend', () => {
    expect(nextRating(500, 500, true)).toBe(516);
    expect(nextRating(500, 500, false)).toBe(484);
    expect(nextRating(400, 400, false)).toBe(400);
  });
});

describe('radar et série', () => {
  it('trouve les pièces en danger, des deux côtés', () => {
    // Fou c4 attaqué par le pion b5.
    expect(piecesInDanger('r1bqkbnr/p1pp1ppp/2n5/1p2p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4')).toEqual(['c4']);
    // Fou noir g4 attaqué par h3.
    expect(piecesInDanger('rn1qkbnr/ppp2ppp/3p4/4p3/4P1b1/5N1P/PPPP1PP1/RNBQKB1R b KQkq - 0 4')).toEqual(['g4']);
    expect(piecesInDanger(new Chess().fen())).toEqual([]);
  });
  it('compte les jours d’affilée', () => {
    const today = new Date(2027, 0, 2);
    const one = { puzzles: 1, radar: 0, gaffes: 0 };
    const s = { ...emptyCoach(), days: { '2027-01-01': one, '2026-12-31': one, '2026-12-29': one } };
    expect(streak(s, today)).toBe(2);
    expect(streak(emptyCoach(), today)).toBe(0);
    expect(dayKey(today)).toBe('2027-01-02');
  });
});
