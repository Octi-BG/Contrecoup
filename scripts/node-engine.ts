import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createInterface } from 'node:readline';
import type { PositionEval } from '../shared/types.ts';
import type { Evaluator } from '../src/lib/analyze.ts';
import { SearchParser } from '../src/lib/uci.ts';

/** Le même Stockfish que dans le navigateur, lancé par Node. */
export class NodeEngine implements Evaluator {
  private readonly proc: ChildProcessWithoutNullStreams;
  private onLine: (l: string) => void = () => {};
  constructor() {
    const dir = path.dirname(createRequire(import.meta.url).resolve('stockfish/package.json'));
    this.proc = spawn(process.execPath, [path.join(dir, 'bin/stockfish-19-lite-single.js')]);
    createInterface({ input: this.proc.stdout }).on('line', (l) => this.onLine(l));
    this.proc.stdin.write('uci\nsetoption name MultiPV value 2\n');
  }
  evaluate(fen: string, depth: number): Promise<PositionEval> {
    const parser = new SearchParser();
    return new Promise((resolve) => {
      this.onLine = (l) => { const r = parser.push(l); if (r) resolve(r); };
      this.proc.stdin.write(`position fen ${fen}\ngo depth ${depth}\n`);
    });
  }
  close() { this.proc.kill(); }
}
