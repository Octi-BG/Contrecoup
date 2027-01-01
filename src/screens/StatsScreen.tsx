import { useMemo, useRef, useState } from 'react';
import { formatDate, formatShortDate, num, plural, TIME_CLASS } from '../lib/format.ts';
import { average, countIn, movingAverage, openingStats, phaseStats, type OpeningStat, type PhaseStat, type Played } from '../lib/stats.ts';
import { useApp } from '../state.tsx';

const PHASE_LABEL = { ouverture: 'Ouverture', milieu: 'Milieu de partie', finale: 'Finale' };
const PHASE_WHERE = { ouverture: "dans l'ouverture", milieu: 'en milieu de partie', finale: 'en finale' };

export function StatsScreen() {
  const app = useApp();
  const [time, setTime] = useState('');
  const [color, setColor] = useState('');
  const times = useMemo(() => [...new Set(app.games.map((g) => g.timeClass))], [app.games]);
  const games = useMemo(() => app.games.filter((g) => (!time || g.timeClass === time) && (!color || g.color === color)), [app.games, time, color]);
  // Du plus ancien au plus récent, pour lire l'évolution de gauche à droite.
  const reviews = useMemo(() => games.flatMap((game) => { const digest = app.digestOf(game); return digest?.moves.length ? [{ game, digest }] : []; }).reverse(), [games, app.digestOf]);

  const wins = games.filter((g) => g.outcome === 'win').length;
  const accuracies = reviews.flatMap((r) => (r.digest.accuracy === null ? [] : [r.digest.accuracy]));
  const phases = phaseStats(reviews);
  const comparable = phases.filter((p) => p.moves >= 20);
  const worst = comparable.length > 1 ? comparable.reduce((a, b) => (b.per100 > a.per100 ? b : a)) : null;
  const blunders = average(reviews.map((r) => countIn(r.digest, 'gaffe')));
  const missed = average(reviews.map((r) => countIn(r.digest, 'manquee')));
  const accuracy = average(accuracies);

  return (
    <>
      <div className="page-head"><div><h1>Tes stats</h1>
        <p className="muted">{plural(reviews.length, 'partie analysée', 'parties analysées')} sur {num(games.length)}</p></div></div>
      <div className="filters">
        <select aria-label="Cadence" value={time} onChange={(e) => setTime(e.target.value)}>
          <option value="">Toutes les cadences</option>{times.map((t) => <option key={t} value={t}>{TIME_CLASS[t] ?? t}</option>)}
        </select>
        <select aria-label="Couleur" value={color} onChange={(e) => setColor(e.target.value)}>
          <option value="">Blancs et Noirs</option><option value="w">Avec les Blancs</option><option value="b">Avec les Noirs</option>
        </select>
      </div>
      {games.length === 0 ? <p className="empty">Aucune partie avec ces filtres.</p> : (
        <div className="stats">
          <dl className="tiles">
            <div><dt>Gaffes par partie</dt><dd>{blunders === null ? '–' : num(blunders)}</dd></div>
            <div><dt>Occasions manquées par partie</dt><dd>{missed === null ? '–' : num(missed)}</dd></div>
            <div><dt>Précision moyenne</dt><dd>{accuracy === null ? '–' : num(accuracy)}</dd></div>
            <div><dt>Parties gagnées</dt><dd>{num((100 * wins) / games.length, 0)} %</dd></div>
          </dl>
          {reviews.length === 0 ? (
            <div className="card empty"><p>Analyse quelques parties pour voir où tu craques et comment ta précision évolue.</p><a className="btn primary" href="#parties">Choisir des parties</a></div>
          ) : (
            <>
              <section className="card">
                <h2>{worst && worst.per100 > 0 ? `Tu craques surtout ${PHASE_WHERE[worst.phase]}` : 'Où tu craques'}</h2>
                <p className="muted">Nombre de gaffes pour 100 de tes coups</p>
                <PhaseBars data={phases} />
              </section>
              <section className="card">
                <h2>Ta précision au fil des parties</h2>
                <AccuracyChart reviews={reviews.filter((r) => r.digest.accuracy !== null)} />
              </section>
            </>
          )}
          <section className="card wide">
            <h2>Résultats par ouverture</h2>
            <p className="muted">Sur toutes tes parties, analysées ou non</p>
            <OpeningBars data={openingStats(games)} />
          </section>
        </div>
      )}
    </>
  );
}

