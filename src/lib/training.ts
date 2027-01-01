import { Chess, type Square } from 'chess.js';
import type { CoachState, DayCount } from '../../shared/types.ts';
import { captureGain } from './explain.ts';
import { other } from './chess.ts';

export interface Puzzle { id: string; fen: string; moves: string[]; rating: number; theme: string; middlegame: boolean }
type Row = [string, string, string, number, string, number];

let bank: Promise<Puzzle[]> | null = null;
export const loadPuzzles = (): Promise<Puzzle[]> => (bank ??= import('../data/puzzles.json').then((m) =>
  (m.default as unknown as Row[]).map(([id, fen, moves, rating, theme, mid]) => ({ id, fen, moves: moves.split(' '), rating, theme, middlegame: mid === 1 }))));

/** Nom du thème, et ce qu'il faut en retenir une fois le puzzle fini. */
export const THEMES: Record<string, { label: string; tip: string }> = {
  hangingPiece: { label: 'Pièce à prendre', tip: "Une pièce adverse n'était pas assez défendue. À chaque coup, regarde d'abord ce que tu peux prendre." },
  fork: { label: 'Fourchette', tip: 'Une seule pièce en attaque deux à la fois. Méfie-toi surtout des cavaliers, et sers-toi des tiens.' },
  pin: { label: 'Clouage', tip: 'La pièce clouée ne peut pas bouger sans exposer une pièce plus importante derrière elle.' },
  skewer: { label: 'Enfilade', tip: 'Tu attaques une grosse pièce, elle s’écarte, et tu prends celle qui était derrière.' },
  discoveredAttack: { label: 'Attaque à la découverte', tip: 'En bougeant une pièce, tu ouvres la ligne d’une autre : deux menaces en un coup.' },
  mateIn1: { label: 'Mat en 1', tip: 'Avant chaque coup, passe en revue tous tes échecs : l’un d’eux est peut-être mat.' },
  mateIn2: { label: 'Mat en 2', tip: 'Commence par les coups forcés : un échec laisse peu de réponses à l’adversaire.' },
  backRankMate: { label: 'Mat du couloir', tip: 'Le roi est coincé derrière ses pions. Pense aussi à donner une case de sortie au tien.' },
  defensiveMove: { label: 'Bien défendre', tip: 'Parfois le meilleur coup est de parer la menace. Demande-toi toujours ce que veut l’adversaire.' },
};

export const START_RATING = 500;
export const emptyCoach = (): CoachState => ({ rating: START_RATING, puzzles: {}, days: {}, lessons: {} });

/** Niveau après un puzzle : monte si trouvé du premier coup, descend sinon, davantage si l'écart surprend. */
export function nextRating(rating: number, puzzle: number, success: boolean): number {
  const expected = 1 / (1 + 10 ** ((puzzle - rating) / 400));
  return Math.max(400, Math.round(rating + 32 * ((success ? 1 : 0) - expected)));
}

/** Un puzzle pas encore fait, proche de mon niveau. */
export function pickPuzzle(all: Puzzle[], state: CoachState, theme: string | null, random = Math.random): Puzzle | null {
  const pool = all.filter((p) => !theme || (theme === 'milieu' ? p.middlegame : p.theme === theme));
  const fresh = pool.filter((p) => !(p.id in state.puzzles));
  // Tout est fait : on revient sur les ratés, puis sur le reste.
  const failed = pool.filter((p) => state.puzzles[p.id] === 0);
  const from = fresh.length ? fresh : failed.length ? failed : pool;
  const near = [...from].sort((a, b) => Math.abs(a.rating - state.rating) - Math.abs(b.rating - state.rating)).slice(0, 14);
  return near[Math.floor(random() * near.length)] ?? null;
}

/** Date locale, « 2027-01-02 ». */
export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const GOALS: DayCount = { puzzles: 5, radar: 5, gaffes: 3 };
export const dayOf = (s: CoachState, key = dayKey()): DayCount => s.days[key] ?? { puzzles: 0, radar: 0, gaffes: 0 };

/** Jours d'affilée avec au moins un exercice. Aujourd'hui ne casse pas la série s'il n'a pas commencé. */
export function streak(s: CoachState, today = new Date()): number {
  const d = new Date(today);
  if (!s.days[dayKey(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (s.days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/** Mes pièces (pas les pions) que l'adversaire gagnerait à prendre si c'était à lui de jouer. Null si je suis en échec. */
export function piecesInDanger(fen: string): Square[] | null {
  const chess = new Chess(fen);
  if (chess.isCheck() || chess.isGameOver()) return null;
  const me = chess.turn();
  const mine = chess.board().flat().filter((p) => p && p.color === me && p.type !== 'p' && p.type !== 'k').map((p) => p!.square);
  chess.setTurn(other(me));
  return mine.filter((sq) => captureGain(chess, sq) >= 1);
}
