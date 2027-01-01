import type { EngineLine, PositionEval } from '../../shared/types.ts';

const MAX_PV = 16;

/** Accumule les lignes « info » d'une recherche et garde la dernière version complète de chaque variante. */
export class SearchParser {
  private readonly lines = new Map<number, EngineLine>();

  /** Renvoie l'évaluation finale quand « bestmove » arrive, sinon null. */
  push(raw: string): PositionEval | null {
    if (raw.startsWith('bestmove')) {
      return { lines: [...this.lines.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l) };
    }
    if (!raw.startsWith('info ') || /\b(lower|upper)bound\b/.test(raw)) return null;
    const score = /\bscore (cp|mate) (-?\d+)/.exec(raw);
    const pv = / pv (.+)$/.exec(raw);
    if (!score || !pv) return null;
    const index = Number(/\bmultipv (\d+)/.exec(raw)?.[1] ?? 1);
    this.lines.set(index, {
      score: score[1] === 'cp' ? { cp: Number(score[2]) } : { mate: Number(score[2]) },
      pv: pv[1].trim().split(/\s+/).slice(0, MAX_PV),
    });
    return null;
  }
}
