import React, { useState, useEffect, useCallback } from 'react';
import EnvVarsEditor from './EnvVarsEditor';
import ShellProfiles from './ShellProfiles';
import KeyboardShortcuts from './KeyboardShortcuts';
import WorkspaceTemplates from './WorkspaceTemplates';
import TelegramSettings from './TelegramSettings';

const SETTINGS_SECTIONS = [
  { id: 'env', label: 'Environment', icon: '⚙', component: EnvVarsEditor },
  { id: 'profiles', label: 'Shell Profiles', icon: '$', component: ShellProfiles },
  { id: 'templates', label: 'Templates', icon: '📋', component: WorkspaceTemplates },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: '⌨', component: KeyboardShortcuts },
  { id: 'ignore', label: 'Ignore Patterns', icon: '~', component: IgnorePatterns },
  { id: 'ui', label: 'UI Preferences', icon: '🎨', component: UISettings },
  { id: 'plugins', label: 'Plugins', icon: '🧩', component: PluginsSettings },
  { id: 'telegram', label: 'Telegram', icon: '\u2708', component: TelegramSettings },
  { id: 'backup', label: 'Backup & Sync', icon: '☁', component: BackupSyncSettings },
  { id: 'workspace', label: 'Workspace', icon: '📦', component: WorkspaceSettings },
];

