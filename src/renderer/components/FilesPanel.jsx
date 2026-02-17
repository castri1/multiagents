import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import hljs from 'highlight.js/lib/core';
import { marked } from 'marked';
import FileMinimap from './FileMinimap';

// Register common languages
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import json from 'highlight.js/lib/languages/json';
import css from 'highlight.js/lib/languages/css';
import scss from 'highlight.js/lib/languages/scss';
import xml from 'highlight.js/lib/languages/xml';
import markdown from 'highlight.js/lib/languages/markdown';
import bash from 'highlight.js/lib/languages/bash';
import yaml from 'highlight.js/lib/languages/yaml';
import go from 'highlight.js/lib/languages/go';
import rust from 'highlight.js/lib/languages/rust';
import ruby from 'highlight.js/lib/languages/ruby';
import java from 'highlight.js/lib/languages/java';
import cpp from 'highlight.js/lib/languages/cpp';
import c from 'highlight.js/lib/languages/c';
import sql from 'highlight.js/lib/languages/sql';
import diff from 'highlight.js/lib/languages/diff';
import ini from 'highlight.js/lib/languages/ini';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import plaintext from 'highlight.js/lib/languages/plaintext';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('json', json);
hljs.registerLanguage('css', css);
hljs.registerLanguage('scss', scss);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('go', go);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('ruby', ruby);
hljs.registerLanguage('java', java);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('c', c);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('diff', diff);
hljs.registerLanguage('ini', ini);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('plaintext', plaintext);

// Map file extensions to highlight.js language names
const EXT_TO_LANG = {
  js: 'javascript', mjs: 'javascript', cjs: 'javascript',
  jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  py: 'python', pyw: 'python',
  json: 'json', jsonl: 'json',
  css: 'css', scss: 'scss', sass: 'scss', less: 'css',
  html: 'xml', htm: 'xml', xml: 'xml', svg: 'xml', vue: 'xml',
  md: 'markdown', mdx: 'markdown',
  sh: 'bash', bash: 'bash', zsh: 'bash', fish: 'bash',
  yml: 'yaml', yaml: 'yaml',
  go: 'go', rs: 'rust', rb: 'ruby',
  java: 'java', kt: 'java',
  cpp: 'cpp', cc: 'cpp', cxx: 'cpp', hpp: 'cpp', h: 'c',
  c: 'c',
  sql: 'sql',
  diff: 'diff', patch: 'diff',
  ini: 'ini', toml: 'ini', cfg: 'ini', conf: 'ini',
  dockerfile: 'dockerfile',
  env: 'ini', gitignore: 'plaintext',
  lock: 'json',
};

// Configure marked for markdown rendering
marked.setOptions({
  highlight: (code, lang) => {
    if (lang && hljs.getLanguage(lang)) {
      return hljs.highlight(code, { language: lang }).value;
    }
    return hljs.highlightAuto(code).value;
  },
  breaks: true,
  gfm: true,
});

const EXT_ICONS = {
  js: '{}', jsx: '{}', ts: '{}', tsx: '{}',
  json: '{}', css: '#', scss: '#', html: '<>',
  md: 'M', txt: 'T', yml: 'Y', yaml: 'Y',
  py: 'Py', rb: 'Rb', go: 'Go', rs: 'Rs',
  sh: '$', bash: '$', zsh: '$',
  png: 'I', jpg: 'I', gif: 'I', svg: 'I',
  lock: 'L', toml: 'T', env: 'E',
};

function getFileIcon(name, isDir) {
  if (isDir) return '📁';
  const ext = name.split('.').pop().toLowerCase();
  return EXT_ICONS[ext] || '📄';
}

// Context Menu Component
function ContextMenu({ x, y, items, onClose }) {
  const menuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        onClose();
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      className="fixed bg-surface-2 border border-surface-3 rounded shadow-lg py-1 z-50 min-w-[160px]"
      style={{ left: x, top: y }}
      role="menu"
      aria-label="File actions"
    >
      {items.map((item, index) => (
        <div key={index}>
          {item.separator ? (
            <div className="border-t border-surface-3 my-1" />
          ) : (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              item.onClick();
              onClose();
            }}
            className="w-full text-left px-4 py-1.5 text-xs text-gray-300 hover:bg-surface-3 hover:text-white transition-colors"
          >
            {item.label}
          </button>
          )}
        </div>
      ))}
    </div>
  );
}

