import type { ReactNode } from 'react';
import type { Category } from '../lib/scoring.ts';

/** Icônes originales : chaque catégorie a sa forme, la couleur ne fait que la renforcer. */
const SHAPES: Record<Category, ReactNode> = {
  theorique: <path d="M5 3h6v10l-3-2.6L5 13z" />, // marque-page
  meilleur: <><circle cx="8" cy="8" r="4.6" /><circle cx="8" cy="8" r="1.1" fill="currentColor" /></>, // en plein dans la cible
  excellent: <path d="M4 8.2l4-4 4 4M4 12.4l4-4 4 4" />,
  bon: <path d="M4 10l4-4 4 4" />,
  imprecision: <path d="M2.8 9c1.7-3 3.5-3 5.2-1s3.5 2 5.2-1" />,
  erreur: <path d="M4 6l4 4 4-4" />,
  gaffe: <path d="M9.4 2.4L5 8.3h5.4L6.6 13.6" />, // fêlure
  manquee: <><path d="M12.4 6.4A4.8 4.8 0 1 0 12.6 9" /><path d="M9.6 6.5h3.1V3.4" /></>, // le coup est passé
};

export const CATEGORY_LABEL: Record<Category, string> = {
  theorique: 'Théorique', meilleur: 'Meilleur coup', excellent: 'Excellent', bon: 'Bon',
  imprecision: 'Imprécision', erreur: 'Erreur', gaffe: 'Gaffe', manquee: 'Occasion manquée',
};
export const CATEGORY_COLOR: Record<Category, string> = {
  theorique: 'var(--c-theorique)', meilleur: 'var(--c-meilleur)', excellent: 'var(--c-excellent)', bon: 'var(--c-bon)',
  imprecision: 'var(--c-imprecision)', erreur: 'var(--c-erreur)', gaffe: 'var(--c-gaffe)', manquee: 'var(--c-manquee)',
};

export function CategoryIcon({ category, size = 18, title = true }: { category: Category; size?: number; title?: boolean }) {
  return (
    <svg className="cat-icon" viewBox="0 0 16 16" width={size} height={size} style={{ background: CATEGORY_COLOR[category] }}
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      role={title ? 'img' : undefined} aria-label={title ? CATEGORY_LABEL[category] : undefined} aria-hidden={!title}>
      {SHAPES[category]}
    </svg>
  );
}

const UI = {
  installer: <><path d="M10 3v9M6.500 8.500 10 12l3.500-3.500" /><path d="M4 13.500V17h12v-3.500" /></>,
  son: <><path d="M3 8v4h3l4 3.500v-11L6 8z" /><path d="M13 7.500a3.500 3.500 0 0 1 0 5M15 5a7 7 0 0 1 0 10" /></>,
  muet: <><path d="M3 8v4h3l4 3.500v-11L6 8z" /><path d="M13.500 8l4 4M17.500 8l-4 4" /></>,
  coach: <><circle cx="10" cy="6" r="3.500" /><path d="M8 9.500 6 15h8l-2-5.500M4.500 17.500h11" /></>,
  puzzles: <path d="M4 7h3.500a2 2 0 1 1 4 0H15v3.500a2 2 0 1 1 0 4V17H4z" />,
  radar: <><circle cx="10" cy="10" r="7.200" /><circle cx="10" cy="10" r="3" /><path d="M10 10l5-5" /></>,
  serie: <path d="M10 2.500c.5 3.500 5 5 5 9.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.500 1 2 2 2 1-2 0-5 1-7.500z" />,
  ok: <path d="M4 10.500l4 4 8-9" />,
  lecon: <path d="M10 5.500C8 4 5.500 3.500 3 3.500v11.500c2.500 0 5 .5 7 2 2-1.500 4.500-2 7-2V3.500c-2.500 0-5 .5-7 2zM10 5.500V17" />,
  filtre: <path d="M3 5h14M6 10h8M8.500 15h3" />,
  parties: <path d="M3 5h14M3 10h14M3 15h9" />,
  rejouer: <><path d="M4 10a6 6 0 1 0 2-4.5" /><path d="M6.2 2.2v3.6h3.6" /></>,
  stats: <path d="M4 16V9M10 16V4M16 16v-5" />,
  debut: <path d="M15 4l-6 6 6 6M5 4v12" />,
  prec: <path d="M12.5 4l-6 6 6 6" />,
  suiv: <path d="M7.5 4l6 6-6 6" />,
  fin: <path d="M5 4l6 6-6 6M15 4v12" />,
  fermer: <path d="M5 5l10 10M15 5L5 15" />,
  retour: <path d="M16 10H4M9 5l-5 5 5 5" />,
  sync: <><path d="M16 9a6 6 0 0 0-10.700-2.800L4 8M4 11a6 6 0 0 0 10.700 2.800L16 12" /><path d="M4 4v4h4M16 16v-4h-4" /></>,
  indice: <><circle cx="10" cy="8" r="4.500" /><path d="M8 15h4M8.800 17.500h2.400" /></>,
};
export function Icon({ name, size = 20 }: { name: keyof typeof UI; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{UI[name]}</svg>
  );
}
