import React, { useState, useEffect, useRef, useCallback } from 'react';
import { TERMINAL_THEMES, setCustomColorSchemes } from '../hooks/useTerminal';

const BUILTIN_THEMES = [
  { id: 'github-dark', label: 'GitHub Dark', colors: ['#0d1117', '#161b22', '#58a6ff'] },
  { id: 'dracula', label: 'Dracula', colors: ['#1e1f29', '#282a36', '#bd93f9'] },
  { id: 'monokai', label: 'Monokai', colors: ['#1c1c1a', '#272822', '#66d9ef'] },
  { id: 'nord', label: 'Nord', colors: ['#242933', '#2e3440', '#88c0d0'] },
  { id: 'solarized-dark', label: 'Solarized Dark', colors: ['#001e26', '#002b36', '#268bd2'] },
  { id: 'catppuccin-mocha', label: 'Catppuccin Mocha', colors: ['#1e1e2e', '#181825', '#b4befe'] },
  { id: 'tokyo-night', label: 'Tokyo Night', colors: ['#1a1b26', '#1f2335', '#7aa2f7'] },
];

const DEFAULT_CUSTOM_COLORS = {
  background: '#1a1b26',
  foreground: '#c0caf5',
  cursor: '#c0caf5',
  cursorAccent: '#1a1b26',
  selectionBackground: '#33467c',
  black: '#15161e',
  red: '#f7768e',
  green: '#9ece6a',
  yellow: '#e0af68',
  blue: '#7aa2f7',
  magenta: '#bb9af7',
  cyan: '#7dcfff',
  white: '#a9b1d6',
  brightBlack: '#414868',
  brightRed: '#f7768e',
  brightGreen: '#9ece6a',
  brightYellow: '#e0af68',
  brightBlue: '#7aa2f7',
  brightMagenta: '#bb9af7',
  brightCyan: '#7dcfff',
  brightWhite: '#c0caf5',
};

const COLOR_FIELDS = [
  { key: 'background', label: 'Background' },
  { key: 'foreground', label: 'Foreground' },
  { key: 'cursor', label: 'Cursor' },
  { key: 'black', label: 'Black (0)' },
  { key: 'red', label: 'Red (1)' },
  { key: 'green', label: 'Green (2)' },
  { key: 'yellow', label: 'Yellow (3)' },
  { key: 'blue', label: 'Blue (4)' },
  { key: 'magenta', label: 'Magenta (5)' },
  { key: 'cyan', label: 'Cyan (6)' },
  { key: 'white', label: 'White (7)' },
  { key: 'brightBlack', label: 'Bright Black (8)' },
  { key: 'brightRed', label: 'Bright Red (9)' },
  { key: 'brightGreen', label: 'Bright Green (10)' },
  { key: 'brightYellow', label: 'Bright Yellow (11)' },
  { key: 'brightBlue', label: 'Bright Blue (12)' },
  { key: 'brightMagenta', label: 'Bright Magenta (13)' },
  { key: 'brightCyan', label: 'Bright Cyan (14)' },
  { key: 'brightWhite', label: 'Bright White (15)' },
];

