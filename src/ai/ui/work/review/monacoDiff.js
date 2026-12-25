// Lazy-loaded Monaco Diff Editor wrapper for P8b Work Review Panel (`AI-R-13`).
// Monaco is NOT imported until mountMonacoDiff() is actually invoked when the Review Panel opens.

export async function mountMonacoDiff(container, {
  original = '',
  modified = '',
  language = 'plaintext',
  sideBySide = true,
  theme = 'light',
} = {}) {
  if (!container) return { update: () => {}, dispose: () => {} };
  const monaco = await import('monaco-editor');

  const isDark = theme === 'dark';
  const originalModel = monaco.editor.createModel(String(original), language);
  const modifiedModel = monaco.editor.createModel(String(modified), language);

  const diffEditor = monaco.editor.createDiffEditor(container, {
    readOnly: true,
    renderSideBySide: Boolean(sideBySide),
    theme: isDark ? 'vs-dark' : 'vs',
    automaticLayout: true,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
  });

  diffEditor.setModel({ original: originalModel, modified: modifiedModel });

  return {
    update({ nextOriginal, nextModified, nextSideBySide, nextTheme } = {}) {
      if (typeof nextOriginal === 'string') originalModel.setValue(nextOriginal);
      if (typeof nextModified === 'string') modifiedModel.setValue(nextModified);
      if (typeof nextSideBySide === 'boolean') diffEditor.updateOptions({ renderSideBySide: nextSideBySide });
      if (nextTheme) monaco.editor.setTheme(nextTheme === 'dark' ? 'vs-dark' : 'vs');
    },
    dispose() {
      try { diffEditor.dispose(); } catch {}
      try { originalModel.dispose(); } catch {}
      try { modifiedModel.dispose(); } catch {}
    },
  };
}
