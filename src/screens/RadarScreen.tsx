import { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { Game } from '../../shared/types.ts';
import { Board, type Mark } from '../components/Board.tsx';
import { Exercise, Feedback } from '../components/Exercise.tsx';
import { replayPgn } from '../lib/chess.ts';
import { playBad, playGood, playTap } from '../lib/sound.ts';
import { formatDate, plural } from '../lib/format.ts';
import { piecesInDanger } from '../lib/training.ts';
import { useApp } from '../state.tsx';

interface Spot { fen: string; danger: Square[]; game: Game; number: number }

const pieceCount = (fen: string) => fen.split(' ')[0].replace(/[^nbrq]/gi, '').length;

/** Tire une position de mes parties. Une fois sur quatre, il n'y a volontairement rien en danger. */
function draw(games: Game[]): Spot | null {
  const wantNone = Math.random() < 0.25;
  let spare: Spot | null = null;
  for (let i = 0; i < 40; i++) {
    const game = games[Math.floor(Math.random() * games.length)];
    const { fens } = replayPgn(game.pgn);
    const mine = fens.map((fen, ply) => ({ fen, ply })).filter(({ fen, ply }) => ply >= 8 && fen.split(' ')[1] === game.color);
    for (let j = 0; j < 6 && mine.length; j++) {
      const { fen, ply } = mine[Math.floor(Math.random() * mine.length)];
      const danger = piecesInDanger(fen);
      if (!danger || danger.length > 3 || pieceCount(fen) < 6) continue; // trop vide, il n'y a rien à surveiller
      const spot = { fen, danger, game, number: Math.floor(ply / 2) + 1 };
      if ((danger.length === 0) === wantNone) return spot;
      spare = spot;
    }
  }
  return spare;
}

export function RadarScreen() {
  const app = useApp();
  const games = useMemo(() => app.games.filter((g) => g.moveCount >= 8), [app.games]);
  const [round, setRound] = useState(() => ({ n: 0, spot: games.length ? draw(games) : null }));
  if (!round.spot) return <p className="empty">Il me faut quelques-unes de tes parties pour lancer le radar. <a href="#parties">Voir mes parties</a></p>;
  return <Round key={round.n} spot={round.spot} onNext={() => setRound({ n: round.n + 1, spot: draw(games) })} />;
}

function Round({ spot, onNext }: { spot: Spot; onNext: () => void }) {
  const app = useApp();
  const [picked, setPicked] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const chess = useMemo(() => new Chess(spot.fen), [spot]);
  const side = chess.turn();

  const pick = (sq: string) => {
    const p = chess.get(sq as Square);
    if (!p || p.color !== side || p.type === 'p' || p.type === 'k') return;
    playTap();
    setPicked((l) => (l.includes(sq) ? l.filter((x) => x !== sq) : [...l, sq]));
  };
  const missed = spot.danger.filter((s) => !picked.includes(s));
  const extra = picked.filter((s) => !(spot.danger as string[]).includes(s));
  const perfect = missed.length === 0 && extra.length === 0;
  const marks: Record<string, Mark> = {};
  for (const s of picked) marks[s] = checked ? 'bad' : 'pick';
  if (checked) for (const s of spot.danger) marks[s] = picked.includes(s) ? 'good' : 'focus';

  return (
    <Exercise back="#puzzles" title="Radar" extra={side === 'w' ? 'Tu as les Blancs' : 'Tu as les Noirs'}
      board={<Board id="radar" fen={spot.fen} side={side} marks={marks} onPick={checked ? undefined : pick} />}>
      {!checked && (
        <>
          <h2>Quelles pièces peux-tu perdre ?</h2>
          <p className="muted">Touche tes pièces que l'adversaire gagnerait à prendre si c'était à lui de jouer. Les pions ne comptent pas, et il n'y en a parfois aucune.</p>
        </>
      )}
      {checked && (
        <Feedback tone={perfect ? 'right' : 'wrong'}>
          <b>{perfect ? (spot.danger.length ? 'Tout est repéré !' : "Bien vu, rien n'est en danger.") : spot.danger.length === 0 ? "Il n'y avait rien en danger." : missed.length ? `Il en manquait ${missed.length} : ${missed.join(', ')}.` : 'Tu as bien trouvé, mais tu en as compté en trop.'}</b>
          <span>{missed.length > 0 ? 'Case entourée : attaquée et pas assez défendue, ou attaquée par une pièce qui vaut moins cher.' : extra.length > 0 ? `En rouge : ${extra.length === 1 ? 'cette pièce est assez défendue, ou pas attaquée' : 'ces pièces sont assez défendues, ou pas attaquées'}.` : 'Fais ce tour de regard avant chacun de tes coups.'}</span>
        </Feedback>
      )}
      <div className="links">
        {checked ? <button className="btn primary" onClick={onNext}>Position suivante</button>
          : <button className="btn primary" onClick={() => { setChecked(true); (perfect ? playGood : playBad)(); app.updateCoach((s) => s, 'radar'); }}>{picked.length ? `Vérifier ${plural(picked.length, 'pièce')}` : 'Rien en danger'}</button>}
      </div>
      <p className="muted small-text">Ta partie contre {spot.game.opponent.username}, {formatDate(spot.game.endTime)}, coup {spot.number}.</p>
    </Exercise>
  );
}
