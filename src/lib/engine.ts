import type { PositionEval } from '../../shared/types.ts';
import { SearchParser } from './uci.ts';

export const ENGINE_ID = 'sf19-lite';

/** Un Stockfish dans un Web Worker. Les demandes sont traitées une par une. */
export class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private onLine: ((line: string) => void) | null = null;
  private onError: ((e: Error) => void) | null = null;

  evaluate(fen: string, depth: number): Promise<PositionEval> {
    const run = this.queue.then(async () => {
      await this.start();
      return this.search(fen, depth);
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.onError?.(new Error('Moteur arrêté'));
  }

  private start(): Promise<void> {
    this.ready ??= (async () => {
      const worker = new Worker(new URL('engine/stockfish.js', document.baseURI));
      this.worker = worker;
      worker.onmessage = (e: MessageEvent) => { if (typeof e.data === 'string') this.onLine?.(e.data); };
      worker.onerror = (e) => {
        e.preventDefault();
        this.onError?.(new Error(e.message || "Le moteur d'analyse s'est arrêté."));
        this.dispose();
      };
      await this.command('uci', 'uciok', 30_000);
      worker.postMessage('setoption name Hash value 32');
      worker.postMessage('setoption name MultiPV value 2');
      await this.command('isready', 'readyok', 30_000);
    })();
    this.ready.catch(() => { this.ready = null; });
    return this.ready;
  }

  private command(cmd: string, until: string, timeout: number): Promise<void> {
    return this.listen(timeout, (line) => (line.startsWith(until) ? true : null), cmd).then(() => undefined);
  }

  private search(fen: string, depth: number): Promise<PositionEval> {
    const parser = new SearchParser();
    return this.listen(180_000, (line) => parser.push(line), `position fen ${fen}`, `go depth ${depth}`);
  }

  private listen<T>(timeout: number, read: (line: string) => T | null, ...commands: string[]): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const finish = () => { clearTimeout(timer); this.onLine = null; this.onError = null; };
      const fail = (e: Error) => { finish(); reject(e); };
      const timer = setTimeout(() => { fail(new Error('Le moteur ne répond plus.')); this.dispose(); }, timeout);
      this.onError = fail;
      this.onLine = (line) => {
        const result = read(line);
        if (result !== null) { finish(); resolve(result); }
      };
      for (const c of commands) this.worker?.postMessage(c);
    });
  }
}
