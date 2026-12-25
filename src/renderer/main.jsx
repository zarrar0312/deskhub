// Starts the React shell.

import React from 'react';
import { createRoot } from 'react-dom/client';
import { AppProvider } from './state/AppContext.jsx';
import App from './App.jsx';
import './styles/tokens.css';
import './styles/base.css';
import './styles/sidebar.css';
import './styles/home.css';
import './styles/strip.css';
import './styles/settings.css';
import './styles/overlays.css';
import './styles/ai-workspace.css';
import './styles/management-page.css';

createRoot(document.getElementById('root')).render(
  <AppProvider>
    <App />
  </AppProvider>,
);
