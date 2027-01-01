import { createRoot } from 'react-dom/client';
import '@fontsource-variable/gabarito';
import '@fontsource-variable/figtree';
import './styles.css';
import { App } from './App.tsx';
import { WEB } from './lib/api.ts';
import { savedPlayer } from './lib/web.ts';
import { WelcomeScreen } from './screens/WelcomeScreen.tsx';
import { AppProvider } from './state.tsx';

createRoot(document.getElementById('root')!).render(
  WEB && !savedPlayer() ? <WelcomeScreen /> : <AppProvider><App /></AppProvider>,
);
