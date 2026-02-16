import React, { useState, useEffect, useRef, useCallback } from 'react';
import FileAutocomplete from './FileAutocomplete';

const AGENTS = [
  { id: 'claude', label: 'Claude Code', command: 'claude -p' },
  { id: 'gemini', label: 'Gemini CLI', command: 'gemini' },
  { id: 'opencode', label: 'OpenCode', command: 'opencode' },
  { id: 'custom', label: 'Custom', command: '' },
];

function getCaretCoordinates(textarea, position) {
  const mirror = document.createElement('div');
  const style = window.getComputedStyle(textarea);
  const props = [
    'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing',
    'wordSpacing', 'textIndent', 'paddingTop', 'paddingRight', 'paddingBottom',
    'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth',
    'borderLeftWidth', 'boxSizing', 'whiteSpace', 'wordWrap', 'overflowWrap',
  ];
  mirror.style.position = 'absolute';
  mirror.style.visibility = 'hidden';
  mirror.style.overflow = 'hidden';
  mirror.style.width = style.width;
  for (const p of props) mirror.style[p] = style[p];

  const text = textarea.value.substring(0, position);
  mirror.textContent = text;

  const span = document.createElement('span');
  span.textContent = textarea.value.substring(position) || '.';
  mirror.appendChild(span);

  document.body.appendChild(mirror);
  const rect = textarea.getBoundingClientRect();
  const top = span.offsetTop - textarea.scrollTop + rect.top;
  const left = span.offsetLeft + rect.left;
  document.body.removeChild(mirror);

  return { top, left };
}

