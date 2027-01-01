import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Move } from 'chess.js';
import { SoundButton } from '../components/SoundButton.tsx';
import { Board, EvalBar } from '../components/Board.tsx';
import { CATEGORY_COLOR, CATEGORY_LABEL, CategoryIcon, Icon } from '../components/icons.tsx';
import { WinChart } from '../components/WinChart.tsx';
import { ONLINE } from '../lib/api.ts';
import { frenchSan, parseUci, tryMove } from '../lib/chess.ts';
import { describeTime, formatDate, formatEval, num, OUTCOME } from '../lib/format.ts';
import { biggestMistakes, moveLabel, reasonsFor } from '../lib/mistakes.ts';
import { isBig, isMistake, type Review, type ReviewedMove } from '../lib/review.ts';
import { scoreToWin, type Category } from '../lib/scoring.ts';
import { useApp } from '../state.tsx';

export function ReviewScreen({ gameId }: { gameId: string }) {
  const app = useApp();
  const game = app.games.find((g) => g.id === gameId);
  if (!game) return <p className="empty">Cette partie est introuvable. <a href="#parties">Retour à mes parties</a></p>;
  const review = app.reviewOf(game);
  if (review) return <ReviewView review={review} />;
  const busy = app.queue.includes(gameId);
  return (
    <div className="empty">
      <p>La partie contre {game.opponent.username} n'est pas encore analysée.</p>
      {busy ? <p>Analyse en cours, la review s'affichera toute seule.</p>
        : <button className="btn primary" onClick={() => app.enqueue([gameId])}>Analyser cette partie</button>}
    </div>
  );
}

/** Variante du moteur en cours de lecture. `step` = nombre de coups déjà joués. */
interface Line { fen: string; moves: Move[]; step: number; title: string }

function readLine(fen: string, ucis: string[]): Move[] {
  const chess = new Chess(fen);
  const out: Move[] = [];
  for (const uci of ucis) {
    const m = tryMove(chess, uci);
    if (!m) break;
    out.push(m);
  }
  return out;
}

