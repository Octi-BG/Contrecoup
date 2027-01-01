import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Analysis, CoachState, DayCount, Digest, Game, Progress, SyncStatus } from '../shared/types.ts';
import { analyzeGame, type EvalCache } from './lib/analyze.ts';
import { api, ONLINE, WEB } from './lib/api.ts';
import { loadBook, type OpeningBook } from './lib/chess.ts';
import { Engine, ENGINE_ID } from './lib/engine.ts';
import { DIGEST_VERSION, makeDigest } from './lib/digest.ts';
import { buildReview, type Review } from './lib/review.ts';
import { dayKey, dayOf, emptyCoach } from './lib/training.ts';

export const DEPTHS = [10, 12, 14, 16, 18, 20];
const DEFAULT_DEPTH = 14;

export interface Job { id: string; done: number; total: number }

interface AppState {
  ready: boolean;
  username: string;
  games: Game[];
  error: string | null;
  dismissError: () => void;
  sync: SyncStatus | null;
  startSync: () => void;
  depth: number;
  setDepth: (d: number) => void;
  job: Job | null;
  queue: string[];
  enqueue: (ids: string[]) => void;
  cancel: (id?: string) => void;
  analysisOf: (id: string) => Analysis | undefined;
  /** Revue calculée à partir de l'analyse enregistrée, ou null si la partie n'est pas analysée. */
  reviewOf: (game: Game) => Review | null;
  /** Résumé léger de l'analyse, ou null si la partie n'est pas analysée. */
  digestOf: (game: Game) => Digest | null;
  coach: CoachState;
  updateCoach: (change: (s: CoachState) => CoachState, count?: keyof DayCount) => void;
  progress: Record<string, Progress>;
  recordTry: (key: string, solved: boolean) => void;
}

const Context = createContext<AppState | null>(null);
export function useApp(): AppState {
  const s = useContext(Context);
  if (!s) throw new Error('AppProvider manquant');
  return s;
}

/** Parties plus récentes que la dernière analysée, au plus cinq. */
export function freshGames(games: Game[], analysed: (id: string) => boolean): string[] {
  const last = games.find((g) => analysed(g.id))?.endTime ?? 0;
  return games.filter((g) => g.moveCount >= 10 && g.endTime > last).slice(0, 5).map((g) => g.id);
}

const evalCache: EvalCache = { lookup: api.lookupEvals, save: api.saveEvals };
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