function PhaseBars({ data }: { data: PhaseStat[] }) {
  const max = Math.max(...data.map((d) => d.per100), 1);
  return (
    <div className="hbars">
      {data.map((d) => (
        <div key={d.phase} className="hbar">
          <span>{PHASE_LABEL[d.phase]}</span>
          <div className="hbar-track"><i style={{ width: `${(d.per100 / max) * 100}%` }} /><b>{d.moves ? num(d.per100) : '–'}</b></div>
          <small className="muted">{plural(d.blunders, 'gaffe')} en {plural(d.moves, 'coup')}</small>
        </div>
      ))}
    </div>
  );
}

const W = 600, H = 220;
function AccuracyChart({ reviews }: { reviews: Played[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const values = reviews.map((r) => r.digest.accuracy!);
  const trend = movingAverage(values, 5);
  const n = reviews.length;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v: number) => 100 - v;
  const pick = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    setHover(Math.round(Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * (n - 1)));
  };
  const h = hover !== null && reviews[hover] ? hover : null;

  return (
    <>
      <div className="legend"><span><i className="dot" />Une partie</span>{n > 2 && <span><i className="stroke" />Moyenne des 5 dernières</span>}</div>
      <div className="acc">
        <div className="acc-y" aria-hidden="true"><span>100</span><span>50</span><span>0</span></div>
        <div className="acc-plot" ref={ref} onPointerMove={(e) => pick(e.clientX)} onPointerLeave={() => setHover(null)} role="img"
          aria-label={`Précision des ${n} parties analysées, dernière moyenne ${num(trend.at(-1)!)}`}>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
            {[0, 50, 100].map((v) => <line key={v} x1="0" x2={W} y1={(y(v) / 100) * H} y2={(y(v) / 100) * H} className="grid" />)}
            {h !== null && <line x1={(x(h) / 100) * W} x2={(x(h) / 100) * W} y1="0" y2={H} className="winchart-cross" />}
            {n > 2 && <path className="acc-line" d={trend.map((v, i) => `${i ? 'L' : 'M'}${((x(i) / 100) * W).toFixed(1)},${((y(v) / 100) * H).toFixed(1)}`).join('')} />}
          </svg>
          {values.map((v, i) => <i key={reviews[i].game.id} className={`acc-dot${h === i ? ' on' : ''}`} style={{ left: `${x(i)}%`, top: `${y(v)}%` }} />)}
          {h !== null && (
            <div className="tip" style={{ left: `clamp(80px, ${x(h)}%, calc(100% - 80px))` }}>
              <strong>{num(values[h])}</strong><span>{reviews[h].game.opponent.username}, {formatDate(reviews[h].game.endTime)}</span>
              {n > 2 && <span>Moyenne : {num(trend[h])}</span>}
            </div>
          )}
        </div>
        <div className="acc-x" aria-hidden="true"><span>{formatShortDate(reviews[0].game.endTime)}</span>{n > 1 && <span>{formatShortDate(reviews[n - 1].game.endTime)}</span>}</div>
      </div>
      <details><summary>Voir les chiffres</summary>
        <table className="counts"><thead><tr><th scope="col">Partie</th><th scope="col">Précision</th><th scope="col">Gaffes</th></tr></thead>
          <tbody>{[...reviews].reverse().map((r) => (
            <tr key={r.game.id}><th scope="row"><a href={`#review-${r.game.id}`}>{r.game.opponent.username}</a> <span className="muted">{formatDate(r.game.endTime)}</span></th><td>{num(r.digest.accuracy!)}</td><td>{countIn(r.digest, 'gaffe')}</td></tr>
          ))}</tbody></table>
      </details>
    </>
  );
}

const PARTS = [['win', 'Victoires', 'victoire'], ['draw', 'Nulles', 'nulle'], ['loss', 'Défaites', 'défaite']] as const;
function OpeningBars({ data }: { data: OpeningStat[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? data : data.slice(0, 8);
  const max = Math.max(...data.map((d) => d.total));
  return (
    <>
      <div className="legend">{PARTS.map(([k, label]) => <span key={k}><i className={`box ${k}`} />{label}</span>)}</div>
      <div className="openings">
        {shown.map((d) => (
          <div key={d.opening} className="opening">
            <span>{d.opening}</span>
            <div className="stack" role="img" aria-label={PARTS.map(([k, , one]) => plural(d[k], one)).join(', ')}>
              <div style={{ width: `${(d.total / max) * 100}%` }}>
                {PARTS.map(([k, , one]) => d[k] > 0 && <i key={k} className={k} style={{ flexGrow: d[k] }} title={plural(d[k], one)}>{d[k]}</i>)}
              </div>
            </div>
            <small className="muted">{num((100 * d.win) / d.total, 0)} % gagnées</small>
          </div>
        ))}
      </div>
      {data.length > 8 && <button className="btn small quiet" onClick={() => setAll(!all)}>{all ? 'Réduire' : `Voir les ${data.length} ouvertures`}</button>}
    </>
  );
}