function ReviewView({ review }: { review: Review }) {
  const app = useApp();
  const { game, moves, myWins } = review;
  const last = moves.length;
  const [index, setIndex] = useState(0);
  const [line, setLine] = useState<Line | null>(null);
  const [showBest, setShowBest] = useState(true);
  const boardRef = useRef<HTMLDivElement>(null);

  const go = useCallback((i: number) => {
    setLine(null);
    setIndex(Math.min(last, Math.max(0, i)));
  }, [last]);
  const step = useCallback((d: number) => {
    if (line) setLine({ ...line, step: Math.min(line.moves.length, Math.max(0, line.step + d)) });
    else go(index + d);
  }, [line, go, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, select, textarea')) return;
      if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'ArrowRight') step(1);
      else if (e.key === 'Home') go(0);
      else if (e.key === 'End') go(last);
      else if (e.key === 'Escape') setLine(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, go, last]);

  const top = useMemo(() => biggestMistakes(review, 3), [review]);
  // « Gaffe suivante » : mes gaffes et occasions manquées ; à défaut, mes erreurs.
  const targets = useMemo(() => {
    const mine = moves.filter((m) => m.isMine);
    const big = mine.filter((m) => isBig(m.category));
    return big.length ? big : mine.filter((m) => m.category === 'erreur');
  }, [moves]);
  const nextTarget = targets.find((m) => m.ply + 1 > index) ?? targets[0];
  const nextLabel = targets.length && targets[0].category === 'erreur' ? 'Erreur suivante' : 'Gaffe suivante';

  const move = index > 0 ? moves[index - 1] : null;
  const evaluation = move ? move.after : moves[0]?.before;
  const lineMove = line && line.step > 0 ? line.moves[line.step - 1] : null;
  const fen = line ? (lineMove?.after ?? line.fen) : (move?.fenAfter ?? review.startFen);
  const arrow = !line && showBest && move && move.bestUci && move.uci !== move.bestUci && move.category !== 'theorique'
    ? parseUci(move.bestUci) : undefined;
  const mineToMove = fen.split(' ')[1] === game.color;

  const openLine = (from: string, ucis: string[], title: string) => {
    setLine({ fen: from, moves: readLine(from, ucis), step: 1, title });
    // Sur téléphone, l'échiquier peut être au-dessus de l'écran.
    boardRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const selectMove = (m: ReviewedMove) => {
    go(m.ply + 1);
    boardRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  return (
    <div className="review">
      <div className="review-head">
        <a className="icon-btn" href="#parties" aria-label="Retour à tes parties"><Icon name="retour" /></a>
        <div>
          <h1>Contre {game.opponent.username}</h1>
          <p className="muted phone">{OUTCOME[game.outcome]}{review.myAccuracy !== null && review.opponentAccuracy !== null && `, précision ${num(review.myAccuracy)} contre ${num(review.opponentAccuracy)}`}</p>
          <p className="muted desk">{OUTCOME[game.outcome]} ({game.ending}), {game.opening}. {describeTime(game)}, {formatDate(game.endTime)}.</p>
        </div>
        <span className="phone"><SoundButton /></span>
      </div>

      <section className="review-board" ref={boardRef} aria-label="Échiquier">
        <PlayerLine name={game.opponent.username} rating={game.opponent.rating} accuracy={review.opponentAccuracy} />
        <EvalBar win={myWins[index]} label={line || !evaluation ? '' : formatEval(evaluation, mineToMove)} />
          <Board id="review" fen={fen} side={game.color} arrow={arrow}
            lastMove={line ? lineMove ?? undefined : move ?? undefined}
            badge={!line && move ? { square: move.to, category: move.category } : undefined} />
        <PlayerLine name={game.me.username} rating={game.me.rating} accuracy={review.myAccuracy} me />
        <div className="controls">
          <button className="icon-btn" onClick={() => (line ? setLine({ ...line, step: 0 }) : go(0))} aria-label="Début"><Icon name="debut" /></button>
          <button className="icon-btn" onClick={() => step(-1)} aria-label="Coup précédent"><Icon name="prec" /></button>
          <button className="icon-btn" onClick={() => step(1)} aria-label="Coup suivant"><Icon name="suiv" /></button>
          <button className="icon-btn" onClick={() => (line ? setLine({ ...line, step: line.moves.length }) : go(last))} aria-label="Fin"><Icon name="fin" /></button>
          {nextTarget && <button className="btn primary next" onClick={() => go(nextTarget.ply + 1)}>{nextLabel}</button>}
        </div>
      </section>

      <section className="review-side">
        {line && (
          <div className="card line-view">
            <div className="line-head">
              <b>{line.title}</b>
              <button className="btn small" onClick={() => setLine(null)}>Revenir à la partie</button>
            </div>
            <LineMoves line={line} onStep={(s) => setLine({ ...line, step: s })} />
          </div>
        )}
        {move ? <MoveCard move={move} mineColor={game.color} onLine={openLine} activeTitle={line?.title} />
          : <Summary top={top} review={review} onSelect={selectMove} />}

        <div className="card">
          <h2>Tes chances de gain</h2>
          <WinChart review={review} index={index} onSelect={go} />
        </div>

        <div className="card">
          <div className="line-head">
            <h2>Coups</h2>
            <label className="check"><input type="checkbox" checked={showBest} onChange={(e) => setShowBest(e.target.checked)} /> Flèche du meilleur coup</label>
          </div>
          <MoveList moves={moves} index={index} onSelect={go} />
        </div>
        {move && <Summary top={top} review={review} onSelect={selectMove} />}
        <Counts review={review} />
        <div className="links">
          {top.length > 0 && <a className="btn" href={`#rejouer-${game.id}`}><Icon name="rejouer" size={18} />Rejouer ces gaffes</a>}
          <a className="btn quiet" href={game.url} target="_blank" rel="noreferrer">Voir sur Chess.com</a>
          {!ONLINE && review.depth < app.depth && (
            <button className="btn quiet" disabled={app.queue.includes(game.id)} onClick={() => app.enqueue([game.id])}>
              {app.queue.includes(game.id) ? 'Nouvelle analyse en cours…' : `Refaire l'analyse à la profondeur ${app.depth}`}
            </button>
          )}
        </div>
        <p className="muted small-text">Analyse faite à la profondeur {review.depth}.</p>
      </section>
    </div>
  );
}

function PlayerLine({ name, rating, accuracy, me }: { name: string; rating: number; accuracy: number | null; me?: boolean }) {
  return (
    <div className="player">
      <span><b>{name}</b> <span className="muted">{rating}{me ? ' (toi)' : ''}</span></span>
      {accuracy !== null && <span className="muted">Précision <b className="ink">{num(accuracy)}</b></span>}
    </div>
  );
}

function LineMoves({ line, onStep }: { line: Line; onStep: (s: number) => void }) {
  return (
    <p className="line-moves">
      {line.moves.map((m, i) => {
        const n = m.before.split(' ')[5];
        const prefix = m.color === 'w' ? `${n}. ` : i === 0 ? `${n}… ` : '';
        return <button key={i} aria-current={line.step === i + 1 ? 'step' : undefined} onClick={() => onStep(i + 1)}>{prefix}{frenchSan(m.san)}</button>;
      })}
    </p>
  );
}

const INTRO: Partial<Record<Category, string>> = {
  theorique: "C'est un coup d'ouverture connu.",
  meilleur: "C'est le coup préféré du moteur.",
  excellent: 'Presque aussi fort que le meilleur coup.',
  bon: 'Un coup solide, il y avait à peine mieux.',
};

function MoveCard({ move: m, mineColor, onLine, activeTitle }: {
  move: ReviewedMove; mineColor: 'w' | 'b'; activeTitle?: string;
  onLine: (fen: string, ucis: string[], title: string) => void;
}) {
  const reasons = useMemo(() => reasonsFor(m), [m]);
  const mistake = isMistake(m.category);
  const second = m.before.lines[1];
  const best = m.before.lines[0];
  const secondIsClose = mistake && second && best && scoreToWin(best.score) - scoreToWin(second.score) < 5 && second.pv[0] !== m.uci;
  const secondMove = secondIsClose ? tryMove(new Chess(m.fenBefore), second.pv[0]) : null;
  const who = m.color === mineColor ? 'Tu as' : "L'adversaire a";
  const afterTitle = `Après ${moveLabel(m)}`;
  const bestTitle = m.bestSan ? `Avec ${m.bestSan}` : '';

  return (
    <div className="card move-card" style={{ '--cat': CATEGORY_COLOR[m.category] } as React.CSSProperties} aria-live="polite">
      <div className="move-title">
        <CategoryIcon category={m.category} size={28} title={false} />
        <div>
          <h2>{moveLabel(m)} <span className="muted">{CATEGORY_LABEL[m.category]}</span></h2>
          {m.loss >= 2 && <p className="muted">{who} perdu {num(m.loss, 0)} % de chances de gain ({num(m.winBefore, 0)} % → {num(m.winAfter, 0)} %)</p>}
        </div>
      </div>

      {!mistake && <p>{INTRO[m.category]}</p>}
      {reasons.map((r) => <div key={r.title + r.text} className="reason"><b>{r.title}</b><p>{r.text}</p></div>)}
      {mistake && !reasons.length && <p>Pas de raison simple et sûre à donner ici. Compare les deux suites pour voir la différence.</p>}

      {m.bestUci && m.bestUci !== m.uci && m.after.terminal !== 'checkmate' && (
        <div className="compare">
          {m.after.lines.length > 0 && (
            <button aria-pressed={activeTitle === afterTitle} onClick={() => onLine(m.fenBefore, [m.uci, ...m.after.lines[0].pv.slice(0, 7)], afterTitle)}>
              <span className="muted">Joué</span><b>{m.san}</b><span className="see">Voir la suite</span>
            </button>
          )}
          <button className="good" aria-pressed={activeTitle === bestTitle} onClick={() => onLine(m.fenBefore, best.pv.slice(0, 8), bestTitle)}>
            <span className="muted">{mistake ? 'Il fallait jouer' : 'Le moteur préfère'}</span><b>{m.bestSan}</b><span className="see">Voir la suite</span>
          </button>
        </div>
      )}
      {secondMove && <p className="muted">Autre bonne idée : {frenchSan(secondMove.san)}.</p>}
    </div>
  );
}

function Summary({ top, review, onSelect }: { top: ReviewedMove[]; review: Review; onSelect: (m: ReviewedMove) => void }) {
  return (
    <div className="card">
      <h2>À retenir</h2>
      {top.length === 0 ? <p>Aucune grosse erreur dans cette partie. Bien joué !</p> : (
        <>
          <p className="muted">{top.length === 1 ? "Le moment qui t'a coûté le plus cher" : `Les ${top.length} moments qui t'ont coûté le plus cher`}</p>
          <ol className="top">
            {top.map((m) => (
              <li key={m.ply}>
                <button onClick={() => onSelect(m)}>
                  <CategoryIcon category={m.category} size={22} />
                  <span><b>{moveLabel(m)}</b> {reasonsFor(m)[0]?.title ?? `Il fallait jouer ${m.bestSan}`}</span>
                  <span className="loss">−{num(m.loss, 0)} %</span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
      {review.moves.length === 0 && <p>Aucun coup n'a été joué.</p>}
    </div>
  );
}

function MoveList({ moves, index, onSelect }: { moves: ReviewedMove[]; index: number; onSelect: (i: number) => void }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Défile dans la liste seulement, sans faire bouger la page.
    const box = ref.current;
    const el = box?.querySelector<HTMLElement>('[aria-current]');
    if (box && el) box.scrollTop = el.offsetTop - box.clientHeight / 2;
  }, [index]);
  const rows: ReviewedMove[][] = [];
  moves.forEach((m) => { (rows[m.number - 1] ??= []).push(m); });
  return (
    <ol className="moves" ref={ref}>
      {rows.map((row) => (
        <li key={row[0].number}>
          <span className="muted">{row[0].number}</span>
          {row.map((m) => (
            <button key={m.ply} className={isMistake(m.category) ? 'tinted' : undefined} style={{ '--cat': CATEGORY_COLOR[m.category] } as React.CSSProperties}
              aria-current={index === m.ply + 1 ? 'step' : undefined} onClick={() => onSelect(m.ply + 1)}>
              <CategoryIcon category={m.category} size={16} />{m.san}
            </button>
          ))}
        </li>
      ))}
    </ol>
  );
}

const ORDER: Category[] = ['gaffe', 'manquee', 'erreur', 'imprecision', 'bon', 'excellent', 'meilleur', 'theorique'];
function Counts({ review }: { review: Review }) {
  const count = (c: Category, mine: boolean) => review.moves.filter((m) => m.category === c && m.isMine === mine).length;
  return (
    <details className="card">
      <summary>Détail des coups par catégorie</summary>
      <table className="counts">
        <thead><tr><th scope="col">Catégorie</th><th scope="col">Toi</th><th scope="col">Adversaire</th></tr></thead>
        <tbody>{ORDER.map((c) => (
          <tr key={c}><th scope="row"><CategoryIcon category={c} size={18} title={false} /> {CATEGORY_LABEL[c]}</th><td>{count(c, true)}</td><td>{count(c, false)}</td></tr>
        ))}</tbody>
      </table>
    </details>
  );
}
