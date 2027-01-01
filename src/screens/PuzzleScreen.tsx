import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import { Board } from '../components/Board.tsx';
import { Exercise, Feedback, type Tone } from '../components/Exercise.tsx';
import { Mascot } from '../components/pieces.tsx';
import { playBad, playGood, playWin } from '../lib/sound.ts';
import { Icon } from '../components/icons.tsx';
import { formatLine, frenchSan, tryMove } from '../lib/chess.ts';
import { loadPuzzles, nextRating, pickPuzzle, THEMES, type Puzzle } from '../lib/training.ts';
import { useApp } from '../state.tsx';

export function PuzzleHub() {
  const { coach } = useApp();
  const results = Object.values(coach.puzzles);
  const clean = results.filter((r) => r === 1).length;
  return (
    <>
      <div className="page-head"><Mascot size={46} /><h1>Puzzles</h1><p className="level">Ton niveau <b>{coach.rating}</b></p></div>
      <div className="modes">
        <a className="mode big" href="#tactique"><Icon name="puzzles" size={34} /><span><b>Tactique</b><small>Des puzzles à ton niveau, qui s'adaptent à tes réussites</small></span></a>
        <a className="mode radar" href="#radar"><Icon name="radar" size={34} /><span><b>Radar</b><small>Quelles pièces peux-tu perdre ? Contre l'inattention</small></span></a>
        <a className="mode gaffes" href="#rejouer"><Icon name="rejouer" size={34} /><span><b>Tes gaffes</b><small>Reviens juste avant l'erreur et trouve mieux</small></span></a>
      </div>
      <section className="block">
        <h2>Travailler un thème</h2>
        <div className="themes">
          <a href="#tactique-milieu">Milieu de partie</a>
          {Object.entries(THEMES).map(([id, t]) => <a key={id} href={`#tactique-${id}`}>{t.label}</a>)}
        </div>
      </section>
      {results.length > 0 && <p className="muted">{clean} trouvés du premier coup sur {results.length}.</p>}
      <p className="muted small-text">Puzzles issus de vraies parties, banque libre de Lichess.</p>
    </>
  );
}