export default function ThemeSelector() {
  const [isOpen, setIsOpen] = useState(false);
  const [current, setCurrent] = useState('github-dark');
  const [customSchemes, setCustomSchemes] = useState([]);
  const [showEditor, setShowEditor] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [editorName, setEditorName] = useState('');
  const [editorColors, setEditorColors] = useState({ ...DEFAULT_CUSTOM_COLORS });
  const [editingScheme, setEditingScheme] = useState(null); // name of scheme being edited
  const dropdownRef = useRef(null);
  const fileInputRef = useRef(null);

  // Load theme and custom schemes on mount
  useEffect(() => {
    window.api.getTheme?.().then((theme) => {
      setCurrent(theme || 'github-dark');
      document.documentElement.setAttribute('data-theme', theme || 'github-dark');
    });
    loadCustomSchemes();
  }, []);

  const loadCustomSchemes = useCallback(async () => {
    try {
      const schemes = await window.api.getCustomColorSchemes();
      setCustomSchemes(schemes || []);
      // Register custom schemes with the terminal theme system
      const schemeMap = {};
      for (const s of (schemes || [])) {
        schemeMap[`custom-${s.name}`] = s.colors;
      }
      setCustomColorSchemes(schemeMap);
    } catch (e) {
      // Silently ignore
    }
  }, []);

  useEffect(() => {
    if (!isOpen && !showEditor && !showImport) return;
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
        setShowEditor(false);
        setShowImport(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen, showEditor, showImport]);

  const handleSelect = async (themeId) => {
    setCurrent(themeId);
    document.documentElement.setAttribute('data-theme', themeId);
    setIsOpen(false);
    setShowEditor(false);
    setShowImport(false);
    await window.api.setTheme?.(themeId);
  };

  // --- Import (Task 74) ---
  const handleImportFromText = async () => {
    setImportError('');
    if (!importText.trim()) {
      setImportError('Please paste a JSON scheme');
      return;
    }
    try {
      const result = await window.api.importColorScheme(importText.trim());
      if (result.success) {
        setImportText('');
        setShowImport(false);
        await loadCustomSchemes();
      } else {
        setImportError(result.error || 'Import failed');
      }
    } catch (e) {
      setImportError(e.message || 'Import failed');
    }
  };

  const handleImportFromFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setImportError('');
    try {
      const text = await file.text();
      const result = await window.api.importColorScheme(text);
      if (result.success) {
        setShowImport(false);
        await loadCustomSchemes();
      } else {
        setImportError(result.error || 'Import failed');
      }
    } catch (err) {
      setImportError(err.message || 'Failed to read file');
    }
    // Reset file input
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // --- Export (Task 74) ---
  const handleExport = async (schemeName) => {
    try {
      const result = await window.api.exportColorScheme(schemeName);
      if (result.success) {
        const blob = new Blob([result.json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${schemeName.replace(/\s+/g, '-').toLowerCase()}-colorscheme.json`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (e) {
      // Silently ignore
    }
  };

  // --- Delete custom scheme (Task 74) ---
  const handleDeleteScheme = async (name) => {
    try {
      const result = await window.api.deleteCustomColorScheme(name);
      if (result.success) {
        // If this was the active scheme, switch to default
        if (current === `custom-${name}`) {
          handleSelect('github-dark');
        }
        await loadCustomSchemes();
      }
    } catch (e) {
      // Silently ignore
    }
  };

  // --- Editor (Task 74) ---
  const openEditor = (scheme = null) => {
    if (scheme) {
      setEditingScheme(scheme.name);
      setEditorName(scheme.name);
      setEditorColors({ ...DEFAULT_CUSTOM_COLORS, ...scheme.colors });
    } else {
      setEditingScheme(null);
      setEditorName('');
      setEditorColors({ ...DEFAULT_CUSTOM_COLORS });
    }
    setShowEditor(true);
    setShowImport(false);
  };

  const handleEditorColorChange = (key, value) => {
    setEditorColors((prev) => ({ ...prev, [key]: value }));
  };

  const handleSaveScheme = async () => {
    if (!editorName.trim()) return;
    try {
      const result = await window.api.saveCustomColorScheme({
        name: editorName.trim(),
        colors: editorColors,
      });
      if (result.success) {
        setShowEditor(false);
        await loadCustomSchemes();
        // Auto-select the newly saved scheme
        handleSelect(`custom-${editorName.trim()}`);
      }
    } catch (e) {
      // Silently ignore
    }
  };

  // Build the full theme list: builtins + custom
  const allThemes = [
    ...BUILTIN_THEMES,
    ...customSchemes.map((s) => ({
      id: `custom-${s.name}`,
      label: s.name,
      colors: [s.colors.background || '#1a1b26', s.colors.foreground || '#c0caf5', s.colors.blue || s.colors.cyan || '#7aa2f7'],
      isCustom: true,
      rawScheme: s,
    })),
  ];

  const currentTheme = allThemes.find((t) => t.id === current) || BUILTIN_THEMES[0];

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => { setIsOpen(!isOpen); setShowEditor(false); setShowImport(false); }}
        className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-surface-3 transition text-xs text-gray-400"
        title="Change theme"
      >
        <div className="flex gap-0.5">
          {currentTheme.colors.map((c, i) => (
            <span
              key={i}
              className="w-2.5 h-2.5 rounded-full border border-white/10"
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </button>

      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        style={{ display: 'none' }}
        onChange={handleImportFromFile}
      />

      {isOpen && !showEditor && !showImport && (
        <div
          className="absolute bottom-full left-0 mb-1 w-56 rounded-lg shadow-xl overflow-hidden z-50"
          style={{ backgroundColor: 'var(--surface-1)', border: '1px solid var(--surface-3)', maxHeight: '400px', overflowY: 'auto' }}
        >
          <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--surface-3)' }}>
            Built-in Themes
          </div>
          {BUILTIN_THEMES.map((theme) => (
            <button
              key={theme.id}
              onClick={() => handleSelect(theme.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-xs transition ${
                current === theme.id
                  ? 'text-white'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
              style={current === theme.id ? { backgroundColor: 'var(--surface-2)' } : {}}
            >
              <div className="flex gap-0.5 shrink-0">
                {theme.colors.map((c, i) => (
                  <span
                    key={i}
                    className="w-3 h-3 rounded-full border border-white/10"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
              <span>{theme.label}</span>
              {current === theme.id && (
                <span className="ml-auto text-[10px]" style={{ color: 'var(--accent)' }}>&#10003;</span>
              )}
            </button>
          ))}

          {/* Custom schemes section */}
          {customSchemes.length > 0 && (
            <>
              <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)', borderTop: '1px solid var(--surface-3)', borderBottom: '1px solid var(--surface-3)' }}>
                Custom Schemes
              </div>
              {customSchemes.map((scheme) => {
                const themeId = `custom-${scheme.name}`;
                const previewColors = [scheme.colors.background || '#1a1b26', scheme.colors.foreground || '#c0caf5', scheme.colors.blue || scheme.colors.cyan || '#7aa2f7'];
                return (
                  <div
                    key={themeId}
                    className={`flex items-center gap-1 px-3 py-1.5 text-xs transition ${
                      current === themeId
                        ? 'text-white'
                        : 'text-gray-400 hover:text-gray-200'
                    }`}
                    style={current === themeId ? { backgroundColor: 'var(--surface-2)' } : {}}
                  >
                    <button
                      className="flex items-center gap-2.5 flex-1 min-w-0"
                      onClick={() => handleSelect(themeId)}
                    >
                      <div className="flex gap-0.5 shrink-0">
                        {previewColors.map((c, i) => (
                          <span
                            key={i}
                            className="w-3 h-3 rounded-full border border-white/10"
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                      <span className="truncate">{scheme.name}</span>
                      {current === themeId && (
                        <span className="text-[10px]" style={{ color: 'var(--accent)' }}>&#10003;</span>
                      )}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); openEditor(scheme); }}
                      className="px-1 py-0.5 text-[10px] text-gray-500 hover:text-white hover:bg-surface-3 rounded transition"
                      title="Edit scheme"
                    >
                      Edit
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleExport(scheme.name); }}
                      className="px-1 py-0.5 text-[10px] text-gray-500 hover:text-white hover:bg-surface-3 rounded transition"
                      title="Export scheme"
                    >
                      Exp
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteScheme(scheme.name); }}
                      className="px-1 py-0.5 text-[10px] text-gray-500 hover:text-red-400 hover:bg-surface-3 rounded transition"
                      title="Delete scheme"
                    >
                      x
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {/* Action buttons */}
          <div className="flex items-center gap-1 px-3 py-2" style={{ borderTop: '1px solid var(--surface-3)' }}>
            <button
              onClick={() => openEditor()}
              className="flex-1 px-2 py-1 text-[10px] text-gray-400 hover:text-white bg-surface-2 hover:bg-surface-3 rounded transition text-center"
              title="Create new custom color scheme"
            >
              + New Scheme
            </button>
            <button
              onClick={() => { setShowImport(true); setImportError(''); setImportText(''); }}
              className="flex-1 px-2 py-1 text-[10px] text-gray-400 hover:text-white bg-surface-2 hover:bg-surface-3 rounded transition text-center"
              title="Import color scheme from JSON"
            >
              Import
            </button>
          </div>
        </div>
      )}

      {/* Import panel */}
      {isOpen && showImport && (
        <div
          className="absolute bottom-full left-0 mb-1 w-72 rounded-lg shadow-xl overflow-hidden z-50"
          style={{ backgroundColor: 'var(--surface-1)', border: '1px solid var(--surface-3)' }}
        >
          <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold flex items-center justify-between" style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--surface-3)' }}>
            <span>Import Color Scheme</span>
            <button
              onClick={() => setShowImport(false)}
              className="text-gray-500 hover:text-white text-xs"
            >
              x
            </button>
          </div>
          <div className="p-3 space-y-2">
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder={'Paste JSON here...\n{\n  "name": "My Theme",\n  "colors": {\n    "background": "#1a1b26",\n    "foreground": "#c0caf5",\n    ...\n  }\n}'}
              className="w-full h-28 text-xs bg-surface-0 text-gray-200 border border-surface-3 rounded p-2 resize-none focus:outline-none focus:border-accent"
              style={{ fontFamily: 'monospace' }}
            />
            {importError && (
              <div className="text-[10px] text-red-400">{importError}</div>
            )}
            <div className="flex gap-2">
              <button
                onClick={handleImportFromText}
                className="flex-1 px-2 py-1 text-[10px] text-white bg-accent/80 hover:bg-accent rounded transition"
              >
                Import from Text
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex-1 px-2 py-1 text-[10px] text-gray-300 bg-surface-2 hover:bg-surface-3 rounded transition"
              >
                Import from File
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Color scheme editor */}
      {isOpen && showEditor && (
        <div
          className="absolute bottom-full left-0 mb-1 w-80 rounded-lg shadow-xl overflow-hidden z-50"
          style={{ backgroundColor: 'var(--surface-1)', border: '1px solid var(--surface-3)', maxHeight: '480px', overflowY: 'auto' }}
        >
          <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider font-semibold flex items-center justify-between" style={{ color: 'var(--text-muted)', borderBottom: '1px solid var(--surface-3)' }}>
            <span>{editingScheme ? `Edit: ${editingScheme}` : 'New Color Scheme'}</span>
            <button
              onClick={() => setShowEditor(false)}
              className="text-gray-500 hover:text-white text-xs"
            >
              x
            </button>
          </div>

          <div className="p-3 space-y-3">
            {/* Scheme name */}
            <div>
              <label className="text-[10px] text-gray-400 block mb-1">Scheme Name</label>
              <input
                type="text"
                value={editorName}
                onChange={(e) => setEditorName(e.target.value)}
                placeholder="My Custom Theme"
                className="w-full text-xs bg-surface-0 text-gray-200 border border-surface-3 rounded px-2 py-1 focus:outline-none focus:border-accent"
              />
            </div>

            {/* Preview section */}
            <div>
              <label className="text-[10px] text-gray-400 block mb-1">Preview</label>
              <div
                className="rounded p-2 text-xs font-mono leading-relaxed"
                style={{
                  backgroundColor: editorColors.background,
                  color: editorColors.foreground,
                  border: '1px solid var(--surface-3)',
                }}
              >
                <div>
                  <span style={{ color: editorColors.green }}>user@host</span>
                  <span style={{ color: editorColors.foreground }}>:</span>
                  <span style={{ color: editorColors.blue }}>~/project</span>
                  <span style={{ color: editorColors.foreground }}>$ </span>
                  <span style={{ color: editorColors.white }}>git status</span>
                </div>
                <div>
                  <span style={{ color: editorColors.yellow }}>On branch </span>
                  <span style={{ color: editorColors.cyan }}>main</span>
                </div>
                <div>
                  <span style={{ color: editorColors.red }}>- deleted: old-file.js</span>
                </div>
                <div>
                  <span style={{ color: editorColors.green }}>+ added: new-file.js</span>
                </div>
                <div>
                  <span style={{ color: editorColors.magenta }}>modified:</span>
                  <span style={{ color: editorColors.foreground }}> src/index.js</span>
                </div>
                <div style={{ marginTop: '2px' }}>
                  <span style={{ color: editorColors.brightBlack }}>## ANSI bright colors:</span>
                </div>
                <div>
                  <span style={{ color: editorColors.brightRed }}>err </span>
                  <span style={{ color: editorColors.brightGreen }}>ok </span>
                  <span style={{ color: editorColors.brightYellow }}>warn </span>
                  <span style={{ color: editorColors.brightBlue }}>info </span>
                  <span style={{ color: editorColors.brightMagenta }}>dbg </span>
                  <span style={{ color: editorColors.brightCyan }}>trace </span>
                  <span style={{ color: editorColors.brightWhite }}>text</span>
                </div>
                <div style={{ marginTop: '2px' }}>
                  <span
                    style={{
                      backgroundColor: editorColors.cursor,
                      color: editorColors.background,
                      padding: '0 2px',
                    }}
                  >
                    _
                  </span>
                  <span style={{ color: editorColors.brightBlack }}> cursor</span>
                </div>
              </div>
            </div>

            {/* Color pickers grid */}
            <div>
              <label className="text-[10px] text-gray-400 block mb-1">Colors</label>
              <div className="grid grid-cols-2 gap-1.5">
                {COLOR_FIELDS.map(({ key, label }) => (
                  <div key={key} className="flex items-center gap-1.5">
                    <input
                      type="color"
                      value={editorColors[key] || '#000000'}
                      onChange={(e) => handleEditorColorChange(key, e.target.value)}
                      className="w-5 h-5 rounded border border-surface-3 cursor-pointer"
                      style={{ padding: 0 }}
                    />
                    <span className="text-[10px] text-gray-400 truncate flex-1">{label}</span>
                    <input
                      type="text"
                      value={editorColors[key] || ''}
                      onChange={(e) => handleEditorColorChange(key, e.target.value)}
                      className="w-16 text-[10px] bg-surface-0 text-gray-300 border border-surface-3 rounded px-1 py-0.5 font-mono focus:outline-none focus:border-accent"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Save button */}
            <div className="flex gap-2">
              <button
                onClick={handleSaveScheme}
                disabled={!editorName.trim()}
                className="flex-1 px-2 py-1.5 text-xs text-white bg-accent/80 hover:bg-accent rounded transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {editingScheme ? 'Update Scheme' : 'Save Scheme'}
              </button>
              <button
                onClick={() => setShowEditor(false)}
                className="px-3 py-1.5 text-xs text-gray-400 bg-surface-2 hover:bg-surface-3 rounded transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
