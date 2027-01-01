import fs from 'node:fs';
import path from 'node:path';
import type { Analysis, CoachState, PositionEval, Progress } from '../shared/types.ts';
import type { CachedMonth } from '../shared/sync.ts';

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch {
    return null; // absent ou abîmé : on fera comme s'il n'existait pas
  }
}

/** Écrit à côté puis renomme : une coupure ne laisse jamais un fichier à moitié écrit. */
function writeJson(file: string, data: unknown) {
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

export class Store {
  private readonly evals = new Map<string, PositionEval>();
  private readonly archives: string;
  private readonly analysesDir: string;
  private readonly evalsFile: string;
  private readonly progressFile: string;
  private readonly coachFile: string;
  private readonly progressData: Record<string, Progress>;

  constructor(root: string) {
    this.archives = path.join(root, 'archives');
    this.analysesDir = path.join(root, 'analyses');
    this.evalsFile = path.join(root, 'evals.jsonl');
    this.progressFile = path.join(root, 'progress.json');
    this.coachFile = path.join(root, 'coach.json');
    fs.mkdirSync(this.archives, { recursive: true });
    fs.mkdirSync(this.analysesDir, { recursive: true });
    this.progressData = readJson(this.progressFile) ?? {};
    if (fs.existsSync(this.evalsFile)) {
      for (const line of fs.readFileSync(this.evalsFile, 'utf8').split('\n')) {
        try {
          const [key, value] = JSON.parse(line) as [string, PositionEval];
          this.evals.set(key, value);
        } catch { /* ligne vide ou coupée */ }
      }
      // Garantit qu'un prochain ajout ne se colle pas à une ligne coupée.
      fs.appendFileSync(this.evalsFile, '\n');
    }
  }

  month(month: string): CachedMonth | null {
    return readJson(path.join(this.archives, `${month.replace('/', '-')}.json`));
  }
  saveMonth(data: CachedMonth) {
    writeJson(path.join(this.archives, `${data.month.replace('/', '-')}.json`), data);
  }
  months(): CachedMonth[] {
    return fs.readdirSync(this.archives).filter((f) => f.endsWith('.json')).sort()
      .map((f) => readJson<CachedMonth>(path.join(this.archives, f)))
      .filter((m): m is CachedMonth => m !== null);
  }

  analyses(): Analysis[] {
    return fs.readdirSync(this.analysesDir).filter((f) => f.endsWith('.json'))
      .map((f) => readJson<Analysis>(path.join(this.analysesDir, f)))
      .filter((a): a is Analysis => a !== null);
  }
  saveAnalysis(a: Analysis) {
    writeJson(path.join(this.analysesDir, `${a.gameId}.json`), a);
  }

  lookupEvals(keys: string[]): Record<string, PositionEval> {
    return Object.fromEntries(keys.flatMap((k) => {
      const hit = this.evals.get(k);
      return hit ? [[k, hit]] : [];
    }));
  }
  saveEvals(entries: [string, PositionEval][]) {
    const fresh = entries.filter(([k]) => !this.evals.has(k));
    if (!fresh.length) return;
    fs.appendFileSync(this.evalsFile, fresh.map((e) => JSON.stringify(e)).join('\n') + '\n');
    for (const [k, v] of fresh) this.evals.set(k, v);
  }

  coach(): CoachState | null { return readJson(this.coachFile); }
  saveCoach(s: CoachState) { writeJson(this.coachFile, s); }

  progress() { return this.progressData; }
  saveProgress(key: string, p: Progress) {
    this.progressData[key] = p;
    writeJson(this.progressFile, this.progressData);
  }
}
