export { NodeEngine } from '../scripts/node-engine.ts';
import type { Game, PositionEval } from '../shared/types.ts';
import type { EvalCache } from '../src/lib/analyze.ts';

export function memoryCache(): EvalCache & { data: Map<string, PositionEval> } {
  const data = new Map<string, PositionEval>();
  return {
    data,
    lookup: async (keys) => Object.fromEntries(keys.flatMap((k) => (data.has(k) ? [[k, data.get(k)!]] : []))),
    save: async (entries) => { for (const [k, v] of entries) data.set(k, v); },
  };
}

export const fakeGame = (pgn: string, color: 'w' | 'b'): Game => ({
  id: 'test', url: '', color, me: { username: 'moi', rating: 500 }, opponent: { username: 'lui', rating: 500 },
  outcome: 'win', ending: '', timeClass: 'rapid', timeControl: '600', endTime: 0, opening: '', openingFull: '', eco: '', pgn, moveCount: 0,
});
