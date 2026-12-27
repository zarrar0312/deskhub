// Work Mode Studio (P8 + P8b): Dark Projects rail, Build with Local AI stage, Task status card, Approvals, and Terminal/Output/Files/Diff dock.

import React, { useEffect, useMemo, useState } from 'react';
import WorkReviewPanel from './WorkReviewPanel.jsx';
import WorkTerminals from './WorkTerminals.jsx';

const RECENT_PROJECTS_KEY = 'deskhub.workRecentProjects';

function folderLabel(p) {
  const clean = String(p || '').replace(/[\\/]+$/, '');
  if (!clean) return 'Project';
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || clean;
}

function loadSavedProjects() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_PROJECTS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

export default function AiWorkPanel({ onBackToChat = null }) {
  const [folderInput, setFolderInput] = useState('');
  const [workspaceDir, setWorkspaceDir] = useState('');
  const [recentProjects, setRecentProjects] = useState(() => loadSavedProjects());
  const [taskPrompt, setTaskPrompt] = useState('');
  const [lastTaskText, setLastTaskText] = useState('');
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState('');
  const [approvals, setApprovals] = useState([]);
  const [runs, setRuns] = useState([]);
  const [files, setFiles] = useState([]);
  const [reviewRunId, setReviewRunId] = useState(null);
  const [dockTab, setDockTab] = useState('terminal'); // terminal | output | files | diff
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const rememberProject = (dir) => {
    if (!dir) return;
    setRecentProjects((prev) => {
      const next = [dir, ...prev.filter((x) => x !== dir)].slice(0, 8);
      try { localStorage.setItem(RECENT_PROJECTS_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const refreshWork = async () => {
    const res = await window.deskhub.ai.workStatus();
    if (res.ok && res.data) {
      if (res.data.workspaceDir) {
        setWorkspaceDir(res.data.workspaceDir);
        setFolderInput(res.data.workspaceDir);
        rememberProject(res.data.workspaceDir);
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

  const activateFolder = async (targetPath) => {
    setErrorMsg('');
    const res = await window.deskhub.ai.workSetFolder(String(targetPath || '').trim());
    if (res.ok) {
      setWorkspaceDir(res.data.workspaceDir);
      rememberProject(res.data.workspaceDir);
      refreshWork();
    } else {
      setErrorMsg(res.error || 'Folder is not allowed.');
    }
  };

  const handleBrowseProject = async () => {
    const picked = await window.deskhub.ai.mcpPickFolder?.();
    if (!picked || !picked.ok || picked.data?.canceled || !picked.data?.paths?.length) return;
    await activateFolder(picked.data.paths[0]);
  };

  const handleRunTask = async () => {
    const prompt = taskPrompt.trim();
    if (!prompt || running) return;
    setErrorMsg('');
    setOutput('');
    setLastTaskText(prompt);
    setRunning(true);
    setDockTab('output');
    setDockCollapsed(false);
    try {
      const res = await window.deskhub.ai.workRunTask({ prompt });
      if (!res.ok) setErrorMsg(res.error || 'Work task could not complete.');
      if (res.data?.output && !output) setOutput(res.data.output);
      await refreshWork();
    } finally {
      setRunning(false);
    }
  };

  const activeRun = runs.find((r) => r.run_id === reviewRunId) || null;
  const latestRun = runs[0] || null;
  const latestTerminals = useMemo(() => latestRun?.terminals || [], [latestRun]);

  return (
    <div className="ai-work-studio" data-testid="ai-work-panel">
      <div className="ai-work-topbar">
        <div className="ai-work-topbar-left">
          {typeof onBackToChat === 'function' && (
            <button type="button" className="ai-work-new-btn" onClick={onBackToChat} title="Return to Local AI Chat">
              &larr; Chat
            </button>
          )}
          <span className="ai-work-crumb">Local AI / Work</span>
          {workspaceDir && (
            <span className="ai-work-muted" style={{ fontSize: 11 }} title={workspaceDir}>
              · {folderLabel(workspaceDir)}
            </span>
          )}
        </div>
        <div className="ai-host-group">
          <button
            type="button"
            className="ai-work-btn"
            disabled={!workspaceDir || !taskPrompt.trim() || running}
            onClick={handleRunTask}
            title="Run current task"
          >
            {running ? 'Running...' : '▷ Run'}
          </button>
          <button type="button" className="ai-work-btn" onClick={() => window.deskhub.ai.workUndo().then(refreshWork)}>
            Undo
          </button>
          <button type="button" className="ai-work-btn" onClick={() => window.deskhub.ai.workRedo().then(refreshWork)}>
            Redo
          </button>
          {latestRun && (
            <button
              type="button"
              className="ai-work-btn"
              onClick={() => setReviewRunId(reviewRunId ? null : latestRun.run_id)}
            >
              {reviewRunId ? 'Hide Diff' : 'Diff Review'}
            </button>
          )}
        </div>
      </div>

      <div className="ai-work-body">
        <aside className="ai-work-sidebar" aria-label="Work projects">
          <div className="ai-work-sidebar-head">
            <span className="ai-work-sidebar-title">Projects</span>
            <button type="button" className="ai-work-new-btn" onClick={handleBrowseProject}>
              + New Project
            </button>
          </div>

          <div className="ai-work-path-form">
            <input
              type="text"
              className="ai-work-path-input"
              placeholder="Folder path..."
              aria-label="Project folder path"
              value={folderInput}
              onChange={(e) => setFolderInput(e.target.value)}
            />
            <button type="button" className="ai-work-new-btn" onClick={() => activateFolder(folderInput)}>
              Use Folder
            </button>
          </div>

          {errorMsg && (
            <p className="problem" role="alert" style={{ margin: 0, fontSize: 11 }}>
              {errorMsg}
            </p>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
            {recentProjects.length === 0 ? (
              <div className="ai-work-muted" style={{ fontSize: 11, padding: '6px 4px' }}>
                Click + New Project or paste a folder path to start.
              </div>
            ) : (
              recentProjects.map((dir) => (
                <button
                  key={dir}
                  type="button"
                  title={dir}
                  className={`ai-work-proj-item${workspaceDir === dir ? ' active' : ''}`}
                  onClick={() => { setFolderInput(dir); activateFolder(dir); }}
                >
                  <span aria-hidden="true">📁</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {folderLabel(dir)}
                  </span>
                </button>
              ))
            )}
          </div>
        </aside>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', overflow: 'hidden' }}>
          <div className="ai-work-stage">
            <div className="ai-work-center-pane">
              <div className="ai-work-hero">
                <div style={{ fontSize: 18, color: 'var(--brand-blue)' }} aria-hidden="true">✦</div>
                <h2>Build with Local AI</h2>
                <p>Plan. Code. Execute.{workspaceDir ? ` · ${workspaceDir}` : ''}</p>
              </div>

              <div className="ai-work-composer">
                <textarea
                  className="ai-work-textarea"
                  placeholder="Describe one clear coding task inside this project folder..."
                  value={taskPrompt}
                  onChange={(e) => setTaskPrompt(e.target.value)}
                />
                <button
                  type="button"
                  className="ai-work-btn primary"
                  onClick={handleRunTask}
                  disabled={!workspaceDir || !taskPrompt.trim() || running}
                >
                  {running ? 'Running...' : 'Run Task'}
                </button>
              </div>

              {approvals.map((req) => (
                <div key={req.id} className="ai-work-task-card" style={{ padding: 12 }}>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{req.title || req.tier}</div>
                  <div className="ai-work-muted" style={{ fontSize: 11, margin: '4px 0 8px' }}>{req.pathOrCmd}</div>
                  <div className="ai-host-group">
                    <button type="button" className="ai-work-btn primary" onClick={() => window.deskhub.ai.workApprove({ id: req.id, choice: 'allow' }).then(() => setApprovals((p) => p.filter((x) => x.id !== req.id)))}>Allow</button>
                    <button type="button" className="ai-work-btn" onClick={() => window.deskhub.ai.workApprove({ id: req.id, choice: 'allow-task' }).then(() => setApprovals((p) => p.filter((x) => x.id !== req.id)))}>Allow for Task</button>
                    <button type="button" className="ai-work-btn" onClick={() => window.deskhub.ai.workApprove({ id: req.id, choice: 'deny' }).then(() => setApprovals((p) => p.filter((x) => x.id !== req.id)))}>Deny</button>
                  </div>
                </div>
              ))}

              {(running || lastTaskText || latestRun) && (
                <div className="ai-work-task-card">
                  <div className="ai-work-task-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span className={`ai-work-dot${running ? ' running' : ''}`} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <strong>Task:</strong> {lastTaskText || latestRun?.prompt || 'Recent task run'}
                      </span>
                    </div>
                    {latestRun && (
                      <button type="button" className="ai-work-btn" onClick={() => setReviewRunId(latestRun.run_id)}>
                        Review
                      </button>
                    )}
                  </div>
                  <div className="ai-work-task-row">
                    <span className={running ? 'ai-work-status-running' : 'ai-work-status-ok'}>
                      {running ? 'Running local coding step...' : '✓ Task completed cleanly'}
                    </span>
                    <div className="ai-host-group">
                      <button
                        type="button"
                        className="ai-work-btn"
                        onClick={() => { setDockTab('output'); setDockCollapsed(false); }}
                      >
                        View output
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {runs.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {runs.slice(0, 5).map((r) => (
                    <div
                      key={r.run_id}
                      className="ai-work-task-card"
                      style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}
                    >
                      <button
                        type="button"
                        style={{ background: 'transparent', border: 0, color: 'var(--text)', textAlign: 'left', cursor: 'pointer', padding: 0 }}
                        onClick={() => setReviewRunId(r.run_id)}
                      >
                        <span>{r.files_changed === 0 ? 'No files changed' : `${r.files_changed} ${r.files_changed === 1 ? 'file' : 'files'} changed`} </span>
                        {r.files_changed > 0 && (
                          <>
                            <span style={{ color: '#16a34a', fontWeight: 600 }}>+{r.lines_added}</span>{' '}
                            <span style={{ color: '#dc2626', fontWeight: 600 }}>&minus;{r.lines_removed}</span>
                          </>
                        )}
                        {r.terminals?.length > 0 && <span className="ai-work-muted"> · {r.terminals.length} terminals</span>}
                      </button>
                      <button type="button" className="ai-work-btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }} onClick={() => setReviewRunId(r.run_id)}>
                        Review
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={`ai-work-dock${dockCollapsed ? ' collapsed' : ''}`}>
              <div className="ai-work-dock-tabs">
                <div className="ai-work-dock-tablist" role="tablist" aria-label="Work inspector">
                  {[
                    { id: 'terminal', label: 'Terminal' },
                    { id: 'output', label: 'Output' },
                    { id: 'files', label: `Files (${files.length})` },
                    { id: 'diff', label: 'Diff' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={dockTab === tab.id}
                      className={`ai-work-dock-tab${dockTab === tab.id ? ' active' : ''}`}
                      onClick={() => {
                        setDockTab(tab.id);
                        setDockCollapsed(false);
                        if (tab.id === 'diff' && latestRun && !reviewRunId) {
                          setReviewRunId(latestRun.run_id);
                        }
                      }}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <div className="ai-host-group" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="ai-work-new-btn"
                    title="Clear log output"
                    onClick={() => setOutput('')}
                  >
                    Clear
                  </button>
                  <button
                    type="button"
                    className="ai-work-new-btn"
                    title={dockCollapsed ? 'Expand dock' : 'Collapse dock'}
                    onClick={() => setDockCollapsed((v) => !v)}
                  >
                    {dockCollapsed ? '⌃' : '⌄'}
                  </button>
                </div>
              </div>

              {!dockCollapsed && (
                <div className="ai-work-dock-body">
                  {dockTab === 'terminal' ? (
                    latestTerminals.length > 0 ? (
                      <WorkTerminals
                        terminals={latestTerminals}
                        onStop={async (term) => {
                          await window.deskhub.ai.workStopTerminal({
                            terminalId: term.terminal_id,
                            runId: term.run_id,
                            command: term.command,
                          });
                          refreshWork();
                        }}
                      />
                    ) : (
                      <div style={{ color: 'var(--text)', lineHeight: 1.6 }}>
                        <div>(deskHub) {workspaceDir || 'No workspace selected'}&gt;</div>
                        <div className="ai-work-muted" style={{ marginTop: 4 }}>
                          {output ? output.split('\n').slice(0, 6).join('\n') : 'Ready for local coding tasks. Terminal runs appear here.'}
                        </div>
                      </div>
                    )
                  ) : dockTab === 'output' ? (
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', color: 'var(--text)' }}>
                      {output || (running ? 'Working…' : 'Task output will stream here.')}
                    </pre>
                  ) : dockTab === 'files' ? (
                    files.length === 0 ? (
                      <div className="ai-work-muted">Select a project folder to inspect files.</div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        {files.slice(0, 120).map((f) => (
                          <div key={f.path} style={{ color: 'var(--text)' }}>{f.path}</div>
                        ))}
                      </div>
                    )
                  ) : (
                    <div className="ai-work-muted">
                      {latestRun
                        ? 'Diff Review panel is open on the right — inspect side-by-side changes or revert files safely.'
                        : 'No runs recorded yet. Run a task above to inspect file diffs.'}
                    </div>
                  )}
                </div>
              )}
            </div>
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
      </div>
    </div>
  );
}