export default function GeneratePlanModal({ onGenerate, onClose, projectPath }) {
  const [agentId, setAgentId] = useState('claude');
  const [customCommand, setCustomCommand] = useState('');
  const [description, setDescription] = useState('');
  const backdropRef = useRef(null);
  const textareaRef = useRef(null);
  const overlayRef = useRef(null);
  const autocompleteRef = useRef(null);

  const [files, setFiles] = useState([]);
  const [autocomplete, setAutocomplete] = useState(null); // { atIndex, query, position }

  // Load project files
  useEffect(() => {
    if (projectPath && window.api.readDirRecursive) {
      window.api.readDirRecursive(projectPath).then((f) => setFiles(f || []));
    }
  }, [projectPath]);

  useEffect(() => {
    textareaRef.current?.focus();
    const handler = (e) => {
      if (e.key === 'Escape' && !autocomplete) onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose, autocomplete]);

  const handleBackdropClick = (e) => {
    if (e.target === backdropRef.current) onClose();
  };

  const selectedAgent = AGENTS.find((a) => a.id === agentId);
  const command = agentId === 'custom' ? customCommand.trim() : selectedAgent.command;
  const canGenerate = description.trim() && command;

  const handleSubmit = () => {
    if (!canGenerate) return;
    onGenerate({ agentId, command, description: description.trim() });
  };

  // Sync scroll between textarea and overlay
  const handleScroll = useCallback(() => {
    if (overlayRef.current && textareaRef.current) {
      overlayRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  }, []);

  const detectAtMention = useCallback((value, cursorPos) => {
    // Look backwards from cursor for an @ preceded by start-of-string or whitespace
    let atIndex = -1;
    for (let i = cursorPos - 1; i >= 0; i--) {
      const ch = value[i];
      if (ch === '@') {
        if (i === 0 || /\s/.test(value[i - 1])) {
          atIndex = i;
        }
        break;
      }
      if (/\s/.test(ch)) break;
    }

    if (atIndex === -1) {
      setAutocomplete(null);
      return;
    }

    const query = value.substring(atIndex + 1, cursorPos);
    const textarea = textareaRef.current;
    if (!textarea) return;

    const coords = getCaretCoordinates(textarea, atIndex);
    // Position dropdown below the @ character, relative to the modal
    const modalRect = textarea.closest('.fixed')?.getBoundingClientRect() || { top: 0, left: 0 };
    setAutocomplete({
      atIndex,
      query,
      position: {
        top: coords.top - modalRect.top + 20,
        left: coords.left - modalRect.left,
      },
    });
  }, []);

  const handleChange = useCallback((e) => {
    const value = e.target.value;
    setDescription(value);
    detectAtMention(value, e.target.selectionStart);
  }, [detectAtMention]);

  const handleSelect = useCallback((filePath) => {
    if (!autocomplete) return;
    const before = description.substring(0, autocomplete.atIndex);
    const after = description.substring(autocomplete.atIndex + 1 + autocomplete.query.length);
    const newValue = before + '@' + filePath + ' ' + after;
    setDescription(newValue);
    setAutocomplete(null);

    // Restore cursor after the inserted path
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (textarea) {
        const pos = before.length + 1 + filePath.length + 1;
        textarea.selectionStart = pos;
        textarea.selectionEnd = pos;
        textarea.focus();
      }
    });
  }, [autocomplete, description]);

  const handleKeyDown = (e) => {
    // Delegate to autocomplete when open
    if (autocomplete && autocompleteRef.current) {
      const handled = autocompleteRef.current.handleKeyDown(e);
      if (handled) return;
    }

    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canGenerate) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleTextareaClick = useCallback(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      detectAtMention(textarea.value, textarea.selectionStart);
    }
  }, [detectAtMention]);

  // Build highlighted overlay content
  const highlightedContent = (() => {
    const parts = [];
    const regex = /@([\w./_-]+)/g;
    let lastIndex = 0;
    let match;
    while ((match = regex.exec(description)) !== null) {
      if (match.index > lastIndex) {
        parts.push(<span key={`t-${lastIndex}`}>{description.substring(lastIndex, match.index)}</span>);
      }
      parts.push(
        <span
          key={`m-${match.index}`}
          className="rounded px-0.5"
          style={{ backgroundColor: 'rgba(88, 166, 255, 0.15)', color: '#58a6ff' }}
        >
          {match[0]}
        </span>
      );
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < description.length) {
      parts.push(<span key={`t-${lastIndex}`}>{description.substring(lastIndex)}</span>);
    }
    // Add trailing newline to match textarea behavior
    parts.push(<br key="trail" />);
    return parts;
  })();

  const inputClass =
    'w-full bg-surface-2 border border-surface-3 rounded px-3 py-1.5 text-sm text-white focus:outline-none focus:border-accent';
  const labelClass = 'block text-xs font-medium text-gray-400 mb-1';

  return (
    <div
      ref={backdropRef}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
    >
      <div className="bg-surface-1 border border-surface-3 rounded-lg shadow-2xl w-full max-w-lg flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-surface-3">
          <h2 className="text-sm font-semibold text-white">Generate Plan</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-300 transition text-lg leading-none"
          >
            &times;
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {/* Agent selector */}
          <div>
            <label className={labelClass}>Agent</label>
            <select
              className={inputClass}
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
            >
              {AGENTS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          {/* Custom command input */}
          {agentId === 'custom' && (
            <div>
              <label className={labelClass}>Command (prompt piped to stdin)</label>
              <input
                className={inputClass}
                value={customCommand}
                onChange={(e) => setCustomCommand(e.target.value)}
                placeholder="e.g. my-agent --stdin"
              />
            </div>
          )}

          {/* Description with highlight overlay */}
          <div>
            <label className={labelClass}>What do you want to build?</label>
            <div className="relative">
              <div
                ref={overlayRef}
                className="absolute inset-0 px-3 py-1.5 text-sm pointer-events-none overflow-hidden whitespace-pre-wrap break-words rounded border border-transparent"
                style={{
                  fontFamily: 'inherit',
                  lineHeight: 'inherit',
                  color: 'transparent',
                }}
                aria-hidden="true"
              >
                {highlightedContent}
              </div>
              <textarea
                ref={textareaRef}
                className={inputClass + ' resize-none bg-transparent relative z-10'}
                style={{ caretColor: 'white' }}
                rows={6}
                value={description}
                onChange={handleChange}
                onKeyDown={handleKeyDown}
                onClick={handleTextareaClick}
                onScroll={handleScroll}
                placeholder="Describe the feature or goal. Use @ to reference files."
              />
            </div>
          </div>

          {/* File autocomplete dropdown */}
          {autocomplete && files.length > 0 && (
            <FileAutocomplete
              ref={autocompleteRef}
              files={files}
              query={autocomplete.query}
              position={autocomplete.position}
              onSelect={handleSelect}
              onClose={() => setAutocomplete(null)}
            />
          )}

          {/* Command preview */}
          {command && (
            <div>
              <label className={labelClass}>Command preview</label>
              <pre className="w-full bg-surface-2 border border-surface-3 rounded px-3 py-2 text-xs text-gray-400 font-mono overflow-x-auto whitespace-pre-wrap break-all">
                {command} {description.trim()
                  ? `"${description.trim().length > 80 ? description.trim().slice(0, 80) + '…' : description.trim()}"`
                  : '"…"'}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-4 py-3 border-t border-surface-3">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-200 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canGenerate}
            className="px-4 py-1.5 text-sm bg-accent text-white rounded hover:opacity-90 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Generate
          </button>
        </div>
      </div>
    </div>
  );
}