function initialDepth(): number {
  const saved = Number(localStorage.getItem('depth'));
  return DEPTHS.includes(saved) ? saved : DEFAULT_DEPTH;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [username, setUsername] = useState('');
  const [games, setGames] = useState<Game[]>([]);
  const [analyses, setAnalyses] = useState<Map<string, Analysis>>(new Map());
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [coach, setCoach] = useState<CoachState>(emptyCoach);
  const coachRef = useRef(coach);
  const coachLoaded = useRef(false);
  const saving = useRef<{ busy: boolean; dirty: boolean }>({ busy: false, dirty: false });
  const [book, setBook] = useState<OpeningBook | null>(null);
  const [sync, setSync] = useState<SyncStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [depth, setDepthState] = useState(initialDepth);
  const [queue, setQueue] = useState<string[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const current = useRef<{ id: string; stop: AbortController } | null>(null);
  const engines = useRef<Engine[]>([]);

  const syncing = useRef(false);
  const lastSync = useRef(0);
  /** `quiet` : vérification automatique, sans message d'erreur si le réseau manque. */
  const runSync = useCallback(async (quiet: boolean) => {
    if (syncing.current) return;
    syncing.current = true;
    lastSync.current = Date.now();
    const show = (s: SyncStatus) => setSync(quiet && s.error ? { ...s, error: null } : s);
    const refresh = async () => {
      const next = await api.games();
      setGames((old) => (old.length === next.length && old[0]?.id === next[0]?.id ? old : next));
    };
    try {
      let status = await api.sync();
      show(status);
      let seen = 0;
      while (status.running) {
        await new Promise((r) => setTimeout(r, 600));
        status = await api.syncStatus();
        show(status);
        if (status.done !== seen) { seen = status.done; await refresh(); }
      }
      await refresh();
    } catch (e) {
      setSync((s) => (s ? { ...s, running: false } : s));
      if (!quiet) setError(messageOf(e));
    } finally { syncing.current = false; }
  }, []);
  const startSync = useCallback(() => { void runSync(false); }, [runSync]);

  // Une appli installée n'est pas relancée quand on y revient : on revérifie à chaque retour, puis régulièrement.
  useEffect(() => {
    if (ONLINE) return;
    const check = (minAge: number) => {
      if (document.visibilityState === 'visible' && Date.now() - lastSync.current > minAge) void runSync(true);
    };
    const back = () => check(15_000);
    const timer = setInterval(() => check(110_000), 20_000);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    window.addEventListener('online', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('pageshow', back);
      window.removeEventListener('online', back);
    };
  }, [runSync]);

  useEffect(() => {
    void (async () => {
      try {
        const [config, g, a, p, b] = await Promise.all([api.config(), api.games(), api.analyses(), api.progress(), loadBook()]);
        setUsername(config.username);
        setGames(g);
        setAnalyses(new Map(a.map((x) => [x.gameId, x])));
        setProgress(p);
        setBook(b);
        setReady(true);
        api.coach().then((c) => {
          coachLoaded.current = true;
          if (c) { coachRef.current = { ...emptyCoach(), ...c }; setCoach(coachRef.current); }
        }, (e) => setError(messageOf(e)));
        if (!ONLINE) startSync();
      } catch (e) {
        setError(messageOf(e));
        setReady(true);
      }
    })();
  }, [startSync]);

  // File d'attente : une partie à la fois, positions réparties sur quelques moteurs.
  useEffect(() => {
    if (current.current) return;
    const id = queue[0];
    if (!id) {
      engines.current.forEach((e) => e.dispose());
      engines.current = [];
      return;
    }
    const game = games.find((g) => g.id === id);
    if (!game) { setQueue((q) => q.filter((x) => x !== id)); return; }

    if (!engines.current.length) {
      const count = Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
      engines.current = Array.from({ length: count }, () => new Engine());
    }
    const stop = new AbortController();
    current.current = { id, stop };
    setJob({ id, done: 0, total: 0 });
    void (async () => {
      try {
        const analysis = await analyzeGame({
          game, depth, engineId: ENGINE_ID, engines: engines.current, cache: evalCache, signal: stop.signal,
          onProgress: (done, total) => { if (!stop.signal.aborted) setJob({ id, done, total }); },
        });
        if (book) analysis.digest = makeDigest(buildReview(game, analysis, book));
        await api.saveAnalysis(analysis);
        setAnalyses((m) => new Map(m).set(id, analysis));
      } catch (e) {
        if (!stop.signal.aborted) {
          setError(`L'analyse contre ${game.opponent.username} s'est arrêtée : ${messageOf(e)}`);
          stop.abort(); // arrête aussi les autres moteurs de la même partie
        }
      } finally {
        current.current = null;
        setJob(null);
        // Nouveau tableau à chaque fois : relance cet effet même si la file n'a pas changé.
        setQueue((q) => q.filter((x) => x !== id));
      }
    })();
  }, [queue, games, depth, book]);

  // Version publique : les nouvelles parties sont analysées d'office (cinq au plus), une seule fois chacune.
  const proposed = useRef(new Set<string>());
  useEffect(() => {
    if (!WEB || !ready || !sync || sync.running) return;
    const fresh = freshGames(games, (id) => analyses.has(id)).filter((id) => !proposed.current.has(id));
    if (!fresh.length) return;
    fresh.forEach((id) => proposed.current.add(id));
    setQueue((q) => [...fresh.filter((id) => !q.includes(id)), ...q]);
  }, [ready, sync, games, analyses]);

  const enqueue = useCallback((ids: string[]) => {
    setQueue((q) => [...q, ...ids.filter((id) => !q.includes(id))]);
  }, []);
  const cancel = useCallback((id?: string) => {
    if (!id || current.current?.id === id) current.current?.stop.abort();
    setQueue((q) => (id ? q.filter((x) => x !== id) : []));
  }, []);
  const setDepth = useCallback((d: number) => {
    localStorage.setItem('depth', String(d));
    setDepthState(d);
  }, []);
  const recordTry = useCallback((key: string, solved: boolean) => {
    const old = progress[key];
    const next = { tries: (old?.tries ?? 0) + 1, solved: solved || (old?.solved ?? false), lastAt: Date.now() };
    setProgress((all) => ({ ...all, [key]: next }));
    api.saveProgress(key, next).catch((e) => setError(messageOf(e)));
  }, [progress]);

  /** Un seul enregistrement à la fois ; s'il y a eu du nouveau entre-temps, on renvoie la dernière version. */
  const flushCoach = useCallback(async () => {
    const s = saving.current;
    s.dirty = true;
    if (s.busy) return;
    s.busy = true;
    try {
      while (s.dirty) { s.dirty = false; await api.saveCoach(coachRef.current); }
    } catch (e) { setError(messageOf(e)); } finally { s.busy = false; }
  }, []);
  const updateCoach = useCallback((change: (s: CoachState) => CoachState, count?: keyof DayCount) => {
    let next = change(coachRef.current);
    if (count) {
      const day = dayOf(next);
      next = { ...next, days: { ...next.days, [dayKey()]: { ...day, [count]: day[count] + 1 } } };
    }
    coachRef.current = next;
    setCoach(next);
    // Jamais d'écriture avant d'avoir lu ce qui existe : on effacerait l'historique.
    if (coachLoaded.current) void flushCoach();
  }, [flushCoach]);

  const reviews = useRef(new WeakMap<Analysis, Review | null>());
  const reviewOf = useCallback((game: Game): Review | null => {
    const analysis = analyses.get(game.id);
    if (!analysis || !book) return null;
    let review = reviews.current.get(analysis);
    if (review === undefined) {
      try { review = buildReview(game, analysis, book); } catch (e) { console.error(e); review = null; }
      reviews.current.set(analysis, review);
    }
    return review;
  }, [analyses, book]);

  const digests = useRef(new WeakMap<Analysis, Digest | null>());
  const digestOf = useCallback((game: Game): Digest | null => {
    const analysis = analyses.get(game.id);
    if (!analysis) return null;
    if (analysis.digest?.v === DIGEST_VERSION) return analysis.digest;
    let d = digests.current.get(analysis);
    if (d === undefined) {
      const review = reviewOf(game);
      if (!review) return null;
      d = makeDigest(review);
      digests.current.set(analysis, d);
    }
    return d;
  }, [analyses, reviewOf]);

  const value = useMemo<AppState>(() => ({
    ready, username, games, error, dismissError: () => setError(null), sync, startSync, depth, setDepth,
    job, queue, enqueue, cancel, analysisOf: (id) => analyses.get(id), reviewOf, digestOf, coach, updateCoach, progress, recordTry,
  }), [ready, username, games, error, sync, startSync, depth, setDepth, job, queue, enqueue, cancel, analyses, reviewOf, digestOf, coach, updateCoach, progress, recordTry]);
  return <Context value={value}>{children}</Context>;
}
