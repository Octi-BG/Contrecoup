/** Mise à jour automatique du site public, y compris quand il est installé sur un téléphone. */
let pending = '';
let last = 0;

async function look() {
  if (document.visibilityState !== 'visible' || Date.now() - last < 60_000) return;
  last = Date.now();
  try {
    const res = await fetch(new URL('version.json', document.baseURI), { cache: 'no-store' });
    const { version } = (await res.json()) as { version: string };
    if (version && version !== __VERSION__) pending = version;
  } catch { /* hors connexion : on regardera plus tard */ }
}

/** Recharge une seule fois par raison, pour ne jamais tourner en boucle. */
function reloadOnce(reason: string) {
  if (sessionStorage.getItem('recharge') === reason) return;
  sessionStorage.setItem('recharge', reason);
  location.reload();
}

/** `isBusy` : exercice en cours ou analyse lancée, on attend pour ne rien interrompre. */
export function watchUpdates(isBusy: () => boolean) {
  const step = async () => { await look(); if (pending && !isBusy()) reloadOnce(pending); };
  const on = () => { void step(); };
  on();
  setInterval(on, 30_000);
  document.addEventListener('visibilitychange', on);
  window.addEventListener('hashchange', on);
  // Un morceau de l'ancienne version a disparu du serveur : il faut la nouvelle.
  window.addEventListener('vite:preloadError', () => reloadOnce('fichier manquant'));
}
