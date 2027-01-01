// Starts the React shell.

import React from 'react';
import { createRoot } from 'react-dom/client';
import { IconContext } from '@phosphor-icons/react';
import '@fontsource-variable/inter';
import { AppProvider } from './state/AppContext.jsx';
import App from './App.jsx';
import RailOverlayApp from './components/RailOverlayApp.jsx';
import './styles/tokens.css';
import './styles/home-redesign-tokens.css';
import './styles/base.css';
import './styles/sidebar.css';
import './styles/sidebar-v2.css';
import './styles/home.css';
import './styles/home-v2.css';
import './styles/search-v2.css';
import './styles/strip.css';
import './styles/titlebar.css';
import './styles/top-bar-ui.css';
import './styles/settings.css';
import './styles/overlays.css';
import './styles/ai-workspace.css';
import './styles/management-page.css';

const isRailOverlay = typeof window !== 'undefined' && window.location.search.includes('mode=rail');

createRoot(document.getElementById('root')).render(
  <IconContext.Provider value={{ size: 20, weight: 'regular' }}>
    {isRailOverlay ? (
      <RailOverlayApp />
    ) : (
      <AppProvider>
        <App />
      </AppProvider>
    )}
  </IconContext.Provider>,
);
