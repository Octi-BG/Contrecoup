import type { Analysis, Game, PositionEval } from '../../shared/types.ts';
import { replayPgn } from './chess.ts';

export interface Evaluator { evaluate(fen: string, depth: number): Promise<PositionEval> }
export interface EvalCache {
  lookup(keys: string[]): Promise<Record<string, PositionEval>>;
  save(entries: [string, PositionEval][]): Promise<void>;
}

/** Clé de cache : le numéro du coup ne change rien à l'évaluation, on l'ignore. */
export const evalKey = (engineId: string, depth: number, fen: string) =>
  `${engineId}|${depth}|${fen.split(' ').slice(0, 5).join(' ')}`;

/** Analyse toute la partie. Chaque position calculée est sauvegardée aussitôt : on peut couper et reprendre. */
export async function analyzeGame(opts: {
  game: Game;
  depth: number;
  engineId: string;
  engines: Evaluator[];
  cache: EvalCache;
  onProgress: (done: number, total: number) => void;
  signal: AbortSignal;
}): Promise<Analysis> {
  const { game, depth, engineId, engines, cache, onProgress, signal } = opts;
  const { fens, finalTerminal } = replayPgn(game.pgn);
  const evals = new Array<PositionEval | undefined>(fens.length);
  // Une partie finie sur l'échiquier n'a pas à passer par le moteur.
  if (finalTerminal) evals[fens.length - 1] = { lines: [], terminal: finalTerminal };

  const keys = fens.map((f) => evalKey(engineId, depth, f));
  const known = await cache.lookup(keys);
  keys.forEach((k, i) => { evals[i] ??= known[k]; });

  const todo = keys.flatMap((_, i) => (evals[i] ? [] : [i]));
  let done = fens.length - todo.length;
  onProgress(done, fens.length);

  await Promise.all(engines.map(async (engine) => {
    for (let i = todo.shift(); i !== undefined; i = todo.shift()) {
      signal.throwIfAborted();
      const result = await engine.evaluate(fens[i], depth);
      signal.throwIfAborted();
      if (!result.lines.length) throw new Error("Le moteur n'a pas su évaluer une position.");
      evals[i] = result;
      await cache.save([[keys[i], result]]);
      onProgress(++done, fens.length);
    }
  }));
  return { gameId: game.id, engine: engineId, depth, analyzedAt: Date.now(), evals: evals as PositionEval[] };
}
