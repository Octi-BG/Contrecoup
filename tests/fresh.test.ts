import { beforeAll, expect, it, vi } from 'vitest';
import { fakeGame } from './helpers.ts';

let freshGames: typeof import('../src/state.tsx').freshGames;
beforeAll(async () => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  vi.stubGlobal('window', { addEventListener: () => undefined });
  ({ freshGames } = await import('../src/state.tsx'));
});
const game = (id: string, endTime: number, moveCount = 30) => ({ ...fakeGame('', 'w'), id, endTime, moveCount });

it('choisit les parties plus récentes que la dernière analysée, cinq au plus', () => {
  const games = [game('d', 40), game('c', 30, 4), game('b', 20), game('a', 10)];
  expect(freshGames(games, (id) => id === 'b')).toEqual(['d']);
  expect(freshGames(games, (id) => id === 'd')).toEqual([]);
  expect(freshGames(Array.from({ length: 9 }, (_, i) => game(`x${i}`, 90 - i)), () => false)).toHaveLength(5);
});