// Confirmation Dialog Component
function ConfirmDialog({ title, message, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="bg-surface-1 border border-surface-3 rounded-lg p-4 max-w-sm w-full mx-4">
        <h3 className="text-sm font-semibold text-gray-200 mb-2">{title}</h3>
        <p className="text-xs text-gray-400 mb-4">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-3 py-1.5 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// Inline Input Component for creating/renaming
function InlineInput({ initialValue, onSubmit, onCancel, isCreating }) {
  const [value, setValue] = useState(initialValue || '');
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      onSubmit(value.trim());
    } else if (e.key === 'Escape') {
      onCancel();
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={onCancel}
      className="flex-1 bg-surface-0 border border-accent rounded px-1.5 py-0.5 text-xs text-gray-200 outline-none"
      placeholder={isCreating ? 'Enter name...' : ''}
    />
  );
}

function FileTreeItem({
  entry,
  depth,
  selectedPath,
  expanded,
  editingItem,
  creatingInDir,
  dragOverItem,
  gitStatusMap = {},
  onSelect,
  onToggle,
  onContextMenu,
  onStartEdit,
  onStartCreate,
  onSubmitEdit,
  onSubmitCreate,
  onCancelEdit,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
}) {
  const isExpanded = expanded.has(entry.path);
  const isSelected = selectedPath === entry.path;
  const isEditing = editingItem?.path === entry.path;
  const isCreating = creatingInDir?.path === entry.path && creatingInDir?.type;
  const isDragOver = dragOverItem === entry.path;

  // Git status badge
  const fileStatus = entry.isDirectory
    ? getDirectoryStatus(entry.path, gitStatusMap)
    : gitStatusMap[entry.path] || null;

  const handleDragStart = (e) => {
    e.dataTransfer.setData('text/plain', entry.path);
    e.dataTransfer.effectAllowed = 'move';
    onDragStart(entry);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (entry.isDirectory) {
      e.dataTransfer.dropEffect = 'move';
      onDragOver(entry);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const sourcePath = e.dataTransfer.getData('text/plain');
    if (sourcePath && sourcePath !== entry.path) {
      onDrop(sourcePath, entry.path);
    }
    onDragLeave();
  };

  return (
    <>
      <div
        draggable={!isEditing && !isCreating}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragLeave={onDragLeave}
        onDrop={handleDrop}
        onContextMenu={(e) => onContextMenu(e, entry)}
        onClick={() => {
          if (entry.isDirectory) onToggle(entry);
          else onSelect(entry.path, entry.name);
        }}
        role="treeitem"
        aria-selected={isSelected}
        aria-expanded={entry.isDirectory ? isExpanded : undefined}
        aria-label={`${entry.isDirectory ? 'Folder' : 'File'}: ${entry.name}${fileStatus ? `, ${fileStatus}` : ''}`}
        tabIndex={isSelected ? 0 : -1}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (entry.isDirectory) onToggle(entry);
            else onSelect(entry.path, entry.name);
          }
        }}
        className={`flex items-center gap-1.5 py-1 pr-3 cursor-pointer text-xs transition truncate ${
          isSelected
            ? 'bg-surface-2 text-white'
            : isDragOver
            ? 'bg-accent/20'
            : 'text-gray-400 hover:bg-surface-2/50 hover:text-gray-200'
        }`}
        style={{ paddingLeft: `${12 + depth * 16}px` }}
      >
        {entry.isDirectory ? (
          <span className="text-[10px] text-gray-500 w-3 text-center">
            {isExpanded ? '▼' : '▶'}
          </span>
        ) : (
          <span className="w-3" />
        )}
        <span className="text-[10px] w-4 text-center shrink-0">
          {getFileIcon(entry.name, entry.isDirectory)}
        </span>
        {isEditing ? (
          <InlineInput
            initialValue={entry.name}
            onSubmit={(newName) => onSubmitEdit(entry, newName)}
            onCancel={onCancelEdit}
          />
        ) : (
          <span className="truncate">{entry.name}</span>
        )}
        {fileStatus && STATUS_COLORS[fileStatus] && (
          <span
            className={`ml-auto shrink-0 text-[9px] font-bold px-1 rounded ${STATUS_COLORS[fileStatus]} text-white leading-tight`}
            title={fileStatus}
          >
            {STATUS_LABELS[fileStatus]}
          </span>
        )}
      </div>

      {/* Inline create input for directories */}
      {isCreating && (
        <div
          className="flex items-center gap-1.5 py-1 pr-3"
          style={{ paddingLeft: `${12 + (depth + 1) * 16}px` }}
        >
          <span className="w-3" />
          <span className="text-[10px] w-4 text-center shrink-0">
            {creatingInDir.type === 'folder' ? '📁' : '📄'}
          </span>
          <InlineInput
            initialValue=""
            onSubmit={(name) => onSubmitCreate(entry.path, name, creatingInDir.type === 'folder')}
            onCancel={onCancelEdit}
            isCreating
          />
        </div>
      )}
    </>
  );
}

