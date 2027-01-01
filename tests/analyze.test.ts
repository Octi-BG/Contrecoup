import { afterAll, describe, expect, it, vi } from 'vitest';
import book from '../src/data/openings.json';
import { analyzeGame } from '../src/lib/analyze.ts';
import { formatLine, frenchSan, OpeningBook, phaseOf, replayPgn } from '../src/lib/chess.ts';
import { buildReview } from '../src/lib/review.ts';
import { SearchParser } from '../src/lib/uci.ts';
import { fakeGame, memoryCache, NodeEngine } from './helpers.ts';

const engine = new NodeEngine();
afterAll(() => engine.close());
const analyze = (game: ReturnType<typeof fakeGame>, cache = memoryCache(), engines = [engine] as { evaluate: NodeEngine['evaluate'] }[]) =>
  analyzeGame({ game, depth: 8, engineId: 'test', engines, cache, onProgress: () => {}, signal: new AbortController().signal });

describe('lecture du moteur', () => {
  it('garde la dernière évaluation de chaque variante et ignore les bornes', () => {
    const p = new SearchParser();
    p.push('info depth 9 multipv 1 score cp 10 nodes 1 pv e2e4');
    p.push('info depth 10 multipv 1 score cp 25 nodes 1 pv d2d4 d7d5');
    p.push('info depth 10 multipv 2 score mate -3 nodes 1 pv g2g4 e7e5');
    p.push('info depth 11 multipv 1 score cp 90 lowerbound nodes 1 pv a2a3');
    expect(p.push('bestmove d2d4 ponder d7d5')).toEqual({ lines: [
      { score: { cp: 25 }, pv: ['d2d4', 'd7d5'] }, { score: { mate: -3 }, pv: ['g2g4', 'e7e5'] },
    ] });
  });
});

describe('analyse complète avec le vrai moteur', () => {
  it('mat du sot, vu côté Noirs', async () => {
    const game = fakeGame('1. f3 e5 2. g4 Qh4# 0-1', 'b');
    const review = buildReview(game, await analyze(game), new OpeningBook(book));
    expect(review.moves.map((m) => m.isMine)).toEqual([false, true, false, true]);
    expect(review.moves[2]).toMatchObject({ category: 'gaffe', winAfter: 0 });
    expect(review.moves[3]).toMatchObject({ category: 'meilleur', san: 'Dh4#', winAfter: 100, loss: 0 });
    expect(review.myWins.at(-1)).toBe(100);
    expect(review.myAccuracy!).toBeGreaterThan(review.opponentAccuracy!);
  });

  it('les Blancs vus par les Blancs : même partie, chances inversées', async () => {
    const pgn = '1. f3 e5 2. g4 Qh4# 0-1';
    const cache = memoryCache();
    const white = buildReview(fakeGame(pgn, 'w'), await analyze(fakeGame(pgn, 'w'), cache), new OpeningBook(book));
    const black = buildReview(fakeGame(pgn, 'b'), await analyze(fakeGame(pgn, 'b'), cache), new OpeningBook(book));
    white.myWins.forEach((w, i) => expect(w + black.myWins[i]).toBeCloseTo(100, 8));
    expect(white.moves.map((m) => m.category)).toEqual(black.moves.map((m) => m.category));
  });

  it('ne recalcule jamais une position déjà connue', async () => {
    const game = fakeGame('1. e4 e5 2. Nf3 Nc6 1/2-1/2', 'w');
    const cache = memoryCache();
    await analyze(game, cache);
    const spy = { evaluate: vi.fn(engine.evaluate.bind(engine)) };
    await analyze(game, cache, [spy]);
    expect(spy.evaluate).not.toHaveBeenCalled();
  });

  it('une interruption garde ce qui est déjà calculé', async () => {
    const game = fakeGame('1. e4 e5 2. Nf3 Nc6 1/2-1/2', 'w');
    const cache = memoryCache();
    const stop = new AbortController();
    await expect(analyzeGame({
      game, depth: 6, engineId: 'x', engines: [engine], cache, signal: stop.signal,
      onProgress: (done) => { if (done === 2) stop.abort(); },
    })).rejects.toThrow();
    expect(cache.data.size).toBe(2);
  });
});

describe('outils échecs', () => {
  it('répétition de position : la fin est une nulle', () => {
    expect(replayPgn('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 1/2-1/2').finalTerminal).toBe('draw');
    expect(replayPgn('1. e4 e5 1/2-1/2').finalTerminal).toBeUndefined();
  });
  it('notation française', () => {
    expect(frenchSan('Nbxd5+')).toBe('Cbxd5+');
    expect(frenchSan('bxa8=Q')).toBe('bxa8=D');
    expect(frenchSan('O-O')).toBe('O-O');
    expect(formatLine('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', ['e7e5', 'g1f3', 'b8c6'])).toBe('1… e5 2. Cf3 Cc6');
  });
  it('phases', () => {
    expect(phaseOf('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 0)).toBe('ouverture');
    expect(phaseOf('4k3/pppp4/8/8/8/8/PPPP4/R3K3 w - - 0 1', 12)).toBe('finale');
  });
});
