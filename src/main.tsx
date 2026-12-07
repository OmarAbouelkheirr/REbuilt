import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { GameApp } from './game/GameApp';
import { App } from './previewer/App';
import './previewer/styles.css';

export function RootShell() {
  const [isGame, setIsGame] = useState(
    () => new URLSearchParams(window.location.search).get('mode') === 'game',
  );

  const enterGame = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('mode', 'game');
    window.history.replaceState({}, '', url);
    setIsGame(true);
  };

  const exitGame = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('mode');
    window.history.replaceState({}, '', url);
    setIsGame(false);
  };

  return isGame ? (
    <GameApp onExitToPreviewer={exitGame} />
  ) : (
    <App onLaunchGame={enterGame} />
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootShell />
  </StrictMode>,
);
