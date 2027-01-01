export type Color = 'w' | 'b';
export type Outcome = 'win' | 'draw' | 'loss';

export interface Player {
  username: string;
  rating: number;
}

/** Une partie Chess.com, nettoyée et vue du côté du joueur suivi. */
export interface Game {
  id: string;
  url: string;
  color: Color;
  me: Player;
  opponent: Player;
  outcome: Outcome;
  /** Raison de la fin en français : « échec et mat », « abandon »… */
  ending: string;
  timeClass: string;
  timeControl: string;
  /** Fin de partie, en secondes Unix. */
  endTime: number;
  opening: string;
  openingFull: string;
  eco: string;
  pgn: string;
  moveCount: number;
}

/** Score UCI, du point de vue du camp au trait : centipions OU mat en n. */
export interface Score {
  cp?: number;
  mate?: number;
}

export interface EngineLine {
  score: Score;
  pv: string[];
}

export type Terminal = 'checkmate' | 'stalemate' | 'draw';

/** Évaluation d'une position. `lines` est vide si la partie est finie. */
export interface PositionEval {
  lines: EngineLine[];
  terminal?: Terminal;
}

export interface Analysis {
  gameId: string;
  engine: string;
  depth: number;
  analyzedAt: number;
  /** Résumé pour les listes, les stats et le coach : évite de rejouer toute la partie. */
  digest?: Digest;
  /** Une évaluation par position : départ + une après chaque demi-coup. */
  evals: PositionEval[];
}

export interface DigestMove {
  ply: number;
  category: string;
  phase: 'ouverture' | 'milieu' | 'finale';
  loss: number;
  /** Raison principale, pour mes grosses erreurs seulement. */
  reason?: string;
}

export interface Digest {
  v: number;
  accuracy: number | null;
  opponentAccuracy: number | null;
  /** Mes chances de gain à chaque position, arrondies. */
  wins: number[];
  /** Mes coups uniquement. */
  moves: DigestMove[];
}

export interface DayCount { puzzles: number; radar: number; gaffes: number }

/** Tout ce que le coach retient de l'entraînement. */
export interface CoachState {
  rating: number;
  /** Puzzles terminés : 1 trouvé du premier coup, 0 raté puis corrigé. */
  puzzles: Record<string, 0 | 1>;
  days: Record<string, DayCount>;
  lessons: Record<string, 1>;
}

export interface SyncStatus {
  running: boolean;
  done: number;
  total: number;
  message: string;
  error: string | null;
  lastSync: number | null;
}

export interface Progress {
  tries: number;
  solved: boolean;
  lastAt: number;
}
