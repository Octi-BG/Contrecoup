import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countMoves, normalizeGame, type RawGame } from '../shared/games.ts';
import { openingFromUrl } from '../shared/openings.ts';
import { ChessComClient } from '../shared/chesscom.ts';
import { Store } from '../server/store.ts';
import { isMonthFinal, Syncer } from '../shared/sync.ts';

const json = (body: unknown, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const client = (fetchFn: unknown, sleep = vi.fn(async () => {})) => ({
  sleep,
  client: new ChessComClient({ username: 'Testeur', email: 'moi@example.com', fetchFn: fetchFn as typeof fetch, sleep }),
});

const raw = (over: Partial<RawGame> = {}): RawGame => ({
  url: 'https://www.chess.com/game/live/1', uuid: 'abc-1', rules: 'chess', time_class: 'rapid', time_control: '600',
  end_time: 1_700_000_000, eco: 'https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.O-O',
  pgn: '[Result "0-1"]\n[ECO "C55"]\n\n1. e4 {[%clk 0:09:51.6]} 1... e5 {[%clk 0:09:57.6]} 2. Nf3 {[%clk 0:09:47.4]} 0-1\n',
  white: { username: 'Autre', rating: 400, result: 'resigned' },
  black: { username: 'TESTEUR', rating: 410, result: 'win' },
  ...over,
});

describe('client Chess.com', () => {
  it('envoie le User-Agent avec pseudo et email', async () => {
    const f = vi.fn(async (_u: string, _o: RequestInit) => json({ archives: ['https://api.chess.com/pub/player/x/games/2025/04'] }));
    expect(await client(f).client.archives()).toEqual(['2025/04']);
    expect(f.mock.calls[0][1].headers).toMatchObject({ 'User-Agent': 'Testeur-review/1.0 (username: Testeur; contact: moi@example.com)' });
  });

  it('attend puis réessaie après un 429, en respectant Retry-After', async () => {
    const f = vi.fn().mockResolvedValueOnce(json({}, 429, { 'retry-after': '7' })).mockResolvedValueOnce(json({ games: [raw()] }));
    const c = client(f);
    expect(await c.client.month('2025/04')).toHaveLength(1);
    expect(c.sleep).toHaveBeenCalledWith(7000);
  });

  it('abandonne avec un message clair si les 429 continuent', async () => {
    const c = client(vi.fn(async () => json({}, 429)));
    await expect(c.client.month('2025/04')).rejects.toThrow(/ralentir/);
  });

  it('404 : joueur introuvable, mais mois vide', async () => {
    const f = vi.fn(async () => json({}, 404));
    await expect(client(f).client.archives()).rejects.toThrow(/introuvable/);
    expect(await client(f).client.month('2025/04')).toEqual([]);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('ne lance jamais deux requêtes en même temps', async () => {
    let active = 0, max = 0;
    const f = async () => {
      max = Math.max(max, ++active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return json({ games: [] });
    };
    const c = client(f).client;
    await Promise.all(['2025/01', '2025/02', '2025/03'].map((m) => c.month(m)));
    expect(max).toBe(1);
  });
});

describe('cache et synchronisation', () => {
  let dir: string;
  beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'contrecoup-')); });
  afterEach(() => { rmSync(dir, { recursive: true }); });

  it('ne retélécharge que le mois en cours', async () => {
    const f = vi.fn(async (u: string) => u.endsWith('archives')
      ? json({ archives: ['a/games/2025/03', 'a/games/2025/04'] })
      : json({ games: [raw()] }));
    const store = new Store(dir);
    const sync = new Syncer(store, { username: 't', email: '', fetchFn: f as unknown as typeof fetch }, () => Date.UTC(2025, 3, 20));
    await sync.run();
    expect(f).toHaveBeenCalledTimes(3);
    await sync.run();
    expect(f).toHaveBeenCalledTimes(5);
    expect(f.mock.calls[4][0]).toContain('2025/04');
    expect(sync.status).toMatchObject({ running: false, error: null, done: 2 });
  });

  it('un mois téléchargé avant sa fin n’est pas définitif', () => {
    expect(isMonthFinal('2025/04', Date.UTC(2025, 3, 30))).toBe(false);
    expect(isMonthFinal('2025/04', Date.UTC(2025, 4, 3))).toBe(true);
    expect(isMonthFinal('2025/12', Date.UTC(2025, 11, 31))).toBe(false);
  });

  it('retrouve les évaluations après un redémarrage', () => {
    const e = { lines: [{ score: { cp: 12 }, pv: ['e2e4'] }] };
    new Store(dir).saveEvals([['k', e]]);
    expect(new Store(dir).lookupEvals(['k', 'absent'])).toEqual({ k: e });
  });
});

describe('nettoyage des parties', () => {
  it('se place du côté du joueur, sans tenir compte des majuscules', () => {
    expect(normalizeGame(raw(), 'testeur')).toMatchObject({
      id: 'abc-1', color: 'b', outcome: 'win', ending: 'abandon', opening: 'Partie italienne', eco: 'C55', moveCount: 2,
    });
  });
  it('reconnaît nulles et défaites', () => {
    const pat = raw({ white: { username: 'a', rating: 1, result: 'stalemate' }, black: { username: 'testeur', rating: 1, result: 'stalemate' } });
    expect(normalizeGame(pat, 'testeur')).toMatchObject({ outcome: 'draw', ending: 'pat' });
    const mat = raw({ white: { username: 'a', rating: 1, result: 'win' }, black: { username: 'testeur', rating: 1, result: 'checkmated' } });
    expect(normalizeGame(mat, 'testeur')).toMatchObject({ outcome: 'loss', ending: 'échec et mat' });
  });
  it('ignore variantes, positions de départ modifiées et parties en cours', () => {
    expect(normalizeGame(raw({ rules: 'chess960' }), 'testeur')).toBeNull();
    expect(normalizeGame(raw({ initial_setup: '8/8/8/8/8/8/8/K6k w - - 0 1' }), 'testeur')).toBeNull();
    expect(normalizeGame(raw({ end_time: undefined }), 'testeur')).toBeNull();
  });
  it('compte les coups malgré les pendules', () => expect(countMoves(raw().pgn!)).toBe(2));
  it('traduit les ouvertures', () => {
    expect(openingFromUrl('https://x/openings/French-Defense-Knight-Variation-2...d5').family).toBe('Défense française');
    expect(openingFromUrl('https://x/openings/Undefined').family).toBe('Ouverture libre');
  });
});

describe('version publique', () => {
  it('sans email, ne fixe aucun en-tête ; s’arrête aux mois récents une fois le plafond atteint', async () => {
    const seen: [string, RequestInit | undefined][] = [];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      seen.push([url, init]);
      const months = ['2024/01', '2024/02', '2024/03'].map((m) => `https://api.chess.com/pub/player/x/games/${m}`);
      return new Response(JSON.stringify(url.endsWith('archives') ? { archives: months } : { games: [{}, {}] }));
    }) as unknown as typeof fetch;
    const saved: string[] = [];
    const syncer = new Syncer({ months: async () => [], month: async () => null, saveMonth: async (m) => { saved.push(m.month); } }, { username: 'x', fetchFn, maxGames: 3 });
    await syncer.run();
    expect(syncer.status.error).toBeNull();
    expect(saved).toEqual(['2024/03', '2024/02']);
    expect(seen.every(([, init]) => Object.keys(init?.headers ?? {}).length === 0)).toBe(true);
  });
});
