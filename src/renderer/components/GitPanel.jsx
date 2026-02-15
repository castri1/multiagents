import React, { useState, useCallback, useEffect, useMemo } from 'react';
import useGit from '../hooks/useGit';
import BranchSelector from './BranchSelector';
import hljs from 'highlight.js';
import 'highlight.js/styles/github-dark.css';

function FileStatusBadge({ index, workingDir }) {
  const statusChar = workingDir !== ' ' ? workingDir : index;
  const colors = {
    M: 'text-warning',
    A: 'text-success',
    D: 'text-danger',
    '?': 'text-gray-400',
    R: 'text-blue-400',
  };
  return (
    <span className={`font-mono text-xs font-bold ${colors[statusChar] || 'text-gray-400'}`}>
      {statusChar}
    </span>
  );
}

function Toast({ message, type, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const bgColor = type === 'error' ? 'bg-red-600' : 'bg-green-600';

  return (
    <div className={`fixed bottom-4 right-4 ${bgColor} text-white px-4 py-2 rounded shadow-lg z-50 text-sm max-w-md`}>
      <div className="flex items-center gap-2">
        <span>{message}</span>
        <button onClick={onClose} className="ml-2 text-white/70 hover:text-white">&times;</button>
      </div>
    </div>
  );
}

function ConfirmDialog({ message, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-surface-2 rounded-lg p-4 max-w-sm mx-4 shadow-xl border border-surface-3">
        <p className="text-sm text-gray-200 mb-4">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-1.5 text-xs rounded bg-surface-3 text-gray-300 hover:bg-surface-1 transition"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className="px-3 py-1.5 text-xs rounded bg-red-600 text-white hover:bg-red-500 transition"
          >
            Discard
          </button>
        </div>
      </div>
    </div>
  );
}

// Parse diff into structured hunks
function parseDiff(diffText) {
  const lines = diffText.split('\n');
  const hunks = [];
  let currentHunk = null;
  let oldLine = 0;
  let newLine = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const hunkMatch = line.match(/@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);

    if (hunkMatch) {
      if (currentHunk) {
        hunks.push(currentHunk);
      }
      currentHunk = {
        header: line,
        oldStart: parseInt(hunkMatch[1], 10),
        oldCount: parseInt(hunkMatch[2] || '1', 10),
        newStart: parseInt(hunkMatch[3], 10),
        newCount: parseInt(hunkMatch[4] || '1', 10),
        lines: [],
      };
      oldLine = currentHunk.oldStart;
      newLine = currentHunk.newStart;
    } else if (currentHunk) {
      let type = 'context';
      let oldNum = null;
      let newNum = null;

      if (line.startsWith('+') && !line.startsWith('+++')) {
        type = 'add';
        newNum = newLine++;
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        type = 'delete';
        oldNum = oldLine++;
      } else if (line.startsWith(' ')) {
        type = 'context';
        oldNum = oldLine++;
        newNum = newLine++;
      } else if (line.startsWith('\\')) {
        type = 'no-newline';
      } else if (line.startsWith('diff') || line.startsWith('index') || line.startsWith('---') || line.startsWith('+++')) {
        type = 'header';
      }

      currentHunk.lines.push({
        text: line,
        type,
        oldNum,
        newNum,
        index: i,
      });
    }
  }

  if (currentHunk) {
    hunks.push(currentHunk);
  }

  return hunks;
}

// Check if file is an image
function isImageFile(filePath) {
  const imageExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.webp', '.svg', '.ico'];
  const ext = filePath.toLowerCase().slice(filePath.lastIndexOf('.'));
  return imageExtensions.includes(ext);
}

// Get language for syntax highlighting
function getLanguage(filePath) {
  const extension = filePath.split('.').pop()?.toLowerCase();
  const langMap = {
    js: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    rb: 'ruby',
    java: 'java',
    cpp: 'cpp',
    c: 'c',
    h: 'c',
    go: 'go',
    rs: 'rust',
    php: 'php',
    css: 'css',
    scss: 'scss',
    html: 'xml',
    xml: 'xml',
    json: 'json',
    md: 'markdown',
    yml: 'yaml',
    yaml: 'yaml',
    sh: 'bash',
    bash: 'bash',
    sql: 'sql',
    swift: 'swift',
    kt: 'kotlin',
  };
  return langMap[extension] || null;
}

