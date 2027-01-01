import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type { Terminal } from '../../shared/types.ts';

export type Phase = 'ouverture' | 'milieu' | 'finale';

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
export const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '');

export function parseUci(uci: string): { from: Square; to: Square; promotion?: PieceSymbol } {
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    ...(uci[4] ? { promotion: uci[4] as PieceSymbol } : {}),
  };
}

export function tryMove(chess: Chess, uci: string): Move | null {
  try {
    return chess.move(parseUci(uci));
  } catch {
    return null;
  }
}

/** Notation française : R(oi) D(ame) T(our) F(ou) C(avalier). */
export function frenchSan(san: string): string {
  const map: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' };
  return san.replace(/[KQRBN]/g, (c) => map[c]);
}

/** Variante lisible : « 12. Cf3 Fg4 13. h3 ». S'arrête au premier coup impossible. */
export function formatLine(fen: string, ucis: string[], max = 8): string {
  const chess = new Chess(fen);
  const out: string[] = [];
  for (const uci of ucis.slice(0, max)) {
    const n = chess.moveNumber();
    const white = chess.turn() === 'w';
    const m = tryMove(chess, uci);
    if (!m) break;
    out.push(white ? `${n}. ${frenchSan(m.san)}` : out.length ? frenchSan(m.san) : `${n}… ${frenchSan(m.san)}`);
  }
  return out.join(' ');
}

/** Fin de partie sur l'échiquier. À appeler avec l'historique pour détecter les répétitions. */
export function terminalOf(chess: Chess): Terminal | undefined {
  if (chess.isCheckmate()) return 'checkmate';
  if (chess.isStalemate()) return 'stalemate';
  if (chess.isDraw()) return 'draw';
  return undefined;
}

export interface ReplayedGame {
  moves: Move[];
  /** Positions : départ, puis après chaque demi-coup. */
  fens: string[];
  /** Comment la dernière position se termine sur l'échiquier, le cas échéant. */
  finalTerminal?: Terminal;
}

export function replayPgn(pgn: string): ReplayedGame {
  const chess = new Chess();
  chess.loadPgn(pgn);
  const moves = chess.history({ verbose: true });
  return {
    moves,
    fens: [moves[0]?.before ?? chess.fen(), ...moves.map((m) => m.after)],
    finalTerminal: terminalOf(chess),
  };
}

/** Finale : au plus 6 pièces (hors rois et pions). Ouverture : 10 premiers coups. */
export function phaseOf(fen: string, ply: number): Phase {
  const pieces = fen.split(' ')[0].replace(/[^qrbn]/gi, '').length;
  if (pieces <= 6) return 'finale';
  return ply < 20 ? 'ouverture' : 'milieu';
}

const key = (fen: string) => fen.split(' ').slice(0, 3).join(' ');

export class OpeningBook {
  private readonly positions: Set<string>;
  constructor(positions: string[]) { this.positions = new Set(positions); }
  has(fen: string) { return this.positions.has(key(fen)); }
}

let bookPromise: Promise<OpeningBook> | null = null;
export function loadBook(): Promise<OpeningBook> {
  bookPromise ??= import('../data/openings.json').then((m) => new OpeningBook(m.default));
  return bookPromise;
}
