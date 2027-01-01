import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import express from 'express';
import { normalizeGame } from '../shared/games.ts';
import type { Analysis, CoachState, Game, PositionEval, Progress } from '../shared/types.ts';
import { Store } from './store.ts';
import { Syncer } from '../shared/sync.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (fs.existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));

const username = process.env.CHESSCOM_USERNAME?.trim() ?? '';
const email = process.env.CONTACT_EMAIL?.trim() ?? '';
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST?.trim() || '127.0.0.1';
if (!username) {
  console.error('\n  Il manque ton pseudo : copie .env.example en .env, puis complète CHESSCOM_USERNAME.\n');
  process.exit(1);
}
if (!email) console.warn('\n  Conseil : ajoute ton email dans .env (CONTACT_EMAIL), Chess.com le recommande.\n');

const store = new Store(path.resolve(root, process.env.DATA_DIR ?? 'data'));
const syncer = new Syncer(store, { username, email });
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '10mb' }));

app.get('/api/config', (_req, res) => { res.json({ username }); });

app.get('/api/games', (_req, res) => {
  const games = new Map<string, Game>();
  for (const { games: raws } of store.months()) {
    for (const raw of raws) {
      const g = normalizeGame(raw, username);
      if (g) games.set(g.id, g);
    }
  }
  res.json([...games.values()].sort((a, b) => b.endTime - a.endTime));
});

app.get('/api/sync', (_req, res) => { res.json(syncer.status); });
app.post('/api/sync', (_req, res) => {
  void syncer.run();
  res.status(202).json(syncer.status);
});

app.get('/api/analyses', (_req, res) => { res.json(store.analyses()); });
app.put('/api/analyses/:id', (req, res) => {
  const a = req.body as Analysis;
  if (!/^[\w-]+$/.test(req.params.id) || a?.gameId !== req.params.id || !Array.isArray(a.evals)) {
    res.status(400).json({ error: 'Analyse invalide' });
    return;
  }
  store.saveAnalysis(a);
  res.status(204).end();
});

app.post('/api/evals/lookup', (req, res) => {
  const { keys } = req.body as { keys: string[] };
  if (!Array.isArray(keys)) { res.status(400).end(); return; }
  res.json(store.lookupEvals(keys));
});
app.post('/api/evals', (req, res) => {
  const { entries } = req.body as { entries: [string, PositionEval][] };
  if (!Array.isArray(entries)) { res.status(400).end(); return; }
  store.saveEvals(entries);
  res.status(204).end();
});

app.get('/api/progress', (_req, res) => { res.json(store.progress()); });
app.put('/api/progress/:key', (req, res) => {
  store.saveProgress(req.params.key, req.body as Progress);
  res.status(204).end();
});
app.get('/api/coach', (_req, res) => { res.json(store.coach()); });
app.put('/api/coach', (req, res) => {
  store.saveCoach(req.body as CoachState);
  res.status(204).end();
});
app.use('/api', (_req, res) => { res.status(404).json({ error: 'Adresse inconnue' }); });

// Le moteur : version « lite » mono-thread, servie telle quelle depuis le paquet npm.
const engineDir = path.join(path.dirname(createRequire(import.meta.url).resolve('stockfish/package.json')), 'bin');
for (const ext of ['js', 'wasm']) {
  app.get(`/engine/stockfish.${ext}`, (_req, res) => {
    res.sendFile(path.join(engineDir, `stockfish-19-lite-single.${ext}`));
  });
}

if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite');
  const vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(root, 'dist')));
}

const server = app.listen(port, host, () => {
  console.log(`\n  Contrecoup est prêt : http://localhost:${port}\n  (Ctrl+C pour arrêter)\n`);
});
server.on('error', (e: NodeJS.ErrnoException) => {
  console.error(e.code === 'EADDRINUSE'
    ? `\n  Le port ${port} est déjà utilisé. Change PORT dans .env (par exemple 3001).\n`
    : e);
  process.exit(1);
});
