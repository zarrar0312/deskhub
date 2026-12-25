// Video Editor using @clipkit/editor base + FFmpeg wrapper for trim/rotate/mute/export (D3, remaining-checklist 9.4).
// Heavy FFmpeg jobs run in a separate process with calm progress notice and Cancel control.

import React, { useEffect, useState } from 'react';
import { Editor as ClipkitEditor } from '@clipkit/editor';
import { calmMessage } from '../../../shared/error-catalogue.js';
import Icon from '../Icon.jsx';

export default function VideoEditorModal({ row, filePath, onClose, onSaved, onOpenDownload }) {
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(10);
  const [rotateDeg, setRotateDeg] = useState(0);
  const [mute, setMute] = useState(false);
  const [format, setFormat] = useState('mp4');
  const [jobId, setJobId] = useState(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const initialSource = {
    version: '1.0',
    id: row.id,
    name: row.displayName,
    width: 1280,
    height: 720,
    fps: 30,
    tracks: [],
  };

  const runTrimExport = async () => {
    const id = `vid_${Date.now()}`;
    setJobId(id);
    setStatus(calmMessage('M-VIDEO-LARGE'));
    const res = await window.deskhub.library.trimVideo({
      jobId: id,
      itemId: row.id,
      startSec: Number(startSec),
      endSec: Number(endSec),
      rotateDeg: Number(rotateDeg),
      mute,
      format,
    });
    setJobId(null);
    if (res.ok) {
      setStatus('Saved to your Library.');
      await onSaved();
    } else {
      setStatus(res.reason === 'ffmpeg-not-installed' ? 'FFmpeg is not installed on this system yet.' : 'Could not export the video clip.');
    }
  };

  return (
    <div className="scrim" role="presentation" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Video Editor"
        onClick={(e) => e.stopPropagation()}
        style={{ position: 'relative', width: '78%', maxWidth: 1060, height: '84vh', display: 'flex', flexDirection: 'column', padding: 12 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h2 className="dialog-title" style={{ margin: 0 }}>{row.displayName}</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="button" onClick={() => window.deskhub.library.copy(row.id)}>Copy</button>
            <button type="button" className="button" onClick={() => onOpenDownload(row)}>Download</button>
            <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8, padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
          <label style={{ fontSize: 12 }}>Start (s) <input className="text-input" type="number" min="0" value={startSec} onChange={(e) => setStartSec(e.target.value)} style={{ width: 64 }} /></label>
          <label style={{ fontSize: 12 }}>End (s) <input className="text-input" type="number" min="1" value={endSec} onChange={(e) => setEndSec(e.target.value)} style={{ width: 64 }} /></label>
          <select className="text-input" value={rotateDeg} onChange={(e) => setRotateDeg(e.target.value)} aria-label="Rotate">
            <option value={0}>0°</option>
            <option value={90}>90°</option>
            <option value={180}>180°</option>
            <option value={270}>270°</option>
          </select>
          <label style={{ fontSize: 12 }}><input type="checkbox" checked={mute} onChange={(e) => setMute(e.target.checked)} /> Mute</label>
          <select className="text-input" value={format} onChange={(e) => setFormat(e.target.value)} aria-label="Format">
            <option value="mp4">MP4</option>
            <option value="webm">WebM</option>
            <option value="gif">GIF</option>
          </select>
          {jobId ? (
            <button type="button" className="button" onClick={() => window.deskhub.library.cancelVideo(jobId)}>Cancel</button>
          ) : (
            <button type="button" className="button primary" onClick={runTrimExport}>Trim &amp; Save</button>
          )}
          {status && <span className="muted" style={{ fontSize: 12 }}>{status}</span>}
        </div>

        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', border: '1px solid var(--border)', borderRadius: 6 }}>
          <ClipkitEditor initialSource={initialSource} />
        </div>
      </div>
    </div>
  );
}
