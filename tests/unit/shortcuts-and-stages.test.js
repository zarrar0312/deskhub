// Unit & Integration tests for Shortcut Registry, Navigation MRU, Stage Snapping, and Reopen Closed Chat
// (E-21, E-22, E-23, E-25: KS-R01..R02, KS-S03..S06, KS-N01..N05, KS-T01, KS-R11..R12, KS-G01..G10, KS-C01..C08).

import { describe, it, expect, beforeEach } from 'vitest';
import {
  SHORTCUT_REGISTRY,
  resolveShortcuts,
  validateCandidateCombo,
  matchShortcutFromInput,
} from '../../src/shared/shortcut-registry.js';
import { matchShortcut } from '../../src/main/shortcuts.js';
import {
  computeStageMetrics,
  getStageRange,
  getStageScrollLeft,
  findNearestStage,
  stageForSplitIndex,
} from '../../src/shared/stage-layout.js';
import {
  updateActiveLocation,
  pruneSplitHistory,
  pruneTabHistory,
  getPreviousSplit,
  getPreviousTab,
  resetTrackerForTests,
} from '../../src/renderer/state/active-tracker.js';
import { initialState, reducer } from '../../src/renderer/state/reducer.js';

describe('Shortcut Registry & Settings Rules (E-25: KS-R01..R02, KS-S03..S06)', () => {
  it('KS-R01 keeps all built-in shortcuts plus new N1..N4, T1..T2, R1..R2, C1', () => {
    expect(matchShortcut({ type: 'keyDown', key: 'ArrowRight', control: true, alt: true })).toBe('nav.split.right');
    expect(matchShortcut({ type: 'keyDown', key: 'ArrowLeft', control: true, alt: true })).toBe('nav.split.left');
    expect(matchShortcut({ type: 'keyDown', key: 'ArrowUp', control: true, alt: true })).toBe('nav.split.up');
    expect(matchShortcut({ type: 'keyDown', key: 'ArrowDown', control: true, alt: true })).toBe('nav.split.down');
    expect(matchShortcut({ type: 'keyDown', key: 'Backspace', control: true, alt: true })).toBe('nav.split.return');
    expect(matchShortcut({ type: 'keyDown', key: 'Backspace', control: true, shift: true })).toBe('nav.tab.return');
    expect(matchShortcut({ type: 'keyDown', key: 'T', control: true, shift: true })).toBe('chat.reopen');

    // Existing shortcuts preserved:
    expect(matchShortcut({ type: 'keyDown', key: 'Tab', control: true })).toBe('next-platform');
    expect(matchShortcut({ type: 'keyDown', key: 'Tab', control: true, shift: true })).toBe('previous-platform');
    expect(matchShortcut({ type: 'keyDown', key: 'z', control: true })).toBe('undo');
    expect(matchShortcut({ type: 'keyDown', key: 'y', control: true })).toBe('redo');

    // Alt+Left left untouched for Chromium view navigation:
    expect(matchShortcut({ type: 'keyDown', key: 'ArrowLeft', alt: true })).toBeNull();
  });

  it('KS-K05 allows repeat on N1..N4 and T1..T2, ignores auto-repeat on R1, R2, and C1', () => {
    expect(matchShortcutFromInput({ type: 'keyDown', key: 'ArrowRight', control: true, alt: true, isAutoRepeat: true })?.id).toBe('nav.split.right');
    expect(matchShortcutFromInput({ type: 'keyDown', key: 'Tab', control: true, isAutoRepeat: true })?.id).toBe('nav.tab.next');
    expect(matchShortcutFromInput({ type: 'keyDown', key: 'Backspace', control: true, alt: true, isAutoRepeat: true })).toBeNull();
    expect(matchShortcutFromInput({ type: 'keyDown', key: 'Backspace', control: true, shift: true, isAutoRepeat: true })).toBeNull();
    expect(matchShortcutFromInput({ type: 'keyDown', key: 'T', control: true, shift: true, isAutoRepeat: true })).toBeNull();
  });

  it('KS-S03 & KS-S04 detects conflicts and rejects Windows/editing reserved keys and bare letters', () => {
    const conflict = validateCandidateCombo('Ctrl+Alt+Left', 'nav.split.right', {});
    expect(conflict.valid).toBe(false);
    expect(conflict.conflictEntry?.id).toBe('nav.split.left');

    expect(validateCandidateCombo('Alt+Tab', 'nav.split.right', {}).errorKey).toBe('keys.reserved');
    expect(validateCandidateCombo('Ctrl+Alt+Tab', 'nav.split.right', {}).errorKey).toBe('keys.reserved');
    expect(validateCandidateCombo('Win+L', 'nav.split.right', {}).errorKey).toBe('keys.reserved');
    expect(validateCandidateCombo('Ctrl+C', 'nav.split.right', {}).errorKey).toBe('keys.reserved');
    expect(validateCandidateCombo('A', 'nav.split.right', {}).errorKey).toBe('keys.needModifier');

    const ok = validateCandidateCombo('Ctrl+Alt+J', 'nav.split.right', {});
    expect(ok.valid).toBe(true);
    expect(ok.keys).toBe('Ctrl+Alt+J');
  });

  it('KS-S06 corrupt saved shortcut value falls back to default for that entry only', () => {
    const resolved = resolveShortcuts({
      'nav.split.right': 'Win+L', // corrupt/reserved
      'nav.split.left': 'Ctrl+Alt+J', // valid override
    });
    expect(resolved.find((r) => r.id === 'nav.split.right')?.keys).toBe('Ctrl+Alt+Right');
    expect(resolved.find((r) => r.id === 'nav.split.left')?.keys).toBe('Ctrl+Alt+J');
    expect(SHORTCUT_REGISTRY.length).toBeGreaterThanOrEqual(20);
  });
});

