import type { Analysis, CoachState, Game, PositionEval, Progress } from '../../shared/types.ts';
import type { Api } from './api.ts';

export interface OnlineIndex { username: string; months: string[] }
export interface OnlineMonth { games: Game[]; analyses: Analysis[] }

interface Doc { id: string; data(): unknown }
interface Db {
  collection(path: string): { get(): Promise<{ docs: Doc[] }> };
  doc(path: string): { get(): Promise<{ exists: boolean; data(): unknown }>; set(value: unknown): Promise<unknown> };
}
declare global {
  interface Window { claude?: { use(name: string): Promise<unknown> } }
}

async function file<T>(path: string): Promise<T> {
  const res = await fetch(new URL(`data/${path}`, document.baseURI));
  if (!res.ok) throw new Error('Tes parties ne se chargent pas. Recharge la page.');
  return res.json() as Promise<T>;
}

let index: Promise<OnlineIndex> | null = null;
let months: Promise<OnlineMonth[]> | null = null;
const getIndex = () => (index ??= file<OnlineIndex>('index.json'));
const getMonths = () => (months ??= getIndex().then((i) => Promise.all(i.months.map((m) => file<OnlineMonth>(`${m}.json`)))));

// La progression vit dans la base de la page : elle suit le compte d'un appareil à l'autre.
let db: Promise<Db | null> | null = null;
const getDb = () => (db ??= (window.claude?.use('db') ?? Promise.resolve(null)).then((d) => d as Db | null, () => null));
const timeout = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>((r) => { setTimeout(() => r(null), ms); })]);
const docId = (key: string) => key.replace(':', '_');

const evals = new Map<string, PositionEval>();
const idle = { running: false, done: 0, total: 0, message: '', error: null, lastSync: null };

export const onlineApi: Api = {
  config: async () => ({ username: (await getIndex()).username }),
  games: async () => (await getMonths()).flatMap((m) => m.games).sort((a, b) => b.endTime - a.endTime),
  sync: async () => idle,
  syncStatus: async () => idle,
  analyses: async () => (await getMonths()).flatMap((m) => m.analyses),
  saveAnalysis: async () => undefined,
  lookupEvals: async (keys) => Object.fromEntries(keys.flatMap((k) => (evals.has(k) ? [[k, evals.get(k)!]] : []))),
  saveEvals: async (entries) => { for (const [k, v] of entries) evals.set(k, v); },
  coach: async () => {
    const d = await timeout(getDb(), 8000);
    const snap = d && await timeout(d.doc('coach/state').get(), 8000);
    if (!snap) throw new Error("Ton entraînement ne s'est pas chargé, il ne sera pas enregistré. Recharge la page.");
    return snap.exists ? (snap.data() as CoachState) : null;
  },
  saveCoach: async (s) => {
    const d = await getDb();
    if (!d) throw new Error("Ton entraînement n'a pas pu être enregistré. Recharge la page.");
    await d.doc('coach/state').set(s);
  },
  progress: async () => {
    const read = getDb().then(async (d) => (d ? (await d.collection('progress').get()).docs : null)).catch(() => null);
    const docs = await timeout(read, 5000);
    return Object.fromEntries((docs ?? []).map((d) => [d.id.replace('_', ':'), d.data() as Progress]));
  },
  saveProgress: async (key, p) => {
    const d = await getDb();
    if (!d) throw new Error("Ta progression n'a pas pu être enregistrée. Connecte-toi à Claude puis recharge la page.");
    await d.doc(`progress/${docId(key)}`).set(p);
  },
};
