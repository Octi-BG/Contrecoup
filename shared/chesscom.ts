import type { RawGame } from './games.ts';

const API = 'https://api.chess.com/pub/player';

export class ChessComError extends Error {}

export interface ClientOptions {
  username: string;
  /** Absent dans un navigateur, qui n'a pas le droit de choisir son User-Agent. */
  email?: string;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  onWait?: (seconds: number) => void;
}

export function userAgent(username: string, email: string): string {
  const contact = email ? `; contact: ${email}` : '';
  return `${username}-review/1.0 (username: ${username}${contact})`;
}

/** Client Chess.com : une requête à la fois, avec attente et reprise en cas de 429. */
export class ChessComClient {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly fetchFn: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly opts: ClientOptions) {
    this.fetchFn = opts.fetchFn ?? ((...args) => fetch(...args));
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  /** Mois disponibles, au format « AAAA/MM », du plus ancien au plus récent. */
  async archives(): Promise<string[]> {
    const data = await this.get<{ archives: string[] }>('/games/archives');
    if (!data) {
      throw new ChessComError(`Le joueur « ${this.opts.username} » est introuvable sur Chess.com. Vérifie le pseudo.`);
    }
    return data.archives.map((u) => u.split('/').slice(-2).join('/')).filter((m) => /^\d{4}\/\d{2}$/.test(m));
  }

  /** Parties d'un mois. Un mois introuvable (404) est simplement vide. */
  async month(month: string): Promise<RawGame[]> {
    return (await this.get<{ games: RawGame[] }>(`/games/${month}`))?.games ?? [];
  }

  private get<T>(path: string): Promise<T | null> {
    const run = this.queue.then(() => this.request<T>(path));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async request<T>(path: string): Promise<T | null> {
    const url = `${API}/${encodeURIComponent(this.opts.username.toLowerCase())}${path}`;
    const maxTries = 6;
    for (let attempt = 1; ; attempt++) {
      let res: Response | null = null;
      try {
        res = await this.fetchFn(url, {
          cache: 'no-cache', // une partie finie à l'instant doit apparaître
          headers: this.opts.email === undefined ? {} : { 'User-Agent': userAgent(this.opts.username, this.opts.email), Accept: 'application/json' },
          signal: AbortSignal.timeout(30_000),
        });
        if (res.ok) return (await res.json()) as T;
      } catch {
        res = null; // réseau coupé, délai dépassé ou réponse illisible
      }
      if (res?.status === 404 || res?.status === 410) return null;

      const retryable = !res || res.ok || res.status === 429 || res.status >= 500;
      const limit = res?.status === 429 ? maxTries : 3;
      if (!retryable || attempt >= limit) {
        if (!res || res.ok) throw new ChessComError('Chess.com ne répond pas. Vérifie ta connexion, coupe ton VPN si tu en as un, puis réessaie.');
        if (res.status === 429) throw new ChessComError('Chess.com demande de ralentir. Réessaie dans quelques minutes.');
        throw new ChessComError(`Chess.com a répondu avec une erreur (code ${res.status}).`);
      }
      const asked = Number(res?.headers.get('retry-after'));
      const seconds = res?.status === 429
        ? (asked > 0 ? Math.min(asked, 120) : Math.min(5 * 2 ** (attempt - 1), 60))
        : attempt * 2;
      this.opts.onWait?.(seconds);
      await this.sleep(seconds * 1000);
    }
  }
}
