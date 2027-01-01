import { useMemo } from 'react';
import { Icon } from '../components/icons.tsx';
import { Install } from '../components/Install.tsx';
import { Mascot } from '../components/pieces.tsx';
import { num, plural } from '../lib/format.ts';
import { LESSONS } from '../lib/lessons.ts';
import { diagnose, type Diagnosis } from '../lib/stats.ts';
import { dayOf, GOALS, streak } from '../lib/training.ts';
import { useApp } from '../state.tsx';

const WHERE = { ouverture: "dans l'ouverture", milieu: 'en milieu de partie', finale: 'en finale' };

interface Advice { title: string; text: string; link: string; action: string; share: number }

/** Conseils tirés uniquement des chiffres de tes parties, du plus coûteux au moins coûteux. */
function advise(d: Diagnosis): Advice[] {
  const out: Advice[] = [];
  if (d.big && d.hanging) out.push({
    share: d.hanging / d.big,
    title: 'Tu laisses traîner tes pièces',
    text: `Dans ${d.hanging} de tes ${d.big} grosses erreurs, l'adversaire pouvait simplement prendre une pièce ou un pion. Rien de compliqué : il faut juste regarder avant de lâcher la pièce.`,
    link: '#radar', action: "M'entraîner au radar",
  });
  if (d.worstPhase && d.worstPhase.per100 > 0) out.push({
    share: 0.2,
    title: `Tu craques surtout ${WHERE[d.worstPhase.phase]}`,
    text: `Tu y fais ${num(d.worstPhase.per100, 0)} gaffes pour 100 coups, plus que dans le reste de la partie.${d.worstPhase.phase === 'milieu' ? " Il te manque un plan quand il n'y a rien à prendre." : ''}`,
    link: d.worstPhase.phase === 'milieu' ? '#lecon-milieu' : d.worstPhase.phase === 'ouverture' ? '#lecon-ouverture' : '#lecon-mats', action: 'Suivre la leçon',
  });
  if (d.winning && d.winningLost) out.push({
    share: 0.15,
    title: 'Tu laisses filer des parties gagnées',
    text: `Dans ${d.winning} parties, tu as eu une position presque gagnée. Tu en as laissé filer ${d.winningLost}.`,
    link: '#lecon-gagner', action: 'Apprendre à conclure',
  });
  return out.sort((a, b) => b.share - a.share);
}

export function CoachScreen() {
  const app = useApp();
  const played = useMemo(() => app.games.flatMap((game) => { const digest = app.digestOf(game); return digest ? [{ game, digest }] : []; }), [app.games, app.digestOf]);
  const advice = useMemo(() => advise(diagnose(played)), [played]);
  const day = dayOf(app.coach);
  const days = streak(app.coach);
  const steps = [
    { name: 'Radar', text: 'Repère tes pièces en danger', icon: 'radar', link: '#radar', done: day.radar, goal: GOALS.radar },
    { name: 'Puzzles', text: 'Trouve le coup gagnant', icon: 'puzzles', link: '#tactique', done: day.puzzles, goal: GOALS.puzzles },
    { name: 'Tes gaffes', text: 'Corrige tes propres erreurs', icon: 'rejouer', link: '#rejouer', done: day.gaffes, goal: GOALS.gaffes },
  ] as const;
  const next = steps.find((s) => s.done < s.goal);
  const lesson = LESSONS.find((l) => !app.coach.lessons[l.id]);
  const learned = LESSONS.filter((l) => app.coach.lessons[l.id]).length;

  return (
    <>
      <section className="hero">
        <Mascot size={96} mood={next ? 'calme' : 'content'} />
        <div>
          <h1>{next ? (steps.some((s) => s.done) ? 'On continue ?' : 'Ta séance du jour') : 'Séance terminée, bravo !'}</h1>
          <p>{next ? 'Une dizaine de minutes, dans cet ordre. Régulier vaut mieux que long.' : 'Va jouer une partie en 10 minutes et applique la routine des 3 questions.'}</p>
          {days > 0 && <p className="streak"><Icon name="serie" size={18} />{plural(days, 'jour')} d'affilée</p>}
        </div>
      </section>

      <Install />

      <ol className="session">
        {steps.map((s) => (
          <li key={s.name} className={s.done >= s.goal ? 'done' : s === next ? 'next' : undefined}>
            <a href={s.link}>
              <Icon name={s.done >= s.goal ? 'ok' : s.icon} size={26} />
              <span><b>{s.name}</b><small>{s.text}</small></span>
              <span className="dots" role="img" aria-label={`${s.done} sur ${s.goal}`}>
                {Array.from({ length: s.goal }, (_, i) => <i key={i} className={i < s.done ? 'on' : undefined} />)}
              </span>
            </a>
          </li>
        ))}
      </ol>

      {advice.length > 0 ? (
        <section className="block">
          <h2>Ce que tes parties m'apprennent</h2>
          <div className="advice">
            {advice.map((a) => (
              <article key={a.title}>
                <h3>{a.title}</h3>
                <p>{a.text}</p>
                <a className="btn" href={a.link}>{a.action}</a>
              </article>
            ))}
          </div>
          <p className="muted small-text">D'après {plural(played.length, 'partie analysée', 'parties analysées')}.</p>
        </section>
      ) : (
        <section className="block"><h2>Ton diagnostic</h2><p>{app.job || app.sync?.running ? 'Je lis tes parties, mon diagnostic arrive. Commence par une leçon en attendant.' : <>Analyse quelques parties et je te dirai quoi travailler en premier. <a href="#parties">Voir mes parties</a></>}</p></section>
      )}

      <section className="block">
        <div className="line-head"><h2>Leçons</h2><span className="muted">{learned} sur {LESSONS.length} terminées</span></div>
        <ol className="lessons">
          {LESSONS.map((l) => (
            <li key={l.id}>
              <a href={`#lecon-${l.id}`} className={l === lesson ? 'next' : undefined}>
                <span className={`tick${app.coach.lessons[l.id] ? ' on' : ''}`}>{app.coach.lessons[l.id] ? <Icon name="ok" size={18} /> : <Icon name="lecon" size={18} />}</span>
                <span><b>{l.title}</b><small>{l.summary}</small></span>
                {app.coach.lessons[l.id] && <span className="sr">Terminée</span>}
              </a>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
