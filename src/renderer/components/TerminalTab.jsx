import React, { useRef, useEffect, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import useTerminal from '../hooks/useTerminal';
import TerminalAutocomplete from './TerminalAutocomplete';
import ErrorDetector from './ErrorDetector';

const TerminalTab = forwardRef(function TerminalTab({ ptyId, isActive, searchVisible, onSearchClose, projectId, projectPath }, ref) {
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  // Autocomplete state (Task 63)
  const [currentInput, setCurrentInput] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [autocompleteVisible, setAutocompleteVisible] = useState(false);
  const debounceRef = useRef(null);

  // Error detection state (Task 64)
  const [detectedErrors, setDetectedErrors] = useState([]);
  const errorDebounceRef = useRef(null);
  const lastBufferLenRef = useRef(0);

  const handleInputChange = useCallback((input) => {
    setCurrentInput(input);
  }, []);

  const { focus, searchNext, searchPrevious, clearSearch, clear, zoomIn, zoomOut, zoomReset, getBufferContent, countMatches, setAutocompleteActive, acceptSuggestion, getCurrentInput, getScrollPosition, scrollToLine, onScroll } = useTerminal(containerRef, ptyId, isActive, { onInputChange: handleInputChange });

  const [searchQuery, setSearchQuery] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [caseSensitive, setCaseSensitive] = useState(false);

  // Search match count state (Task 21)
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatch, setCurrentMatch] = useState(0);

  // Expose methods to parent (Task 7.1, Task 73)
  useImperativeHandle(ref, () => ({
    getBufferContent,
    focus,
    clear,
    zoomIn,
    zoomOut,
    zoomReset,
    getScrollPosition,
    scrollToLine,
    onScroll,
  }), [getBufferContent, focus, clear, zoomIn, zoomOut, zoomReset, getScrollPosition, scrollToLine, onScroll]);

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

  // Perform search and update match count when query or options change
  useEffect(() => {
    if (searchVisible && searchQuery) {
      const total = countMatches(searchQuery, { regex: useRegex, caseSensitive });
      setMatchCount(total);
      const found = searchNext(searchQuery, { regex: useRegex, caseSensitive });
      setCurrentMatch(found && total > 0 ? 1 : 0);
    } else {
      clearSearch();
      setMatchCount(0);
      setCurrentMatch(0);
    }
  }, [searchQuery, useRegex, caseSensitive]);

  // Fetch suggestions when input changes (Task 63)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    const trimmed = currentInput.trim();
    if (!trimmed || trimmed.length < 2) {
      setSuggestions([]);
      setAutocompleteVisible(false);
      setAutocompleteActive(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      try {
        const results = await window.api.getCommandSuggestions(
          projectId,
          trimmed,
          projectPath
        );
        if (results && results.length > 0) {
          setSuggestions(results);
          setSelectedIndex(0);
          setAutocompleteVisible(true);
          setAutocompleteActive(true);
        } else {
          setSuggestions([]);
          setAutocompleteVisible(false);
          setAutocompleteActive(false);
        }
      } catch (e) {
        setSuggestions([]);
        setAutocompleteVisible(false);
        setAutocompleteActive(false);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [currentInput, projectId, projectPath, setAutocompleteActive]);

  // Dismiss autocomplete when terminal loses focus or search opens
  useEffect(() => {
    if (searchVisible) {
      setAutocompleteVisible(false);
      setAutocompleteActive(false);
    }
  }, [searchVisible, setAutocompleteActive]);

  // Error detection: poll terminal buffer for new output and detect errors (Task 64)
  useEffect(() => {
    if (!isActive) return;

    const checkForErrors = async () => {
      const content = getBufferContent();
      if (!content || content.length === lastBufferLenRef.current) return;

      lastBufferLenRef.current = content.length;

      // Only check the last ~100 lines
      const lines = content.split('\n');
      const recentLines = lines.slice(Math.max(0, lines.length - 100)).join('\n');

      try {
        const result = await window.api.detectErrors(recentLines);
        if (result.success && result.errors && result.errors.length > 0) {
          setDetectedErrors(result.errors);
        }
      } catch (e) {
        // Silently ignore detection errors
      }
    };

    // Run error detection every 2 seconds
    const interval = setInterval(checkForErrors, 2000);

    return () => clearInterval(interval);
  }, [isActive, getBufferContent]);

  const handleDismissErrors = useCallback(() => {
    setDetectedErrors([]);
  }, []);

  // Handle autocomplete keyboard navigation via keydown on the container (Task 63)
  const handleContainerKeyDown = useCallback((e) => {
    if (!autocompleteVisible || suggestions.length === 0) return;

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      setSelectedIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      e.stopPropagation();
      setSelectedIndex((prev) => (prev >= suggestions.length - 1 ? 0 : prev + 1));
    } else if (e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      const selected = suggestions[selectedIndex];
      if (selected) {
        acceptSuggestion(selected.text);
        setAutocompleteVisible(false);
        setAutocompleteActive(false);
        setSuggestions([]);
      }
    } else if (e.key === 'Enter') {
      // Let Enter go through to the terminal normally — just dismiss the popup
      setAutocompleteVisible(false);
      setAutocompleteActive(false);
      setSuggestions([]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setAutocompleteVisible(false);
      setAutocompleteActive(false);
      setSuggestions([]);
    }
  }, [autocompleteVisible, suggestions, selectedIndex, acceptSuggestion, setAutocompleteActive]);

  const handleSelectSuggestion = useCallback((text) => {
    acceptSuggestion(text);
    setAutocompleteVisible(false);
    setAutocompleteActive(false);
    setSuggestions([]);
    focus();
  }, [acceptSuggestion, setAutocompleteActive, focus]);

  const handleCloseSearch = useCallback(() => {
    clearSearch();
    setSearchQuery('');
    setMatchCount(0);
    setCurrentMatch(0);
    if (onSearchClose) onSearchClose();
    focus();
  }, [clearSearch, onSearchClose, focus]);

  const handleSearchNext = useCallback(() => {
    const found = searchNext(searchQuery, { regex: useRegex, caseSensitive });
    if (found && matchCount > 0) {
      setCurrentMatch((prev) => {
        const next = prev + 1;
        return next > matchCount ? 1 : next;
      });
    }
  }, [searchQuery, useRegex, caseSensitive, searchNext, matchCount]);

  const handleSearchPrevious = useCallback(() => {
    const found = searchPrevious(searchQuery, { regex: useRegex, caseSensitive });
    if (found && matchCount > 0) {
      setCurrentMatch((prev) => {
        const next = prev - 1;
        return next < 1 ? matchCount : next;
      });
    }
  }, [searchQuery, useRegex, caseSensitive, searchPrevious, matchCount]);

  const handleSearchKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      handleCloseSearch();
    } else if (e.key === 'Enter' && e.shiftKey) {
      e.preventDefault();
      handleSearchPrevious();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleSearchNext();
    }
  }, [handleCloseSearch, handleSearchNext, handleSearchPrevious]);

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
      onKeyDownCapture={handleContainerKeyDown}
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
          {/* Match count display (Task 21) */}
          <span
            className={`text-xs px-1.5 py-0.5 font-mono whitespace-nowrap ${
              searchQuery && matchCount === 0 ? 'text-red-400' : 'text-gray-400'
            }`}
          >
            {searchQuery
              ? matchCount === 0
                ? 'No results'
                : `${currentMatch} of ${matchCount}`
              : ''}
          </span>
          <div className="w-px h-4 bg-surface-3 mx-0.5" />
          <button
            onClick={handleSearchPrevious}
            className="px-1.5 py-0.5 text-gray-400 hover:text-white hover:bg-surface-3 rounded transition text-xs"
            title="Previous Match (Shift+Enter)"
          >
            &#9650;
          </button>
          <button
            onClick={handleSearchNext}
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

      {/* Autocomplete popup (Task 63) */}
      {isActive && (
        <TerminalAutocomplete
          suggestions={suggestions}
          selectedIndex={selectedIndex}
          visible={autocompleteVisible}
          position={{ bottom: '8px', left: '8px' }}
          onSelect={handleSelectSuggestion}
          inputText={currentInput.trim()}
        />
      )}

      {/* Error detector (Task 64) */}
      {isActive && detectedErrors.length > 0 && (
        <ErrorDetector
          errors={detectedErrors}
          onDismiss={handleDismissErrors}
        />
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
