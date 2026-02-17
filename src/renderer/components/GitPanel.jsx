import React, { useState, useCallback, useEffect, useMemo } from 'react';
import useGit from '../hooks/useGit';
import BranchSelector from './BranchSelector';
import StashManager from './StashManager';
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
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" role="dialog" aria-modal="true" aria-label="Confirmation">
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

// AI Review comment annotation displayed inline in diff (Task 62)
function ReviewAnnotation({ comment, onDismiss }) {
  const [expanded, setExpanded] = useState(true);
  const severityStyles = {
    error: {
      border: 'border-red-500/60',
      bg: 'bg-red-950/40',
      badge: 'bg-red-600 text-white',
      icon: 'text-red-400',
      label: 'Error',
    },
    warning: {
      border: 'border-yellow-500/60',
      bg: 'bg-yellow-950/40',
      badge: 'bg-yellow-600 text-white',
      icon: 'text-yellow-400',
      label: 'Warning',
    },
    info: {
      border: 'border-blue-500/60',
      bg: 'bg-blue-950/40',
      badge: 'bg-blue-600 text-white',
      icon: 'text-blue-400',
      label: 'Info',
    },
  };
  const style = severityStyles[comment.severity] || severityStyles.info;

  return (
    <div className={`border-l-2 ${style.border} ${style.bg} mx-1 my-0.5 rounded-r text-xs`}>
      <div className="flex items-center gap-2 px-2 py-1">
        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${style.badge}`}>
          {style.label}
        </span>
        <button
          onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
          className="text-gray-400 hover:text-gray-200 text-[10px]"
        >
          {expanded ? '[collapse]' : '[expand]'}
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); onDismiss(); }}
          className="ml-auto text-gray-500 hover:text-gray-300 text-[10px]"
          title="Dismiss comment"
        >
          dismiss
        </button>
      </div>
      {expanded && (
        <div className="px-2 pb-1.5 text-gray-300 font-sans leading-snug">
          {comment.message}
        </div>
      )}
    </div>
  );
}

// AI Review summary panel (Task 62)
function ReviewSummary({ comments, onClearAll }) {
  const counts = useMemo(() => {
    const c = { error: 0, warning: 0, info: 0 };
    for (const comment of comments) {
      c[comment.severity] = (c[comment.severity] || 0) + 1;
    }
    return c;
  }, [comments]);

  if (comments.length === 0) return null;

  return (
    <div className="flex items-center gap-3 px-3 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs mb-2 shrink-0">
      <span className="text-gray-400 font-semibold">AI Review:</span>
      {counts.error > 0 && (
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-red-500 inline-block"></span>
          <span className="text-red-400">{counts.error} error{counts.error !== 1 ? 's' : ''}</span>
        </span>
      )}
      {counts.warning > 0 && (
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-yellow-500 inline-block"></span>
          <span className="text-yellow-400">{counts.warning} warning{counts.warning !== 1 ? 's' : ''}</span>
        </span>
      )}
      {counts.info > 0 && (
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>
          <span className="text-blue-400">{counts.info} info</span>
        </span>
      )}
      <button
        onClick={onClearAll}
        className="ml-auto text-gray-500 hover:text-gray-300 transition"
      >
        Clear All
      </button>
    </div>
  );
}

function InlineDiffView({ diff, filePath, selectedLines, onLineToggle, viewMode, reviewComments, onDismissComment }) {
  const hunks = useMemo(() => parseDiff(diff), [diff]);
  const language = useMemo(() => getLanguage(filePath), [filePath]);

  // Build a map from line number to review comments for quick lookup
  const commentsByLine = useMemo(() => {
    const map = {};
    if (reviewComments) {
      for (const c of reviewComments) {
        if (!map[c.line]) map[c.line] = [];
        map[c.line].push(c);
      }
    }
    return map;
  }, [reviewComments]);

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
              const lineComments = line.newNum ? (commentsByLine[line.newNum] || []) : [];

              return (
                <React.Fragment key={lineIdx}>
                  <div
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
                  {lineComments.map((comment, ci) => (
                    <ReviewAnnotation
                      key={`review-${line.newNum}-${ci}`}
                      comment={comment}
                      onDismiss={() => onDismissComment && onDismissComment(comment)}
                    />
                  ))}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function SideBySideDiffView({ diff, filePath, selectedLines, onLineToggle, viewMode, reviewComments, onDismissComment }) {
  const hunks = useMemo(() => parseDiff(diff), [diff]);
  const language = useMemo(() => getLanguage(filePath), [filePath]);

  // Build a map from line number to review comments for quick lookup
  const commentsByLine = useMemo(() => {
    const map = {};
    if (reviewComments) {
      for (const c of reviewComments) {
        if (!map[c.line]) map[c.line] = [];
        map[c.line].push(c);
      }
    }
    return map;
  }, [reviewComments]);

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
                const lineComments = line.newNum ? (commentsByLine[line.newNum] || []) : [];

                return (
                  <React.Fragment key={`new-${lineIdx}`}>
                    <div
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
                    {lineComments.map((comment, ci) => (
                      <ReviewAnnotation
                        key={`review-${line.newNum}-${ci}`}
                        comment={comment}
                        onDismiss={() => onDismissComment && onDismissComment(comment)}
                      />
                    ))}
                  </React.Fragment>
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
  const [reviewComments, setReviewComments] = useState([]);
  const [reviewLoading, setReviewLoading] = useState(false);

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
    setReviewComments([]);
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

  // AI Review handler (Task 62)
  const handleAiReview = useCallback(async () => {
    if (!diff || !selectedFile) return;
    setReviewLoading(true);
    try {
      const result = await window.api.aiReviewDiff(diff, selectedFile);
      if (result.success) {
        setReviewComments(result.comments || []);
        if (result.comments.length === 0) {
          showToast('AI review found no issues');
        } else {
          showToast(`AI review found ${result.comments.length} issue(s)`);
        }
      } else {
        showToast(result.error || 'AI review failed', 'error');
      }
    } catch (e) {
      showToast(`AI review failed: ${e.message}`, 'error');
    } finally {
      setReviewLoading(false);
    }
  }, [diff, selectedFile, showToast]);

  const handleDismissComment = useCallback((comment) => {
    setReviewComments(prev => prev.filter(c => c !== comment));
  }, []);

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
              aria-label="Refresh git status"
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
              <div className="space-y-0.5" role="listbox" aria-label="Staged files">
                {stagedFiles.map((file) => (
                  <div
                    key={'staged-' + file.path}
                    role="option"
                    aria-selected={selectedFile === file.path && diffMode === 'staged'}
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
                      aria-label={`Unstage ${file.path}`}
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
              <div className="space-y-0.5" role="listbox" aria-label="Unstaged files">
                {unstagedFiles.map((file) => (
                  <div
                    key={'unstaged-' + file.path}
                    role="option"
                    aria-selected={selectedFile === file.path && diffMode === 'unstaged'}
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
                      aria-label={`Stage ${file.path}`}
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
                      aria-label={`Discard changes to ${file.path}`}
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
              <div className="flex items-center gap-2">
                {/* AI commit message button (Task 61) */}
                {stagedFiles.length > 0 && (
                  <button
                    onClick={async () => {
                      setOperationLoading('ai-commit');
                      try {
                        const result = await window.api.generateCommitMessage(project.path);
                        if (result.success) {
                          setCommitMsg(result.message);
                        } else {
                          showToast(result.error || 'Failed to generate commit message', 'error');
                        }
                      } catch (e) {
                        showToast('Failed to generate commit message', 'error');
                      } finally {
                        setOperationLoading(null);
                      }
                    }}
                    disabled={operationLoading === 'ai-commit'}
                    className="text-[10px] px-2 py-0.5 rounded bg-purple-600 text-white hover:bg-purple-500 transition disabled:opacity-50"
                    title="Generate commit message with AI"
                  >
                    {operationLoading === 'ai-commit' ? '...' : 'AI ✨'}
                  </button>
                )}
                <span className={`text-xs ${commitMsg.length > 72 ? 'text-warning' : 'text-gray-600'}`}>
                  {commitMsg.length}
                </span>
              </div>
            </div>
            <textarea
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              placeholder="Commit message..."
              rows={3}
              aria-label="Commit message"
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

          {/* Stash Manager */}
          <StashManager projectPath={project.path} onStashChange={refresh} />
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

                  {/* AI Review button (Task 62) */}
                  <button
                    onClick={handleAiReview}
                    disabled={reviewLoading || !diff}
                    className={`text-xs px-2 py-1 rounded transition ${
                      reviewComments.length > 0
                        ? 'bg-purple-600 text-white'
                        : 'bg-surface-1 text-gray-400 hover:text-gray-200'
                    } disabled:opacity-50`}
                    title="Run AI code review on this diff"
                  >
                    {reviewLoading ? (
                      <span className="flex items-center gap-1">
                        <span className="inline-block w-3 h-3 border border-white/40 border-t-white rounded-full animate-spin"></span>
                        Reviewing...
                      </span>
                    ) : (
                      'AI Review'
                    )}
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

            {/* AI Review summary (Task 62) */}
            {reviewComments.length > 0 && (
              <ReviewSummary
                comments={reviewComments}
                onClearAll={() => setReviewComments([])}
              />
            )}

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
                  reviewComments={reviewComments}
                  onDismissComment={handleDismissComment}
                />
              ) : (
                <InlineDiffView
                  diff={diff}
                  filePath={selectedFile}
                  selectedLines={selectedLines}
                  onLineToggle={handleLineToggle}
                  viewMode={syntaxMode}
                  reviewComments={reviewComments}
                  onDismissComment={handleDismissComment}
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
