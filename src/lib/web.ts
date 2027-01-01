import { normalizeGame } from '../../shared/games.ts';
import { Syncer, type CachedMonth } from '../../shared/sync.ts';
import type { Analysis, CoachState, Game, PositionEval, Progress } from '../../shared/types.ts';
import type { Api } from './api.ts';
import { BrowserDb } from './idb.ts';

/** Version publique : le navigateur interroge Chess.com lui-même et garde tout sur l'appareil. */
const USER = 'pseudo';
/** Au-delà, on s'arrête aux mois les plus récents : largement assez pour progresser, et ça reste rapide. */
const MAX_GAMES = 400;

export const savedPlayer = () => localStorage.getItem(USER) ?? '';
export function choosePlayer(name: string) {
  if (name) localStorage.setItem(USER, name); else localStorage.removeItem(USER);
  location.hash = '';
  location.reload();
}

export async function playerExists(name: string): Promise<boolean> {
  let res: Response;
  try {
    res = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}`, { signal: AbortSignal.timeout(20_000) });
  } catch {
    throw new Error('Chess.com ne répond pas. Vérifie ta connexion, coupe ton VPN si tu en as un, puis réessaie.');
  }
  if (res.status === 404 || res.status === 410) return false;
  if (!res.ok) throw new Error('Chess.com ne répond pas bien pour le moment. Réessaie dans une minute.');
  return true;
}

const username = savedPlayer();
const db = new BrowserDb(`contrecoup-${username.toLowerCase()}`);
const syncer = new Syncer({
  months: async () => (await db.entries<CachedMonth>('months')).map(([, m]) => m),
  month: async (m) => (await db.get<CachedMonth>('months', m)) ?? null,
  saveMonth: (m) => db.put('months', [[m.month, m]]),
}, { username, maxGames: MAX_GAMES });

export const webApi: Api = {
  config: async () => ({ username }),
  games: async () => {
    const games = new Map<string, Game>();
    for (const [, m] of await db.entries<CachedMonth>('months')) {
      for (const raw of m.games) {
        const g = normalizeGame(raw, username);
        if (g) games.set(g.id, g);
      }
    }
    return [...games.values()].sort((a, b) => b.endTime - a.endTime);
  },
  sync: async () => { void syncer.run(); return { ...syncer.status }; },
  syncStatus: async () => ({ ...syncer.status }),
  analyses: async () => (await db.entries<Analysis>('analyses')).map(([, a]) => a),
  saveAnalysis: (a) => db.put('analyses', [[a.gameId, a]]),
  lookupEvals: async (keys) => {
    const found = await db.getMany<PositionEval>('evals', keys);
    return Object.fromEntries(keys.flatMap((k, i) => (found[i] ? [[k, found[i]]] : [])));
  },
  saveEvals: (entries) => db.put('evals', entries),
  coach: async () => (await db.get<CoachState>('misc', 'coach')) ?? null,
  saveCoach: (s) => db.put('misc', [['coach', s]]),
  progress: async () => Object.fromEntries(await db.entries<Progress>('progress')),
  saveProgress: (key, p) => db.put('progress', [[key, p]]),
};
