/**
 * Prépare la version hébergée dans « online/ » : application + parties déjà analysées.
 *   npm run online             tous les mois
 *   npm run online -- --recent  seulement les mois encore ouverts (mise à jour)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { ChessComClient } from '../shared/chesscom.ts';
import { isMonthFinal } from '../shared/sync.ts';
import { normalizeGame } from '../shared/games.ts';
import type { Analysis, Game, PositionEval } from '../shared/types.ts';
import { analyzeGame, type EvalCache } from '../src/lib/analyze.ts';
import { OpeningBook } from '../src/lib/chess.ts';
import { makeDigest } from '../src/lib/digest.ts';
import { buildReview } from '../src/lib/review.ts';
import { NodeEngine } from './node-engine.ts';

if (fs.existsSync('.env')) process.loadEnvFile('.env');
const username = process.env.CHESSCOM_USERNAME?.trim();
if (!username) throw new Error('CHESSCOM_USERNAME manquant');
const depth = Number(process.env.DEPTH) || 14;

// À lire AVANT le build, qui vide le dossier : rien n'est recalculé pour les parties déjà connues.
const known = new Map<string, Analysis>();
if (fs.existsSync('online/data')) {
  for (const f of fs.readdirSync('online/data').filter((x) => /^\d/.test(x))) {
    const month = JSON.parse(fs.readFileSync(`online/data/${f}`, 'utf8')) as { analyses: Analysis[] };
    for (const a of month.analyses) if (a.depth === depth) known.set(a.gameId, a);
  }
}

execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', 'online'], { stdio: 'inherit' });
fs.mkdirSync('online/data', { recursive: true });
fs.mkdirSync('online/engine', { recursive: true });
const bin = path.join(path.dirname(createRequire(import.meta.url).resolve('stockfish/package.json')), 'bin');
for (const ext of ['js', 'wasm']) fs.copyFileSync(`${bin}/stockfish-19-lite-single.${ext}`, `online/engine/stockfish.${ext}`);

const client = new ChessComClient({ username, email: process.env.CONTACT_EMAIL?.trim() ?? '' });
const months = await client.archives();
const wanted = process.argv.includes('--recent')
  ? months.filter((m) => !isMonthFinal(m, Date.now() - 7 * 86_400_000)) // une semaine de marge pour ne rater aucune fin de mois
  : months;

const book = new OpeningBook(JSON.parse(fs.readFileSync('src/data/openings.json', 'utf8')));
const evals = new Map<string, PositionEval>();
const cache: EvalCache = {
  lookup: async (keys) => Object.fromEntries(keys.flatMap((k) => (evals.has(k) ? [[k, evals.get(k)!]] : []))),
  save: async (entries) => { for (const [k, v] of entries) evals.set(k, v); },
};
const engines = Array.from({ length: Math.min(8, Math.max(1, os.availableParallelism())) }, () => new NodeEngine());
try {
  for (const month of wanted) {
    const games = (await client.month(month)).map((r) => normalizeGame(r, username)).filter((g): g is Game => g !== null);
    const analyses: Analysis[] = [];
    for (const game of games.filter((g) => g.moveCount > 0)) {
      const analysis = known.get(game.id) ?? await analyzeGame({
        game, depth, engineId: 'sf19-lite', engines, cache, onProgress: () => {}, signal: new AbortController().signal,
      });
      analyses.push({ ...analysis, digest: makeDigest(buildReview(game, analysis, book)) });
    }
    fs.writeFileSync(`online/data/${month.replace('/', '-')}.json`, JSON.stringify({ games, analyses }));
    console.log(`${month} : ${games.length} parties, ${analyses.length} analysées`);
  }
} finally {
  engines.forEach((e) => e.close());
}
fs.writeFileSync('online/data/index.json', JSON.stringify({ username, months: months.map((m) => m.replace('/', '-')) }));