function FileTree({
  dirPath,
  onSelect,
  selectedPath,
  depth = 0,
  refreshKey = 0,
  onRefresh,
  expanded,
  onExpandedChange,
  gitStatusMap = {},
  searchQuery = '',
}) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [contextMenu, setContextMenu] = useState(null);
  const [editingItem, setEditingItem] = useState(null);
  const [creatingInDir, setCreatingInDir] = useState(null);
  const [dragOverItem, setDragOverItem] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  useEffect(() => {
    setLoading(true);
    window.api.readDir(dirPath).then((result) => {
      setEntries(result);
      setLoading(false);
    });
  }, [dirPath, refreshKey]);

  // Filter entries based on search query (Task 50)
  const filteredEntries = searchQuery.trim()
    ? entries.filter((entry) =>
        entry.name.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : entries;

  const toggleDir = (entry) => {
    onExpandedChange((prev) => {
      const next = new Set(prev);
      if (next.has(entry.path)) next.delete(entry.path);
      else next.add(entry.path);
      return next;
    });
  };

  const handleContextMenu = (e, entry) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      entry,
    });
  };

  const handleCreate = (parentEntry, type) => {
    setCreatingInDir({ path: parentEntry.path, type });
    onExpandedChange((prev) => new Set([...prev, parentEntry.path]));
  };

  const handleSubmitCreate = async (parentPath, name, isDirectory) => {
    if (!name) {
      setCreatingInDir(null);
      return;
    }
    const result = await window.api.createFile(parentPath, name, isDirectory);
    if (result.success) {
      setCreatingInDir(null);
      onRefresh();
    } else {
      alert(`Failed to create: ${result.error}`);
    }
  };

  const handleRename = (entry) => {
    setEditingItem(entry);
  };

  const handleSubmitEdit = async (entry, newName) => {
    if (!newName || newName === entry.name) {
      setEditingItem(null);
      return;
    }
    const result = await window.api.renameFile(entry.path, newName);
    if (result.success) {
      setEditingItem(null);
      onRefresh();
    } else {
      alert(`Failed to rename: ${result.error}`);
    }
  };

  const handleDelete = (entry) => {
    setDeleteConfirm(entry);
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    const result = await window.api.deleteFile(deleteConfirm.path, deleteConfirm.isDirectory);
    if (result.success) {
      setDeleteConfirm(null);
      onRefresh();
    } else {
      alert(`Failed to delete: ${result.error}`);
    }
  };

  const handleCopyPath = (entry) => {
    navigator.clipboard.writeText(entry.path);
  };

  const handleDragStart = (entry) => {
    // Drag started
  };

  const handleDragOver = (entry) => {
    setDragOverItem(entry.path);
  };

  const handleDragLeave = () => {
    setDragOverItem(null);
  };

  const handleDrop = async (sourcePath, targetPath) => {
    setDragOverItem(null);
    const result = await window.api.moveFile(sourcePath, targetPath);
    if (result.success) {
      onRefresh();
    } else {
      alert(`Failed to move: ${result.error}`);
    }
  };

  const getContextMenuItems = (entry) => {
    const items = [];

    if (entry.isDirectory) {
      items.push(
        { label: 'New File', onClick: () => handleCreate(entry, 'file') },
        { label: 'New Folder', onClick: () => handleCreate(entry, 'folder') },
        { separator: true }
      );
    } else {
      // File-specific options
      items.push(
        { label: 'Open in External Editor', onClick: () => handleOpenExternal(entry) },
        { separator: true }
      );
    }

    items.push(
      { label: 'Rename', onClick: () => handleRename(entry) },
      { label: 'Delete', onClick: () => handleDelete(entry) },
      { separator: true },
      { label: 'Copy Path', onClick: () => handleCopyPath(entry) }
    );

    return items;
  };

  const handleOpenExternal = async (entry) => {
    try {
      await window.api.openInExternalEditor(entry.path);
    } catch (e) {
      console.error('Failed to open in external editor:', e);
    }
    setContextMenu(null);
  };

  if (loading && depth === 0) {
    return <div className="px-3 py-2 text-xs text-gray-600">Loading...</div>;
  }

  return (
    <>
      {filteredEntries.map((entry) => (
        <div key={entry.path}>
          <FileTreeItem
            entry={entry}
            depth={depth}
            selectedPath={selectedPath}
            expanded={expanded}
            editingItem={editingItem}
            creatingInDir={creatingInDir}
            dragOverItem={dragOverItem}
            gitStatusMap={gitStatusMap}
            onSelect={onSelect}
            onToggle={toggleDir}
            onContextMenu={handleContextMenu}
            onStartEdit={handleRename}
            onStartCreate={handleCreate}
            onSubmitEdit={handleSubmitEdit}
            onSubmitCreate={handleSubmitCreate}
            onCancelEdit={() => {
              setEditingItem(null);
              setCreatingInDir(null);
            }}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          />
          {entry.isDirectory && expanded.has(entry.path) && (
            <FileTree
              dirPath={entry.path}
              onSelect={onSelect}
              selectedPath={selectedPath}
              depth={depth + 1}
              refreshKey={refreshKey}
              onRefresh={onRefresh}
              expanded={expanded}
              onExpandedChange={onExpandedChange}
              gitStatusMap={gitStatusMap}
            />
          )}
        </div>
      ))}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          items={getContextMenuItems(contextMenu.entry)}
          onClose={() => setContextMenu(null)}
        />
      )}

      {deleteConfirm && (
        <ConfirmDialog
          title={`Delete ${deleteConfirm.isDirectory ? 'Folder' : 'File'}?`}
          message={`Are you sure you want to delete "${deleteConfirm.name}"? This action cannot be undone.`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeleteConfirm(null)}
        />
      )}
    </>
  );
}

