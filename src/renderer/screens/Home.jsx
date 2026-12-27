// The Home screen (2026 Spatial Command Center): Hero wave banner, filters, recently used carousel, platform grid/list, and status footer.

import React, { useEffect, useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import HomeGrid from '../components/HomeGrid.jsx';
import Icon from '../components/Icon.jsx';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'assistants', label: 'AI Assistants' },
  { id: 'search', label: 'Search' },
  { id: 'local', label: 'Local AI' },
  { id: 'open', label: 'Open Now' },
];

export default function Home() {
  const { state, actions } = useApp();
  const [addingUrl, setAddingUrl] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [nickInput, setNickInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [category, setCategory] = useState('all');
  const [layout, setLayout] = useState('grid');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const onSearch = (e) => setSearchQuery(e.detail || '');
    window.addEventListener('deskhub:home-search', onSearch);
    return () => window.removeEventListener('deskhub:home-search', onSearch);
  }, []);

  const firstName = state.profiles?.[0]?.displayName?.split(' ')[0] || 'there';

  const submitUrl = async () => {
    const res = await actions.addPlatformUrl(urlInput, nickInput);
    if (res.ok) {
      setAddingUrl(false);
      setUrlInput('');
      setNickInput('');
      setUrlError('');
    } else {
      setUrlError(res.reason === 'private-host' ? 'This address is not allowed in Desk Hub.' : res.reason === 'duplicate' ? 'Already in your Toolbox.' : 'Enter a valid http or https URL.');
    }
  };

  return (
    <div className="home">
      <section className="home-hero" aria-label="Welcome banner">
        <div className="home-hero-copy">
          <h1 className="home-hero-title">
            Welcome back, <span className="home-hero-accent">{firstName}!</span>
          </h1>
          <p className="home-hero-subtitle">
            Your all-in-one workspace for productivity, development and more.
          </p>
          <div className="home-hero-bar" aria-hidden="true" />
        </div>
        <svg className="home-hero-wave" viewBox="0 0 600 220" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="dhWave1" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60a5fa" stopOpacity="0.35" />
              <stop offset="55%" stopColor="#2563eb" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.9" />
            </linearGradient>
            <linearGradient id="dhWave2" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#93c5fd" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#1e40af" stopOpacity="0.75" />
            </linearGradient>
          </defs>
          <path d="M120 220 C210 150, 290 40, 440 35 C520 32, 565 15, 600 0 L600 220 Z" fill="url(#dhWave1)" />
          <path d="M220 220 C310 120, 410 95, 515 70 C560 60, 585 48, 600 35 L600 220 Z" fill="url(#dhWave2)" />
        </svg>
      </section>

      <div className="home-toolbar">
        <div className="home-section-head">
          <span className="home-section-icon" aria-hidden="true">
            <Icon name="grid" size={16} />
          </span>
          <div>
            <h2 className="home-title">Platforms</h2>
            <p className="home-subtitle">Choose where to work</p>
          </div>
        </div>

        <div className="home-toolbar-actions">
          <div className="filter-pills" role="tablist" aria-label="Filter platforms">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={category === cat.id}
                className={`filter-pill${category === cat.id ? ' active' : ''}`}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="view-toggle" role="group" aria-label="Layout view">
            <button
              type="button"
              className={`view-toggle-btn${layout === 'grid' ? ' active' : ''}`}
              aria-label="Grid view"
              onClick={() => setLayout('grid')}
            >
              <Icon name="grid" size={14} />
            </button>
            <button
              type="button"
              className={`view-toggle-btn${layout === 'list' ? ' active' : ''}`}
              aria-label="List view"
              onClick={() => setLayout('list')}
            >
              <Icon name="list" size={14} />
            </button>
          </div>

          <button
            type="button"
            className="add-platform-btn"
            aria-label="Add URL"
            onClick={() => { setAddingUrl(true); setUrlError(''); }}
          >
            <Icon name="plus" size={14} />
            <span>Add Platform</span>
          </button>
        </div>
      </div>

      <HomeGrid category={category} layout={layout} searchQuery={searchQuery} />

      <footer className="home-footer">
        <div className="home-footer-left">
          <span className="status-dot open" aria-hidden="true" />
          <span>DeskHub is ready</span>
          <span aria-hidden="true">|</span>
          <span>Build v0.1.0</span>
        </div>
        <div className="home-footer-right">
          <span>Work smarter. Dream bigger.</span>
        </div>
      </footer>

      {addingUrl && (
        <div className="scrim" role="presentation" onClick={() => setAddingUrl(false)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Add platform URL" onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }} onKeyDown={(e) => { if (e.key === 'Escape') setAddingUrl(false); }}>
            <button type="button" className="icon-button" style={{ position: 'absolute', top: 12, right: 12 }} aria-label="Close" onClick={() => setAddingUrl(false)}>×</button>
            <h2 className="dialog-title">Add to Tool box</h2>
            <input className="text-input dialog-input" placeholder="Paste a URL" value={urlInput} onChange={(e) => setUrlInput(e.target.value)} autoFocus />
            <input className="text-input dialog-input" placeholder="Nickname (optional)" value={nickInput} onChange={(e) => setNickInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submitUrl(); }} />
            {urlError && <p className="problem" role="alert">{urlError}</p>}
            <div className="dialog-buttons">
              <button type="button" className="button primary" onClick={submitUrl}>Add</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