function InlineDiffView({ diff, filePath, selectedLines, onLineToggle, viewMode }) {
  const hunks = useMemo(() => parseDiff(diff), [diff]);
  const language = useMemo(() => getLanguage(filePath), [filePath]);

  if (!hunks.length) {
    return <p className="text-gray-500 text-sm">{diff || 'No changes'}</p>;
  }

  return (
    <div className="text-xs font-mono leading-relaxed">
      {hunks.map((hunk, hunkIndex) => (
        <div key={hunkIndex} className="mb-4">
          <div className="text-accent bg-surface-1 px-2 py-1 font-semibold sticky top-0">
            {hunk.header}
          </div>
          <div>
            {hunk.lines.map((line, lineIdx) => {
              const lineNum = line.newNum ?? line.oldNum;
              const isSelected = lineNum && selectedLines.has(lineNum);
              let bgClass = '';
              let textClass = 'text-gray-400';

              if (line.type === 'add') {
                bgClass = 'bg-green-900/20';
                textClass = 'text-success';
              } else if (line.type === 'delete') {
                bgClass = 'bg-red-900/20';
                textClass = 'text-danger';
              } else if (line.type === 'header') {
                textClass = 'text-gray-600';
              }

              const isSelectable = line.type === 'add' || line.type === 'delete';

              return (
                <div
                  key={lineIdx}
                  className={`flex ${bgClass} ${isSelectable ? 'cursor-pointer hover:bg-surface-2' : ''} ${isSelected ? 'ring-1 ring-accent' : ''}`}
                  onClick={() => isSelectable && lineNum && onLineToggle(lineNum)}
                >
                  <span className="w-12 text-right text-gray-600 select-none shrink-0 px-1">
                    {line.oldNum ?? ''}
                  </span>
                  <span className="w-12 text-right text-gray-600 select-none shrink-0 px-1">
                    {line.newNum ?? ''}
                  </span>
                  <span className={`${textClass} px-2 whitespace-pre flex-1 overflow-hidden`}>
                    {language && viewMode === 'syntax' && line.type !== 'header' ? (
                      <span dangerouslySetInnerHTML={{ 
                        __html: hljs.highlight(line.text, { language }).value 
                      }} />
                    ) : (
                      line.text
                    )}
                  </span>
                  {isSelectable && (
                    <span className={`w-4 text-center ${isSelected ? 'text-accent' : 'text-gray-700'}`}>
                      {isSelected ? '✓' : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function SideBySideDiffView({ diff, filePath, selectedLines, onLineToggle, viewMode }) {
  const hunks = useMemo(() => parseDiff(diff), [diff]);
  const language = useMemo(() => getLanguage(filePath), [filePath]);

  if (!hunks.length) {
    return <p className="text-gray-500 text-sm">{diff || 'No changes'}</p>;
  }

  return (
    <div className="text-xs font-mono leading-relaxed">
      {hunks.map((hunk, hunkIndex) => (
        <div key={hunkIndex} className="mb-4">
          <div className="text-accent bg-surface-1 px-2 py-1 font-semibold sticky top-0">
            {hunk.header}
          </div>
          <div className="grid grid-cols-2 gap-0 border border-surface-3">
            {/* Old version */}
            <div className="border-r border-surface-3">
              <div className="bg-surface-2 px-2 py-1 text-gray-500 text-center border-b border-surface-3">
                Before
              </div>
              {hunk.lines.map((line, lineIdx) => {
                if (line.type === 'add') return null;
                
                const isSelected = line.oldNum && selectedLines.has(line.oldNum);
                let bgClass = '';
                let textClass = 'text-gray-400';

                if (line.type === 'delete') {
                  bgClass = 'bg-red-900/20';
                  textClass = 'text-danger';
                }

                return (
                  <div
                    key={`old-${lineIdx}`}
                    className={`flex ${bgClass} ${line.type === 'delete' ? 'cursor-pointer hover:bg-surface-2' : ''} ${isSelected ? 'ring-1 ring-accent' : ''}`}
                    onClick={() => line.type === 'delete' && line.oldNum && onLineToggle(line.oldNum)}
                  >
                    <span className="w-10 text-right text-gray-600 select-none shrink-0 px-1">
                      {line.oldNum ?? ''}
                    </span>
                    <span className={`${textClass} px-2 whitespace-pre flex-1 overflow-hidden`}>
                      {line.text}
                    </span>
                    {line.type === 'delete' && (
                      <span className={`w-4 text-center ${isSelected ? 'text-accent' : 'text-gray-700'}`}>
                        {isSelected ? '✓' : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* New version */}
            <div>
              <div className="bg-surface-2 px-2 py-1 text-gray-500 text-center border-b border-surface-3">
                After
              </div>
              {hunk.lines.map((line, lineIdx) => {
                if (line.type === 'delete') return null;

                const isSelected = line.newNum && selectedLines.has(line.newNum);
                let bgClass = '';
                let textClass = 'text-gray-400';

                if (line.type === 'add') {
                  bgClass = 'bg-green-900/20';
                  textClass = 'text-success';
                }

                const displayText = line.type === 'header' ? '' : line.text;

                return (
                  <div
                    key={`new-${lineIdx}`}
                    className={`flex ${bgClass} ${line.type === 'add' ? 'cursor-pointer hover:bg-surface-2' : ''} ${isSelected ? 'ring-1 ring-accent' : ''}`}
                    onClick={() => line.type === 'add' && line.newNum && onLineToggle(line.newNum)}
                  >
                    <span className="w-10 text-right text-gray-600 select-none shrink-0 px-1">
                      {line.newNum ?? ''}
                    </span>
                    <span className={`${textClass} px-2 whitespace-pre flex-1 overflow-hidden`}>
                      {language && viewMode === 'syntax' && line.type !== 'header' ? (
                        <span dangerouslySetInnerHTML={{ 
                          __html: hljs.highlight(displayText, { language }).value 
                        }} />
                      ) : (
                        displayText
                      )}
                    </span>
                    {line.type === 'add' && (
                      <span className={`w-4 text-center ${isSelected ? 'text-accent' : 'text-gray-700'}`}>
                        {isSelected ? '✓' : ''}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ImageDiffView({ filePath, projectPath }) {
  const [images, setImages] = useState({ old: null, new: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadImages = async () => {
      setLoading(true);
      try {
        // For now, just display the current image
        // In a full implementation, we'd need to extract images from git
        setImages({
          old: null,
          new: `${projectPath}/${filePath}`,
        });
      } catch (e) {
        console.error('Failed to load image:', e);
      } finally {
        setLoading(false);
      }
    };

    loadImages();
  }, [filePath, projectPath]);

  if (loading) {
    return <p className="text-gray-500">Loading image...</p>;
  }

  return (
    <div className="flex gap-4">
      {images.old && (
        <div className="flex-1">
          <h4 className="text-xs text-gray-500 mb-2">Before</h4>
          <img 
            src={`file://${images.old}`} 
            alt="Previous version" 
            className="max-w-full border border-surface-3 rounded"
          />
        </div>
      )}
      {images.new && (
        <div className="flex-1">
          <h4 className="text-xs text-gray-500 mb-2">{images.old ? 'After' : 'Image'}</h4>
          <img 
            src={`file://${images.new}`} 
            alt="Current version" 
            className="max-w-full border border-surface-3 rounded"
          />
        </div>
      )}
    </div>
  );
}

export default function GitPanel({ project }) {
  const { status, log, loading, refresh } = useGit(project.path);
  const [selectedFile, setSelectedFile] = useState(null);
  const [diffMode, setDiffMode] = useState('unstaged');
  const [diff, setDiff] = useState('');
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [commitMsg, setCommitMsg] = useState('');
  const [operationLoading, setOperationLoading] = useState(null);
  const [toast, setToast] = useState(null);
  const [confirmDiscard, setConfirmDiscard] = useState(null);
  const [diffViewMode, setDiffViewMode] = useState('inline');
  const [syntaxMode, setSyntaxMode] = useState('plain');
  const [selectedLines, setSelectedLines] = useState(new Set());

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  const stagedFiles = (status?.files || []).filter(
    (f) => f.index !== ' ' && f.index !== '?'
  );
  const unstagedFiles = (status?.files || []).filter(
    (f) => f.working_dir !== ' ' || (f.index === '?' && f.working_dir === '?')
  );

  const handleFileClick = async (filePath, mode) => {
    setSelectedFile(filePath);
    setDiffMode(mode);
    setSelectedLines(new Set());
    setLoadingDiff(true);
    try {
      let result;
      if (mode === 'staged') {
        result = await window.api.gitStagedDiff(project.path, filePath);
      } else {
        result = await window.api.gitDiff(project.path, filePath);
      }
      setDiff(result);
    } catch (e) {
      setDiff(`Error loading diff: ${e.message}`);
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleLineToggle = useCallback((lineNum) => {
    setSelectedLines(prev => {
      const next = new Set(prev);
      if (next.has(lineNum)) {
        next.delete(lineNum);
      } else {
        next.add(lineNum);
      }
      return next;
    });
  }, []);

  const handleStageHunk = async () => {
    if (selectedLines.size === 0) {
      showToast('No lines selected', 'error');
      return;
    }

    setOperationLoading('stage-hunk');
    try {
      const result = await window.api.gitStagePatch(
        project.path,
        selectedFile,
        Array.from(selectedLines)
      );
      if (result.success) {
        await refresh();
        setSelectedLines(new Set());
        const newDiff = await window.api.gitDiff(project.path, selectedFile);
        setDiff(newDiff);
        showToast(`Staged ${selectedLines.size} line(s)`);
      } else {
        showToast(result.error || 'Failed to stage hunk', 'error');
      }
    } catch (e) {
      showToast(`Stage hunk failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const handleStage = async (filePath) => {
    setOperationLoading('stage:' + filePath);
    try {
      const result = await window.api.gitStage(project.path, filePath);
      if (result.success) {
        await refresh();
      } else {
        showToast(result.error || 'Failed to stage file', 'error');
      }
    } catch (e) {
      showToast(`Stage failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const handleStageAll = async () => {
    setOperationLoading('stage-all');
    try {
      const result = await window.api.gitStageAll(project.path);
      if (result.success) {
        await refresh();
        showToast('All changes staged');
      } else {
        showToast(result.error || 'Failed to stage all', 'error');
      }
    } catch (e) {
      showToast(`Stage all failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const handleUnstage = async (filePath) => {
    setOperationLoading('unstage:' + filePath);
    try {
      const result = await window.api.gitUnstage(project.path, filePath);
      if (result.success) {
        await refresh();
      } else {
        showToast(result.error || 'Failed to unstage file', 'error');
      }
    } catch (e) {
      showToast(`Unstage failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const handleUnstageAll = async () => {
    setOperationLoading('unstage-all');
    try {
      const result = await window.api.gitUnstageAll(project.path);
      if (result.success) {
        await refresh();
        showToast('All changes unstaged');
      } else {
        showToast(result.error || 'Failed to unstage all', 'error');
      }
    } catch (e) {
      showToast(`Unstage all failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const handleCommit = async () => {
    if (!commitMsg.trim()) return;
    setOperationLoading('commit');
    try {
      const result = await window.api.gitCommit(project.path, commitMsg);
      if (result.success) {
        setCommitMsg('');
        await refresh();
        showToast(`Committed: ${result.summary.commit || 'OK'}`);
      } else {
        showToast(result.error || 'Commit failed', 'error');
      }
    } catch (e) {
      showToast(`Commit failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const handlePush = async () => {
    setOperationLoading('push');
    try {
      const result = await window.api.gitPush(project.path);
      if (result.success) {
        await refresh();
        showToast('Pushed successfully');
      } else {
        showToast(result.error || 'Push failed', 'error');
      }
    } catch (e) {
      showToast(`Push failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const handlePull = async () => {
    setOperationLoading('pull');
    try {
      const result = await window.api.gitPull(project.path);
      if (result.success) {
        await refresh();
        const s = result.summary;
        showToast(`Pulled: ${s.changes} changes, +${s.insertions}/-${s.deletions}`);
      } else {
        showToast(result.error || 'Pull failed', 'error');
      }
    } catch (e) {
      showToast(`Pull failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const handleDiscard = (filePath) => {
    setConfirmDiscard({ filePath });
  };

  const handleDiscardAll = () => {
    setConfirmDiscard({ all: true });
  };

  const executeDiscard = async () => {
    const target = confirmDiscard;
    setConfirmDiscard(null);
    if (!target) return;

    const key = target.all ? 'discard-all' : 'discard:' + target.filePath;
    setOperationLoading(key);
    try {
      let result;
      if (target.all) {
        result = await window.api.gitDiscardAll(project.path);
      } else {
        result = await window.api.gitDiscard(project.path, target.filePath);
      }
      if (result.success) {
        await refresh();
        showToast(target.all ? 'All changes discarded' : `Discarded changes: ${target.filePath}`);
        if (selectedFile === target.filePath || target.all) {
          setSelectedFile(null);
          setDiff('');
        }
      } else {
        showToast(result.error || 'Discard failed', 'error');
      }
    } catch (e) {
      showToast(`Discard failed: ${e.message}`, 'error');
    } finally {
      setOperationLoading(null);
    }
  };

  const isImage = selectedFile && isImageFile(selectedFile);
  const isCommitDisabled = !commitMsg.trim() || stagedFiles.length === 0 || operationLoading === 'commit';
  const hasSelectedLines = selectedLines.size > 0;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        Loading git info...
      </div>
    );
  }

  if (!status?.isRepo) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        <div className="text-center">
          <p className="text-lg mb-1">Not a Git repository</p>
          <p className="text-sm">Run <code className="bg-surface-2 px-1 rounded">git init</code> in the project directory</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {toast && <Toast message={toast.message} type={toast.type} onClose={clearToast} />}
      {confirmDiscard && (
        <ConfirmDialog
          message={
            confirmDiscard.all
              ? 'Discard ALL uncommitted changes? This cannot be undone.'
              : `Discard changes to "${confirmDiscard.filePath}"? This cannot be undone.`
          }
          onConfirm={executeDiscard}
          onCancel={() => setConfirmDiscard(null)}
        />
      )}

      {/* Left: status + actions */}
      <div className="w-80 border-r border-surface-3 flex flex-col overflow-hidden">
        {/* Branch info + push/pull */}
        <div className="px-3 py-2 bg-surface-1 border-b border-surface-3">
          <div className="flex items-center justify-between mb-1.5">
            <BranchSelector
              projectPath={project.path}
              currentBranch={status.current}
              onBranchChange={refresh}
            />
            <button
              onClick={refresh}
              className="text-gray-400 hover:text-white transition text-sm"
              title="Refresh"
            >
              &#8635;
            </button>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={handlePull}
              disabled={operationLoading === 'pull'}
              className="flex-1 text-xs px-2 py-1 rounded bg-surface-3 text-gray-300 hover:bg-surface-2 hover:text-white transition disabled:opacity-50"
            >
              {operationLoading === 'pull' ? 'Pulling...' : '↓ Pull'}
            </button>
            <button
              onClick={handlePush}
              disabled={operationLoading === 'push'}
              className="flex-1 text-xs px-2 py-1 rounded bg-surface-3 text-gray-300 hover:bg-surface-2 hover:text-white transition disabled:opacity-50"
            >
              {operationLoading === 'push' ? 'Pushing...' : '↑ Push'}
            </button>
          </div>
        </div>

        {/* Changed files */}
        <div className="flex-1 overflow-y-auto">
          {/* Staged changes */}
          <div className="px-3 py-2">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-gray-400 uppercase">
                Staged ({stagedFiles.length})
              </h3>
              {stagedFiles.length > 0 && (
                <button
                  onClick={handleUnstageAll}
                  disabled={operationLoading === 'unstage-all'}
                  className="text-xs text-gray-500 hover:text-warning transition"
                  title="Unstage all"
                >
                  Unstage All
                </button>
              )}
            </div>
            {stagedFiles.length === 0 ? (
              <p className="text-xs text-gray-600">No staged changes</p>
            ) : (
              <div className="space-y-0.5">
                {stagedFiles.map((file) => (
                  <div
                    key={'staged-' + file.path}
                    className={`w-full text-left px-2 py-1 rounded text-xs flex items-center gap-1 transition ${
                      selectedFile === file.path && diffMode === 'staged'
                        ? 'bg-surface-2 text-white'
                        : 'text-gray-300 hover:bg-surface-2'
                    }`}
                  >
                    <button
                      onClick={() => handleUnstage(file.path)}
                      disabled={operationLoading === 'unstage:' + file.path}
                      className="text-warning hover:text-yellow-300 shrink-0"
                      title="Unstage"
                    >
                      &minus;
                    </button>
                    <button
                      onClick={() => handleFileClick(file.path, 'staged')}
                      className="flex items-center gap-1 truncate flex-1 text-left"
                    >
                      <FileStatusBadge index={file.index} workingDir=" " />
                      <span className="truncate">{file.path}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Unstaged changes */}
          <div className="px-3 py-2 border-t border-surface-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-gray-400 uppercase">
                Changes ({unstagedFiles.length})
              </h3>
              <div className="flex items-center gap-2">
                {unstagedFiles.length > 0 && (
                  <>
                    <button
                      onClick={handleDiscardAll}
                      className="text-xs text-gray-500 hover:text-danger transition"
                      title="Discard all changes"
                    >
                      Discard All
                    </button>
                    <button
                      onClick={handleStageAll}
                      disabled={operationLoading === 'stage-all'}
                      className="text-xs text-gray-500 hover:text-success transition"
                      title="Stage all"
                    >
                      Stage All
                    </button>
                  </>
                )}
              </div>
            </div>
            {unstagedFiles.length === 0 ? (
              <p className="text-xs text-gray-600">Working tree clean</p>
            ) : (
              <div className="space-y-0.5">
                {unstagedFiles.map((file) => (
                  <div
                    key={'unstaged-' + file.path}
                    className={`w-full text-left px-2 py-1 rounded text-xs flex items-center gap-1 transition ${
                      selectedFile === file.path && diffMode === 'unstaged'
                        ? 'bg-surface-2 text-white'
                        : 'text-gray-300 hover:bg-surface-2'
                    }`}
                  >
                    <button
                      onClick={() => handleStage(file.path)}
                      disabled={operationLoading === 'stage:' + file.path}
                      className="text-success hover:text-green-300 shrink-0"
                      title="Stage"
                    >
                      +
                    </button>
                    <button
                      onClick={() => handleFileClick(file.path, 'unstaged')}
                      className="flex items-center gap-1 truncate flex-1 text-left"
                    >
                      <FileStatusBadge index={file.index} workingDir={file.working_dir} />
                      <span className="truncate">{file.path}</span>
                    </button>
                    <button
                      onClick={() => handleDiscard(file.path)}
                      className="text-gray-600 hover:text-danger shrink-0 ml-auto"
                      title="Discard changes"
                    >
                      &times;
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Commit input */}
          <div className="px-3 py-2 border-t border-surface-3">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-xs font-semibold text-gray-400 uppercase">Commit</h3>
              <span className={`text-xs ${commitMsg.length > 72 ? 'text-warning' : 'text-gray-600'}`}>
                {commitMsg.length}
              </span>
            </div>
            <textarea
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              placeholder="Commit message..."
              rows={3}
              className="w-full text-xs bg-surface-0 border border-surface-3 rounded px-2 py-1.5 text-gray-200 placeholder-gray-600 resize-none focus:outline-none focus:border-accent"
            />
            <button
              onClick={handleCommit}
              disabled={isCommitDisabled}
              className="w-full mt-1.5 text-xs px-2 py-1.5 rounded bg-accent text-white hover:bg-blue-500 transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {operationLoading === 'commit' ? 'Committing...' : `Commit (${stagedFiles.length} file${stagedFiles.length !== 1 ? 's' : ''})`}
            </button>
          </div>

          {/* Recent commits */}
          <div className="px-3 py-2 border-t border-surface-3">
            <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">
              Recent Commits
            </h3>
            <div className="space-y-1.5">
              {log.map((commit) => (
                <div key={commit.hash} className="text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-accent">{commit.hash}</span>
                    <span className="text-gray-500 shrink-0">
                      {new Date(commit.date).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-gray-300 truncate">{commit.message}</p>
                  <p className="text-gray-600">{commit.author}</p>
                </div>
              ))}
              {log.length === 0 && (
                <p className="text-xs text-gray-600">No commits yet</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right: diff viewer */}
      <div className="flex-1 overflow-auto bg-surface-0 p-4">
        {selectedFile ? (
          <div className="h-full flex flex-col">
            {/* Diff header with controls */}
            <div className="flex items-center justify-between mb-3 shrink-0">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-medium text-gray-300">{selectedFile}</h3>
                <span className={`text-xs px-2 py-0.5 rounded ${
                  diffMode === 'staged' ? 'bg-green-900/40 text-green-400' : 'bg-yellow-900/40 text-yellow-400'
                }`}>
                  {diffMode === 'staged' ? 'Staged' : 'Unstaged'}
                </span>
              </div>
              
              {!isImage && (
                <div className="flex items-center gap-2">
                  {/* View mode toggle */}
                  <div className="flex items-center bg-surface-1 rounded">
                    <button
                      onClick={() => setDiffViewMode('inline')}
                      className={`text-xs px-2 py-1 rounded-l transition ${
                        diffViewMode === 'inline' 
                          ? 'bg-accent text-white' 
                          : 'text-gray-400 hover:text-gray-200'
                      }`}
                      title="Inline view"
                    >
                      Inline
                    </button>
                    <button
                      onClick={() => setDiffViewMode('split')}
                      className={`text-xs px-2 py-1 rounded-r transition ${
                        diffViewMode === 'split' 
                          ? 'bg-accent text-white' 
                          : 'text-gray-400 hover:text-gray-200'
                      }`}
                      title="Side-by-side view"
                    >
                      Split
                    </button>
                  </div>

                  {/* Syntax highlighting toggle */}
                  <button
                    onClick={() => setSyntaxMode(syntaxMode === 'plain' ? 'syntax' : 'plain')}
                    className={`text-xs px-2 py-1 rounded transition ${
                      syntaxMode === 'syntax' 
                        ? 'bg-green-600 text-white' 
                        : 'bg-surface-1 text-gray-400 hover:text-gray-200'
                    }`}
                    title="Toggle syntax highlighting"
                  >
                    Syntax
                  </button>

                  {/* Stage selected button */}
                  {hasSelectedLines && diffMode === 'unstaged' && (
                    <button
                      onClick={handleStageHunk}
                      disabled={operationLoading === 'stage-hunk'}
                      className="text-xs px-2 py-1 rounded bg-success text-white hover:bg-green-500 transition disabled:opacity-50"
                    >
                      {operationLoading === 'stage-hunk' 
                        ? 'Staging...' 
                        : `Stage ${selectedLines.size} line(s)`}
                    </button>
                  )}

                  {/* Clear selection */}
                  {hasSelectedLines && (
                    <button
                      onClick={() => setSelectedLines(new Set())}
                      className="text-xs text-gray-500 hover:text-gray-300"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Diff content */}
            <div className="flex-1 overflow-auto">
              {loadingDiff ? (
                <p className="text-gray-500 text-sm">Loading diff...</p>
              ) : isImage ? (
                <ImageDiffView filePath={selectedFile} projectPath={project.path} />
              ) : diffViewMode === 'split' ? (
                <SideBySideDiffView
                  diff={diff}
                  filePath={selectedFile}
                  selectedLines={selectedLines}
                  onLineToggle={handleLineToggle}
                  viewMode={syntaxMode}
                />
              ) : (
                <InlineDiffView
                  diff={diff}
                  filePath={selectedFile}
                  selectedLines={selectedLines}
                  onLineToggle={handleLineToggle}
                  viewMode={syntaxMode}
                />
              )}
            </div>

            {/* Help text */}
            {!isImage && diffMode === 'unstaged' && (
              <div className="mt-2 text-xs text-gray-500 shrink-0">
                Tip: Click on changed lines to select them for partial staging
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-600 text-sm">
            Select a file to view its diff
          </div>
        )}
      </div>
    </div>
  );
}