function getLang(fileName) {
  // Handle dotfiles like Dockerfile, Makefile
  const lower = fileName.toLowerCase();
  if (lower === 'dockerfile') return 'dockerfile';
  if (lower === 'makefile') return 'bash';
  const ext = fileName.split('.').pop().toLowerCase();
  return EXT_TO_LANG[ext] || null;
}

function formatSize(bytes) {
  if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes > 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function HighlightedCode({ content, language }) {
  const highlighted = useMemo(() => {
    if (language && hljs.getLanguage(language)) {
      return hljs.highlight(content, { language }).value;
    }
    return hljs.highlightAuto(content).value;
  }, [content, language]);

  const lines = useMemo(() => highlighted.split('\n'), [highlighted]);

  return (
    <pre className="text-xs font-mono leading-5">
      {lines.map((line, i) => (
        <div key={i} className="flex hover:bg-surface-2/30">
          <span className="text-gray-600 select-none w-12 shrink-0 text-right pr-4 inline-block">
            {i + 1}
          </span>
          <span
            className="flex-1 break-all"
            dangerouslySetInnerHTML={{ __html: line || '&nbsp;' }}
          />
        </div>
      ))}
    </pre>
  );
}

function MarkdownPreview({ content }) {
  const html = useMemo(() => marked(content), [content]);

  return (
    <div
      className="markdown-preview prose prose-invert prose-sm max-w-none"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico', 'bmp']);
const BINARY_EXTS = new Set(['woff', 'woff2', 'ttf', 'eot', 'zip', 'tar', 'gz', 'exe', 'dmg', 'pdf', 'mp3', 'mp4', 'mov', 'avi']);

// Build a map of relative file paths to git status indicators
function buildGitStatusMap(gitFiles, projectPath) {
  if (!gitFiles || !projectPath) return {};
  const map = {};
  for (const f of gitFiles) {
    // Determine status: staged (index), modified (working_dir), untracked, conflicted
    let status = 'clean';
    if (f.working_dir === '?' && f.index === '?') {
      status = 'untracked';
    } else if (f.index === 'U' || f.working_dir === 'U') {
      status = 'conflicted';
    } else if (f.index && f.index !== ' ' && f.index !== '?') {
      status = f.working_dir && f.working_dir !== ' ' ? 'staged+modified' : 'staged';
    } else if (f.working_dir && f.working_dir !== ' ') {
      status = f.working_dir === 'D' ? 'deleted' : 'modified';
    }
    // Store by absolute path
    const absPath = projectPath.endsWith('/') ? projectPath + f.path : projectPath + '/' + f.path;
    map[absPath] = status;
  }
  return map;
}

// Get the "worst" status for a directory by checking all children
function getDirectoryStatus(dirPath, gitStatusMap) {
  const prefix = dirPath.endsWith('/') ? dirPath : dirPath + '/';
  const priority = { conflicted: 5, 'staged+modified': 4, modified: 3, deleted: 3, staged: 2, untracked: 1, clean: 0 };
  let worst = 'clean';
  for (const [path, status] of Object.entries(gitStatusMap)) {
    if (path.startsWith(prefix) && (priority[status] || 0) > (priority[worst] || 0)) {
      worst = status;
    }
  }
  return worst === 'clean' ? null : worst;
}

const STATUS_COLORS = {
  staged: 'bg-green-500',
  modified: 'bg-orange-400',
  'staged+modified': 'bg-orange-400',
  untracked: 'bg-gray-400',
  deleted: 'bg-red-500',
  conflicted: 'bg-red-600',
};

const STATUS_LABELS = {
  staged: 'S',
  modified: 'M',
  'staged+modified': 'M',
  untracked: 'U',
  deleted: 'D',
  conflicted: 'C',
};

export default function FilesPanel({ project }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [selectedName, setSelectedName] = useState('');
  const [fileContent, setFileContent] = useState(null);
  const [fileError, setFileError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [expanded, setExpanded] = useState(new Set());
  const [treeContextMenu, setTreeContextMenu] = useState(null);
  const [creatingInRoot, setCreatingInRoot] = useState(null);
  const [gitStatusMap, setGitStatusMap] = useState({});
  const [searchQuery, setSearchQuery] = useState(''); // Task 50
  const selectedFileRef = useRef(null);
  const selectedNameRef = useRef('');

  // Task 15: Edit mode state
  const [editMode, setEditMode] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState(null);
  const editorRef = useRef(null);

  // Task 58: Minimap state
  const [minimapVisible, setMinimapVisible] = useState(true);
  const [scrollInfo, setScrollInfo] = useState({ scrollTop: 0, scrollHeight: 1, clientHeight: 1 });
  const [cursorLine, setCursorLine] = useState(null);
  const contentScrollRef = useRef(null);

  // Keep refs in sync for file watcher callback (Task 3.1)
  useEffect(() => {
    selectedFileRef.current = selectedFile;
    selectedNameRef.current = selectedName;
  }, [selectedFile, selectedName]);

  // Fetch git status for file badges (Task 3.3)
  useEffect(() => {
    if (!project?.path) return;
    const fetchStatus = async () => {
      try {
        const result = await window.api.gitStatus(project.path);
        if (result.isRepo && result.files) {
          setGitStatusMap(buildGitStatusMap(result.files, project.path));
        }
      } catch { /* ignore */ }
    };
    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, [project?.path, refreshKey]);

  // File system watcher: auto-refresh tree and re-read preview (Task 3.1)
  useEffect(() => {
    if (!project?.path) return;

    // Start watching (pass projectId for ignore pattern support - Task 54)
    window.api.watchFiles(project.path, project.id);

    const cleanup = window.api.onFileChange(({ projectPath, changes }) => {
      if (projectPath !== project.path) return;

      // Bump refreshKey to force file tree re-read
      setRefreshKey((k) => k + 1);

      // If the currently previewed file was changed externally and we are NOT editing, re-read it
      const currentFile = selectedFileRef.current;
      const currentName = selectedNameRef.current;
      if (currentFile && !isDirty && changes.some((c) => c.absolutePath === currentFile)) {
        window.api.readFile(currentFile).then((result) => {
          if (result.error) return;
          const isMarkdown = /\.(md|mdx)$/i.test(currentName);
          setFileContent({
            type: isMarkdown ? 'markdown' : 'code',
            content: result.content,
            size: result.size,
            truncated: result.truncated,
            language: getLang(currentName),
          });
        });
      }
    });

    return () => {
      cleanup();
      window.api.unwatchFiles(project.path);
    };
  }, [project?.path, isDirty]);
  // Task 15: Cmd+S to save in edit mode
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's' && editMode && isDirty && selectedFile) {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [editMode, isDirty, selectedFile, editContent]);

  const handleSave = useCallback(async () => {
    if (!selectedFile || !isDirty) return;
    setSaving(true);
    try {
      const result = await window.api.writeFile(selectedFile, editContent);
      if (result.success) {
        setIsDirty(false);
        // Update the preview content to match
        const isMarkdown = /\.(md|mdx)$/i.test(selectedName);
        setFileContent((prev) => prev ? {
          ...prev,
          content: editContent,
          size: new Blob([editContent]).size,
        } : prev);
      } else {
        alert(`Failed to save: ${result.error}`);
      }
    } catch (err) {
      alert(`Failed to save: ${err.message}`);
    }
    setSaving(false);
  }, [selectedFile, editContent, isDirty, selectedName]);

  const handleToggleEdit = useCallback(() => {
    if (editMode) {
      // Switching from edit to preview
      if (isDirty) {
        // The content was modified — ask to save or discard
        setPendingNavigation({ type: 'toggle-preview' });
        return;
      }
      setEditMode(false);
    } else {
      // Switching to edit mode
      if (fileContent?.content != null) {
        setEditContent(fileContent.content);
        setIsDirty(false);
        setEditMode(true);
        // Focus editor after render
        setTimeout(() => editorRef.current?.focus(), 50);
      }
    }
  }, [editMode, isDirty, fileContent]);

  // Task 58: Track scroll position for minimap sync
  const handleContentScroll = useCallback((e) => {
    const el = e.target;
    setScrollInfo({
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    });
  }, []);

  // Task 58: Minimap click/drag scroll handler
  const handleMinimapScrollTo = useCallback((ratio) => {
    const el = contentScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    el.scrollTop = ratio * maxScroll;
  }, []);

  // Task 58: Track cursor line in edit mode
  const handleEditorSelect = useCallback((e) => {
    const textarea = e.target;
    const text = textarea.value.substring(0, textarea.selectionStart);
    const line = text.split('\n').length - 1;
    setCursorLine(line);
  }, []);

  // Task 58: Determine if minimap should show (file > 50 lines)
  const minimapEligible = useMemo(() => {
    if (!fileContent?.content) return false;
    return fileContent.content.split('\n').length > 50;
  }, [fileContent?.content]);

  const performNavigation = useCallback((nav) => {
    setIsDirty(false);
    setEditMode(false);
    if (nav.type === 'toggle-preview') {
      // Just exit edit mode
    } else if (nav.type === 'select-file') {
      actuallySelectFile(nav.filePath, nav.fileName);
    }
    setPendingNavigation(null);
  }, []);

  const actuallySelectFile = useCallback((filePath, fileName) => {
    setSelectedFile(filePath);
    setSelectedName(fileName);
    setFileContent(null);
    setFileError(null);
    setEditMode(false);
    setIsDirty(false);
    setEditContent('');

    const ext = fileName.split('.').pop().toLowerCase();
    if (BINARY_EXTS.has(ext)) {
      setFileError('Binary file — cannot preview');
      return;
    }
    if (IMAGE_EXTS.has(ext)) {
      setFileContent({ type: 'image', path: filePath });
      return;
    }

    setLoading(true);
    window.api.readFile(filePath).then((result) => {
      setLoading(false);
      if (result.error) {
        setFileError(result.error);
      } else {
        const isMarkdown = /\.(md|mdx)$/i.test(fileName);
        setFileContent({
          type: isMarkdown ? 'markdown' : 'code',
          content: result.content,
          size: result.size,
          truncated: result.truncated,
          language: getLang(fileName),
        });
      }
    });
  }, []);

  // Task 22: Listen for command palette open-file events
  useEffect(() => {
    const handler = (e) => {
      const { filePath, fileName } = e.detail;
      if (filePath && fileName) {
        actuallySelectFile(filePath, fileName);
      }
    };
    window.addEventListener('command-palette:open-file', handler);
    return () => window.removeEventListener('command-palette:open-file', handler);
  }, [actuallySelectFile]);

  const handleSelect = useCallback((filePath, fileName) => {
    // Task 15: Confirm before navigating away from unsaved changes
    if (isDirty && selectedFile && filePath !== selectedFile) {
      setPendingNavigation({ type: 'select-file', filePath, fileName });
      return;
    }
    actuallySelectFile(filePath, fileName);
  }, [isDirty, selectedFile, actuallySelectFile]);

  const handleTreeContextMenu = (e) => {
    e.preventDefault();
    setTreeContextMenu({
      x: e.clientX,
      y: e.clientY,
    });
  };

  const handleCreateInRoot = (type) => {
    setCreatingInRoot(type);
  };

  const handleSubmitCreateRoot = async (name) => {
    if (!name) {
      setCreatingInRoot(null);
      return;
    }
    const result = await window.api.createFile(project.path, name, creatingInRoot === 'folder');
    if (result.success) {
      setCreatingInRoot(null);
      setRefreshKey((k) => k + 1);
    } else {
      alert(`Failed to create: ${result.error}`);
    }
  };

  const canEdit = fileContent && (fileContent.type === 'code' || fileContent.type === 'markdown') && !fileContent.truncated;

  return (
    <div className="flex h-full">
      {/* File tree */}
      <div
        className="w-64 border-r border-surface-3 flex flex-col overflow-hidden bg-surface-1"
        onContextMenu={handleTreeContextMenu}
      >
        <div className="px-3 py-2 border-b border-surface-3">
          <h3 className="text-xs font-semibold text-gray-400 uppercase">Files</h3>
        </div>
        {/* Search input (Task 50) */}
        <div className="px-3 py-2 border-b border-surface-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter files..."
            aria-label="Filter files"
            className="w-full px-2 py-1 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
          />
        </div>
        <div className="flex-1 overflow-y-auto py-1" role="tree" aria-label="File explorer">
          {creatingInRoot && (
            <div className="flex items-center gap-1.5 py-1 pr-3" style={{ paddingLeft: '12px' }}>
              <span className="w-3" />
              <span className="text-[10px] w-4 text-center shrink-0">
                {creatingInRoot === 'folder' ? '📁' : '📄'}
              </span>
              <InlineInput
                initialValue=""
                onSubmit={handleSubmitCreateRoot}
                onCancel={() => setCreatingInRoot(null)}
                isCreating
              />
            </div>
          )}
          <FileTree
            dirPath={project.path}
            onSelect={handleSelect}
            selectedPath={selectedFile}
            refreshKey={refreshKey}
            onRefresh={() => setRefreshKey((k) => k + 1)}
            expanded={expanded}
            onExpandedChange={setExpanded}
            gitStatusMap={gitStatusMap}
            searchQuery={searchQuery}
          />
        </div>

        {treeContextMenu && (
          <ContextMenu
            x={treeContextMenu.x}
            y={treeContextMenu.y}
            items={[
              { label: 'New File', onClick: () => handleCreateInRoot('file') },
              { label: 'New Folder', onClick: () => handleCreateInRoot('folder') },
            ]}
            onClose={() => setTreeContextMenu(null)}
          />
        )}
      </div>

      {/* Preview / Editor */}
      <div className="flex-1 flex flex-col min-w-0 bg-surface-0">
        {selectedFile ? (
          <>
            <div className="px-4 py-2 border-b border-surface-3 bg-surface-1 flex items-center gap-2">
              <span className="text-xs font-medium text-gray-300 truncate">
                {selectedName}
                {isDirty && <span className="text-accent ml-1" title="Unsaved changes">*</span>}
              </span>
              {fileContent?.size != null && (
                <span className="text-[10px] text-gray-600 shrink-0">
                  {formatSize(fileContent.size)}
                </span>
              )}
              {fileContent?.truncated && (
                <span className="text-[10px] text-warning shrink-0">
                  (truncated to 2MB)
                </span>
              )}
              {fileContent?.language && (
                <span className="text-[10px] text-gray-600 shrink-0">
                  {fileContent.language}
                </span>
              )}
              <div className="ml-auto flex items-center gap-1.5 shrink-0">
                {editMode && isDirty && (
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="px-2 py-1 text-[10px] font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors disabled:opacity-50"
                    title="Save (Cmd+S)"
                  >
                    {saving ? 'Saving...' : 'Save'}
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleToggleEdit}
                    className={`px-2 py-1 text-[10px] font-medium rounded transition-colors ${
                      editMode
                        ? 'bg-surface-3 text-white hover:bg-surface-2'
                        : 'text-gray-400 hover:text-white hover:bg-surface-2'
                    }`}
                    title={editMode ? 'Switch to Preview' : 'Switch to Edit'}
                  >
                    {editMode ? 'Preview' : 'Edit'}
                  </button>
                )}
                {minimapEligible && (
                  <button
                    type="button"
                    onClick={() => setMinimapVisible((v) => !v)}
                    className={`px-2 py-1 text-[10px] font-medium rounded transition-colors ${
                      minimapVisible
                        ? 'bg-surface-3 text-white hover:bg-surface-2'
                        : 'text-gray-400 hover:text-white hover:bg-surface-2'
                    }`}
                    title={minimapVisible ? 'Hide Minimap' : 'Show Minimap'}
                  >
                    Minimap
                  </button>
                )}
              </div>
            </div>
            <div className="flex-1 flex min-h-0">
              <div
                ref={contentScrollRef}
                className="flex-1 overflow-auto"
                onScroll={handleContentScroll}
              >
                {loading && (
                  <div className="p-4">
                    <p className="text-gray-500 text-sm">Loading...</p>
                  </div>
                )}
                {fileError && (
                  <div className="p-4">
                    <p className="text-gray-500 text-sm">{fileError}</p>
                  </div>
                )}
                {fileContent?.type === 'image' && (
                  <div className="flex items-center justify-center h-full p-4">
                    <img
                      src={`file://${fileContent.path}`}
                      className="max-w-full max-h-full object-contain"
                      alt={selectedName}
                    />
                  </div>
                )}
                {fileContent?.type === 'code' && !editMode && (
                  <div className="p-2">
                    <HighlightedCode
                      content={fileContent.content}
                      language={fileContent.language}
                    />
                  </div>
                )}
                {fileContent?.type === 'markdown' && !editMode && (
                  <div className="p-6">
                    <MarkdownPreview content={fileContent.content} />
                  </div>
                )}
                {editMode && (fileContent?.type === 'code' || fileContent?.type === 'markdown') && (
                  <div className="flex h-full">
                    <textarea
                      ref={editorRef}
                      value={editContent}
                      onChange={(e) => {
                        setEditContent(e.target.value);
                        setIsDirty(true);
                      }}
                      onKeyDown={(e) => {
                        // Handle Tab key for indentation
                        if (e.key === 'Tab') {
                          e.preventDefault();
                          const start = e.target.selectionStart;
                          const end = e.target.selectionEnd;
                          const newValue = editContent.substring(0, start) + '  ' + editContent.substring(end);
                          setEditContent(newValue);
                          setIsDirty(true);
                          // Restore cursor position after React re-render
                          setTimeout(() => {
                            e.target.selectionStart = start + 2;
                            e.target.selectionEnd = start + 2;
                          }, 0);
                        }
                      }}
                      onSelect={handleEditorSelect}
                      onClick={handleEditorSelect}
                      className="flex-1 bg-transparent text-gray-200 text-xs font-mono leading-5 p-4 resize-none outline-none border-none w-full"
                      spellCheck={false}
                      style={{
                        tabSize: 2,
                        minHeight: '100%',
                      }}
                    />
                  </div>
                )}
              </div>
              {/* Task 58: Minimap panel */}
              {minimapVisible && minimapEligible && fileContent?.content != null && (
                <FileMinimap
                  content={editMode ? editContent : fileContent.content}
                  scrollTop={scrollInfo.scrollTop}
                  scrollHeight={scrollInfo.scrollHeight}
                  clientHeight={scrollInfo.clientHeight}
                  onScrollTo={handleMinimapScrollTo}
                  cursorLine={editMode ? cursorLine : null}
                  searchMatches={null}
                  language={fileContent.language}
                />
              )}
            </div>
          </>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-600 text-sm">
            Select a file to preview
          </div>
        )}
      </div>

      {/* Unsaved changes confirmation dialog (Task 15) */}
      {pendingNavigation && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-label="Unsaved changes">
          <div className="bg-surface-1 border border-surface-3 rounded-lg p-4 max-w-sm w-full mx-4">
            <h3 className="text-sm font-semibold text-gray-200 mb-2">Unsaved Changes</h3>
            <p className="text-xs text-gray-400 mb-4">
              You have unsaved changes. Do you want to save before leaving?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingNavigation(null)}
                className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => performNavigation(pendingNavigation)}
                className="px-3 py-1.5 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleSave();
                  performNavigation(pendingNavigation);
                }}
                className="px-3 py-1.5 text-xs bg-accent text-white rounded hover:bg-accent/80 transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
