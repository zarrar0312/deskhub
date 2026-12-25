// P8b Right-Side Work Review Panel (40-50% width, resizable, X/Esc close):
// Compare switch (This request | Previous request), Full Project File Explorer (All | Changed), Lazy Monaco Diff, and Terminals.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { mountMonacoDiff } from '../../ai/ui/work/review/monacoDiff.js';
import WorkTerminals from './WorkTerminals.jsx';

function detectLang(relPath = '') {
  const ext = relPath.split('.').pop().toLowerCase();
  const map = { js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', py: 'python', json: 'json', md: 'markdown', css: 'css', html: 'html', sql: 'sql', sh: 'shell' };
  return map[ext] || 'plaintext';
}

export default function WorkReviewPanel({
  runId,
  allFiles = [],
  terminals = [],
  onClose,
  onRevertFile,
  onRevertRun,
  onStopTerminal,
}) {
  const [panelTab, setPanelTab] = useState('files'); // files | terminals
  const [compareMode, setCompareMode] = useState('current'); // current | previous
  const [fileFilter, setFileFilter] = useState('all'); // all | changed
  const [sideBySide, setSideBySide] = useState(true);
  const [panelWidthPct, setPanelWidthPct] = useState(46);
  const [reviewData, setReviewData] = useState(null);
  const [selectedPath, setSelectedPath] = useState('');
  const [confirmRunRevert, setConfirmRunRevert] = useState(false);
  const monacoHostRef = useRef(null);
  const monacoHandleRef = useRef(null);

  const loadReview = async (rel = selectedPath, cmp = compareMode) => {
    const res = await window.deskhub.ai.workReviewDiff({ runId, compareMode: cmp, relPath: rel || null });
    if (res.ok && res.data) {
      setReviewData(res.data);
      if (!rel && res.data.counts?.files?.length) {
        const firstPath = res.data.counts.files[0].path;
        setSelectedPath(firstPath);
        const fRes = await window.deskhub.ai.workReviewDiff({ runId, compareMode: cmp, relPath: firstPath });
        if (fRes.ok && fRes.data) setReviewData(fRes.data);
      }
    }
  };

  useEffect(() => {
    loadReview('', compareMode);
  }, [runId, compareMode]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      monacoHandleRef.current?.dispose();
      monacoHandleRef.current = null;
    };
  }, [onClose]);

  const diffMap = useMemo(() => {
    const map = new Map();
    for (const f of reviewData?.counts?.files || []) map.set(f.path, f);
    return map;
  }, [reviewData]);

  const explorerRows = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const f of reviewData?.counts?.files || []) {
      seen.add(f.path);
      list.push({ path: f.path, diff: f });
    }
    if (fileFilter === 'all') {
      for (const wf of allFiles) {
        if (!seen.has(wf.path)) list.push({ path: wf.path, diff: null });
      }
    }
    return list;
  }, [reviewData, allFiles, fileFilter]);

  useEffect(() => {
    const fd = reviewData?.fileDiff;
    if (!fd || fd.before?.binary || fd.after?.binary || fd.before?.tooLarge || fd.after?.tooLarge) {
      monacoHandleRef.current?.dispose();
      monacoHandleRef.current = null;
      return;
    }
    const theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const orig = fd.before?.content ?? '';
    const mod = fd.after?.content ?? '';

    let cancelled = false;
    (async () => {
      if (!monacoHostRef.current) return;
      if (!monacoHandleRef.current) {
        const handle = await mountMonacoDiff(monacoHostRef.current, {
          original: orig,
          modified: mod,
          language: detectLang(fd.relPath),
          sideBySide,
          theme,
        });
        if (cancelled) { handle.dispose(); return; }
        monacoHandleRef.current = handle;
      } else {
        monacoHandleRef.current.update({ nextOriginal: orig, nextModified: mod, nextSideBySide: sideBySide, nextTheme: theme });
      }
    })();
    return () => { cancelled = true; };
  }, [reviewData?.fileDiff, sideBySide]);

  const selectedDiff = diffMap.get(selectedPath) || null;
  const totals = reviewData?.counts?.totals || { filesChanged: 0, added: 0, removed: 0 };

  const startPanelDrag = (e) => {
    e.preventDefault();
    const onMove = (me) => {
      const pct = Math.max(35, Math.min(60, ((window.innerWidth - me.clientX) / window.innerWidth) * 100));
      setPanelWidthPct(pct);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <aside
      className="ai-review-panel"
      data-testid="work-review-panel"
      aria-label="Work Review Panel"
      style={{ width: `${panelWidthPct}%`, minWidth: 360 }}
    >
      <div className="ai-review-resizer" onMouseDown={startPanelDrag} role="separator" aria-orientation="vertical" />

      <div className="ai-review-header">
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {reviewData?.run?.prompt_preview || 'Work Request Review'}
          </div>
          <div style={{ fontSize: 12 }}>
            <span>{totals.filesChanged} files </span>
            <span style={{ color: '#1b8a4b', fontWeight: 600 }}>+{totals.added}</span>{' '}
            <span style={{ color: '#c43b3b', fontWeight: 600 }}>&minus;{totals.removed}</span>
          </div>
        </div>
        <div className="ai-host-group">
          <div className="ai-seg" role="group" aria-label="Compare request">
            <button type="button" className={`ai-seg-btn${compareMode === 'current' ? ' active' : ''}`} onClick={() => setCompareMode('current')}>This request</button>
            <button
              type="button"
              className={`ai-seg-btn${compareMode === 'previous' ? ' active' : ''}`}
              disabled={reviewData && !reviewData.hasPreviousRun}
              title={reviewData && !reviewData.hasPreviousRun ? 'This is the first request in this project.' : 'Compare previous request'}
              onClick={() => setCompareMode('previous')}
            >
              Previous request
            </button>
          </div>
          <button type="button" className="icon-button" aria-label="Close review panel" onClick={onClose}>×</button>
        </div>
      </div>

      {reviewData?.outsideEdits?.length > 0 && (
        <div className="ai-banner-inline">
          <span>Files were changed outside Work between requests: {reviewData.outsideEdits.join(', ')}</span>
        </div>
      )}

      <div className="ai-review-tabs">
        <div className="ai-host-group">
          <button type="button" className={`ai-seg-btn${panelTab === 'files' ? ' active' : ''}`} onClick={() => setPanelTab('files')}>Files</button>
          <button type="button" className={`ai-seg-btn${panelTab === 'terminals' ? ' active' : ''}`} onClick={() => setPanelTab('terminals')}>
            Terminals ({terminals.length})
          </button>
        </div>
        {compareMode === 'current' && (
          <div className="ai-host-group">
            {!confirmRunRevert ? (
              <button type="button" className="button" style={{ height: 24, fontSize: 11 }} onClick={() => setConfirmRunRevert(true)}>
                Reverse whole request
              </button>
            ) : (
              <div className="ai-host-group">
                <button type="button" className="button danger" style={{ height: 24, fontSize: 11 }} onClick={() => { setConfirmRunRevert(false); onRevertRun?.(runId); }}>
                  Confirm Reverse
                </button>
                <button type="button" className="icon-button" aria-label="Cancel" onClick={() => setConfirmRunRevert(false)}>×</button>
              </div>
            )}
          </div>
        )}
      </div>

      {panelTab === 'terminals' ? (
        <WorkTerminals terminals={terminals} onStop={onStopTerminal} />
      ) : (
        <div className="ai-review-split">
          <div className="ai-review-tree">
            <div className="ai-host-group" style={{ marginBottom: 6 }}>
              <button type="button" className={`ai-seg-btn${fileFilter === 'all' ? ' active' : ''}`} onClick={() => setFileFilter('all')}>All files</button>
              <button type="button" className={`ai-seg-btn${fileFilter === 'changed' ? ' active' : ''}`} onClick={() => setFileFilter('changed')}>Changed only</button>
            </div>
            <div className="muted" style={{ fontSize: 11, marginBottom: 4 }}>.git, node_modules, .env — hidden by rule</div>
            <div role="listbox" aria-label="Project files" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {explorerRows.map((row) => {
                const isSelected = row.path === selectedPath;
                const d = row.diff;
                return (
                  <button
                    key={row.path}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`ai-review-file-row${isSelected ? ' active' : ''}`}
                    onClick={() => {
                      setSelectedPath(row.path);
                      loadReview(row.path, compareMode);
                    }}
                  >
                    <span className={d?.status === 'deleted' ? 'ai-struck' : ''} style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {row.path}
                    </span>
                    {d ? (
                      <span className="ai-host-group" style={{ gap: 4, fontSize: 11 }}>
                        {d.status === 'added' && <span className="ai-tag">new</span>}
                        {d.status === 'deleted' && <span className="ai-tag">deleted</span>}
                        <span style={{ color: '#1b8a4b' }}>+{d.added}</span>
                        <span style={{ color: '#c43b3b' }}>&minus;{d.removed}</span>
                      </span>
                    ) : (
                      <span className="muted" style={{ fontSize: 11 }}>unchanged</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="ai-review-diff-pane">
            <div className="ai-review-diff-bar">
              <div style={{ fontSize: 12 }}>
                {selectedPath ? (
                  selectedDiff
                    ? `+${selectedDiff.added} \u2212${selectedDiff.removed} in this file`
                    : 'Not changed in this request'
                ) : 'Select a file'}
              </div>
              <div className="ai-host-group">
                <button type="button" className="button" style={{ height: 22, padding: '0 6px', fontSize: 11 }} onClick={() => setSideBySide((v) => !v)}>
                  {sideBySide ? 'Inline' : 'Side by side'}
                </button>
                {selectedPath && (
                  <button type="button" className="button" style={{ height: 22, padding: '0 6px', fontSize: 11 }} onClick={() => window.deskhub.ai.workOpenExternal(selectedPath)}>
                    Open in default app
                  </button>
                )}
                {selectedPath && selectedDiff && compareMode === 'current' && (
                  <button type="button" className="button" style={{ height: 22, padding: '0 6px', fontSize: 11 }} onClick={() => onRevertFile?.(selectedPath)}>
                    Reverse file
                  </button>
                )}
              </div>
            </div>

            {reviewData?.fileDiff?.before?.binary || reviewData?.fileDiff?.after?.binary ? (
              <div className="muted" style={{ padding: 20 }}>Binary file. Preview not available.</div>
            ) : reviewData?.fileDiff?.before?.tooLarge || reviewData?.fileDiff?.after?.tooLarge ? (
              <div className="muted" style={{ padding: 20 }}>Too large to preview (&gt; 1 MB).</div>
            ) : (
              <div ref={monacoHostRef} className="ai-monaco-host" />
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
