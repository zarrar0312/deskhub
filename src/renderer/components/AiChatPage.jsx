// Desk Hub Page 4: Local AI Workspace (Chat, Work, Models, Memory/LTM, Vision, Dictate, Speak, Capture).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import md from '../../shared/markdown/index.js';
import { computeContextGauge } from '../../ai/ui/chat-controller.js';
import { startMicRecorder } from '../../ai/ui/audio-dictate.js';
import AiWorkPanel from './AiWorkPanel.jsx';
import AiDataDrawer from './AiDataDrawer.jsx';
import AiCallScreen from './AiCallScreen.jsx';
import AiSpeedMeter from './AiSpeedMeter.jsx';

export default function AiChatPage({ onSwitchMode, initialMode = 'chat' }) {
  const [activeMode, setActiveMode] = useState(initialMode === 'work' ? 'work' : 'chat');
  const [status, setStatus] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [convSearch, setConvSearch] = useState('');
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [artifacts, setArtifacts] = useState([]);
  const [effort, setEffort] = useState('medium');
  const [speakEnabled, setSpeakEnabled] = useState(false);
  const [ltmEnabled, setLtmEnabled] = useState(() => {
    try { return localStorage.getItem('deskhub.ltmEnabled') !== 'false'; } catch { return true; }
  });
  const [callActive, setCallActive] = useState(false);
  const [callMuted, setCallMuted] = useState(false);
  const [callStatus, setCallStatus] = useState('listening');
  const [input, setInput] = useState('');
  const [pendingImages, setPendingImages] = useState([]);
  const [attachedTexts, setAttachedTexts] = useState([]); // [{ name, content }]
  const [streamingReqId, setStreamingReqId] = useState(null);
  const [streamBuffer, setStreamBuffer] = useState('');
  const [highOfferVisible, setHighOfferVisible] = useState(false);
  const [lastUsage, setLastUsage] = useState({ prompt_tokens: 0, completion_tokens: 0 });
  const [speedStats, setSpeedStats] = useState({
    isStreaming: false,
    startedAt: null,
    streamChunks: 0,
    finalEvalCount: null,
    finalEvalDurationNs: null,
    finalWallMs: null,
  });
  const [chatTotals, setChatTotals] = useState({ tokens: 0, seconds: 0 });
  const [activeModelLabel, setActiveModelLabel] = useState('qwen3:4b-instruct');
  const [modelsOpen, setModelsOpen] = useState(initialMode === 'models');
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [pullingModel, setPullingModel] = useState(null);
  const [micState, setMicState] = useState({ recording: false, seconds: 0 });
  const [notice, setNotice] = useState('');
  const [browserState, setBrowserState] = useState({ status: 'idle', url: '', title: '' });
  const [browserPanelOpen, setBrowserPanelOpen] = useState(false);
  const [chatModels, setChatModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState(() => {
    try { return localStorage.getItem('deskhub.lastModelTag') || ''; } catch { return ''; }
  });
  const [ramLabel, setRamLabel] = useState('AI models: 0 GB');
  const [toolPicker, setToolPicker] = useState({ cap: 4, supportsTools: true, disabledReason: '', selectedCount: 0, selectedTools: [], overCap: false, excessCount: 0, groups: [] });
  const [skillPicker, setSkillPicker] = useState({ cap: 3, selectedCount: 0, selectedSkills: [], skills: [] });
  const [toolMenuOpen, setToolMenuOpen] = useState(false);
  const [skillMenuOpen, setSkillMenuOpen] = useState(false);
  const [overCapModal, setOverCapModal] = useState(null); // { nextTag, cap, selectedTools, groups }
  const bottomRef = useRef(null);
  const browserSlotRef = useRef(null);
  const streamBufRef = useRef('');
  const fileInputRef = useRef(null);
  const micRef = useRef(null);

  useEffect(() => {
    if (initialMode === 'work') setActiveMode('work');
    else if (initialMode === 'models') {
      setActiveMode('chat');
      setModelsOpen(true);
    } else setActiveMode('chat');
  }, [initialMode]);

  const refreshChatModels = async () => {
    try {
      const res = await window.deskhub.ai.listChatModels?.();
      if (res && res.ok && Array.isArray(res.data?.models)) {
        const list = res.data.models;
        setChatModels(list);
        if (list.length > 0 && (!selectedModel || !list.some((m) => m.tag === selectedModel))) {
          const fallback = list[0].tag;
          setSelectedModel(fallback);
          setActiveModelLabel(fallback);
        }
      }
    } catch {}
  };

  const refreshRamStats = async () => {
    try {
      const res = await window.deskhub.ai.getRamStats?.();
      if (res && res.ok && res.data?.label) {
        setRamLabel(res.data.label);
      }
    } catch {}
  };

  const refreshAll = async () => {
    const [st, convs, arts] = await Promise.all([
      window.deskhub.ai.getStatus(),
      window.deskhub.ai.conversationsList('chat'),
      window.deskhub.ai.artifactsList(),
    ]);
    if (st.ok) setStatus(st.data);
    if (convs.ok) {
      setConversations(convs.data.conversations || []);
      if (!activeConvId && convs.data.conversations?.length > 0) {
        setActiveConvId(convs.data.conversations[0].id);
      }
    }
    if (arts.ok) setArtifacts(arts.data.artifacts || []);
    refreshChatModels();
    refreshRamStats();
  };

  useEffect(() => {
    refreshAll();
    const ramTimer = setInterval(refreshRamStats, 3000);
    return () => clearInterval(ramTimer);
  }, []);

  const refreshPickers = async (convIdOverride = null, modelOverride = null) => {
    const pid = convIdOverride || activeConvId || 'default';
    const modelTag = modelOverride !== null ? modelOverride : selectedModel;
    const modelMeta = chatModels.find((m) => m.tag === modelTag);
    const caps = modelMeta?.capabilities || null;
    try {
      const [tp, sp] = await Promise.all([
        window.deskhub.ai.toolPickerState?.({ projectId: pid, modelTag, capabilities: caps }),
        window.deskhub.ai.skillPickerState?.({ projectId: pid, modelTag }),
      ]);
      if (tp && tp.ok) setToolPicker(tp.data);
      if (sp && sp.ok) setSkillPicker(sp.data);
    } catch {}
  };

  useEffect(() => {
    refreshPickers();
  }, [activeConvId, selectedModel, chatModels.length]);

  useEffect(() => {
    const off = window.deskhub.events.onAiStream?.((ev) => {
      if (ev && (ev.kind === 'mcpState' || ev.kind === 'skillsState')) refreshPickers();
    });
    return () => { if (typeof off === 'function') off(); };
  }, [activeConvId, selectedModel]);

  useEffect(() => {
    const off = window.deskhub.events.onAiBrowserState?.((st) => {
      if (!st) return;
      setBrowserState(st);
      if (st.status === 'browsing') setBrowserPanelOpen(true);
    });
    return () => {
      if (typeof off === 'function') off();
      window.deskhub.aiBrowser?.hide?.();
    };
  }, []);

  useEffect(() => {
    const canShow = browserPanelOpen && activeMode === 'chat' && !callActive && !modelsOpen && !memoryOpen;
    if (!canShow || !browserSlotRef.current) {
      window.deskhub.aiBrowser?.hide?.();
      return undefined;
    }
    let rafId = null;
    const sync = () => {
      if (!browserSlotRef.current) return;
      const r = browserSlotRef.current.getBoundingClientRect();
      window.deskhub.aiBrowser?.setBounds?.({ x: r.left, y: r.top, width: r.width, height: r.height });
    };
    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(sync);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(browserSlotRef.current);
    window.addEventListener('resize', schedule);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [browserPanelOpen, activeMode, callActive, modelsOpen, memoryOpen]);

  useEffect(() => {
    if (!activeConvId) { setMessages([]); return; }
    const conv = conversations.find((c) => c.id === activeConvId);
    if (conv && conv.model_role && conv.model_role !== 'chat-default') {
      setSelectedModel(conv.model_role);
      setActiveModelLabel(conv.model_role);
    }
    window.deskhub.ai.conversationMessages(activeConvId).then((res) => {
      if (res.ok) setMessages(res.data.messages || []);
    });
  }, [activeConvId]);

  const speakText = async (text) => {
    const res = await window.deskhub.ai.speechSpeak({ text: String(text || '') });
    if (res.ok && res.data?.chunks?.length && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(res.data.chunks.map((c) => c.sentence).join(' '));
      window.speechSynthesis.speak(u);
    }
  };

  useEffect(() => {
    return window.deskhub.events.onAiStream((ev) => {
      if (!ev) return;
      if (ev.kind === 'modelPull') {
        const pct = ev.total && ev.completed ? Math.round((ev.completed / ev.total) * 100) : null;
        setNotice(pct !== null ? `Downloading ${ev.id}: ${pct}%` : `Downloading ${ev.id}: ${ev.status || ''}`);
        if (ev.status === 'success') { setPullingModel(null); refreshAll(); }
        return;
      }
      if (!streamingReqId || ev.requestId !== streamingReqId) return;
      if (ev.ollamaTag) setActiveModelLabel(ev.ollamaTag);
      if (ev.delta) {
        streamBufRef.current += ev.delta;
        setStreamBuffer(streamBufRef.current);
        setSpeedStats((prev) => ({ ...prev, streamChunks: prev.streamChunks + 1 }));
      }
      if (ev.done) {
        const wallMs = speedStats.startedAt ? Date.now() - speedStats.startedAt : 100;
        const finalCount = ev.usage?.completion_tokens || speedStats.streamChunks || 0;
        const finalDurNs = ev.usage?.eval_duration || 0;
        setSpeedStats((prev) => ({
          ...prev,
          isStreaming: false,
          finalEvalCount: finalCount,
          finalEvalDurationNs: finalDurNs,
          finalWallMs: wallMs,
        }));
        setChatTotals((prev) => ({
          tokens: prev.tokens + finalCount,
          seconds: prev.seconds + (wallMs / 1000),
        }));
        if (ev.error) {
          setNotice(ev.error);
        } else if (streamBufRef.current) {
          const text = streamBufRef.current;
          setMessages((prev) => [...prev, { id: `tmp-${Date.now()}`, role: 'assistant', content: text }]);
          if (speakEnabled || callActive) {
            if (callActive) setCallStatus('ai_speaking');
            speakText(text).finally(() => { if (callActive) setCallStatus('listening'); });
          } else if (callActive) {
            setCallStatus('listening');
          }
        }
        if (ev.usage) setLastUsage(ev.usage);
        if (ev.highModelMissing) setHighOfferVisible(true);
        streamBufRef.current = '';
        setStreamBuffer('');
        setStreamingReqId(null);
        refreshAll();
      }
    });
  }, [streamingReqId, speakEnabled, callActive, speedStats.startedAt, speedStats.streamChunks]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length, streamBuffer]);

  const gauge = useMemo(() => computeContextGauge({
    messages,
    numCtx: 8192,
    lastPromptTokens: lastUsage.prompt_tokens,
    lastCompletionTokens: lastUsage.completion_tokens,
  }), [messages, lastUsage]);

  const visibleConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    return q ? conversations.filter((c) => String(c.title || '').toLowerCase().includes(q)) : conversations;
  }, [conversations, convSearch]);

  const startNewChat = async () => {
    const res = await window.deskhub.ai.conversationCreate({ title: 'New chat', mode: 'chat', effort, modelRole: selectedModel || 'chat-default' });
    if (res.ok && res.data.conversation) {
      setActiveConvId(res.data.conversation.id);
      setMessages([]);
      setLastUsage({ prompt_tokens: 0, completion_tokens: 0 });
      await refreshAll();
    }
  };

  const sendMessageList = async (historyList, convIdOverride = null) => {
    let convId = convIdOverride || activeConvId;
    if (!convId) {
      const firstUser = historyList.find((m) => m.role === 'user')?.content || 'New chat';
      const created = await window.deskhub.ai.conversationCreate({ title: firstUser.slice(0, 42), mode: 'chat', effort, modelRole: selectedModel || 'chat-default' });
      if (!created.ok) return;
      convId = created.data.conversation.id;
      setActiveConvId(convId);
    }
    streamBufRef.current = '';
    setStreamBuffer('');
    setSpeedStats({
      isStreaming: true,
      startedAt: Date.now(),
      streamChunks: 0,
      finalEvalCount: null,
      finalEvalDurationNs: null,
      finalWallMs: null,
    });
    if (callActive) setCallStatus('thinking');
    const hasImages = historyList.some((m) => Array.isArray(m.images) && m.images.length > 0);
    const res = await window.deskhub.ai.chatStart({
      conversationId: convId,
      projectId: convId || 'default',
      model: selectedModel || (hasImages ? 'vision-default' : 'chat-default'),
      effort,
      ltmEnabled,
      messages: historyList.map((m) => ({ role: m.role, content: m.content, images: m.images })),
    });
    if (res.ok && res.data.requestId) setStreamingReqId(res.data.requestId);
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if ((!trimmed && attachedTexts.length === 0 && pendingImages.length === 0) || streamingReqId) return;
    setNotice('');
    const filePrefix = attachedTexts.map((f) => `[Attached file: ${f.name}]\n\`\`\`\n${f.content.slice(0, 12000)}\n\`\`\``).join('\n\n');
    const combinedContent = [filePrefix, trimmed].filter(Boolean).join('\n\n') || 'Describe the attached image.';
    if (combinedContent.length > 100000) {
      setNotice('This paste is too long for an 8,192-token chat window. Please split it into smaller parts.');
      return;
    }
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: combinedContent,
      images: pendingImages.length ? pendingImages : undefined,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setPendingImages([]);
    setAttachedTexts([]);
    await sendMessageList(nextHistory);
  };

  const handleStop = async () => {
    await window.deskhub.aiBrowser?.stop?.();
    if (!streamingReqId) return;
    await window.deskhub.ai.chatStop(streamingReqId);
    if (streamBufRef.current) {
      setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: streamBufRef.current }]);
    }
    streamBufRef.current = '';
    setStreamBuffer('');
    setStreamingReqId(null);
  };

  const handlePullModel = async (roleId = 'chat-high') => {
    setPullingModel(roleId);
    setHighOfferVisible(false);
    setNotice(`Preparing ${roleId} download...`);
    await window.deskhub.ai.modelsPull(roleId);
    setPullingModel(null);
    refreshAll();
  };

  const handleToggleMic = async () => {
    if (micRef.current) {
      const stopped = await micRef.current.stop();
      micRef.current = null;
      setMicState({ recording: false, seconds: 0 });
      setNotice('Transcribing speech locally...');
      const res = await window.deskhub.ai.speechTranscribe(stopped);
      if (res.ok && res.data?.text) {
        setInput((prev) => (prev ? `${prev} ${res.data.text}` : res.data.text));
        setNotice('');
      } else {
        setNotice(res.error || 'Could not transcribe audio.');
      }
      return;
    }
    try {
      const rec = await startMicRecorder({
        onTick: (seconds) => setMicState({ recording: true, seconds }),
      });
      micRef.current = rec;
      setMicState({ recording: true, seconds: 0 });
    } catch (err) {
      setNotice(err.message || 'Microphone access denied. Check Windows Privacy settings.');
    }
  };

  const handleFileAttach = (e) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    for (const file of picked) {
      if (/\.(png|jpe?g|webp)$/i.test(file.name)) {
        if (pendingImages.length >= 3) { setNotice('Maximum 3 images per message.'); continue; }
        if (file.size > 10 * 1024 * 1024) { setNotice('Image exceeds the 10 MB limit.'); continue; }
        const r = new FileReader();
        r.onload = () => { if (typeof r.result === 'string') setPendingImages((p) => [...p.slice(0, 2), r.result]); };
        r.readAsDataURL(file);
      } else if (/\.(mp4|mov|mkv|avi)$/i.test(file.name)) {
        setNotice("Video isn't supported here yet.");
      } else if (/\.(txt|md|json|csv|js|ts|jsx|tsx|py)$/i.test(file.name)) {
        const r = new FileReader();
        r.onload = () => { if (typeof r.result === 'string') setAttachedTexts((p) => [...p, { name: file.name, content: r.result }]); };
        r.readAsText(file);
      }
    }
  };

  return (
    <div className="ai-workspace" data-testid="ai-workspace">
      <div className="ai-host-bar">
        <div className="ai-host-group">
          <div className="ai-seg" role="tablist" aria-label="AI workspace mode">
            <button type="button" className={`ai-seg-btn${activeMode === 'chat' ? ' active' : ''}`} onClick={() => { setActiveMode('chat'); onSwitchMode?.('chat'); }}>Chat</button>
            <button type="button" className={`ai-seg-btn${activeMode === 'work' ? ' active' : ''}`} onClick={() => { setActiveMode('work'); onSwitchMode?.('work'); }}>Work</button>
          </div>
          <div className="ai-seg" role="group" aria-label="Thinking effort">
            {['low', 'medium', 'high'].map((lvl) => (
              <button key={lvl} type="button" className={`ai-seg-btn${effort === lvl ? ' active' : ''}`} onClick={() => setEffort(lvl)}>
                {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
              </button>
            ))}
          </div>
          <button type="button" className="button" onClick={() => setModelsOpen((v) => !v)}>Models</button>
          <button type="button" className="button" onClick={() => setMemoryOpen(true)}>Memory &amp; Data</button>
        </div>

        <div className="ai-host-group">
          <span className="ai-gauge-pill" data-testid="ai-ram-usage">{ramLabel}</span>
          <span
            className={`ai-gauge-pill${gauge.nearLimit ? ' warn' : ''}`}
            style={{ color: gauge.percent >= 90 ? 'var(--danger, #c44)' : gauge.percent >= 70 ? 'var(--warning, #b70)' : undefined }}
            title="8,192 tokens is about 12 to 15 pages."
          >
            Context: {gauge.percent}%
          </span>
          {activeConvId && (
            <>
              <button
                type="button"
                className="button"
                onClick={async () => {
                  const res = await window.deskhub.ai.captureChat({ conversationId: activeConvId });
                  setNotice(res.ok ? 'Saved local chat to Library under This computer > Local AI.' : (res.error || 'Could not capture chat.'));
                }}
              >
                Capture
              </button>
              <button
                type="button"
                className="button"
                onClick={async () => {
                  const res = await window.deskhub.ai.compactConversation({ conversationId: activeConvId });
                  if (res.ok && res.data?.conversation) {
                    setActiveConvId(res.data.conversation.id);
                    setNotice('Started a fresh chat with summary.');
                    refreshAll();
                  }
                }}
              >
                Compact
              </button>
            </>
          )}
          <button
            type="button"
            className={`button${callActive ? ' primary' : ''}`}
            onClick={() => {
              setCallActive((v) => !v);
              setSpeakEnabled((prev) => (!callActive ? true : prev));
            }}
          >
            {callActive ? 'End Call' : 'Call Mode'}
          </button>
          <label className="ai-host-group" style={{ fontSize: 'var(--size-caption)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={speakEnabled}
              onChange={(e) => {
                setSpeakEnabled(e.target.checked);
                if (!e.target.checked) {
                  window.deskhub.ai.speechStop();
                  try { window.speechSynthesis?.cancel(); } catch {}
                }
              }}
            />
            Speak
          </label>
        </div>
      </div>

      {gauge.percent >= 80 && activeConvId && (
        <div className="ai-banner-inline">
          <span>This chat is getting full. Start a new chat for a new topic — one topic per chat works best.</span>
          <div className="ai-host-group">
            <button type="button" className="button" onClick={startNewChat}>New chat</button>
            <button
              type="button"
              className="button primary"
              onClick={async () => {
                const res = await window.deskhub.ai.compactConversation({ conversationId: activeConvId });
                if (res.ok && res.data?.conversation) { setActiveConvId(res.data.conversation.id); refreshAll(); }
              }}
            >
              New chat with summary
            </button>
          </div>
        </div>
      )}

      {highOfferVisible && (
        <div className="ai-banner-inline">
          <span>Deep Thinking model (`qwen3:4b-thinking`, 2.5 GB) is not installed yet — using Fast Chat for now.</span>
          <div className="ai-host-group">
            <button type="button" className="button primary" onClick={() => handlePullModel('chat-high')} disabled={Boolean(pullingModel)}>Download Deep Thinking</button>
            <button type="button" className="button" onClick={() => setHighOfferVisible(false)}>Dismiss</button>
          </div>
        </div>
      )}

      {notice && (
        <div className="ai-banner-inline">
          <span>{notice}</span>
          <button type="button" className="button" onClick={() => setNotice('')}>Close</button>
        </div>
      )}

      {activeMode === 'work' ? (
        <AiWorkPanel />
      ) : callActive ? (
        <AiCallScreen
          callState={callStatus}
          muted={callMuted}
          speakEnabled={speakEnabled}
          modelLabel={activeModelLabel}
          captions={messages}
          audioLevel={micState.recording ? 0.65 : 0.15}
          onToggleMute={() => setCallMuted((v) => !v)}
          onToggleSpeak={() => setSpeakEnabled((v) => !v)}
          onOpenSettings={() => setMemoryOpen(true)}
          onEndCall={() => {
            setCallActive(false);
            setCallMuted(false);
            setCallStatus('listening');
            window.deskhub.ai.speechStop();
            try { window.speechSynthesis?.cancel(); } catch {}
          }}
        />
      ) : (
        <div className="ai-body">
          <aside className="ai-drawer" aria-label="Local AI conversations">
            <button type="button" className="button primary" onClick={startNewChat}>+ New Chat</button>
            <input
              type="text"
              className="input"
              placeholder="Search chats..."
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, overflowY: 'auto' }}>
              {visibleConversations.map((c) => (
                <div key={c.id} className={`ai-conv-item${c.id === activeConvId ? ' active' : ''}`} onClick={() => setActiveConvId(c.id)}>
                  <span className="ai-conv-title">{c.pinned ? '★ ' : ''}{c.title}</span>
                  <span className="ai-host-group" style={{ gap: 2 }}>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={c.pinned ? 'Unpin chat' : 'Pin chat'}
                      onClick={(e) => {
                        e.stopPropagation();
                        window.deskhub.ai.conversationPin({ id: c.id, pinned: !c.pinned }).then(refreshAll);
                      }}
                    >
                      {c.pinned ? '★' : '☆'}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Delete conversation"
                      onClick={async (e) => {
                        e.stopPropagation();
                        await window.deskhub.ai.conversationDelete(c.id);
                        if (activeConvId === c.id) setActiveConvId(null);
                        refreshAll();
                      }}
                    >
                      ×
                    </button>
                  </span>
                </div>
              ))}
            </div>

            <div className="ai-artifacts-strip">
              <div style={{ fontSize: 'var(--size-caption)', color: 'var(--text-muted)', marginBottom: 4 }}>Recent Artifacts</div>
              {artifacts.length === 0
                ? <div style={{ fontSize: 'var(--size-caption)', color: 'var(--text-muted)' }}>None yet.</div>
                : artifacts.slice(0, 5).map((a) => (
                  <div key={a.id} style={{ fontSize: 'var(--size-caption)', padding: '3px 0' }}>{a.title}</div>
                ))}
            </div>
          </aside>

          <section className="ai-main-chat">
            <div className="ai-messages" data-testid="ai-chat-messages">
              {messages.length === 0 && !streamBuffer && (
                <div className="muted" style={{ margin: 'auto', textAlign: 'center', maxWidth: 440 }}>
                  <h2 style={{ marginBottom: 6 }}>Local AI Ready</h2>
                  <p>Runs 100% locally on this PC via private Ollama (`127.0.0.1`). Zero data leaves your machine.</p>
                </div>
              )}

              {messages.map((m, idx) => (
                <div key={m.id} className={`ai-msg ${m.role}`}>
                  <div className="ai-msg-head">
                    <span>{m.role === 'user' ? 'You' : 'Local AI'}</span>
                    <div className="ai-host-group">
                      {m.role === 'user' && (
                        <button
                          type="button"
                          className="button"
                          style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() => {
                            setInput(m.content);
                            setMessages((prev) => prev.slice(0, idx));
                          }}
                        >
                          Edit
                        </button>
                      )}
                      <button type="button" className="button" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => window.deskhub.app.copyText(md.toRaw(m.content))}>
                        Copy
                      </button>
                      {m.role === 'assistant' && (
                        <>
                          <button
                            type="button"
                            className="button"
                            style={{ padding: '2px 8px', fontSize: 11 }}
                            onClick={() => {
                              const blob = md.toFile(m.content, 'reply.md');
                              const url = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = url;
                              a.download = 'reply.md';
                              a.click();
                              setTimeout(() => URL.revokeObjectURL(url), 1000);
                            }}
                          >
                            .md
                          </button>
                          <button type="button" className="button" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => speakText(m.content)}>
                            Speak
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="ai-msg-content" dangerouslySetInnerHTML={{ __html: md.render(m.content) }} />
                </div>
              ))}

              {streamBuffer && (
                <div className="ai-msg assistant">
                  <div className="ai-msg-head"><span>Local AI (streaming...)</span></div>
                  <div className="ai-msg-content" dangerouslySetInnerHTML={{ __html: md.renderStreaming(streamBuffer) }} />
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <div className="ai-composer-wrap">
              {(pendingImages.length > 0 || attachedTexts.length > 0) && (
                <div className="ai-host-group" style={{ marginBottom: 6, fontSize: 12, flexWrap: 'wrap' }}>
                  {pendingImages.length > 0 && <span>{pendingImages.length} image(s) attached (EXIF stripped, routed to Vision)</span>}
                  {attachedTexts.map((t) => <span key={t.name}>File: {t.name}</span>)}
                  <button type="button" className="button" onClick={() => { setPendingImages([]); setAttachedTexts([]); }}>Clear</button>
                </div>
              )}
              <div className="ai-composer-row">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".png,.jpg,.jpeg,.webp,.txt,.md,.json,.csv,.js,.ts,.jsx,.tsx,.py,.mp4,.mov"
                  style={{ display: 'none' }}
                  onChange={handleFileAttach}
                />
                <button type="button" className="button" onClick={() => fileInputRef.current?.click()} title="Attach image or text file">Attach</button>
                <button
                  type="button"
                  className={`button${micState.recording ? ' danger' : ''}`}
                  onClick={handleToggleMic}
                  title="Dictate speech locally via Whisper"
                >
                  {micState.recording ? `Stop (${micState.seconds}s)` : 'Mic'}
                </button>
                <textarea
                  className="ai-textarea"
                  placeholder={callActive ? 'Call mode active — speak or type...' : 'Ask Desk Hub Local AI anything...'}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                />
                {streamingReqId ? (
                  <button type="button" className="button danger" onClick={handleStop}>Stop</button>
                ) : (
                  <button type="button" className="button primary" onClick={handleSend} disabled={!input.trim() && pendingImages.length === 0 && attachedTexts.length === 0}>Send</button>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 6, gap: 8, flexWrap: 'wrap', position: 'relative' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <select
                    className="ai-model-picker"
                    data-testid="chat-model-picker"
                    aria-label="Chat model"
                    disabled={Boolean(streamingReqId) || chatModels.length === 0}
                    value={selectedModel}
                    onFocus={() => refreshChatModels()}
                    onChange={async (e) => {
                      const nextTag = e.target.value;
                      const nextMeta = chatModels.find((m) => m.tag === nextTag);
                      setSelectedModel(nextTag);
                      setActiveModelLabel(nextTag);
                      try { localStorage.setItem('deskhub.lastModelTag', nextTag); } catch {}
                      if (activeConvId) {
                        await window.deskhub.ai.conversationSetModel?.({ id: activeConvId, modelRole: nextTag });
                      }
                      const tp = await window.deskhub.ai.toolPickerState?.({
                        projectId: activeConvId || 'default',
                        modelTag: nextTag,
                        capabilities: nextMeta?.capabilities || null,
                      });
                      if (tp && tp.ok) {
                        setToolPicker(tp.data);
                        if (tp.data.overCap) {
                          setOverCapModal({
                            nextTag,
                            capabilities: nextMeta?.capabilities || null,
                            cap: tp.data.cap,
                            selectedTools: [...tp.data.selectedTools],
                            groups: tp.data.groups,
                          });
                        }
                      }
                      refreshPickers(activeConvId || 'default', nextTag);
                    }}
                  >
                    {chatModels.length === 0 ? (
                      <option value="">No models downloaded</option>
                    ) : (
                      chatModels.map((m) => (
                        <option key={m.tag} value={m.tag}>
                          {m.tag}
                        </option>
                      ))
                    )}
                  </select>

                  <button
                    type="button"
                    className="button"
                    data-testid="chat-tool-picker-btn"
                    disabled={!toolPicker.supportsTools}
                    title={!toolPicker.supportsTools ? toolPicker.disabledReason : 'Choose active MCP tools for this chat'}
                    onClick={() => { setSkillMenuOpen(false); setToolMenuOpen((v) => !v); refreshPickers(); }}
                  >
                    {toolPicker.supportsTools ? `Tools (${toolPicker.selectedCount} of ${toolPicker.cap})` : 'Tools (unsupported)'}
                  </button>

                  <button
                    type="button"
                    className="button"
                    data-testid="chat-skill-picker-btn"
                    title="Choose active skills for this chat"
                    onClick={() => { setToolMenuOpen(false); setSkillMenuOpen((v) => !v); refreshPickers(); }}
                  >
                    {`Skills (${skillPicker.selectedCount} of ${skillPicker.cap})`}
                  </button>
                </div>

                {toolMenuOpen && (
                  <div
                    role="dialog"
                    aria-label="Tool picker"
                    data-testid="chat-tool-picker-menu"
                    style={{ position: 'absolute', bottom: '100%', left: 0, marginBottom: 6, minWidth: 300, maxWidth: 420, maxHeight: 280, overflowY: 'auto', padding: 10, borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: '0 8px 24px rgba(0,0,0,0.2)', zIndex: 40 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <strong style={{ fontSize: 12 }}>Tools ({toolPicker.selectedCount} of {toolPicker.cap})</strong>
                      <button type="button" className="icon-button" aria-label="Close" onClick={() => setToolMenuOpen(false)}>×</button>
                    </div>
                    {toolPicker.groups.length === 0 ? (
                      <p className="muted" style={{ fontSize: 12, margin: 0 }}>Enable an MCP server, Plugin tool, or Connector in AI Models to pick tools here.</p>
                    ) : (
                      toolPicker.groups.map((grp) => (
                        <div key={grp.serverId} style={{ marginBottom: 8 }}>
                          <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 4 }}>{grp.serverName}</div>
                          {grp.tools.map((t) => {
                            const checked = toolPicker.selectedTools.includes(t.key);
                            const atCap = !checked && toolPicker.selectedCount >= toolPicker.cap;
                            return (
                              <label key={t.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '3px 0', fontSize: 12, cursor: atCap ? 'not-allowed' : 'pointer', opacity: atCap ? 0.55 : 1 }}>
                                <span>{t.name}{t.safetyLevel === 'confirm' ? ' *' : ''}</span>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={atCap}
                                  onChange={async () => {
                                    const next = checked
                                      ? toolPicker.selectedTools.filter((k) => k !== t.key)
                                      : [...toolPicker.selectedTools, t.key];
                                    const modelMeta = chatModels.find((m) => m.tag === selectedModel);
                                    const res = await window.deskhub.ai.toolPickerSet?.({
                                      projectId: activeConvId || 'default',
                                      selectedTools: next,
                                      modelTag: selectedModel,
                                      capabilities: modelMeta?.capabilities || null,
                                    });
                                    if (res && res.ok && res.data?.state) setToolPicker(res.data.state);
                                    else if (res && !res.ok) setNotice(res.error || 'Could not update tools.');
                                  }}
                                />
                              </label>
                            );
                          })}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {skillMenuOpen && (
                  <div
                    role="dialog"
                    aria-label="Skill picker"
                    data-testid="chat-skill-picker-menu"
                    style={{ position: 'absolute', bottom: '100%', left: 120, marginBottom: 6, minWidth: 280, maxWidth: 380, maxHeight: 260, overflowY: 'auto', padding: 10, borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', boxShadow: '0 8px 24px rgba(0,0,0,0.2)', zIndex: 40 }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <strong style={{ fontSize: 12 }}>Skills ({skillPicker.selectedCount} of {skillPicker.cap})</strong>
                      <button type="button" className="icon-button" aria-label="Close" onClick={() => setSkillMenuOpen(false)}>×</button>
                    </div>
                    {skillPicker.skills.length === 0 ? (
                      <p className="muted" style={{ fontSize: 12, margin: 0 }}>Enable skills in AI Models &rarr; Skills to pick them here.</p>
                    ) : (
                      skillPicker.skills.map((sk) => {
                        const checked = skillPicker.selectedSkills.includes(sk.name);
                        const atCap = !checked && skillPicker.selectedCount >= skillPicker.cap;
                        return (
                          <label key={sk.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '4px 0', fontSize: 12, cursor: atCap ? 'not-allowed' : 'pointer', opacity: atCap ? 0.55 : 1 }}>
                            <span>{sk.title || sk.name}</span>
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={atCap}
                              onChange={async () => {
                                const next = checked
                                  ? skillPicker.selectedSkills.filter((n) => n !== sk.name)
                                  : [...skillPicker.selectedSkills, sk.name];
                                const res = await window.deskhub.ai.skillPickerSet?.({
                                  projectId: activeConvId || 'default',
                                  selectedSkills: next,
                                  modelTag: selectedModel,
                                });
                                if (res && res.ok && res.data?.state) setSkillPicker(res.data.state);
                                else if (res && !res.ok) setNotice(res.error || 'Could not update skills.');
                              }}
                            />
                          </label>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
          {browserPanelOpen && (
            <aside className="ai-browser-panel" data-testid="ai-browser-panel" aria-label="Sandboxed AI browser">
              <div className="ai-browser-head">
                <div className="ai-browser-meta">
                  <span className="ai-browser-title">
                    {browserState.status === 'browsing' ? 'Browsing... ' : ''}{browserState.title || 'AI Browser'}
                  </span>
                  <span className="ai-browser-url">{browserState.url || 'Private memory session'}</span>
                </div>
                {browserState.status === 'browsing' && (
                  <button type="button" className="button danger" style={{ height: 26, padding: '0 8px', fontSize: 12 }} onClick={handleStop}>
                    Stop
                  </button>
                )}
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close AI Browser"
                  onClick={() => {
                    window.deskhub.aiBrowser?.hide?.();
                    setBrowserPanelOpen(false);
                  }}
                >
                  ×
                </button>
              </div>
              <div className="ai-browser-viewport" ref={browserSlotRef} />
            </aside>
          )}
        </div>
      )}

      {!callActive && (
        <AiSpeedMeter
          stats={speedStats}
          modelName={activeModelLabel}
          contextUsed={gauge.usedTokens}
          contextLimit={gauge.numCtx}
          chatTotalTokens={chatTotals.tokens}
          chatTotalSeconds={chatTotals.seconds}
        />
      )}

      {memoryOpen && (
        <AiDataDrawer
          ltmEnabled={ltmEnabled}
          onToggleLtm={(val) => {
            setLtmEnabled(val);
            try { localStorage.setItem('deskhub.ltmEnabled', String(val)); } catch {}
          }}
          onClose={() => setMemoryOpen(false)}
          onNotice={setNotice}
          onDataWiped={() => {
            setConversations([]);
            setMessages([]);
            setActiveConvId(null);
            setNotice('All local AI conversations, memory notes, and artifacts deleted.');
          }}
        />
      )}

      {overCapModal && (
        <div className="scrim" role="presentation" onClick={() => setOverCapModal(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Keep which tools" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440, width: '90%' }}>
            <h2 className="dialog-title">Keep up to {overCapModal.cap} tools</h2>
            <p className="dialog-body">
              {overCapModal.nextTag} supports at most {overCapModal.cap} tools at once ({overCapModal.selectedTools.length} selected). Choose which tools to keep:
            </p>
            <div style={{ maxHeight: 220, overflowY: 'auto', margin: '10px 0' }}>
              {overCapModal.selectedTools.map((key) => (
                <label key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 0', fontSize: 13 }}>
                  <span>{key.replace(/^mcp:/, '')}</span>
                  <input
                    type="checkbox"
                    checked={overCapModal.selectedTools.includes(key)}
                    onChange={() => {
                      const next = overCapModal.selectedTools.filter((k) => k !== key);
                      setOverCapModal({ ...overCapModal, selectedTools: next });
                    }}
                  />
                </label>
              ))}
            </div>
            <div className="dialog-buttons">
              <button
                type="button"
                className="button primary"
                disabled={overCapModal.selectedTools.length > overCapModal.cap}
                onClick={async () => {
                  const kept = overCapModal.selectedTools.slice(0, overCapModal.cap);
                  const res = await window.deskhub.ai.toolPickerSet?.({
                    projectId: activeConvId || 'default',
                    selectedTools: kept,
                    modelTag: overCapModal.nextTag,
                    capabilities: overCapModal.capabilities,
                  });
                  if (res && res.ok && res.data?.state) setToolPicker(res.data.state);
                  setOverCapModal(null);
                }}
              >
                Save ({overCapModal.selectedTools.length}/{overCapModal.cap})
              </button>
            </div>
          </div>
        </div>
      )}

      {modelsOpen && (
        <div className="scrim" role="presentation" onClick={() => setModelsOpen(false)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="Local AI Models" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, width: '90%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="dialog-title" style={{ margin: 0 }}>Local Models &amp; Memory</h2>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setModelsOpen(false)}>×</button>
            </div>
            <p className="muted" style={{ fontSize: 'var(--size-caption)', marginBottom: 12 }} data-testid="ai-models-ram-line">
              {ramLabel}
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(status?.models || []).map((m) => (
                <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, border: '1px solid var(--border)', borderRadius: 'var(--radius-row)' }}>
                  <div>
                    <div style={{ fontWeight: 600 }}>{m.displayName}</div>
                    <div className="muted" style={{ fontSize: 'var(--size-caption)' }}>{m.tag} · {m.installed ? (m.loaded ? 'Loaded' : 'Installed') : 'Not installed'}</div>
                  </div>
                  {m.installed ? (
                    m.id !== 'chat-default' && (
                      <button type="button" className="button" onClick={() => window.deskhub.ai.modelsDelete({ id: m.id }).then(refreshAll)}>Remove</button>
                    )
                  ) : (
                    <button type="button" className="button primary" onClick={() => handlePullModel(m.id)} disabled={Boolean(pullingModel)}>Download</button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
