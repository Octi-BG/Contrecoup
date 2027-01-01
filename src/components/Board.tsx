import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Chess, type Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import type { Color } from '../../shared/types.ts';
import type { Category } from '../lib/scoring.ts';
import { moveBetween, playMove } from '../lib/sound.ts';
import { CategoryIcon } from './icons.tsx';
import { PIECES } from './pieces.tsx';

export type Mark = 'focus' | 'pick' | 'good' | 'bad';

interface Props {
  id: string;
  fen: string;
  side: Color;
  lastMove?: { from: string; to: string };
  badge?: { square: string; category: Category };
  arrow?: { from: string; to: string };
  /** Cases mises en valeur (indice, leçon, radar). */
  marks?: Record<string, Mark>;
  /** Si fourni, le joueur peut déplacer ses pièces. Renvoie false si le coup est refusé. */
  onMove?: (uci: string) => boolean;
  /** Si fourni, un toucher désigne une case au lieu de déplacer. */
  onPick?: (square: string) => void;
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const MARK: Record<Mark, CSSProperties> = {
  focus: { boxShadow: 'inset 0 0 0 4px #e4f25a' },
  pick: { background: '#e4f25a' },
  good: { background: '#48c79c' },
  bad: { background: '#f0705c' },
};

export function Board({ id, fen, side, lastMove, badge, arrow, marks, onMove, onPick }: Props) {
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null);
  // Le bruit suit l'échiquier : mes coups, ceux de l'adversaire, et la lecture d'une partie dans les deux sens.
  const heard = useRef(fen);
  useEffect(() => {
    const before = heard.current;
    heard.current = fen;
    const move = before === fen ? null : moveBetween(before, fen) ?? moveBetween(fen, before);
    if (move) playMove(move);
  }, [fen]);
  // Une sélection faite sur une autre position ne compte plus.
  const selected = selection?.fen === fen && onMove ? selection.square : null;
  const chess = new Chess(fen);
  const targets = selected ? chess.moves({ square: selected as Square, verbose: true }) : [];

  const play = (from: string, to: string): boolean => {
    setSelection(null);
    // Arrivée au bout : promotion en dame, le bon choix presque toujours.
    const move = chess.moves({ square: from as Square, verbose: true }).find((m) => m.to === to);
    return move ? onMove!(from + to + (move.promotion ? 'q' : '')) : false;
  };

  const styles: Record<string, CSSProperties> = {};
  if (lastMove) for (const s of [lastMove.from, lastMove.to]) styles[s] = { background: 'rgba(214, 228, 70, .62)' };
  if (selected) styles[selected] = { background: '#e4f25a' };
  for (const [s, m] of Object.entries(marks ?? {})) styles[s] = { ...styles[s], ...MARK[m] };
  for (const m of targets) {
    styles[m.to] = {
      ...styles[m.to],
      backgroundImage: m.captured
        ? 'radial-gradient(circle, transparent 60%, rgba(33, 20, 47, .45) 62%)'
        : 'radial-gradient(circle, rgba(33, 20, 47, .45) 18%, transparent 20%)',
    };
  }

  const at = (square: string) => {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    return { col: side === 'w' ? file : 7 - file, row: side === 'w' ? 7 - rank : rank };
  };
  const spot = badge && at(badge.square);

  return (
    <div className="board">
      <Chessboard options={{
        id,
        position: fen,
        pieces: PIECES,
        boardOrientation: side === 'w' ? 'white' : 'black',
        allowDragging: Boolean(onMove),
        allowDrawingArrows: false,
        showAnimations: !calm,
        animationDurationInMs: 180,
        squareStyles: styles,
        boardStyle: { backgroundColor: '#b9a5d6' }, // évite un filet sombre entre deux cases
        darkSquareStyle: { backgroundColor: '#8a6fae' },
        lightSquareStyle: { backgroundColor: '#e9dff2' },
        alphaNotationStyle: { position: 'absolute', right: 2, bottom: 0, fontSize: 10, lineHeight: 1.1 },
        numericNotationStyle: { position: 'absolute', left: 2, top: 1, fontSize: 10, lineHeight: 1.1 },
        darkSquareNotationStyle: { color: '#f3ecfa' },
        lightSquareNotationStyle: { color: '#6d5292' },
        arrows: arrow ? [{ startSquare: arrow.from, endSquare: arrow.to, color: '#0f8f6c' }] : [],
        canDragPiece: ({ piece }) => Boolean(onMove) && piece.pieceType[0] === chess.turn(),
        onPieceDrop: ({ sourceSquare, targetSquare }) => Boolean(onMove && targetSquare) && play(sourceSquare, targetSquare!),
        onSquareClick: ({ square }) => {
          if (onPick) { onPick(square); return; }
          if (!onMove) return;
          if (selected && targets.some((m) => m.to === square)) { play(selected, square); return; }
          // On lit la vraie position : pendant une animation, l'échiquier affiché a un temps de retard.
          setSelection(chess.get(square as Square)?.color === chess.turn() && square !== selected ? { fen, square } : null);
        },
      }} />
      {badge && spot && (
        <span className="board-badge" style={{ left: `${(spot.col + 1) * 12.5}%`, top: `${spot.row * 12.5}%` }}>
          <CategoryIcon category={badge.category} size={26} />
        </span>
      )}
    </div>
  );
}

/** Barre horizontale : la part claire, ce sont mes chances de gain. */
export function EvalBar({ win, label }: { win: number; label: string }) {
  return (
    <div className="evalbar" role="img" aria-label={`Mes chances de gain : ${Math.round(win)} %`}>
      <i style={{ width: `${win}%` }} />
      <span className="mine">Toi {Math.round(win)} %</span>
      <span className="score">{label}</span>
    </div>
  );
}
