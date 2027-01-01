import type { Game, PositionEval } from '../../shared/types.ts';

const date = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const short = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });
export const formatDate = (s: number) => date.format(s * 1000);
export const formatShortDate = (s: number) => short.format(s * 1000);
export const num = (n: number, digits = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${Math.abs(n) < 2 ? one : many}`;

export const TIME_CLASS: Record<string, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapide', daily: 'Différé' };
export const OUTCOME = { win: 'Victoire', draw: 'Nulle', loss: 'Défaite' } as const;

export function formatTimeControl(tc: string): string {
  if (tc.includes('/')) {
    const days = Math.round(Number(tc.split('/')[1]) / 86_400);
    return `${plural(days, 'jour')} par coup`;
  }
  const [base, inc] = tc.split('+').map(Number);
  const main = base >= 60 ? `${num(base / 60)} min` : `${base} s`;
  return inc ? `${main} + ${inc} s` : main;
}

export const describeTime = (g: Game) => `${TIME_CLASS[g.timeClass] ?? g.timeClass}, ${formatTimeControl(g.timeControl)}`;

/** Évaluation courte de mon point de vue : « +1,3 », « −0,4 », « Mat 3 ». `mine` : est-ce à moi de jouer ? */
export function formatEval(e: PositionEval, mine: boolean): string {
  if (e.terminal === 'checkmate') return 'Mat';
  if (e.terminal) return '=';
  const s = e.lines[0]?.score;
  if (!s) return '';
  if (s.mate !== undefined) return `${(s.mate > 0) === mine ? '' : '−'}M${Math.abs(s.mate)}`;
  const v = ((mine ? 1 : -1) * s.cp!) / 100;
  return `${v > 0.04 ? '+' : v < -0.04 ? '−' : ''}${Math.abs(v).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
}