export function TacticsScreen({ theme }: { theme?: string }) {
  const app = useApp();
  const [all, setAll] = useState<Puzzle[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [puzzle, setPuzzle] = useState<{ n: number; p: Puzzle | null }>({ n: 0, p: null });
  useEffect(() => { loadPuzzles().then((list) => { setAll(list); }, () => setFailed(true)); }, []);
  const next = () => setPuzzle(({ n }) => ({ n: n + 1, p: pickPuzzle(all!, app.coach, theme ?? null) }));
  useEffect(() => { if (all) next(); }, [all]); // un seul tirage au chargement, ensuite à la demande

  if (failed) return <p className="empty">Les puzzles ne se chargent pas. Recharge la page.</p>;
  if (!puzzle.p) return <p className="empty">{puzzle.n ? 'Aucun puzzle dans ce thème.' : 'Chargement des puzzles…'}</p>;
  return <PuzzleRun key={puzzle.n} puzzle={puzzle.p} title={theme === 'milieu' ? 'Milieu de partie' : theme ? THEMES[theme]?.label ?? 'Tactique' : 'Tactique'} hideTheme={!theme} onNext={next} />;
}

function PuzzleRun({ puzzle, title, hideTheme, onNext }: { puzzle: Puzzle; title: string; hideTheme: boolean; onNext: () => void }) {
  const app = useApp();
  // Le premier coup de la liste est celui de l'adversaire, on le voit se jouer.
  const fens = useMemo(() => {
    const chess = new Chess(puzzle.fen);
    return [puzzle.fen, ...puzzle.moves.map((m) => tryMove(chess, m)!.after)];
  }, [puzzle]);
  const [at, setAt] = useState(0);
  const [tone, setTone] = useState<Tone>('idle');
  const [text, setText] = useState('');
  const [hint, setHint] = useState(false);
  const [mate, setMate] = useState<string | null>(null);
  const [gain, setGain] = useState(0);
  const missed = useRef(false);
  const side = fens[1].split(' ')[1] as 'w' | 'b';
  const myTurn = at % 2 === 1 && at < puzzle.moves.length;
  const over = tone === 'right' || tone === 'shown';

  // Coups de l'adversaire (et toute la fin quand on montre la solution).
  useEffect(() => {
    if (at >= puzzle.moves.length || mate || (myTurn && tone !== 'shown')) return;
    const t = setTimeout(() => setAt(at + 1), at === 0 ? 650 : tone === 'shown' ? 900 : 450);
    return () => clearTimeout(t);
  }, [at, myTurn, tone, mate, puzzle]);

  const finish = (success: boolean) => {
    const rating = nextRating(app.coach.rating, puzzle.rating, success);
    setGain(rating - app.coach.rating);
    app.updateCoach((s) => ({ ...s, rating, puzzles: { ...s.puzzles, [puzzle.id]: success ? 1 : 0 } }), 'puzzles');
  };

  const answer = (uci: string): boolean => {
    const chess = new Chess(fens[at]);
    const m = tryMove(chess, uci);
    if (!m) return false;
    const expected = puzzle.moves[at];
    const isMate = chess.isCheckmate();
    if (uci !== expected && !isMate) {
      missed.current = true;
      playBad();
      setTone('wrong');
      setText(`${frenchSan(m.san)} n'est pas le bon coup. Regarde tes échecs, puis tes prises.`);
      return false;
    }
    setHint(false);
    if (uci !== expected) setMate(m.after);
    if (isMate || at + 1 >= puzzle.moves.length) {
      if (uci === expected) setAt(at + 1);
      setTone('right');
      (isMate ? playWin : playGood)();
      finish(!missed.current);
    } else {
      setAt(at + 1);
      setTone('idle');
      setText(`${frenchSan(m.san)}, oui ! Continue.`);
    }
    return true;
  };

  const show = () => { setTone('shown'); setHint(false); finish(false); };
  const last = at > 0 && !mate ? puzzle.moves[at - 1] : null;
  const info = THEMES[puzzle.theme];

  return (
    <Exercise back="#puzzles" title={title} extra={<>Niveau <b>{app.coach.rating}</b></>}
      board={<Board id="puzzle" fen={mate ?? fens[at]} side={side} onMove={myTurn && !over ? answer : undefined}
        lastMove={last ? { from: last.slice(0, 2), to: last.slice(2, 4) } : undefined}
        marks={hint && myTurn ? { [puzzle.moves[at].slice(0, 2)]: 'focus' } : undefined} />}>
      {!over && <h2>{side === 'w' ? 'Les Blancs' : 'Les Noirs'} jouent et gagnent</h2>}
      <Feedback tone={tone}>
        {tone === 'right' && <b>{missed.current ? 'Trouvé !' : 'Du premier coup, bravo !'} {gain !== 0 && `Niveau ${gain > 0 ? '+' : '−'}${Math.abs(gain)}`}</b>}
        {tone === 'shown' && <b>Voici la solution : {formatLine(fens[1], puzzle.moves.slice(1), 6)}</b>}
        {over ? <span>{info.label}. {info.tip}</span> : <span>{text || (hideTheme ? 'Cherche un échec, une prise ou une menace.' : info.tip)}</span>}
      </Feedback>
      <div className="links">
        {over ? <button className="btn primary" onClick={onNext}>Puzzle suivant</button> : (
          <>
            <button className="btn" disabled={hint || !myTurn} onClick={() => { missed.current = true; setHint(true); }}><Icon name="indice" size={18} />Indice</button>
            <button className="btn" disabled={!myTurn} onClick={show}>Solution</button>
          </>
        )}
      </div>
    </Exercise>
  );
}
