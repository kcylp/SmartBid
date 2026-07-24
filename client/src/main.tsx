import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import AppProviders from './app/providers/AppProviders';
import SessionGuard from './features/platform/SessionGuard';
import WorkspaceDatabaseGate from './app/WorkspaceDatabaseGate';
import DeveloperTokenStatsWindow from './features/developer/pages/DeveloperTokenStatsWindow';
import './styles.css';

const windowMode = new URLSearchParams(window.location.search).get('window');

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <AppProviders>
      {windowMode === 'token-stats' ? (
        <DeveloperTokenStatsWindow />
      ) : (
        <WorkspaceDatabaseGate>
          <SessionGuard>
            <App />
          </SessionGuard>
        </WorkspaceDatabaseGate>
      )}
    </AppProviders>
  </React.StrictMode>
);
