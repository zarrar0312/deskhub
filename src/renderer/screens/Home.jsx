// The Home screen (Box 1 2.4): title, optional "Open now" chips, and the platform grid.

import React, { useState } from 'react';
import { useApp } from '../state/AppContext.jsx';
import HomeGrid from '../components/HomeGrid.jsx';

export default function Home() {
  const { state, actions } = useApp();
  const [addingUrl, setAddingUrl] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [nickInput, setNickInput] = useState('');
  const [urlError, setUrlError] = useState('');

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
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <div>
          <h1 className="home-title">Platforms</h1>
          <p className="home-subtitle muted">Choose where to work.</p>
        </div>
        <button type="button" className="button primary" aria-label="Add URL" onClick={() => { setAddingUrl(true); setUrlError(''); }}>+</button>
      </div>
      <HomeGrid />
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
