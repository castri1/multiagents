import React, { useRef, useEffect, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import useTerminal from '../hooks/useTerminal';

const TerminalTab = forwardRef(function TerminalTab({ ptyId, isActive, searchVisible, onSearchClose }, ref) {
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);
  const { focus, searchNext, searchPrevious, clearSearch, getBufferContent } = useTerminal(containerRef, ptyId, isActive);

  const [searchQuery, setSearchQuery] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);

  // Expose methods to parent (Task 7.1)
  useImperativeHandle(ref, () => ({
    getBufferContent,
    focus,
  }), [getBufferContent, focus]);

  useEffect(() => {
    if (isActive) focus();
  }, [isActive, focus]);

  // Focus search input when search bar becomes visible
  useEffect(() => {
    if (searchVisible && searchInputRef.current) {
      searchInputRef.current.focus();
      searchInputRef.current.select();
    }
  }, [searchVisible]);

  // Perform search when query or options change
  useEffect(() => {
    if (searchVisible && searchQuery) {
      searchNext(searchQuery, { regex: useRegex, caseSensitive });
    } else {
      clearSearch();
    }
  }, [searchQuery, useRegex, caseSensitive]);

  const handleCloseSearch = useCallback(() => {
    clearSearch();
    setSearchQuery('');
    if (onSearchClose) onSearchClose();
    focus();
  }, [clearSearch, onSearchClose, focus]);

  const handleSearchKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleCloseSearch();
    } else if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      searchPrevious(searchQuery, { regex: useRegex, caseSensitive });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      searchNext(searchQuery, { regex: useRegex, caseSensitive });
    }
  }, [searchQuery, useRegex, caseSensitive, searchNext, searchPrevious, handleCloseSearch]);

  return (
    <div
      className="relative w-full h-full"
      style={{
        backgroundColor: '#0d1117',
        visibility: isActive ? 'visible' : 'hidden',
        position: isActive ? 'relative' : 'absolute',
        width: isActive ? '100%' : 0,
        height: isActive ? '100%' : 0,
        overflow: isActive ? 'visible' : 'hidden',
      }}
    >
      {/* Search bar overlay */}
      {searchVisible && (
        <div
          className="absolute top-0 right-0 z-20 flex items-center gap-1 px-2 py-1.5 m-2 rounded-md shadow-lg"
          style={{ backgroundColor: '#1c2128', border: '1px solid #30363d' }}
        >
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search..."
            className="bg-transparent text-sm text-gray-200 px-2 py-0.5 w-48 focus:outline-none placeholder-gray-500"
          />
          <button
            onClick={() => setCaseSensitive(!caseSensitive)}
            className={`px-1.5 py-0.5 text-[10px] font-bold rounded transition ${
              caseSensitive
                ? 'text-accent bg-surface-3'
                : 'text-gray-400 hover:text-white hover:bg-surface-3'
            }`}
            title="Match Case"
          >
            Aa
          </button>
          <button
            onClick={() => setUseRegex(!useRegex)}
            className={`px-1.5 py-0.5 text-[10px] font-bold rounded transition ${
              useRegex
                ? 'text-accent bg-surface-3'
                : 'text-gray-400 hover:text-white hover:bg-surface-3'
            }`}
            title="Use Regular Expression"
          >
            .*
          </button>
          <div className="w-px h-4 bg-surface-3 mx-0.5" />
          <button
            onClick={() => searchPrevious(searchQuery, { regex: useRegex, caseSensitive })}
            className="px-1.5 py-0.5 text-gray-400 hover:text-white hover:bg-surface-3 rounded transition text-xs"
            title="Previous Match (Shift+Enter)"
          >
            &#9650;
          </button>
          <button
            onClick={() => searchNext(searchQuery, { regex: useRegex, caseSensitive })}
            className="px-1.5 py-0.5 text-gray-400 hover:text-white hover:bg-surface-3 rounded transition text-xs"
            title="Next Match (Enter)"
          >
            &#9660;
          </button>
          <div className="w-px h-4 bg-surface-3 mx-0.5" />
          <button
            onClick={handleCloseSearch}
            className="px-1.5 py-0.5 text-gray-400 hover:text-white hover:bg-surface-3 rounded transition text-xs"
            title="Close (Escape)"
          >
            x
          </button>
        </div>
      )}

      {/* Terminal container */}
      <div
        ref={containerRef}
        className="terminal-container w-full h-full"
      />
    </div>
  );
});

export default TerminalTab;
