import { useMemo, useState } from 'react';
import type { Game } from '../../shared/types.ts';
import { Icon } from '../components/icons.tsx';
import { About } from '../components/About.tsx';
import { ONLINE, WEB } from '../lib/api.ts';
import { choosePlayer } from '../lib/web.ts';
import { describeTime, formatDate, num, OUTCOME, plural, TIME_CLASS } from '../lib/format.ts';
import { DEPTHS, useApp } from '../state.tsx';

const PAGE = 30;
const EMPTY = { outcome: '', time: '', color: '', opening: '', status: '', search: '' };

export function GamesScreen() {
  const app = useApp();
  const { games, sync } = app;
  const [filters, setFilters] = useState(EMPTY);
  const [more, setMore] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const set = (patch: Partial<typeof EMPTY>) => { setFilters((f) => ({ ...f, ...patch })); setShown(PAGE); };

  const openings = useMemo(() => [...new Set(games.map((g) => g.opening))].sort((a, b) => a.localeCompare(b, 'fr')), [games]);
  const times = useMemo(() => [...new Set(games.map((g) => g.timeClass))], [games]);
  const list = games.filter((g) =>
    (!filters.outcome || g.outcome === filters.outcome) &&
    (!filters.time || g.timeClass === filters.time) &&
    (!filters.color || g.color === filters.color) &&
    (!filters.opening || g.opening === filters.opening) &&
    (!filters.status || (filters.status === 'oui') === Boolean(app.analysisOf(g.id))) &&
    g.opponent.username.toLowerCase().includes(filters.search.trim().toLowerCase()));
  const newest = games[0]?.endTime;
  const next = list.filter((g) => g.moveCount > 0 && !app.analysisOf(g.id) && !app.queue.includes(g.id)).slice(0, 10);
  const filtered = Object.values(filters).some(Boolean);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tes parties</h1>
          <p className="muted">{sync?.running ? sync.message : `${plural(games.length, 'partie')} de ${app.username}`}{ONLINE && newest ? `, la dernière du ${formatDate(newest)}` : ''}</p>
        </div>
        {!ONLINE && (<button className="btn" onClick={app.startSync} disabled={sync?.running}>
            <Icon name="sync" size={18} />{sync?.running ? `Mise à jour… ${sync.total ? `${sync.done}/${sync.total}` : ''}` : 'Chercher les nouvelles'}
          </button>)}
      </div>
      {!ONLINE && !sync?.running && sync?.lastSync && (
        <p className="muted small-text checked">Vérifié à {new Date(sync.lastSync).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}. Chess.com met parfois quelques minutes à publier une partie finie.</p>
      )}
      {sync?.error && <div className="alert" role="alert"><span>{sync.error}</span></div>}

      <div className="chips" role="group" aria-label="Résultat">
        {[['', 'Toutes'], ['win', 'Gagnées'], ['loss', 'Perdues'], ['draw', 'Nulles']].map(([v, label]) => (
          <button key={v} aria-pressed={filters.outcome === v} onClick={() => set({ outcome: v })}>{label}</button>
        ))}
        <button aria-expanded={more} aria-label="Autres filtres" className="chip-more" onClick={() => setMore(!more)}><Icon name="filtre" size={18} />Filtres</button>
      </div>
      {more && (
        <div className="filters">
          <input type="search" placeholder="Adversaire" aria-label="Chercher un adversaire" value={filters.search} onChange={(e) => set({ search: e.target.value })} />
          <select aria-label="Cadence" value={filters.time} onChange={(e) => set({ time: e.target.value })}>
            <option value="">Toute cadence</option>{times.map((t) => <option key={t} value={t}>{TIME_CLASS[t] ?? t}</option>)}
          </select>
          <select aria-label="Couleur" value={filters.color} onChange={(e) => set({ color: e.target.value })}>
            <option value="">Blancs et Noirs</option><option value="w">Avec les Blancs</option><option value="b">Avec les Noirs</option>
          </select>
          <select aria-label="Ouverture" value={filters.opening} onChange={(e) => set({ opening: e.target.value })}>
            <option value="">Toute ouverture</option>{openings.map((o) => <option key={o}>{o}</option>)}
          </select>
          {!ONLINE && (
            <select aria-label="Analyse" value={filters.status} onChange={(e) => set({ status: e.target.value })}>
              <option value="">Analysées ou non</option><option value="oui">Analysées</option><option value="non">À analyser</option>
            </select>
          )}
          {filtered && <button className="btn quiet" onClick={() => set(EMPTY)}>Tout effacer</button>}
        </div>
      )}

      {!ONLINE && <div className="toolbar">
        {next.length > 0 && (
          <button className="btn primary" onClick={() => app.enqueue(next.map((g) => g.id))}>
            {next.length === 1 ? 'Analyser la prochaine partie' : `Analyser les ${next.length} prochaines`}
          </button>
        )}
        <label className="depth">Profondeur d'analyse
          <select value={app.depth} disabled={app.queue.length > 0} onChange={(e) => app.setDepth(Number(e.target.value))}>
            {DEPTHS.map((d) => <option key={d} value={d}>{d}{d === 14 ? ' (conseillée)' : d === 10 ? ' (rapide)' : d === 20 ? ' (très lente)' : ''}</option>)}
          </select>
        </label>
      </div>}

      {list.length === 0 ? (
        <p className="empty">{games.length ? 'Aucune partie ne correspond à ces filtres.' : sync?.running ? 'Tes parties arrivent…' : "Aucune partie pour l'instant. Clique sur « Chercher les nouvelles »."}</p>
      ) : (
        <ul className="games">{list.slice(0, shown).map((g) => <GameRow key={g.id} game={g} />)}</ul>
      )}
      {list.length > shown && <button className="btn more" onClick={() => setShown(shown + PAGE)}>Afficher plus ({list.length - shown})</button>}
      {WEB && <div className="block"><button className="btn quiet" onClick={() => choosePlayer('')}>Changer de joueur</button><About /></div>}
    </>
  );
}

