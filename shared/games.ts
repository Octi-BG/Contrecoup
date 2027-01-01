import type { Color, Game, Outcome } from './types.ts';
import { openingFromUrl } from './openings.ts';

/** Champs utiles de la réponse de l'API publique Chess.com. */
export interface RawPlayer { username: string; rating: number; result: string }
export interface RawGame {
  url: string;
  uuid?: string;
  pgn?: string;
  rules: string;
  time_class: string;
  time_control: string;
  end_time?: number;
  initial_setup?: string;
  eco?: string;
  white: RawPlayer;
  black: RawPlayer;
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
const DRAWS: Record<string, string> = {
  agreed: 'nulle par accord',
  repetition: 'nulle par répétition',
  stalemate: 'pat',
  insufficient: 'matériel insuffisant',
  '50move': 'règle des 50 coups',
  timevsinsufficient: 'temps écoulé, matériel insuffisant',
};
const LOSSES: Record<string, string> = {
  checkmated: 'échec et mat',
  resigned: 'abandon',
  timeout: 'temps écoulé',
  abandoned: 'partie quittée',
  lose: 'défaite',
};

export function pgnTag(pgn: string, tag: string): string | undefined {
  return new RegExp(`\\[${tag} "([^"]*)"\\]`).exec(pgn)?.[1];
}

/** Nombre de coups complets joués, d'après la numérotation du PGN. */
export function countMoves(pgn: string): number {
  const body = pgn.replace(/^\[.*\]\s*$/gm, '').replace(/\{[^}]*\}/g, '');
  const numbers = [...body.matchAll(/(?:^|\s)(\d+)\.(?!\d)/g)].map((m) => Number(m[1]));
  return numbers.length ? Math.max(...numbers) : 0;
}

/** Renvoie null pour les variantes, parties inachevées ou données inutilisables. */
export function normalizeGame(raw: RawGame, username: string): Game | null {
  if (raw.rules !== 'chess' || !raw.pgn || !raw.end_time) return null;
  if (raw.initial_setup && !raw.initial_setup.startsWith(START)) return null;
  if (pgnTag(raw.pgn, 'Result') === '*') return null;

  const isMe = (p: RawPlayer) => p.username.toLowerCase() === username.toLowerCase();
  const color: Color | null = isMe(raw.white) ? 'w' : isMe(raw.black) ? 'b' : null;
  if (!color) return null;
  const me = color === 'w' ? raw.white : raw.black;
  const opponent = color === 'w' ? raw.black : raw.white;

  let outcome: Outcome;
  let ending: string;
  if (me.result === 'win') {
    outcome = 'win';
    ending = LOSSES[opponent.result] ?? opponent.result;
  } else if (me.result in DRAWS) {
    outcome = 'draw';
    ending = DRAWS[me.result];
  } else {
    outcome = 'loss';
    ending = LOSSES[me.result] ?? me.result;
  }

  const opening = openingFromUrl(raw.eco ?? pgnTag(raw.pgn, 'ECOUrl'));
  return {
    id: (raw.uuid ?? raw.url.split('/').pop() ?? '').replace(/[^\w-]/g, ''),
    url: raw.url,
    color,
    me: { username: me.username, rating: me.rating },
    opponent: { username: opponent.username, rating: opponent.rating },
    outcome,
    ending,
    timeClass: raw.time_class,
    timeControl: raw.time_control,
    endTime: raw.end_time,
    opening: opening.family,
    openingFull: opening.full,
    eco: pgnTag(raw.pgn, 'ECO') ?? '',
    pgn: raw.pgn,
    moveCount: countMoves(raw.pgn),
  };
}
