import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import fuzzyMatch from '../utils/fuzzyMatch';

export default function CommandPalette({
  isOpen,
  onClose,
  projects,
  activeProjectId,
  onSelectProject,
  onSetActiveTab,
  onCreateTerminal,
  getProjectState,
  onFocusTerminal,
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [commandHistory, setCommandHistory] = useState([]);
  const [projectFiles, setProjectFiles] = useState([]);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Task 22: File extension to icon mapping
  const FILE_ICONS = {
    js: '{}', jsx: '{}', ts: '{}', tsx: '{}',
    json: '{}', css: '#', scss: '#', html: '<>',
    md: 'M', txt: 'T', yml: 'Y', yaml: 'Y',
    py: 'Py', rb: 'Rb', go: 'Go', rs: 'Rs',
    sh: '$', bash: '$', zsh: '$',
    png: 'img', jpg: 'img', gif: 'img', svg: 'img',
  };

  const getFileIcon = (name) => {
    const ext = name.split('.').pop().toLowerCase();
    return FILE_ICONS[ext] || '~';
  };

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      window.api.commandHistoryGet?.().then((h) => setCommandHistory(h || []));

      // Task 22: Load project files for file search
      const activeProject = projects?.find((p) => p.id === activeProjectId);
      if (activeProject?.path) {
        window.api.readDirRecursive?.(activeProject.path, activeProject.id).then((files) => {
          setProjectFiles(files || []);
        });
      }

      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  const items = useMemo(() => {
    const result = [];

    const actions = [
      { id: 'action:new-terminal', category: 'Actions', label: 'New Terminal', description: 'Create a new terminal in current project' },
      { id: 'action:tab-terminals', category: 'Actions', label: 'Switch to Terminals tab', description: 'View terminal panel' },
      { id: 'action:tab-files', category: 'Actions', label: 'Switch to Files tab', description: 'View file explorer' },
      { id: 'action:tab-git', category: 'Actions', label: 'Switch to Git tab', description: 'View git panel' },
      { id: 'action:tab-board', category: 'Actions', label: 'Switch to Board tab', description: 'View kanban board' },
    ];
    for (const a of actions) result.push(a);

    for (const p of (projects || [])) {
      result.push({
        id: `project:${p.id}`,
        category: 'Projects',
        label: p.name,
        description: p.path,
      });
    }

    if (activeProjectId && getProjectState) {
      const state = getProjectState(activeProjectId);
      if (state?.terminals) {
        for (const t of state.terminals) {
          result.push({
            id: `terminal:${t.id}`,
            category: 'Terminals',
            label: t.name,
            description: t.command || t.cwd || '',
          });
        }
      }
    }

    const seen = new Set();
    for (const cmd of commandHistory) {
      if (!seen.has(cmd)) {
        seen.add(cmd);
        result.push({
          id: `cmd:${cmd}`,
          category: 'Commands',
          label: cmd,
          description: 'Run in new terminal',
        });
      }
    }

    // Task 22: Add file entries
    for (const filePath of projectFiles) {
      const fileName = filePath.split('/').pop();
      result.push({
        id: `file:${filePath}`,
        category: 'Files',
        label: fileName,
        description: filePath,
        fileIcon: getFileIcon(fileName),
      });
    }

    return result;
  }, [projects, activeProjectId, getProjectState, commandHistory, projectFiles]);

  const filtered = useMemo(() => {
    if (!query.trim()) return items.filter((item) => item.category !== 'Files');
    return items
      .map((item) => {
        let score = fuzzyMatch(query, item.label) + fuzzyMatch(query, item.category) * 0.3;
        // For files, also match against the full path
        if (item.category === 'Files' && item.description) {
          score = Math.max(score, fuzzyMatch(query, item.description) * 0.8);
        }
        return { ...item, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex((prev) => Math.min(prev, Math.max(filtered.length - 1, 0)));
  }, [filtered.length]);

  useEffect(() => {
    const el = listRef.current?.children[selectedIndex];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const executeItem = useCallback((item) => {
    if (!item) return;
    onClose();

    if (item.id === 'action:new-terminal') {
      const proj = projects?.find((p) => p.id === activeProjectId);
      if (proj) onCreateTerminal?.(proj.id, proj.path);
    } else if (item.id === 'action:tab-terminals') {
      onSetActiveTab?.('terminal');
    } else if (item.id === 'action:tab-files') {
      onSetActiveTab?.('files');
    } else if (item.id === 'action:tab-git') {
      onSetActiveTab?.('git');
    } else if (item.id === 'action:tab-board') {
      onSetActiveTab?.('kanban');
    } else if (item.id.startsWith('project:')) {
      onSelectProject?.(item.id.slice('project:'.length));
    } else if (item.id.startsWith('terminal:')) {
      onSetActiveTab?.('terminal');
      onFocusTerminal?.(activeProjectId, item.id.slice('terminal:'.length));
    } else if (item.id.startsWith('cmd:')) {
      const cmd = item.id.slice('cmd:'.length);
      const proj = projects?.find((p) => p.id === activeProjectId);
      if (proj) {
        onSetActiveTab?.('terminal');
        onCreateTerminal?.(proj.id, proj.path, cmd, cmd);
      }
    } else if (item.id.startsWith('file:')) {
      // Task 22: Open file in Files panel
      const relPath = item.id.slice('file:'.length);
      const activeProject = projects?.find((p) => p.id === activeProjectId);
      if (activeProject) {
        const absPath = activeProject.path + '/' + relPath;
        onSetActiveTab?.('files');
        // Dispatch custom event so FilesPanel can open this file
        setTimeout(() => {
          window.dispatchEvent(new CustomEvent('command-palette:open-file', {
            detail: { filePath: absPath, fileName: relPath.split('/').pop() },
          }));
        }, 100);
      }
    }
  }, [onClose, projects, activeProjectId, onCreateTerminal, onSetActiveTab, onSelectProject, onFocusTerminal]);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(prev + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(filtered[selectedIndex]);
    }
  }, [filtered, selectedIndex, executeItem, onClose]);

  if (!isOpen) return null;

  const categoryOrder = ['Actions', 'Terminals', 'Files', 'Projects', 'Commands'];
  const grouped = {};
  for (const item of filtered) {
    if (!grouped[item.category]) grouped[item.category] = [];
    grouped[item.category].push(item);
  }

  let flatIndex = 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]" onClick={onClose} role="presentation">
      <div className="absolute inset-0 bg-black/50" aria-hidden="true" />
      <div
        className="relative w-[560px] max-h-[60vh] flex flex-col rounded-lg shadow-2xl overflow-hidden"
        style={{ backgroundColor: '#1c2128', border: '1px solid #30363d' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className="flex items-center px-3 py-2 border-b" style={{ borderColor: '#30363d' }}>
          <span className="text-gray-500 mr-2 text-sm">{'>'}</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
            onKeyDown={handleKeyDown}
            placeholder="Search projects, terminals, files, commands, actions..."
            className="flex-1 bg-transparent text-sm text-gray-200 focus:outline-none placeholder-gray-500"
            aria-label="Search commands"
            aria-autocomplete="list"
            aria-controls="command-palette-results"
            aria-activedescendant={filtered[selectedIndex] ? `palette-item-${filtered[selectedIndex].id}` : undefined}
            role="combobox"
            aria-expanded="true"
          />
          <kbd className="text-[10px] text-gray-500 bg-surface-3 px-1.5 py-0.5 rounded ml-2">ESC</kbd>
        </div>

        <div ref={listRef} className="overflow-y-auto flex-1" id="command-palette-results" role="listbox">
          {filtered.length === 0 && (
            <div className="px-4 py-8 text-center text-gray-500 text-sm">No results found</div>
          )}
          {categoryOrder.map((cat) => {
            const catItems = grouped[cat];
            if (!catItems || catItems.length === 0) return null;
            return (
              <div key={cat}>
                <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                  {cat}
                </div>
                {catItems.map((item) => {
                  const idx = flatIndex++;
                  const isSelected = idx === selectedIndex;
                  return (
                    <div
                      key={item.id}
                      id={`palette-item-${item.id}`}
                      role="option"
                      aria-selected={isSelected}
                      className={`flex items-center px-3 py-1.5 cursor-pointer transition-colors ${
                        isSelected ? 'bg-accent/20 text-white' : 'text-gray-300 hover:bg-surface-3'
                      }`}
                      onClick={() => executeItem(item)}
                      onMouseEnter={() => setSelectedIndex(idx)}
                    >
                      {item.category === 'Files' && (
                        <span className="text-[10px] text-gray-500 w-5 shrink-0 text-center mr-1.5 font-mono">
                          {item.fileIcon || '~'}
                        </span>
                      )}
                      <span className="text-sm truncate flex-1">{item.label}</span>
                      {item.description && (
                        <span className="text-xs text-gray-500 truncate ml-3 max-w-[200px]">
                          {item.description}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
