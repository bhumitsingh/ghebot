import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
// Street-style type, bundled so the app needs no network for fonts (all OFL 1.1).
import '@fontsource/anton/400.css';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/jetbrains-mono/500.css';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