// Preset ignore pattern collections (Task 54)
const IGNORE_PRESETS = {
  'Node.js': ['node_modules', '.npm', '.yarn', '.pnp.*', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', '*.tgz'],
  'Python': ['__pycache__', '*.pyc', '*.pyo', '.venv', 'venv', '.tox', '.pytest_cache', '*.egg-info', 'dist', '.mypy_cache'],
  'Rust': ['target', 'Cargo.lock', '*.rlib'],
  'Go': ['vendor', '*.test', '*.out'],
  'Java': ['*.class', '*.jar', '*.war', 'target', '.gradle', 'build'],
  'Build': ['dist', 'build', 'out', '.cache', '.turbo', 'coverage', '.next', '.nuxt'],
  'IDE': ['.idea', '.vscode', '.vs', '*.swp', '*.swo', '*~', '.project', '.classpath'],
  'OS': ['.DS_Store', 'Thumbs.db', 'desktop.ini', '*.tmp'],
  'Logs': ['*.log', 'logs', 'npm-debug.log*', 'yarn-debug.log*', 'yarn-error.log*'],
};

// Ignore Patterns Settings component (Task 54)
function IgnorePatterns({ project }) {
  const [globalPatterns, setGlobalPatterns] = useState([]);
  const [projectPatterns, setProjectPatterns] = useState([]);
  const [defaultPatterns, setDefaultPatterns] = useState([]);
  const [newGlobalPattern, setNewGlobalPattern] = useState('');
  const [newProjectPattern, setNewProjectPattern] = useState('');
  const [activeTab, setActiveTab] = useState('global');
  const [saving, setSaving] = useState(false);
  const [showPresets, setShowPresets] = useState(false);

  useEffect(() => {
    // Load default patterns
    window.api.getDefaultIgnorePatterns?.().then((defaults) => {
      if (defaults) setDefaultPatterns(defaults);
    });
    // Load global patterns
    window.api.getGlobalIgnorePatterns?.().then((patterns) => {
      if (patterns) setGlobalPatterns(patterns);
    });
  }, []);

  useEffect(() => {
    // Load project-specific patterns
    if (project?.id) {
      window.api.getIgnorePatterns?.(project.id).then((patterns) => {
        setProjectPatterns(patterns || []);
      });
    }
  }, [project?.id]);

  const saveGlobalPatterns = useCallback(async (patterns) => {
    setSaving(true);
    await window.api.setGlobalIgnorePatterns?.(patterns);
    setGlobalPatterns(patterns);
    setSaving(false);
  }, []);

  const saveProjectPatterns = useCallback(async (patterns) => {
    if (!project?.id) return;
    setSaving(true);
    await window.api.setIgnorePatterns?.(project.id, patterns);
    setProjectPatterns(patterns);
    setSaving(false);
  }, [project?.id]);

  const addGlobalPattern = useCallback(() => {
    const trimmed = newGlobalPattern.trim();
    if (!trimmed || globalPatterns.includes(trimmed)) return;
    const updated = [...globalPatterns, trimmed];
    saveGlobalPatterns(updated);
    setNewGlobalPattern('');
  }, [newGlobalPattern, globalPatterns, saveGlobalPatterns]);

  const removeGlobalPattern = useCallback((pattern) => {
    const updated = globalPatterns.filter((p) => p !== pattern);
    saveGlobalPatterns(updated);
  }, [globalPatterns, saveGlobalPatterns]);

  const addProjectPattern = useCallback(() => {
    const trimmed = newProjectPattern.trim();
    if (!trimmed || projectPatterns.includes(trimmed)) return;
    const updated = [...projectPatterns, trimmed];
    saveProjectPatterns(updated);
    setNewProjectPattern('');
  }, [newProjectPattern, projectPatterns, saveProjectPatterns]);

  const removeProjectPattern = useCallback((pattern) => {
    const updated = projectPatterns.filter((p) => p !== pattern);
    saveProjectPatterns(updated);
  }, [projectPatterns, saveProjectPatterns]);

  const addPreset = useCallback((presetName) => {
    const presetPatterns = IGNORE_PRESETS[presetName] || [];
    if (activeTab === 'global') {
      const combined = [...globalPatterns];
      for (const p of presetPatterns) {
        if (!combined.includes(p)) combined.push(p);
      }
      saveGlobalPatterns(combined);
    } else {
      const combined = [...projectPatterns];
      for (const p of presetPatterns) {
        if (!combined.includes(p)) combined.push(p);
      }
      saveProjectPatterns(combined);
    }
    setShowPresets(false);
  }, [activeTab, globalPatterns, projectPatterns, saveGlobalPatterns, saveProjectPatterns]);

  const resetToDefaults = useCallback(() => {
    saveGlobalPatterns([...defaultPatterns]);
  }, [defaultPatterns, saveGlobalPatterns]);

  const currentPatterns = activeTab === 'global' ? globalPatterns : projectPatterns;
  const currentNewPattern = activeTab === 'global' ? newGlobalPattern : newProjectPattern;
  const setCurrentNewPattern = activeTab === 'global' ? setNewGlobalPattern : setNewProjectPattern;
  const addPattern = activeTab === 'global' ? addGlobalPattern : addProjectPattern;
  const removePattern = activeTab === 'global' ? removeGlobalPattern : removeProjectPattern;

  return (
    <div className="p-4">
      <h3 className="text-sm font-medium text-white mb-2">File Watcher Ignore Patterns</h3>
      <p className="text-xs text-gray-500 mb-4">
        Configure which files and directories the file watcher should ignore.
        Supports glob patterns (e.g., *.log, **/.cache, node_modules).
      </p>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 border-b border-surface-3">
        <button
          type="button"
          onClick={() => setActiveTab('global')}
          className={`px-3 py-2 text-xs font-medium transition-colors border-b-2 ${
            activeTab === 'global'
              ? 'text-white border-accent'
              : 'text-gray-500 border-transparent hover:text-gray-300'
          }`}
        >
          Global Patterns
        </button>
        {project && (
          <button
            type="button"
            onClick={() => setActiveTab('project')}
            className={`px-3 py-2 text-xs font-medium transition-colors border-b-2 ${
              activeTab === 'project'
                ? 'text-white border-accent'
                : 'text-gray-500 border-transparent hover:text-gray-300'
            }`}
          >
            Project Patterns
          </button>
        )}
      </div>

      {/* Description */}
      <div className="text-xs text-gray-500 mb-3">
        {activeTab === 'global'
          ? 'These patterns apply to all projects.'
          : 'These patterns only apply to the current project, in addition to global patterns.'}
      </div>

      {/* Toolbar: Add + Presets */}
      <div className="flex gap-2 mb-3">
        <div className="flex-1 flex gap-2">
          <input
            type="text"
            value={currentNewPattern}
            onChange={(e) => setCurrentNewPattern(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') addPattern();
            }}
            placeholder="Enter pattern (e.g., *.log, .cache, dist)"
            className="flex-1 px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={addPattern}
            disabled={!currentNewPattern.trim()}
            className="px-3 py-1.5 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Add
          </button>
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPresets(!showPresets)}
            className="px-3 py-1.5 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors"
          >
            Presets
          </button>
          {showPresets && (
            <div className="absolute right-0 top-full mt-1 bg-surface-2 border border-surface-3 rounded shadow-lg py-1 z-10 min-w-[140px]">
              {Object.keys(IGNORE_PRESETS).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => addPreset(name)}
                  className="w-full text-left px-3 py-1.5 text-xs text-gray-300 hover:bg-surface-3 hover:text-white transition-colors"
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>
        {activeTab === 'global' && (
          <button
            type="button"
            onClick={resetToDefaults}
            className="px-3 py-1.5 text-xs font-medium text-gray-400 bg-surface-2 rounded hover:bg-surface-3 hover:text-gray-200 transition-colors"
            title="Reset to default patterns"
          >
            Reset
          </button>
        )}
      </div>

      {/* Pattern list */}
      <div className="border border-surface-3 rounded bg-surface-0 max-h-[300px] overflow-y-auto">
        {currentPatterns.length === 0 ? (
          <div className="p-4 text-center text-xs text-gray-600">
            {activeTab === 'global'
              ? 'No global ignore patterns configured.'
              : 'No project-specific patterns. Global patterns still apply.'}
          </div>
        ) : (
          currentPatterns.map((pattern, idx) => {
            const isDefault = activeTab === 'global' && defaultPatterns.includes(pattern);
            return (
              <div
                key={`${pattern}-${idx}`}
                className="flex items-center justify-between px-3 py-2 border-b border-surface-3 last:border-b-0 group"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-mono text-gray-300 truncate">{pattern}</span>
                  {isDefault && (
                    <span className="text-[10px] text-gray-600 bg-surface-2 px-1.5 py-0.5 rounded shrink-0">
                      default
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removePattern(pattern)}
                  className="text-gray-600 hover:text-red-400 transition-colors opacity-0 group-hover:opacity-100 shrink-0 ml-2"
                  title="Remove pattern"
                >
                  <span className="text-sm">x</span>
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Summary */}
      <div className="mt-3 text-[10px] text-gray-600">
        {saving ? 'Saving...' : `${currentPatterns.length} pattern${currentPatterns.length === 1 ? '' : 's'} configured`}
        {activeTab === 'project' && globalPatterns.length > 0 && (
          <span> (+ {globalPatterns.length} global)</span>
        )}
      </div>
    </div>
  );
}

// UI Settings component for compact mode (Task 56) and terminal settings (Task 34)
function UISettings() {
  const [compactMode, setCompactMode] = useState(false);
  const [scrollbackSize, setScrollbackSize] = useState(10000);

  useEffect(() => {
    window.api.getCompactMode().then(setCompactMode);
    window.api.getScrollbackSize?.().then(setScrollbackSize);
  }, []);

  const handleToggle = async () => {
    const newValue = !compactMode;
    await window.api.setCompactMode(newValue);
    setCompactMode(newValue);
    // Apply compact mode class to document
    if (newValue) {
      document.documentElement.classList.add('compact-mode');
    } else {
      document.documentElement.classList.remove('compact-mode');
    }
  };

  const handleScrollbackChange = async (e) => {
    const size = parseInt(e.target.value, 10);
    if (size >= 1000 && size <= 50000) {
      await window.api.setScrollbackSize?.(size);
      setScrollbackSize(size);
    }
  };

  return (
    <div className="p-4">
      <h3 className="text-sm font-medium text-white mb-4">Interface Preferences</h3>

      <div className="flex items-center justify-between py-3 border-b border-surface-3">
        <div>
          <div className="text-sm text-gray-200">Compact Mode</div>
          <div className="text-xs text-gray-500">Reduce padding and font sizes for a denser interface</div>
        </div>
        <button
          onClick={handleToggle}
          className={`relative w-11 h-6 rounded-full transition-colors ${
            compactMode ? 'bg-accent' : 'bg-surface-3'
          }`}
        >
          <span
            className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${
              compactMode ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      <div className="py-3 border-b border-surface-3">
        <div className="mb-2">
          <div className="text-sm text-gray-200">Terminal Scrollback Buffer</div>
          <div className="text-xs text-gray-500">Number of lines to keep in terminal history (1000-50000)</div>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="number"
            min="1000"
            max="50000"
            step="1000"
            value={scrollbackSize}
            onChange={handleScrollbackChange}
            className="w-24 px-2 py-1 bg-surface-0 border border-surface-3 rounded text-sm text-white focus:outline-none focus:border-accent"
          />
          <span className="text-xs text-gray-500">lines</span>
        </div>
      </div>
    </div>
  );
}

// Plugins settings component (Task 76)
function PluginsSettings() {
  const [plugins, setPlugins] = useState([]);
  const [pluginsDir, setPluginsDir] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionInProgress, setActionInProgress] = useState(null);

  const loadPlugins = useCallback(async () => {
    setLoading(true);
    try {
      const list = await window.api.pluginsList?.();
      setPlugins(list || []);
      const dir = await window.api.pluginsGetDir?.();
      setPluginsDir(dir || '');
    } catch {
      // Ignore errors
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPlugins();
  }, [loadPlugins]);

  const handleTogglePlugin = useCallback(async (plugin) => {
    setActionInProgress(plugin.dirName);
    try {
      if (plugin.enabled) {
        await window.api.pluginsDisable?.(plugin.dirName);
      } else {
        await window.api.pluginsEnable?.(plugin.dirName);
      }
      await loadPlugins();
    } catch {
      // Ignore errors
    }
    setActionInProgress(null);
  }, [loadPlugins]);

  const handleOpenDir = useCallback(async () => {
    await window.api.pluginsOpenDir?.();
  }, []);

  return (
    <div className="p-4">
      <h3 className="text-sm font-medium text-white mb-2">Plugins</h3>
      <p className="text-xs text-gray-500 mb-4">
        Manage installed plugins. Place plugin folders in the plugins directory, each with a manifest.json file.
      </p>

      {/* Plugins directory */}
      <div className="mb-4 p-3 bg-surface-0 border border-surface-3 rounded">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-xs text-gray-400 mb-1">Plugins Directory</div>
            <div className="text-xs font-mono text-gray-300 truncate">{pluginsDir}</div>
          </div>
          <button
            type="button"
            onClick={handleOpenDir}
            className="ml-3 px-3 py-1.5 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors shrink-0"
          >
            Open Folder
          </button>
        </div>
      </div>

      {/* Plugin manifest format info */}
      <div className="mb-4 p-3 bg-surface-0 border border-surface-3 rounded">
        <div className="text-xs text-gray-400 mb-2">Plugin Manifest Format (manifest.json)</div>
        <pre className="text-[10px] font-mono text-gray-500 leading-relaxed">
{`{
  "name": "my-plugin",
  "version": "1.0.0",
  "description": "What it does",
  "author": "Your Name",
  "main": "index.js",
  "hooks": ["terminal:data", "command:execute"]
}`}
        </pre>
      </div>

      {/* Plugin list */}
      <div className="border border-surface-3 rounded bg-surface-0">
        {loading ? (
          <div className="p-4 text-center text-xs text-gray-600">Loading plugins...</div>
        ) : plugins.length === 0 ? (
          <div className="p-4 text-center text-xs text-gray-600">
            No plugins installed. Add plugin folders to the plugins directory to get started.
          </div>
        ) : (
          plugins.map((plugin) => (
            <div
              key={plugin.dirName}
              className="flex items-center justify-between px-4 py-3 border-b border-surface-3 last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-white font-medium">{plugin.name}</span>
                  <span className="text-[10px] text-gray-500 bg-surface-2 px-1.5 py-0.5 rounded">
                    v{plugin.version}
                  </span>
                </div>
                {plugin.description && (
                  <div className="text-xs text-gray-500 mt-0.5">{plugin.description}</div>
                )}
                {plugin.author && (
                  <div className="text-[10px] text-gray-600 mt-0.5">by {plugin.author}</div>
                )}
                {plugin.hooks.length > 0 && (
                  <div className="flex gap-1 mt-1">
                    {plugin.hooks.map((hook) => (
                      <span key={hook} className="text-[9px] text-gray-600 bg-surface-2 px-1 py-0.5 rounded font-mono">
                        {hook}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleTogglePlugin(plugin)}
                disabled={actionInProgress === plugin.dirName}
                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ml-3 ${
                  plugin.enabled ? 'bg-accent' : 'bg-surface-3'
                } ${actionInProgress === plugin.dirName ? 'opacity-50' : ''}`}
              >
                <span
                  className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${
                    plugin.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Refresh button */}
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={loadPlugins}
          disabled={loading}
          className="px-3 py-1.5 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors"
        >
          Refresh
        </button>
      </div>
    </div>
  );
}

// Backup & Sync settings component (Task 77)
function BackupSyncSettings() {
  const [lastBackup, setLastBackup] = useState(null);
  const [status, setStatus] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [options, setOptions] = useState({
    includeTheme: true,
    includeShortcuts: true,
    includeEnvVars: true,
    includeShellProfiles: true,
    includeAiConfig: true,
    includeBookmarks: true,
    includeSnippets: true,
    includeSshConnections: true,
    includeIgnorePatterns: true,
    includeCompactMode: true,
    includeScrollback: true,
    includeTemplates: true,
  });

  useEffect(() => {
    window.api.settingsGetLastBackup?.().then((ts) => {
      if (ts) setLastBackup(ts);
    });
  }, []);

  const handleExportFile = useCallback(async () => {
    setExporting(true);
    setStatus(null);
    try {
      const result = await window.api.settingsExport?.(options);
      if (result?.success) {
        setStatus({ type: 'success', message: 'Settings exported successfully.' });
        setLastBackup(Date.now());
      } else if (!result?.canceled) {
        setStatus({ type: 'error', message: result?.error || 'Export failed.' });
      }
    } catch (e) {
      setStatus({ type: 'error', message: 'Export failed.' });
    }
    setExporting(false);
  }, [options]);

  const handleImportFile = useCallback(async () => {
    setImporting(true);
    setStatus(null);
    try {
      const result = await window.api.settingsImport?.();
      if (result?.success) {
        const count = result.imported?.length || 0;
        setStatus({ type: 'success', message: `Imported ${count} setting categories.` });
      } else if (!result?.canceled) {
        setStatus({ type: 'error', message: result?.error || 'Import failed.' });
      }
    } catch (e) {
      setStatus({ type: 'error', message: 'Import failed.' });
    }
    setImporting(false);
  }, []);

  const handleCopyToClipboard = useCallback(async () => {
    setStatus(null);
    try {
      const result = await window.api.settingsExportJson?.(options);
      if (result?.success && result.json) {
        await window.api.writeClipboard?.(result.json);
        setStatus({ type: 'success', message: 'Settings copied to clipboard.' });
      } else {
        setStatus({ type: 'error', message: result?.error || 'Failed to export.' });
      }
    } catch {
      setStatus({ type: 'error', message: 'Failed to copy.' });
    }
  }, [options]);

  const handlePasteFromClipboard = useCallback(async () => {
    setStatus(null);
    try {
      // Read from clipboard using the navigator API
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        setStatus({ type: 'error', message: 'Clipboard is empty.' });
        return;
      }
      const result = await window.api.settingsImportJson?.(text);
      if (result?.success) {
        const count = result.imported?.length || 0;
        setStatus({ type: 'success', message: `Imported ${count} setting categories from clipboard.` });
      } else {
        setStatus({ type: 'error', message: result?.error || 'Invalid settings data.' });
      }
    } catch {
      setStatus({ type: 'error', message: 'Failed to read clipboard or invalid JSON.' });
    }
  }, []);

  const toggleOption = useCallback((key) => {
    setOptions((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const optionLabels = {
    includeTheme: 'Theme',
    includeShortcuts: 'Keyboard Shortcuts',
    includeEnvVars: 'Environment Variables',
    includeShellProfiles: 'Shell Profiles',
    includeAiConfig: 'AI Configuration',
    includeBookmarks: 'Bookmarked Commands',
    includeSnippets: 'Custom Snippets',
    includeSshConnections: 'SSH Connections',
    includeIgnorePatterns: 'Ignore Patterns',
    includeCompactMode: 'Compact Mode',
    includeScrollback: 'Scrollback Size',
    includeTemplates: 'Workspace Templates',
  };

  return (
    <div className="p-4">
      <h3 className="text-sm font-medium text-white mb-2">Backup & Sync</h3>
      <p className="text-xs text-gray-500 mb-4">
        Export and import your settings to back them up or transfer to another device.
      </p>

      {/* Status message */}
      {status && (
        <div className={`mb-4 px-3 py-2 rounded text-xs ${
          status.type === 'success'
            ? 'bg-green-500/10 border border-green-500/30 text-green-400'
            : 'bg-red-500/10 border border-red-500/30 text-red-400'
        }`}>
          {status.message}
        </div>
      )}

      {/* Last backup info */}
      {lastBackup && (
        <div className="mb-4 text-xs text-gray-500">
          Last backup: {new Date(lastBackup).toLocaleString()}
        </div>
      )}

      {/* What to include */}
      <div className="mb-4">
        <div className="text-xs text-gray-400 font-medium mb-2">Include in export:</div>
        <div className="grid grid-cols-2 gap-1">
          {Object.entries(optionLabels).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 py-1 cursor-pointer">
              <input
                type="checkbox"
                checked={options[key]}
                onChange={() => toggleOption(key)}
                className="w-3.5 h-3.5 rounded border-surface-3 bg-surface-0 text-accent focus:ring-0 focus:ring-offset-0"
              />
              <span className="text-xs text-gray-300">{label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Action buttons */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExportFile}
            disabled={exporting}
            className="flex-1 px-3 py-2 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors disabled:opacity-50"
          >
            {exporting ? 'Exporting...' : 'Export Settings to File'}
          </button>
          <button
            type="button"
            onClick={handleImportFile}
            disabled={importing}
            className="flex-1 px-3 py-2 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors disabled:opacity-50"
          >
            {importing ? 'Importing...' : 'Import Settings from File'}
          </button>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleCopyToClipboard}
            className="flex-1 px-3 py-2 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors"
          >
            Copy to Clipboard
          </button>
          <button
            type="button"
            onClick={handlePasteFromClipboard}
            className="flex-1 px-3 py-2 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors"
          >
            Paste from Clipboard
          </button>
        </div>
      </div>
    </div>
  );
}

// Workspace export/import settings component (Task 78)
function WorkspaceSettings() {
  const [info, setInfo] = useState(null);
  const [status, setStatus] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [importData, setImportData] = useState(null);
  const [importMode, setImportMode] = useState('merge');
  const [importing, setImporting] = useState(false);

  const loadInfo = useCallback(async () => {
    try {
      const data = await window.api.workspaceInfo?.();
      setInfo(data);
    } catch {
      // Ignore errors
    }
  }, []);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  const handleExport = useCallback(async () => {
    setExporting(true);
    setStatus(null);
    try {
      const result = await window.api.workspaceExport?.();
      if (result?.success) {
        setStatus({ type: 'success', message: `Workspace exported to ${result.path}` });
      } else if (!result?.canceled) {
        setStatus({ type: 'error', message: result?.error || 'Export failed.' });
      }
    } catch {
      setStatus({ type: 'error', message: 'Export failed.' });
    }
    setExporting(false);
  }, []);

  const handleImport = useCallback(async () => {
    setStatus(null);
    try {
      const result = await window.api.workspaceImport?.();
      if (result?.success && result.data) {
        setImportData(result.data);
      } else if (!result?.canceled) {
        setStatus({ type: 'error', message: result?.error || 'Failed to read file.' });
      }
    } catch {
      setStatus({ type: 'error', message: 'Failed to read workspace file.' });
    }
  }, []);

  const handleApplyImport = useCallback(async () => {
    if (!importData) return;
    setImporting(true);
    setStatus(null);
    try {
      const result = await window.api.workspaceImportApply?.(importData, importMode);
      if (result?.success) {
        const s = result.summary;
        setStatus({
          type: 'success',
          message: `Import complete: ${s.projectsAdded} project(s) added, ${s.projectsSkipped} skipped${s.settingsImported ? ', settings imported' : ''}.`,
        });
        setImportData(null);
        loadInfo();
      } else {
        setStatus({ type: 'error', message: result?.error || 'Import failed.' });
      }
    } catch {
      setStatus({ type: 'error', message: 'Import failed.' });
    }
    setImporting(false);
  }, [importData, importMode, loadInfo]);

  const handleCancelImport = useCallback(() => {
    setImportData(null);
  }, []);

  return (
    <div className="p-4">
      <h3 className="text-sm font-medium text-white mb-2">Workspace</h3>
      <p className="text-xs text-gray-500 mb-4">
        Export or import your complete workspace configuration including all projects, terminal layouts, and settings.
      </p>

      {/* Status message */}
      {status && (
        <div className={`mb-4 px-3 py-2 rounded text-xs ${
          status.type === 'success'
            ? 'bg-green-500/10 border border-green-500/30 text-green-400'
            : 'bg-red-500/10 border border-red-500/30 text-red-400'
        }`}>
          {status.message}
        </div>
      )}

      {/* Current workspace info */}
      {info && (
        <div className="mb-4 p-3 bg-surface-0 border border-surface-3 rounded">
          <div className="text-xs text-gray-400 font-medium mb-2">Current Workspace</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            <div className="text-gray-500">Projects</div>
            <div className="text-gray-300">{info.projectCount}</div>
            <div className="text-gray-500">Terminal States</div>
            <div className="text-gray-300">{info.terminalStateCount}</div>
            <div className="text-gray-500">Env Var Projects</div>
            <div className="text-gray-300">{info.envVarProjectCount}</div>
            <div className="text-gray-500">Templates</div>
            <div className="text-gray-300">{info.templateCount}</div>
            <div className="text-gray-500">Snippets</div>
            <div className="text-gray-300">{info.snippetCount}</div>
            <div className="text-gray-500">SSH Connections</div>
            <div className="text-gray-300">{info.sshConnectionCount}</div>
            <div className="text-gray-500">Theme</div>
            <div className="text-gray-300">{info.theme}</div>
          </div>
        </div>
      )}

      {/* Import preview */}
      {importData && (
        <div className="mb-4 p-3 bg-surface-0 border border-accent/30 rounded">
          <div className="text-xs text-accent font-medium mb-2">Import Preview</div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mb-3">
            <div className="text-gray-500">Projects</div>
            <div className="text-gray-300">{importData.projects?.length || 0}</div>
            <div className="text-gray-500">Terminal States</div>
            <div className="text-gray-300">{Object.keys(importData.terminalStates || {}).length}</div>
            <div className="text-gray-500">Settings Included</div>
            <div className="text-gray-300">{importData.settings ? 'Yes' : 'No'}</div>
            {importData._exportedAt && (
              <>
                <div className="text-gray-500">Exported At</div>
                <div className="text-gray-300">{new Date(importData._exportedAt).toLocaleString()}</div>
              </>
            )}
          </div>

          {/* Import mode selection */}
          <div className="mb-3">
            <div className="text-xs text-gray-400 mb-1">Import Mode</div>
            <div className="flex gap-3">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="importMode"
                  value="merge"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="w-3 h-3"
                />
                <span className="text-xs text-gray-300">Merge</span>
                <span className="text-[10px] text-gray-600">(add new, keep existing)</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="importMode"
                  value="replace"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="w-3 h-3"
                />
                <span className="text-xs text-gray-300">Replace</span>
                <span className="text-[10px] text-gray-600">(overwrite all)</span>
              </label>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleApplyImport}
              disabled={importing}
              className="px-3 py-1.5 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors disabled:opacity-50"
            >
              {importing ? 'Importing...' : 'Apply Import'}
            </button>
            <button
              type="button"
              onClick={handleCancelImport}
              className="px-3 py-1.5 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Action buttons */}
      {!importData && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="flex-1 px-3 py-2 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors disabled:opacity-50"
          >
            {exporting ? 'Exporting...' : 'Export Workspace'}
          </button>
          <button
            type="button"
            onClick={handleImport}
            className="flex-1 px-3 py-2 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors"
          >
            Import Workspace
          </button>
        </div>
      )}
    </div>
  );
}

export default function SettingsModal({ project, onClose }) {
  const [activeSection, setActiveSection] = useState('env');

  const ActiveComponent = SETTINGS_SECTIONS.find(s => s.id === activeSection)?.component;

  const handleBackdropKeyDown = (e) => {
    if (e.key === 'Escape' || e.key === 'Enter') {
      onClose();
    }
  };

  const handleModalKeyDown = (e) => {
    e.stopPropagation();
  };

  return (
    <button
      type="button"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 w-full h-full"
      onClick={onClose}
      onKeyDown={handleBackdropKeyDown}
      aria-label="Close settings"
    >
      <div
        className="bg-surface-1 border border-surface-3 rounded-lg shadow-xl w-[720px] max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleModalKeyDown}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <div className="px-5 py-4 border-b border-surface-3 flex items-center justify-between">
          <h2 id="settings-title" className="text-sm font-semibold text-white">Settings</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-white text-lg" aria-label="Close settings">×</button>
        </div>

        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <div className="w-48 border-r border-surface-3 bg-surface-0/50 py-2" role="tablist" aria-label="Settings sections" aria-orientation="vertical">
            {SETTINGS_SECTIONS.map((section) => (
              <button
                type="button"
                key={section.id}
                role="tab"
                id={`settings-tab-${section.id}`}
                aria-selected={activeSection === section.id}
                aria-controls={`settings-panel-${section.id}`}
                tabIndex={activeSection === section.id ? 0 : -1}
                onClick={() => setActiveSection(section.id)}
                onKeyDown={(e) => {
                  const sections = SETTINGS_SECTIONS;
                  const idx = sections.findIndex((s) => s.id === section.id);
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    const next = sections[(idx + 1) % sections.length];
                    setActiveSection(next.id);
                    document.getElementById(`settings-tab-${next.id}`)?.focus();
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    const prev = sections[(idx - 1 + sections.length) % sections.length];
                    setActiveSection(prev.id);
                    document.getElementById(`settings-tab-${prev.id}`)?.focus();
                  }
                }}
                className={`w-full px-4 py-2.5 text-xs text-left flex items-center gap-2 transition ${
                  activeSection === section.id
                    ? 'bg-accent/10 text-white border-r-2 border-accent'
                    : 'text-gray-400 hover:bg-surface-2 hover:text-gray-200'
                }`}
              >
                <span className="w-4 text-center" aria-hidden="true">{section.icon}</span>
                {section.label}
              </button>
            ))}
          </div>

          {/* Content */}
          <div
            className="flex-1 overflow-y-auto bg-surface-1"
            role="tabpanel"
            id={`settings-panel-${activeSection}`}
            aria-labelledby={`settings-tab-${activeSection}`}
            tabIndex={0}
          >
            {ActiveComponent && <ActiveComponent project={project} />}
          </div>
        </div>
      </div>
    </button>
  );
}