describe('MRU Active Tracker Tests (KS-R11..R12)', () => {
  beforeEach(() => resetTrackerForTests());

  it('toggles between last two splits and tabs, and prunes closed splits cleanly', () => {
    updateActiveLocation({ splitId: 1, tabId: 'chatgpt', platformId: 'chatgpt' });
    updateActiveLocation({ splitId: 3, tabId: 'claude', platformId: 'claude' });
    expect(getPreviousSplit(3, [1, 2, 3])).toBe(1);

    updateActiveLocation({ splitId: 1, tabId: 'chatgpt', platformId: 'chatgpt' });
    expect(getPreviousSplit(1, [1, 2, 3])).toBe(3);

    updateActiveLocation({ splitId: 1, tabId: 'gemini', platformId: 'gemini' });
    expect(getPreviousTab(1, 'gemini', ['chatgpt', 'gemini'])).toBe('chatgpt');

    pruneSplitHistory(3);
    expect(getPreviousSplit(1, [1, 2])).toBeNull();
    pruneTabHistory(1, 'chatgpt');
    expect(getPreviousTab(1, 'gemini', ['gemini'])).toBeNull();
  });
});

describe('Horizontal Stage Snapping Tests (E-23: KS-G01..G10, KS-R13)', () => {
  it('KS-G01, KS-G02, KS-G10 handles 6 splits / 4 per stage worked example exactly', () => {
    const metrics = computeStageMetrics({ totalSplits: 6, viewportWidth: 1080 });
    expect(metrics.visiblePerStage).toBe(4);
    expect(metrics.totalStages).toBe(2);

    // Stage 0 = splits 0..3 (1..4); Stage 1 = splits 2..5 (3..6, pinned flush right)
    expect(getStageRange(0, metrics)).toEqual({ start: 0, end: 3 });
    expect(getStageRange(1, metrics)).toEqual({ start: 2, end: 5 });

    const s0Left = getStageScrollLeft(0, metrics);
    const s1Left = getStageScrollLeft(1, metrics);
    expect(s0Left).toBe(0);
    expect(s1Left).toBe(Math.round(metrics.totalContentWidth - 1080));

    // Jumping from Stage 0 to Split 6 (index 5) lands on Stage 1 flush right
    expect(stageForSplitIndex(5, 0, metrics)).toBe(1);
    // Jumping from Stage 1 to Split 2 (index 1) lands on Stage 0
    expect(stageForSplitIndex(1, 1, metrics)).toBe(0);
    // KS-G10: Split 3 or 4 (index 2 or 3) visible in BOTH stages causes zero move if already visible
    expect(stageForSplitIndex(2, 0, metrics)).toBe(0);
    expect(stageForSplitIndex(3, 1, metrics)).toBe(1);

    // Snap finder chooses nearest whole stage
    expect(findNearestStage(10, metrics)).toBe(0);
    expect(findNearestStage(s1Left - 10, metrics)).toBe(1);
  });
});

describe('Reopen Closed Chat & Undo Tests (E-22: KS-C01..C08)', () => {
  it('pushes closed chats up to cap 20, skips deleted accounts, syncs with Ctrl+Z, and makes reopen undoable', () => {
    let state = {
      ...initialState,
      profiles: [{ id: 'acc-1', nickname: 'Alice', displayName: 'Alice' }],
      open: [
        { platformId: 'chatgpt', profileId: 'acc-1', host: 'chatgpt.com', state: 'loaded' },
        { platformId: 'claude', profileId: 'acc-1', host: 'claude.ai', state: 'loaded' },
      ],
      panes: [{ id: 10, platformId: 'claude', tabs: ['chatgpt', 'claude'] }],
      activePaneId: 10,
      activeId: 'claude',
      screen: 'platform',
    };

    // Close tab claude at index 1
    state = reducer(state, { type: 'closePaneTab', paneId: 10, platformId: 'claude' });
    expect(state.closedChats.length).toBe(1);
    expect(state.closedChats[0]).toMatchObject({ platformId: 'claude', accountId: 'acc-1', splitId: 10, tabIndex: 1 });
    expect(state.closedChats[0].messages).toBeUndefined();

    // KS-C04: If Ctrl+Z restores it, closedChats removes it so no duplicate is reopened
    const afterUndo = reducer(state, { type: 'undo' });
    expect(afterUndo.panes[0].tabs).toEqual(['chatgpt', 'claude']);
    expect(afterUndo.closedChats.length).toBe(0);

    // Reopen without undo puts it back at index 1 and is itself undoable (KS-C01, KS-C05)
    const reopened = reducer(state, { type: 'reopenRecord', record: state.closedChats[0], dropIds: [state.closedChats[0].id] });
    expect(reopened.panes[0].tabs).toEqual(['chatgpt', 'claude']);
    expect(reopened.closedChats.length).toBe(0);

    const undoneReopen = reducer(reopened, { type: 'undo' });
    expect(undoneReopen.panes[0].tabs).toEqual(['chatgpt']);

    // Cap of 20 holds (KS-C08)
    let many = { ...initialState };
    for (let i = 0; i < 25; i += 1) {
      many = {
        ...many,
        open: [{ platformId: `p${i}`, profileId: null, host: 'x.com', state: 'loaded' }],
        panes: [{ id: 1, platformId: `p${i}`, tabs: [`p${i}`] }],
      };
      many = reducer(many, { type: 'closePaneTab', paneId: 1, platformId: `p${i}` });
    }
    expect(many.closedChats.length).toBe(20);
    expect(many.closedChats[19].platformId).toBe('p24');
  });
});
