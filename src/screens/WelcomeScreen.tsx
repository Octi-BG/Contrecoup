import { useState, type FormEvent } from 'react';
import { About } from '../components/About.tsx';
import { Install } from '../components/Install.tsx';
import { Mascot } from '../components/pieces.tsx';
import { choosePlayer, playerExists } from '../lib/web.ts';

/** Premier écran de la version publique : un pseudo suffit. */
export function WelcomeScreen() {
  const [name, setName] = useState('');
  const [state, setState] = useState<'idle' | 'checking'>('idle');
  const [problem, setProblem] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const player = name.trim().replace(/^@/, '');
    if (!/^[\w-]{2,30}$/.test(player)) { setProblem('Écris ton pseudo tel qu’il apparaît sur Chess.com.'); return; }
    setState('checking');
    setProblem('');
    try {
      if (await playerExists(player)) { choosePlayer(player); return; }
      setProblem(`Personne ne s'appelle « ${player} » sur Chess.com. Vérifie l'orthographe.`);
    } catch (err) { setProblem((err as Error).message); }
    setState('idle');
  };

  return (
    <main className="welcome">
      <Mascot size={132} mood={problem ? 'oups' : state === 'checking' ? 'pense' : 'calme'} />
      <h1>Comprends enfin pourquoi tu perds aux échecs</h1>
      <p>Contrecoup relit tes parties Chess.com, t'explique tes gaffes en français simple et te prépare des exercices. Gratuit, sans compte.</p>
      <form onSubmit={(e) => { void submit(e); }}>
        <label htmlFor="pseudo">Ton pseudo Chess.com</label>
        <div className="welcome-row">
          <input id="pseudo" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" autoCorrect="off" autoComplete="username" spellCheck={false} />
          <button className="btn primary" disabled={state === 'checking'}>{state === 'checking' ? 'Je cherche…' : 'Voir mes parties'}</button>
        </div>
        <p className="problem" role="alert">{problem}</p>
      </form>
      <Install />
      <About />
    </main>
  );
}
