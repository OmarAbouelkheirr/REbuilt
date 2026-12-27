import { createRoot } from 'react-dom/client';
import { applyUiThemeCssVars } from '../style/uiTheme';
import { setCodeLanguage, setLocale } from '../game/i18n';
import { preloadGameModels } from '../game/scene/models';
import { useGame } from '../game/store';
import '../game/ui/styles/game.css';
import '../game/ui/styles/rtl.css';
import './presentation.css';
import { goTo } from './control';
import { useDeck } from './deck';
import { Notes } from './Notes';
import { Presentation } from './Presentation';
import { ensureCity, setHour, stage } from './stage/director';
import { cine } from './stage/cine';

applyUiThemeCssVars(document.documentElement);
const root = createRoot(document.getElementById('root')!);

if (new URLSearchParams(window.location.search).has('notes')) {
  root.render(<Notes />);
} else {
  // Arabic for this page only: nothing is written to the settings of the player's own game.
  setLocale('ar-EG');
  setCodeLanguage('en');
  document.documentElement.classList.add('is-rtl');
  useGame.setState((s) => ({
    settings: {
      ...s.settings,
      locale: 'ar-EG',
      codeLanguage: 'en',
      quality: 'high',
      hubVoice: false,
      hubChatVoice: false,
    },
  }));
  preloadGameModels();
  if (import.meta.env.DEV)
    Object.assign(window, {
      __deck: useDeck,
      __reboot: useGame,
      __go: goTo,
      __stage: stage,
      __cine: cine,
      __hour: setHour,
    });
  root.render(<Presentation world={ensureCity()} />);
}
