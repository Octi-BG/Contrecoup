import { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import type { Game, PositionEval } from '../../shared/types.ts';
import { Board } from '../components/Board.tsx';
import { Exercise, Feedback } from '../components/Exercise.tsx';
import { playBad, playGood } from '../lib/sound.ts';
import { Icon } from '../components/icons.tsx';
import { evalKey } from '../lib/analyze.ts';
import { api } from '../lib/api.ts';
import { formatLine, frenchSan, terminalOf, tryMove } from '../lib/chess.ts';
import { Engine, ENGINE_ID } from '../lib/engine.ts';
import { explainMyMistake } from '../lib/explain.ts';
import { formatDate } from '../lib/format.ts';
import { moveLabel } from '../lib/mistakes.ts';
import type { ReviewedMove } from '../lib/review.ts';
import { winLoss } from '../lib/scoring.ts';
import { useApp } from '../state.tsx';

interface Item { key: string; game: Game; ply: number; loss: number }
interface Drill { key: string; game: Game; move: ReviewedMove }

type State =
  | { kind: 'idle' }
  | { kind: 'thinking'; fen: string; from: string; to: string }
  | { kind: 'wrong'; text: string }
  | { kind: 'right' | 'shown'; fen: string; from: string; to: string; text: string };

export function PracticeScreen({ gameId }: { gameId?: string }) {
  const app = useApp();
  const all = useMemo<Item[]>(() => app.games
    .filter((g) => !gameId || g.id === gameId)
    .flatMap((game) => (app.digestOf(game)?.moves ?? [])
      .filter((m) => m.category === 'gaffe' || m.category === 'manquee')
      .map((m) => ({ key: `${game.id}:${m.ply}`, game, ply: m.ply, loss: m.loss }))),
  [app.games, app.digestOf, gameId]);

  if (!all.length) {
    return (
      <div className="empty">
        <p>{gameId ? 'Aucune gaffe à rejouer dans cette partie.' : "Rien à rejouer pour l'instant. Analyse d'abord quelques parties."}</p>
        <a className="btn primary" href="#parties">Voir mes parties</a>
      </div>
    );
  }
  return <Trainer all={all} back={gameId ? `#review-${gameId}` : '#puzzles'} />;
}

/** Ordre : ce qui n'est pas encore réussi d'abord, les plus grosses pertes en premier. */
function Trainer({ all, back }: { all: Item[]; back: string }) {
  const app = useApp();
  const [order] = useState(() => [...all]
    .sort((a, b) => Number(app.progress[a.key]?.solved ?? false) - Number(app.progress[b.key]?.solved ?? false) || b.loss - a.loss));
  const [pos, setPos] = useState(0);
  const item = order[pos % order.length];
  const solved = all.filter((x) => app.progress[x.key]?.solved).length;
  const engine = useRef<Engine | null>(null);
  useEffect(() => () => { engine.current?.dispose(); engine.current = null; }, []);

  const move = app.reviewOf(item.game)?.moves[item.ply];
  if (!move?.bestUci) return <p className="empty">Cette position n'est plus disponible. <button className="btn" onClick={() => setPos((p) => p + 1)}>Suivante</button></p>;
  return (
    <ExerciseView key={`${item.key}/${pos}`} exercise={{ key: item.key, game: item.game, move }} back={back} score={`${solved} / ${all.length}`} onNext={() => setPos((p) => p + 1)}
      evaluate={async (fen, depth) => {
        const key = evalKey(ENGINE_ID, depth, fen);
        const known = (await api.lookupEvals([key]))[key];
        if (known) return known;
        engine.current ??= new Engine();
        const result = await engine.current.evaluate(fen, depth);
        await api.saveEvals([[key, result]]);
        return result;
      }} />
  );
}

function ExerciseView({ exercise, back, score, onNext, evaluate }: {
  exercise: Drill; back: string; score: string; onNext: () => void; evaluate: (fen: string, depth: number) => Promise<PositionEval>;
}) {
  const app = useApp();
  const { game, move, key } = exercise;
  const [feedback, setFeedback] = useState<State>({ kind: 'idle' });
  const [hint, setHint] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const finished = feedback.kind === 'right' || feedback.kind === 'shown';
  const line = formatLine(move.fenBefore, move.before.lines[0].pv, 6);
  const reached = 'fen' in feedback ? feedback : null;
  const depth = app.analysisOf(game.id)!.depth;

  const answer = (uci: string): boolean => {
    if (finished || feedback.kind === 'thinking') return false;
    const best = move.bestUci!;
    // Si la solution est une promotion rare (cavalier, tour…), on prend la bonne pièce.
    const played = best.slice(0, 4) === uci.slice(0, 4) ? best : uci;
    const chess = new Chess(move.fenBefore);
    const m = tryMove(chess, played);
    if (!m) return false;
    const san = frenchSan(m.san);
    const reachedNow = { fen: m.after, from: m.from, to: m.to };
    const succeed = (text: string) => { playGood(); app.recordTry(key, true); app.updateCoach((c) => c, 'gaffes'); setFeedback({ kind: 'right', ...reachedNow, text }); };

    if (played === best) { succeed(`${san}, c'est le meilleur coup !`); return true; }
    if (played === move.uci) {
      app.recordTry(key, false);
      playBad();
      setFeedback({ kind: 'wrong', text: `${san}, c'est justement le coup que tu avais joué. Cherche autre chose.` });
      return false;
    }
    setFeedback({ kind: 'thinking', ...reachedNow });
    void (async () => {
      try {
        const terminal = terminalOf(chess);
        const after: PositionEval = terminal ? { lines: [], terminal } : await evaluate(m.after, depth);
        if (!alive.current) return;
        if (terminal === 'checkmate') { succeed(`${san}, échec et mat !`); return; }
        const loss = winLoss(move.before, after);
        if (loss < 5) {
          succeed(loss < 2 ? `${san} marche aussi très bien ! Le moteur préfère ${move.bestSan}, de très peu.` : `${san} est un bon coup. Encore mieux : ${move.bestSan}.`);
          return;
        }
        app.recordTry(key, false);
        const reason = explainMyMistake({ fenBefore: move.fenBefore, playedUci: played, before: move.before, after })
          // Ne pas vendre la mèche : on garde seulement ce qui ne va pas dans SON coup.
          .find((r) => !['occasion', 'mat-rate'].includes(r.kind) && !r.text.startsWith('Tu pouvais') && !r.text.startsWith('Avec '));
        const reply = after.lines[0] ? tryMove(new Chess(m.after), after.lines[0].pv[0]) : null;
        playBad();
        setFeedback({ kind: 'wrong', text: `${san} ne suffit pas. ${reason?.text ?? (reply ? `L'adversaire répondrait ${frenchSan(reply.san)}.` : '')}` });
      } catch (e) {
        console.error(e);
        if (alive.current) setFeedback({ kind: 'wrong', text: "Le moteur n'a pas pu vérifier ce coup. Réessaie." });
      }
    })();
    return true;
  };

  const show = () => {
    const m = tryMove(new Chess(move.fenBefore), move.bestUci!)!;
    app.recordTry(key, false);
    app.updateCoach((c) => c, 'gaffes');
    setFeedback({ kind: 'shown', fen: m.after, from: m.from, to: m.to, text: `Il fallait jouer ${move.bestSan}.` });
  };

  return (
    <Exercise back={back} title="Tes gaffes" extra={score}
      board={<Board id="practice" fen={reached?.fen ?? move.fenBefore} side={game.color}
        lastMove={reached ?? undefined} marks={hint && !reached ? { [move.bestUci!.slice(0, 2)]: 'focus' } : undefined}
        onMove={finished || feedback.kind === 'thinking' ? undefined : answer} />}>
      <h2>{game.color === 'w' ? 'Les Blancs' : 'Les Noirs'} jouent, trouve mieux</h2>
      {feedback.kind === 'idle' && <p className="muted">Tu avais joué {moveLabel(move)} contre {game.opponent.username} ({formatDate(game.endTime)}). Ça t'a coûté {Math.round(move.loss)} % de chances de gain.</p>}
      <Feedback tone={feedback.kind}>
        {feedback.kind === 'idle' && <span>Déplace une pièce, ou touche-la puis touche sa case d'arrivée.</span>}
        {feedback.kind === 'thinking' && <span>Je vérifie ton coup…</span>}
        {'text' in feedback && <b>{feedback.text}</b>}
        {finished && line && <span>Suite du moteur : {line}</span>}
      </Feedback>
      <div className="links">
        {finished ? (
          <>
            <button className="btn primary" onClick={onNext}>Position suivante</button>
            <a className="btn quiet" href={`#review-${game.id}`}>Revoir la partie</a>
          </>
        ) : (
          <>
            <button className="btn" disabled={hint} onClick={() => setHint(true)}><Icon name="indice" size={18} />Indice</button>
            <button className="btn" onClick={show} disabled={feedback.kind === 'thinking'}>Solution</button>
            <button className="btn quiet" onClick={onNext}>Passer</button>
          </>
        )}
      </div>
    </Exercise>
  );
}
