import React, { useState, useEffect, useCallback, useRef } from 'react';

const DEFAULT_SHORTCUTS = {
  'newTerminal': { keys: 'Cmd+T', label: 'New Terminal' },
  'closeTerminal': { keys: 'Cmd+W', label: 'Close Terminal' },
  'nextTerminal': { keys: 'Cmd+Tab', label: 'Next Terminal' },
  'splitRight': { keys: 'Cmd+\\', label: 'Split Right' },
  'splitDown': { keys: 'Cmd+Shift+\\', label: 'Split Down' },
  'unsplit': { keys: 'Cmd+Shift+M', label: 'Unsplit' },
  'search': { keys: 'Cmd+F', label: 'Search in Terminal' },
  'commandPalette': { keys: 'Cmd+Shift+P', label: 'Command Palette' },
  'cycleTab': { keys: 'Cmd+`', label: 'Cycle Tabs' },
  'focusLeft': { keys: 'Cmd+Alt+ArrowLeft', label: 'Focus Left Pane' },
  'focusRight': { keys: 'Cmd+Alt+ArrowRight', label: 'Focus Right Pane' },
  'focusUp': { keys: 'Cmd+Alt+ArrowUp', label: 'Focus Up Pane' },
  'focusDown': { keys: 'Cmd+Alt+ArrowDown', label: 'Focus Down Pane' },
};

const PRESETS = {
  default: { label: 'Default', shortcuts: DEFAULT_SHORTCUTS },
  vim: {
    label: 'Vim-like',
    shortcuts: {
      ...DEFAULT_SHORTCUTS,
      'newTerminal': { keys: 'Cmd+N', label: 'New Terminal' },
      'splitRight': { keys: 'Cmd+V', label: 'Split Right' },
      'splitDown': { keys: 'Cmd+S', label: 'Split Down' },
      'focusLeft': { keys: 'Cmd+H', label: 'Focus Left Pane' },
      'focusRight': { keys: 'Cmd+L', label: 'Focus Right Pane' },
      'focusUp': { keys: 'Cmd+K', label: 'Focus Up Pane' },
      'focusDown': { keys: 'Cmd+J', label: 'Focus Down Pane' },
    },
  },
};

function formatKeyEvent(e) {
  const parts = [];
  if (e.metaKey || e.ctrlKey) parts.push('Cmd');
  if (e.shiftKey) parts.push('Shift');
  if (e.altKey) parts.push('Alt');

  const key = e.key;
  if (['Meta', 'Control', 'Shift', 'Alt'].includes(key)) return null;

  if (key === ' ') parts.push('Space');
  else if (key.length === 1) parts.push(key.toUpperCase());
  else parts.push(key);

  return parts.join('+');
}

export default function KeyboardShortcuts() {
  const [shortcuts, setShortcuts] = useState(DEFAULT_SHORTCUTS);
  const [recording, setRecording] = useState(null); // action id being recorded
  const [conflict, setConflict] = useState(null);
  const [toast, setToast] = useState(null);
  const recordRef = useRef(null);

  useEffect(() => {
    window.api.getShortcuts?.().then((saved) => {
      if (saved) setShortcuts({ ...DEFAULT_SHORTCUTS, ...saved });
    });
  }, []);

  const save = useCallback(async (newShortcuts) => {
    await window.api.setShortcuts?.(newShortcuts);
    setToast('Saved');
    setTimeout(() => setToast(null), 2000);
  }, []);

  const startRecording = (actionId) => {
    setRecording(actionId);
    setConflict(null);
  };

  useEffect(() => {
    if (!recording) return;

    const handler = (e) => {
      e.preventDefault();
      e.stopPropagation();

      const combo = formatKeyEvent(e);
      if (!combo) return; // modifier only

      // Check for conflicts
      for (const [id, sc] of Object.entries(shortcuts)) {
        if (id !== recording && sc.keys === combo) {
          setConflict({ action: id, label: sc.label, combo });
          return;
        }
      }

      const updated = {
        ...shortcuts,
        [recording]: { ...shortcuts[recording], keys: combo },
      };
      setShortcuts(updated);
      setRecording(null);
      save(updated);
    };

    const cancel = (e) => {
      if (e.key === 'Escape') {
        setRecording(null);
        setConflict(null);
      }
    };

    window.addEventListener('keydown', handler, true);
    window.addEventListener('keyup', cancel);
    return () => {
      window.removeEventListener('keydown', handler, true);
      window.removeEventListener('keyup', cancel);
    };
  }, [recording, shortcuts, save]);

  const handleReset = () => {
    setShortcuts(DEFAULT_SHORTCUTS);
    save(DEFAULT_SHORTCUTS);
    setToast('Reset to defaults');
    setTimeout(() => setToast(null), 2000);
  };

  const handlePreset = (presetId) => {
    const preset = PRESETS[presetId];
    if (!preset) return;
    setShortcuts(preset.shortcuts);
    save(preset.shortcuts);
    setToast(`Applied "${preset.label}" preset`);
    setTimeout(() => setToast(null), 2000);
  };

  const handleExport = () => {
    const json = JSON.stringify(shortcuts, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'multiconsole-keybindings.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="p-4 max-w-2xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-300">Keyboard Shortcuts</h3>
        <div className="flex gap-2">
          {toast && <span className="text-xs text-success px-2 py-1">{toast}</span>}
          <select
            onChange={(e) => handlePreset(e.target.value)}
            className="text-xs bg-surface-2 text-gray-300 border border-surface-3 rounded px-2 py-1"
            value=""
          >
            <option value="" disabled>Presets...</option>
            {Object.entries(PRESETS).map(([id, p]) => (
              <option key={id} value={id}>{p.label}</option>
            ))}
          </select>
          <button
            onClick={handleExport}
            className="px-2.5 py-1 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Export
          </button>
          <button
            onClick={handleReset}
            className="px-2.5 py-1 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Reset
          </button>
        </div>
      </div>

      <p className="text-xs text-gray-500 mb-3">
        Click on a shortcut to rebind it. Press Escape to cancel.
      </p>

      {conflict && (
        <div className="mb-3 px-3 py-2 bg-red-900/20 border border-red-800/30 rounded text-xs text-danger">
          "{conflict.combo}" is already used by "{conflict.label}". Choose a different key.
        </div>
      )}

      <div className="space-y-0.5">
        {Object.entries(shortcuts).map(([id, sc]) => (
          <div
            key={id}
            className="flex items-center justify-between px-3 py-2 rounded hover:bg-surface-2/50 transition"
          >
            <span className="text-xs text-gray-300">{sc.label}</span>
            <button
              onClick={() => startRecording(id)}
              className={`px-3 py-1 rounded text-xs font-mono transition min-w-[140px] text-center ${
                recording === id
                  ? 'bg-accent/20 text-accent border border-accent animate-pulse'
                  : 'bg-surface-2 text-gray-400 border border-surface-3 hover:text-white hover:border-gray-500'
              }`}
            >
              {recording === id ? 'Press keys...' : sc.keys}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export { DEFAULT_SHORTCUTS };
