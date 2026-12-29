import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './style.css';
import './redesign.css';
import './experience.css';
import './board-performance.css';
import { installBoardRuntime } from './boardRuntime';
import './training.css';
import { applySettings, loadSettings } from './settingsStore';

applySettings(loadSettings());

const disposeBoardRuntime = installBoardRuntime();
window.addEventListener('pagehide', disposeBoardRuntime, { once: true });

// Resolve the worker and its scope from Vite's configured base path.
// This supports both root hosting and deployments under a project sub-path.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const appBase = new URL(import.meta.env.BASE_URL, window.location.href);
    const serviceWorkerUrl = new URL('sw.js', appBase);

    navigator.serviceWorker.register(serviceWorkerUrl, {
      scope: appBase.pathname,
      updateViaCache: 'none',
    }).catch((error) => {
      console.warn('Offline support could not be enabled:', error);
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>,
);
