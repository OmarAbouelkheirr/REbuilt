import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './previewer/App';
import './previewer/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
