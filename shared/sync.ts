import type { RawGame } from './games.ts';
import type { SyncStatus } from './types.ts';
import { ChessComClient, ChessComError, type ClientOptions } from './chesscom.ts';

export interface CachedMonth { month: string; fetchedAt: number; games: RawGame[] }

type Maybe<T> = T | Promise<T>;
/** Fichiers sur l'ordinateur, ou base du navigateur. */
export interface MonthStore {
  months(): Maybe<CachedMonth[]>;
  month(month: string): Maybe<CachedMonth | null>;
  saveMonth(m: CachedMonth): Maybe<void>;
}

/** Un mois est définitif s'il a été téléchargé au moins un jour après sa fin. */
export function isMonthFinal(month: string, fetchedAt: number): boolean {
  const [y, m] = month.split('/').map(Number);
  return fetchedAt > Date.UTC(y, m, 1) + 86_400_000;
}

/** Télécharge les mois manquants, un par un. Une seule synchronisation à la fois. */
export class Syncer {
  readonly status: SyncStatus = { running: false, done: 0, total: 0, message: '', error: null, lastSync: null };
  private readonly client: ChessComClient;

  constructor(private readonly store: MonthStore, private readonly opts: ClientOptions & { maxGames?: number }, private readonly now = Date.now) {
    this.client = new ChessComClient({
      ...opts,
      onWait: (s) => { this.status.message = `Chess.com demande une pause, reprise dans ${s} s…`; },
    });
  }

  async run(): Promise<void> {
    if (this.status.running) return;
    Object.assign(this.status, { running: true, done: 0, total: 0, error: null, message: 'Recherche de tes parties…' });
    try {
      const dates = (await this.store.months()).map((m) => m.fetchedAt);
      if (dates.length) this.status.lastSync = Math.max(...dates);
      const months = (await this.client.archives()).reverse(); // les plus récentes d'abord
      this.status.total = months.length;
      let count = 0;
      for (const month of months) {
        if (count >= (this.opts.maxGames ?? Infinity)) break;
        const cached = await this.store.month(month);
        if (!cached || !isMonthFinal(month, cached.fetchedAt)) {
          this.status.message = `Téléchargement de ${month.split('/').reverse().join('/')}…`;
          const games = await this.client.month(month);
          await this.store.saveMonth({ month, fetchedAt: this.now(), games });
          count += games.length;
        } else count += cached.games.length;
        this.status.done++;
      }
      this.status.lastSync = this.now();
      this.status.message = 'Parties à jour';
    } catch (e) {
      console.error('Synchronisation interrompue :', e);
      this.status.error = e instanceof ChessComError ? e.message : 'Erreur inattendue pendant la récupération des parties.';
      this.status.message = '';
    } finally {
      this.status.running = false;
    }
  }
}
