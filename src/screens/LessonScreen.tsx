import { useState } from 'react';
import { Chess } from 'chess.js';
import { Board, type Mark } from '../components/Board.tsx';
import { Exercise, Feedback } from '../components/Exercise.tsx';
import { tryMove } from '../lib/chess.ts';
import { playBad, playGood, playWin } from '../lib/sound.ts';
import { LESSONS, type LessonStep } from '../lib/lessons.ts';
import { useApp } from '../state.tsx';

export function LessonScreen({ id }: { id?: string }) {
  const app = useApp();
  const at = LESSONS.findIndex((l) => l.id === id);
  const lesson = LESSONS[at];
  const [step, setStep] = useState(0);
  if (!lesson) return <p className="empty">Cette leçon n'existe pas. <a href="#coach">Retour au coach</a></p>;

  if (step >= lesson.steps.length) {
    const next = LESSONS.slice(at + 1).find((l) => !app.coach.lessons[l.id]);
    return (
      <Exercise back="#coach" title={lesson.title}>
        <Feedback tone="right"><b>Leçon terminée !</b><span>Mets-la en pratique tout de suite, c'est comme ça qu'elle rentre.</span></Feedback>
        <div className="links">
          <a className="btn primary" href={lesson.id === 'routine' ? '#radar' : '#tactique'}>{lesson.id === 'routine' ? 'Essayer le radar' : 'Faire des puzzles'}</a>
          {next && <a className="btn" href={`#lecon-${next.id}`}>Leçon suivante : {next.title}</a>}
          <a className="btn quiet" href="#coach">Retour au coach</a>
        </div>
      </Exercise>
    );
  }
  const go = (n: number) => {
    if (n >= lesson.steps.length && !app.coach.lessons[lesson.id]) app.updateCoach((s) => ({ ...s, lessons: { ...s.lessons, [lesson.id]: 1 } }));
    if (n >= lesson.steps.length) playWin();
    setStep(n);
  };
  return <Step key={step} title={lesson.title} step={lesson.steps[step]} at={step} count={lesson.steps.length} onGo={go} />;
}

function Step({ title, step, at, count, onGo }: { title: string; step: LessonStep; at: number; count: number; onGo: (n: number) => void }) {
  const [played, setPlayed] = useState<{ fen: string; from: string; to: string } | null>(null);
  const [wrong, setWrong] = useState(false);
  const { ask } = step;

  const answer = (uci: string): boolean => {
    const chess = new Chess(step.fen);
    const m = tryMove(chess, uci);
    if (!m) return false;
    if (ask!.accept.includes(uci) || chess.isCheckmate()) {
      setWrong(false);
      playGood();
      setPlayed({ fen: m.after, from: m.from, to: m.to });
      return true;
    }
    playBad();
    setWrong(true);
    return false;
  };

  return (
    <Exercise back="#coach" title={title} extra={`${at + 1} / ${count}`}
      board={step.fen && (
        <Board id="lecon" fen={played?.fen ?? step.fen} side={step.fen.split(' ')[1] as 'w' | 'b'} lastMove={played ?? undefined}
          marks={played ? undefined : Object.fromEntries((step.marks ?? []).map((s) => [s, 'focus' as Mark]))}
          onMove={ask && !played ? answer : undefined} />
      )}>
      <progress max={count} value={at + (ask && !played ? 0 : 1)} aria-label="Avancement de la leçon" />
      <p className="lesson-text">{step.text}</p>
      {ask && (
        <Feedback tone={played ? 'right' : wrong ? 'wrong' : 'idle'}>
          {played ? ask.good : wrong ? <><b>Pas tout à fait.</b><span>{ask.retry}</span></> : <b>{ask.prompt}</b>}
        </Feedback>
      )}
      <div className="links">
        <button className="btn primary" disabled={Boolean(ask) && !played} onClick={() => onGo(at + 1)}>{at + 1 === count ? 'Terminer' : 'Continuer'}</button>
        {at > 0 && <button className="btn quiet" onClick={() => onGo(at - 1)}>Revenir</button>}
        {ask && !played && <button className="btn quiet" onClick={() => answer(ask.accept[0])}>Montre-moi</button>}
      </div>
    </Exercise>
  );
}
