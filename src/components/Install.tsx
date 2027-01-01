import { useEffect, useState } from 'react';
import { WEB } from '../lib/api.ts';
import { Icon } from './icons.tsx';

interface InstallEvent extends Event { prompt(): Promise<unknown> }

// Android et ordinateur : le navigateur propose l'installation très tôt, on la garde pour le bouton.
let offer: InstallEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e as InstallEvent;
  window.dispatchEvent(new Event('install-pret'));
});

const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** Bouton d'installation. Sur iPhone, Apple impose de passer par le menu : on montre les étapes. */
export function Install() {
  const [ready, setReady] = useState(offer !== null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setReady(true);
    window.addEventListener('install-pret', on);
    return () => window.removeEventListener('install-pret', on);
  }, []);
  if (!WEB || installed || (!isApple && !ready)) return null;

  const click = () => {
    if (!offer) { setOpen(!open); return; }
    void offer.prompt();
    offer = null;
    setReady(false);
  };
  return (
    <div className="install">
      <button className="btn" aria-expanded={isApple ? open : undefined} onClick={click}><Icon name="installer" size={20} />Installer l'appli</button>
      {open && (
        <ol>
          <li>Ouvre cette page dans <b>Safari</b>.</li>
          <li>Touche <b>Partager</b>, le carré avec une flèche vers le haut. S'il n'est pas visible, touche d'abord <b>•••</b>.</li>
          <li>Choisis <b>Sur l'écran d'accueil</b> (parfois sous « En voir plus »), puis <b>Ajouter</b>.</li>
          <li>Ouvre Contrecoup depuis sa nouvelle icône et entre ton pseudo : l'appli garde sa propre progression, séparée de Safari.</li>
        </ol>
      )}
    </div>
  );
}
