import { onlineApi } from './online.ts';
import { webApi } from './web.ts';
import type { Analysis, CoachState, Game, PositionEval, Progress, SyncStatus } from '../../shared/types.ts';

async function call<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("Le serveur local ne répond pas. Vérifie que « npm start » tourne toujours dans ton terminal.");
  }
  if (!res.ok) throw new Error(`Le serveur local a renvoyé une erreur (code ${res.status}).`);
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const localApi = {
  config: () => call<{ username: string }>('/config'),
  games: () => call<Game[]>('/games'),
  sync: () => call<SyncStatus>('/sync', 'POST'),
  syncStatus: () => call<SyncStatus>('/sync'),
  analyses: () => call<Analysis[]>('/analyses'),
  saveAnalysis: (a: Analysis) => call<void>(`/analyses/${a.gameId}`, 'PUT', a),
  lookupEvals: (keys: string[]) => call<Record<string, PositionEval>>('/evals/lookup', 'POST', { keys }),
  saveEvals: (entries: [string, PositionEval][]) => call<void>('/evals', 'POST', { entries }),
  coach: () => call<CoachState | null>('/coach'),
  saveCoach: (s: CoachState) => call<void>('/coach', 'PUT', s),
  progress: () => call<Record<string, Progress>>('/progress'),
  saveProgress: (key: string, p: Progress) => call<void>(`/progress/${encodeURIComponent(key)}`, 'PUT', p),
};

export type Api = typeof localApi;

/** Version hébergée : parties déjà analysées, livrées avec la page, sans serveur local. */
export const ONLINE = import.meta.env.MODE === 'online';
/** Version publique : chacun entre son pseudo, tout se passe dans le navigateur. */
export const WEB = import.meta.env.MODE === 'web';
export const api: Api = ONLINE ? onlineApi : WEB ? webApi : localApi;
