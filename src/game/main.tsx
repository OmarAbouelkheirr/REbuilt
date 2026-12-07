import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { applyUiThemeCssVars } from '../style/uiTheme';
import { GameApp } from './GameApp';
import { useGame } from './store';

applyUiThemeCssVars(document.documentElement);

// Dev-only handle for playtesting and debugging from the console.
if (import.meta.env.DEV) (window as unknown as { __reboot: typeof useGame }).__reboot = useGame;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameApp />
  </StrictMode>,
);
