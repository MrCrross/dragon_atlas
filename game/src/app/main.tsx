import { createRoot } from 'react-dom/client';
import { createGameStore } from '../features/game-session';
import { App } from './App';

const host = document.getElementById('app');
if (!host) throw new Error('Missing application root');
createRoot(host).render(<App store={createGameStore()} />);
