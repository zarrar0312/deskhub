// Work Mode panel (P8 + P8b): project folder guard, OpenCode runner, approvals, per-request summary line, and Review Panel.

import React, { useEffect, useState } from 'react';
import WorkReviewPanel from './WorkReviewPanel.jsx';

export default function AiWorkPanel() {
  const [folderInput, setFolderInput] = useState('');
  const [workspaceDir, setWorkspaceDir] = useState('');
  const [taskPrompt, setTaskPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState('');
  const [approvals, setApprovals] = useState([]);
  const [runs, setRuns] = useState([]);
  const [files, setFiles] = useState([]);
  const [reviewRunId, setReviewRunId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const refreshWork = async () => {
    const res = await window.deskhub.ai.workStatus();
    if (res.ok && res.data) {
      if (res.data.workspaceDir) {
        setWorkspaceDir(res.data.workspaceDir);
        setFolderInput(res.data.workspaceDir);
        const [fRes, rRes] = await Promise.all([
          window.deskhub.ai.workListFiles(),
          window.deskhub.ai.workRunsList(),
        ]);
        if (fRes.ok && fRes.data) setFiles(fRes.data.files || []);
        if (rRes.ok && rRes.data) setRuns(rRes.data.runs || []);
      }
      setApprovals(res.data.pendingApprovals || []);
    }
  };

  useEffect(() => {
    refreshWork();
    return window.deskhub.events.onAiStream((ev) => {
      if (!ev) return;
      if (ev.kind === 'work-output' && ev.chunk) {
        setOutput((prev) => prev + ev.chunk);
      } else if (ev.kind === 'work-approval' && ev.request) {
        setApprovals((prev) => [...prev.filter((p) => p.id !== ev.request.id), ev.request]);
      }
    });
  }, []);

  useEffect(() => {
    const onKey = async (e) => {
      if (!e.ctrlKey || e.target.closest('input, textarea')) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        await window.deskhub.ai.workUndo();
        refreshWork();
      } else if (e.key.toLowerCase() === 'y') {
        e.preventDefault();
        await window.deskhub.ai.workRedo();
        refreshWork();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSetFolder = async () => {
    setErrorMsg('');
    const res = await window.deskhub.ai.workSetFolder(folderInput.trim());
    if (res.ok) {
      setWorkspaceDir(res.data.workspaceDir);
      refreshWork();
    } else {
      setErrorMsg(res.error || 'Folder is not allowed.');
    }
  };

  const handleRunTask = async () => {
    if (!taskPrompt.trim() || running) return;
    setErrorMsg('');
    setOutput('');
    setRunning(true);
    try {
      const res = await window.deskhub.ai.workRunTask({ prompt: taskPrompt.trim() });
      if (!res.ok) setErrorMsg(res.error || 'Work task could not complete.');
      if (res.data?.output && !output) setOutput(res.data.output);
      await refreshWork();
    } finally {
      setRunning(false);
    }
  };

  const activeRun = runs.find((r) => r.run_id === reviewRunId) || null;

  return (
    <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }} data-testid="ai-work-panel">
      <div className="ai-work-grid" style={{ gridTemplateColumns: reviewRunId ? '1fr 1fr' : '1.1fr 1.2fr 0.9fr' }}>
        <div className="ai-work-col">
          <div style={{ fontWeight: 600, marginBottom: 6 }}>1. Project Folder (This computer)</div>
          <div className="ai-host-group" style={{ marginBottom: 10 }}>
            <input
              type="text"
              className="input"
              style={{ flex: 1 }}
              placeholder="Paste project folder path (e.g. C:\Users\You\project)"
              value={folderInput}
              onChange={(e) => setFolderInput(e.target.value)}
            />
            <button type="button" className="button" onClick={handleSetFolder}>Use Folder</button>
          </div>
          {workspaceDir && <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>Active: {workspaceDir}</div>}
          {errorMsg && <p className="problem" role="alert" style={{ marginBottom: 10 }}>{errorMsg}</p>}
          <div style={{ fontWeight: 600, marginBottom: 6 }}>2. Coding Task</div>
          <textarea
            className="ai-textarea"
            style={{ width: '100%', minHeight: 110, marginBottom: 8 }}
            placeholder="Describe one clear task inside this project folder..."
            value={taskPrompt}
            onChange={(e) => setTaskPrompt(e.target.value)}
          />
          <div className="ai-host-group">
            <button type="button" className="button primary" onClick={handleRunTask} disabled={!workspaceDir || !taskPrompt.trim() || running}>
              {running ? 'Running...' : 'Run Task'}
            </button>
            <button type="button" className="button" onClick={() => window.deskhub.ai.workUndo().then(refreshWork)}>Undo Run</button>
            <button type="button" className="button" onClick={() => window.deskhub.ai.workRedo().then(refreshWork)}>Redo Run</button>
          </div>
        </div>

        <div className="ai-work-col">
          <div style={{ fontWeight: 600, marginBottom: 6 }}>Approvals, Runs &amp; Output</div>
          {approvals.map((req) => (
            <div key={req.id} className="ai-approval-card">
              <div style={{ fontWeight: 600 }}>{req.title || req.tier}</div>
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>{req.pathOrCmd}</div>
              <div className="ai-host-group">
                <button type="button" className="button primary" onClick={() => window.deskhub.ai.workApprove({ id: req.id, choice: 'allow' }).then(() => setApprovals((p) => p.filter((x) => x.id !== req.id)))}>Allow</button>
                <button type="button" className="button" onClick={() => window.deskhub.ai.workApprove({ id: req.id, choice: 'allow-task' }).then(() => setApprovals((p) => p.filter((x) => x.id !== req.id)))}>Allow for Task</button>
                <button type="button" className="button" onClick={() => window.deskhub.ai.workApprove({ id: req.id, choice: 'deny' }).then(() => setApprovals((p) => p.filter((x) => x.id !== req.id)))}>Deny</button>
              </div>
            </div>
          ))}
          <pre className="ai-work-log">{output || (running ? 'Working…' : 'Task output will stream here.')}</pre>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
            {runs.slice(0, 8).map((r) => (
              <div key={r.run_id} className="ai-summary-bar">
                <button type="button" className="ai-summary-link" onClick={() => setReviewRunId(r.run_id)}>
                  <span>{r.files_changed === 0 ? 'No files changed' : `${r.files_changed} ${r.files_changed === 1 ? 'file' : 'files'} changed`} </span>
                  {r.files_changed > 0 && (
                    <>
                      <span style={{ color: '#1b8a4b', fontWeight: 600 }}>+{r.lines_added}</span>{' '}
                      <span style={{ color: '#c43b3b', fontWeight: 600 }}>&minus;{r.lines_removed}</span>
                    </>
                  )}
                  {r.terminals?.length > 0 && <span> &middot; {r.terminals.length} terminals</span>}
                </button>
                <button type="button" className="button" style={{ height: 24, padding: '0 8px', fontSize: 11 }} onClick={() => setReviewRunId(r.run_id)}>
                  Review
                </button>
              </div>
            ))}
          </div>
        </div>

        {!reviewRunId && (
          <div className="ai-work-col" style={{ overflowY: 'auto' }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Workspace Files ({files.length})</div>
            {files.length === 0 ? (
              <div className="muted" style={{ fontSize: 12 }}>Select a folder to list files.</div>
            ) : files.slice(0, 80).map((f) => (
              <div key={f.path} style={{ padding: '3px 4px', fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {f.path}
              </div>
            ))}
          </div>
        )}
      </div>

      {reviewRunId && (
        <WorkReviewPanel
          runId={reviewRunId}
          allFiles={files}
          terminals={activeRun?.terminals || []}
          onClose={() => setReviewRunId(null)}
          onRevertFile={async (relPath) => {
            await window.deskhub.ai.workRevertFile(relPath);
            refreshWork();
          }}
          onRevertRun={async (id) => {
            await window.deskhub.ai.workRevertRun(id);
            refreshWork();
          }}
          onStopTerminal={async (term) => {
            await window.deskhub.ai.workStopTerminal({ terminalId: term.terminal_id, runId: term.run_id, command: term.command });
            refreshWork();
          }}
        />
      )}
    </div>
  );
}
