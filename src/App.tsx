import { useEffect, useRef, useState } from 'react';
import { Icon } from './components/icons.tsx';
import { WEB } from './lib/api.ts';
import { plural } from './lib/format.ts';
import { watchUpdates } from './lib/update.ts';
import { CoachScreen } from './screens/CoachScreen.tsx';
import { GamesScreen } from './screens/GamesScreen.tsx';
import { LessonScreen } from './screens/LessonScreen.tsx';
import { PracticeScreen } from './screens/PracticeScreen.tsx';
import { PuzzleHub, TacticsScreen } from './screens/PuzzleScreen.tsx';
import { RadarScreen } from './screens/RadarScreen.tsx';
import { ReviewScreen } from './screens/ReviewScreen.tsx';
import { StatsScreen } from './screens/StatsScreen.tsx';
import { SoundButton } from './components/SoundButton.tsx';
import { useApp } from './state.tsx';

function useRoute(): string[] {
  // « #page » ou « #page-argument » : les identifiants contiennent eux-mêmes des tirets.
  const read = () => (/^#([a-z]+)(?:-(.+))?$/.exec(location.hash) ?? []).slice(1).filter(Boolean);
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

const TABS = [
  { path: 'coach', label: 'Coach', icon: 'coach', also: ['lecon'] },
  { path: 'puzzles', label: 'Puzzles', icon: 'puzzles', also: ['tactique', 'radar', 'rejouer'] },
  { path: 'parties', label: 'Parties', icon: 'parties', also: ['review'] },
  { path: 'stats', label: 'Stats', icon: 'stats', also: [] as string[] },
] as const;

/** Sur téléphone, ces pages prennent tout l'écran : le bouton retour suffit. */
const FOCUS = ['tactique', 'radar', 'rejouer', 'lecon', 'review'];

function Page({ page, arg }: { page: string; arg?: string }) {
  switch (page) {
    case 'review': return arg ? <ReviewScreen key={arg} gameId={arg} /> : <GamesScreen />;
    case 'parties': return <GamesScreen />;
    case 'stats': return <StatsScreen />;
    case 'puzzles': return <PuzzleHub />;
    case 'tactique': return <TacticsScreen key={arg ?? 'tout'} theme={arg} />;
    case 'radar': return <RadarScreen />;
    case 'rejouer': return <PracticeScreen key={arg ?? 'toutes'} gameId={arg} />;
    case 'lecon': return <LessonScreen key={arg} id={arg} />;
    default: return <CoachScreen />;
  }
}

export function App() {
  const app = useApp();
  const [page = 'coach', arg] = useRoute();
  const busy = useRef(false);
  busy.current = FOCUS.includes(page) || app.queue.length > 0 || Boolean(app.sync?.running);
  useEffect(() => { if (WEB) watchUpdates(() => busy.current); }, []);
  const current = app.job && app.games.find((g) => g.id === app.job!.id);

  return (
    <div className={FOCUS.includes(page) && app.ready ? 'focus' : undefined}>
      <header className="topbar">
        <a className="brand" href="#coach"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width="34" height="34" /> Contrecoup</a>
        <span className="sound-slot"><SoundButton /></span>
        <nav aria-label="Écrans">
          {TABS.map((t) => (
            <a key={t.path} href={`#${t.path}`} aria-current={page === t.path || (t.also as readonly string[]).includes(page) ? 'page' : undefined}>
              <Icon name={t.icon} size={22} />{t.label}
            </a>
          ))}
        </nav>
      </header>

      {app.error && (
        <div className="alert" role="alert">
          <span>{app.error}</span>
          <button className="icon-btn" onClick={app.dismissError} aria-label="Fermer le message"><Icon name="fermer" size={16} /></button>
        </div>
      )}
      {app.sync?.error && !app.sync.running && page !== 'parties' && (
        <div className="alert" role="alert"><span>{app.sync.error}</span><button className="btn small" onClick={app.startSync}>Réessayer</button></div>
      )}
      {app.sync?.running && !app.games.length && <div className="job" role="status">{app.sync.message}</div>}
      {app.job && current && (
        <div className="job" role="status">
          <span className="job-text">
            Analyse contre <b>{current.opponent.username}</b>
            {app.job.total > 0 && ` : ${app.job.done} / ${app.job.total} positions`}
            {app.queue.length > 1 && `, encore ${plural(app.queue.length - 1, 'partie')} ensuite`}
          </span>
          <progress max={app.job.total || 1} value={app.job.done} aria-label="Avancement de l'analyse" />
          <button className="btn small" onClick={() => app.cancel()}>Arrêter</button>
        </div>
      )}
      <main>{app.ready ? <Page page={page} arg={arg} /> : <p className="empty">Chargement de tes parties…</p>}</main>
    </div>
  );
}
