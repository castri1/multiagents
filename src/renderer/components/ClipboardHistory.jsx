import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

export default function ClipboardHistory({ isOpen, onClose }) {
  const [entries, setEntries] = useState([]);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Load clipboard history when opened
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      loadHistory();
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Listen for real-time clipboard updates
  useEffect(() => {
    if (!isOpen) return;
    const cleanup = window.api.onClipboardUpdate?.(() => {
      loadHistory();
    });
    return () => cleanup?.();
  }, [isOpen]);

  const loadHistory = async () => {
    const history = await window.api.getClipboardHistory?.();
    setEntries(history || []);
  };

  const filtered = useMemo(() => {
    if (!query.trim()) return entries;
    const lower = query.toLowerCase();
    return entries.filter((entry) =>
      entry.text.toLowerCase().includes(lower)
    );
  }, [entries, query]);

  // Keep selected index in bounds
  useEffect(() => {
    setSelectedIndex((prev) => Math.min(prev, Math.max(filtered.length - 1, 0)));
  }, [filtered.length]);

  // Scroll selected item into view
  useEffect(() => {
    const el = listRef.current?.children[selectedIndex];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const handleCopy = useCallback(async (text) => {
    await window.api.writeClipboard?.(text);
    onClose();
  }, [onClose]);

  const handleRemove = useCallback(async (e, index) => {
    e.stopPropagation();
    // Find the actual index in the full entries array
    const entry = filtered[index];
    const realIndex = entries.findIndex((e) => e.text === entry.text && e.timestamp === entry.timestamp);
    if (realIndex >= 0) {
      await window.api.removeClipboardEntry?.(realIndex);
      loadHistory();
    }
  }, [entries, filtered]);

  const handleClearAll = useCallback(async () => {
    await window.api.clearClipboardHistory?.();
    setEntries([]);
  }, []);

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
      if (filtered[selectedIndex]) {
        handleCopy(filtered[selectedIndex].text);
      }
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (e.shiftKey && filtered[selectedIndex]) {
        e.preventDefault();
        handleRemove(e, selectedIndex);
      }
    }
  }, [filtered, selectedIndex, handleCopy, handleRemove, onClose]);

  const formatTimestamp = (ts) => {
    const date = new Date(ts);
    const now = new Date();
    const diffMs = now - date;
    const diffMin = Math.floor(diffMs / 60000);
    const diffHour = Math.floor(diffMs / 3600000);
    const diffDay = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHour < 24) return `${diffHour}h ago`;
    if (diffDay < 7) return `${diffDay}d ago`;
    return date.toLocaleDateString();
  };

  const truncateText = (text, maxLen = 120) => {
    const singleLine = text.replace(/\n/g, ' ').replace(/\s+/g, ' ');
    if (singleLine.length <= maxLen) return singleLine;
    return singleLine.slice(0, maxLen) + '...';
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <div
        className="relative w-[560px] max-h-[60vh] flex flex-col rounded-lg shadow-2xl overflow-hidden"
        style={{ backgroundColor: '#1c2128', border: '1px solid #30363d' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center px-3 py-2 border-b" style={{ borderColor: '#30363d' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-500 mr-2 shrink-0">
            <rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect>
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path>
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }}
            onKeyDown={handleKeyDown}
            placeholder="Search clipboard history..."
            className="flex-1 bg-transparent text-sm text-gray-200 focus:outline-none placeholder-gray-500"
          />
          <span className="text-[10px] text-gray-500 mr-2">{filtered.length} items</span>
          <kbd className="text-[10px] text-gray-500 bg-surface-3 px-1.5 py-0.5 rounded">ESC</kbd>
        </div>

        {/* Toolbar */}
        <div className="flex items-center justify-between px-3 py-1.5 border-b text-[10px]" style={{ borderColor: '#30363d' }}>
          <div className="flex items-center gap-3 text-gray-500">
            <span>
              <kbd className="bg-surface-3 px-1 py-0.5 rounded">Enter</kbd> copy
            </span>
            <span>
              <kbd className="bg-surface-3 px-1 py-0.5 rounded">Shift+Del</kbd> remove
            </span>
          </div>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-red-400 hover:text-red-300 transition text-[10px]"
            >
              Clear All
            </button>
          )}
        </div>

        {/* List */}
        <div ref={listRef} className="overflow-y-auto flex-1">
          {filtered.length === 0 && (
            <div className="px-4 py-8 text-center text-gray-500 text-sm">
              {entries.length === 0
                ? 'No clipboard history yet. Copy something to get started.'
                : 'No matching entries found'}
            </div>
          )}
          {filtered.map((entry, idx) => {
            const isSelected = idx === selectedIndex;
            const isMultiline = entry.text.includes('\n');
            const lineCount = entry.text.split('\n').length;
            return (
              <div
                key={`${entry.timestamp}-${idx}`}
                className={`flex items-start px-3 py-2 cursor-pointer transition-colors group ${
                  isSelected ? 'bg-accent/20 text-white' : 'text-gray-300 hover:bg-surface-3'
                }`}
                onClick={() => handleCopy(entry.text)}
                onMouseEnter={() => setSelectedIndex(idx)}
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate font-mono">
                    {truncateText(entry.text)}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-[10px] text-gray-500">
                      {formatTimestamp(entry.timestamp)}
                    </span>
                    {isMultiline && (
                      <span className="text-[10px] text-gray-600">
                        {lineCount} lines
                      </span>
                    )}
                    <span className="text-[10px] text-gray-600">
                      {entry.text.length} chars
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleRemove(e, idx)}
                  className="ml-2 p-1 text-gray-600 hover:text-red-400 transition opacity-0 group-hover:opacity-100 shrink-0"
                  title="Remove entry"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