/** Mini-courbe de mes chances de gain, pour reconnaître une partie d'un coup d'œil. */
function Spark({ wins }: { wins: number[] }) {
  const n = Math.max(1, wins.length - 1);
  const d = wins.map((w, i) => `${i ? 'L' : 'M'}${((i / n) * 100).toFixed(1)},${(38 - w * 0.36).toFixed(1)}`).join('');
  return (
    <svg className="spark-plot" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
      <line x1="0" x2="100" y1="20" y2="20" /><path d={d} />
    </svg>
  );
}

function GameRow({ game: g }: { game: Game }) {
  const app = useApp();
  const digest = app.digestOf(g);
  const running = app.job?.id === g.id;
  const waiting = app.queue.includes(g.id);
  const blunders = digest?.moves.filter((m) => m.category === 'gaffe').length ?? 0;
  const pct = running && app.job!.total ? Math.round((app.job!.done / app.job!.total) * 100) : 0;
  const body = (
    <>
      <span className={`result ${g.outcome}`}>{OUTCOME[g.outcome]}</span>
      <span className="game-main">
        <span className="game-opp"><i className={`side ${g.color}`} role="img" aria-label={g.color === 'w' ? 'Avec les Blancs' : 'Avec les Noirs'} /><b>{g.opponent.username}</b><small>{g.opponent.rating}</small></span>
        <small>{formatDate(g.endTime)}, {describeTime(g)}</small>
        <small title={g.openingFull}>{g.opening}, {g.ending}</small>
      </span>
      {digest && <Spark wins={digest.wins} />}
      {digest && digest.accuracy !== null && (
        <span className="game-score">
          <span><b>{num(digest.accuracy, 0)}</b><small>précision</small></span>
          <span><b>{blunders}</b><small>{blunders < 2 ? 'gaffe' : 'gaffes'}</small></span>
        </span>
      )}
    </>
  );
  if (digest && !running && !waiting) return <li><a className="game" href={`#review-${g.id}`}>{body}</a></li>;
  return (
    <li><div className="game">{body}
      <span className="game-action">
        {running ? <button className="btn small" onClick={() => app.cancel(g.id)}>{pct} %, arrêter</button>
          : waiting ? <button className="btn small quiet" onClick={() => app.cancel(g.id)}>En attente, retirer</button>
          : g.moveCount === 0 || ONLINE ? <small>{g.moveCount === 0 ? 'Aucun coup' : 'Pas encore analysée'}</small>
          : <button className="btn small" onClick={() => app.enqueue([g.id])}>Analyser</button>}
      </span>
    </div></li>
  );
}
