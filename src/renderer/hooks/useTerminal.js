import { useEffect, useRef, useCallback, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import { WebglAddon } from '@xterm/addon-webgl';

const TERMINAL_THEMES = {
  'github-dark': {
    background: '#0d1117',
    foreground: '#c9d1d9',
    cursor: '#58a6ff',
    cursorAccent: '#0d1117',
    selectionBackground: '#264f78',
    black: '#484f58',
    red: '#ff7b72',
    green: '#3fb950',
    yellow: '#d29922',
    blue: '#58a6ff',
    magenta: '#bc8cff',
    cyan: '#39d353',
    white: '#b1bac4',
    brightBlack: '#6e7681',
    brightRed: '#ffa198',
    brightGreen: '#56d364',
    brightYellow: '#e3b341',
    brightBlue: '#79c0ff',
    brightMagenta: '#d2a8ff',
    brightCyan: '#56d364',
    brightWhite: '#f0f6fc',
  },
  'dracula': {
    background: '#282a36',
    foreground: '#f8f8f2',
    cursor: '#f8f8f2',
    cursorAccent: '#282a36',
    selectionBackground: '#44475a',
    black: '#21222c',
    red: '#ff5555',
    green: '#50fa7b',
    yellow: '#f1fa8c',
    blue: '#bd93f9',
    magenta: '#ff79c6',
    cyan: '#8be9fd',
    white: '#f8f8f2',
    brightBlack: '#6272a4',
    brightRed: '#ff6e6e',
    brightGreen: '#69ff94',
    brightYellow: '#ffffa5',
    brightBlue: '#d6acff',
    brightMagenta: '#ff92df',
    brightCyan: '#a4ffff',
    brightWhite: '#ffffff',
  },
  'monokai': {
    background: '#272822',
    foreground: '#f8f8f2',
    cursor: '#f8f8f0',
    cursorAccent: '#272822',
    selectionBackground: '#49483e',
    black: '#272822',
    red: '#f92672',
    green: '#a6e22e',
    yellow: '#f4bf75',
    blue: '#66d9ef',
    magenta: '#ae81ff',
    cyan: '#a1efe4',
    white: '#f8f8f2',
    brightBlack: '#75715e',
    brightRed: '#f92672',
    brightGreen: '#a6e22e',
    brightYellow: '#f4bf75',
    brightBlue: '#66d9ef',
    brightMagenta: '#ae81ff',
    brightCyan: '#a1efe4',
    brightWhite: '#f9f8f5',
  },
  'nord': {
    background: '#2e3440',
    foreground: '#d8dee9',
    cursor: '#d8dee9',
    cursorAccent: '#2e3440',
    selectionBackground: '#434c5e',
    black: '#3b4252',
    red: '#bf616a',
    green: '#a3be8c',
    yellow: '#ebcb8b',
    blue: '#81a1c1',
    magenta: '#b48ead',
    cyan: '#88c0d0',
    white: '#e5e9f0',
    brightBlack: '#4c566a',
    brightRed: '#bf616a',
    brightGreen: '#a3be8c',
    brightYellow: '#ebcb8b',
    brightBlue: '#81a1c1',
    brightMagenta: '#b48ead',
    brightCyan: '#8fbcbb',
    brightWhite: '#eceff4',
  },
  'solarized-dark': {
    background: '#002b36',
    foreground: '#839496',
    cursor: '#839496',
    cursorAccent: '#002b36',
    selectionBackground: '#073642',
    black: '#073642',
    red: '#dc322f',
    green: '#859900',
    yellow: '#b58900',
    blue: '#268bd2',
    magenta: '#d33682',
    cyan: '#2aa198',
    white: '#eee8d5',
    brightBlack: '#002b36',
    brightRed: '#cb4b16',
    brightGreen: '#586e75',
    brightYellow: '#657b83',
    brightBlue: '#839496',
    brightMagenta: '#6c71c4',
    brightCyan: '#93a1a1',
    brightWhite: '#fdf6e3',
  },
  'catppuccin-mocha': {
    background: '#1e1e2e',
    foreground: '#cdd6f4',
    cursor: '#f5e0dc',
    cursorAccent: '#1e1e2e',
    selectionBackground: '#45475a',
    black: '#45475a',
    red: '#f38ba8',
    green: '#a6e3a1',
    yellow: '#f9e2af',
    blue: '#89b4fa',
    magenta: '#cba6f7',
    cyan: '#94e2d5',
    white: '#bac2de',
    brightBlack: '#585b70',
    brightRed: '#f38ba8',
    brightGreen: '#a6e3a1',
    brightYellow: '#f9e2af',
    brightBlue: '#89b4fa',
    brightMagenta: '#cba6f7',
    brightCyan: '#94e2d5',
    brightWhite: '#a6adc8',
  },
  'tokyo-night': {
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
  },
};

// Custom color schemes registry — populated by ThemeSelector (Task 74)
let customColorSchemes = {};

function registerCustomColorScheme(name, colors) {
  customColorSchemes[name] = colors;
}

function unregisterCustomColorScheme(name) {
  delete customColorSchemes[name];
}

function setCustomColorSchemes(schemes) {
  customColorSchemes = { ...schemes };
}

function getTerminalTheme() {
  const id = document.documentElement.getAttribute('data-theme') || 'github-dark';
  // Check custom schemes first, then built-in themes
  if (customColorSchemes[id]) return customColorSchemes[id];
  return TERMINAL_THEMES[id] || TERMINAL_THEMES['github-dark'];
}

const MIN_FONT_SIZE = 8;
const MAX_FONT_SIZE = 32;
const DEFAULT_FONT_SIZE = 13;

export default function useTerminal(containerRef, ptyId, isActive, { onInputChange } = {}) {
  const termRef = useRef(null);
  const fitAddonRef = useRef(null);
  const searchAddonRef = useRef(null);
  const cleanupRef = useRef(null);
  const inputBufferRef = useRef(''); // Track current input line (Task 63)
  const onInputChangeRef = useRef(onInputChange);
  const autocompleteActiveRef = useRef(false); // Whether autocomplete is consuming keys (Task 63)
  onInputChangeRef.current = onInputChange;
  const [fontSize, setFontSize] = useState(() => {
    const saved = localStorage.getItem('terminal-font-size');
    return saved ? parseInt(saved, 10) : DEFAULT_FONT_SIZE;
  });
  const [scrollback, setScrollback] = useState(10000);

  // Load scrollback size from settings (Task 34)
  useEffect(() => {
    window.api.getScrollbackSize?.().then((size) => {
      if (size) setScrollback(size);
    });
  }, []);

  // Initialize terminal
  useEffect(() => {
    if (!containerRef.current || !ptyId) return;

    const term = new Terminal({
      theme: getTerminalTheme(),
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      fontSize: fontSize,
      lineHeight: 1.3,
      cursorBlink: true,
      cursorStyle: 'bar',
      scrollback: scrollback,
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    const searchAddon = new SearchAddon();

    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.loadAddon(searchAddon);
    term.open(containerRef.current);

    // Load WebGL renderer for GPU-accelerated rendering (graceful fallback)
    let webglAddon = null;
    try {
      webglAddon = new WebglAddon();
      term.loadAddon(webglAddon);
      // If the WebGL context is lost, fall back to canvas renderer
      webglAddon.onContextLoss(() => {
        webglAddon?.dispose();
        webglAddon = null;
      });
    } catch (e) {
      // WebGL not available — canvas renderer will be used
      webglAddon = null;
    }

    // Watch for theme changes and update terminal colors
    const themeObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.attributeName === 'data-theme') {
          term.options.theme = getTerminalTheme();
        }
      }
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    // Fit after opening
    setTimeout(() => fitAddon.fit(), 0);

    // Send user input to pty, with input tracking for autocomplete (Task 63)
    term.onData((data) => {
      // If autocomplete is active and this is Tab or arrow keys, skip sending to pty
      // (the TerminalTab component handles these keys)
      if (autocompleteActiveRef.current) {
        // Tab key
        if (data === '\t') return;
        // Up arrow: \x1b[A, Down arrow: \x1b[B
        if (data === '\x1b[A' || data === '\x1b[B') return;
        // Escape key
        if (data === '\x1b') return;
      }

      // Track input buffer
      if (data === '\r' || data === '\n') {
        // Enter pressed — reset input buffer
        inputBufferRef.current = '';
        if (onInputChangeRef.current) onInputChangeRef.current('');
      } else if (data === '\x7f' || data === '\b') {
        // Backspace — remove last character
        inputBufferRef.current = inputBufferRef.current.slice(0, -1);
        if (onInputChangeRef.current) onInputChangeRef.current(inputBufferRef.current);
      } else if (data === '\x03') {
        // Ctrl+C — reset input buffer
        inputBufferRef.current = '';
        if (onInputChangeRef.current) onInputChangeRef.current('');
      } else if (data === '\x15') {
        // Ctrl+U — clear line
        inputBufferRef.current = '';
        if (onInputChangeRef.current) onInputChangeRef.current('');
      } else if (data === '\x17') {
        // Ctrl+W — delete last word
        const trimmed = inputBufferRef.current.trimEnd();
        const lastSpace = trimmed.lastIndexOf(' ');
        inputBufferRef.current = lastSpace === -1 ? '' : trimmed.slice(0, lastSpace + 1);
        if (onInputChangeRef.current) onInputChangeRef.current(inputBufferRef.current);
      } else if (data === '\t') {
        // Tab without autocomplete active — let it pass through normally
        // Don't add to input buffer
      } else if (data.startsWith('\x1b')) {
        // Escape sequences (arrow keys, etc.) — don't add to input buffer
        // But if up/down arrow, reset buffer since shell history changes the line
        if (data === '\x1b[A' || data === '\x1b[B') {
          inputBufferRef.current = '';
          if (onInputChangeRef.current) onInputChangeRef.current('');
        }
      } else if (data.length === 1 && data.charCodeAt(0) >= 32) {
        // Regular printable character
        inputBufferRef.current += data;
        if (onInputChangeRef.current) onInputChangeRef.current(inputBufferRef.current);
      } else if (data.length > 1 && !data.startsWith('\x1b')) {
        // Pasted text (multiple characters)
        inputBufferRef.current += data;
        if (onInputChangeRef.current) onInputChangeRef.current(inputBufferRef.current);
      }

      window.api.writePty(ptyId, data);
    });

    // Receive pty output
    const removeDataListener = window.api.onPtyData(ptyId, (data) => {
      term.write(data);
    });

    const removeExitListener = window.api.onPtyExit(ptyId, () => {
      term.write('\r\n\x1b[90m[Process exited]\x1b[0m\r\n');
    });

    // Resize handling
    term.onResize(({ cols, rows }) => {
      window.api.resizePty(ptyId, cols, rows);
    });

    termRef.current = term;
    fitAddonRef.current = fitAddon;
    searchAddonRef.current = searchAddon;

    cleanupRef.current = () => {
      themeObserver.disconnect();
      removeDataListener();
      removeExitListener();
      if (webglAddon) {
        try { webglAddon.dispose(); } catch (e) {}
      }
      term.dispose();
    };

    return () => {
      if (cleanupRef.current) cleanupRef.current();
    };
  }, [ptyId]);

  // Re-fit on visibility / resize
  useEffect(() => {
    if (!fitAddonRef.current || !termRef.current) return;

    if (!isActive) {
      // Terminal is hidden — no need for ResizeObserver
      return;
    }

    const term = termRef.current;

    const fit = () => {
      try {
        fitAddonRef.current.fit();
      } catch (e) {
        // terminal may not be ready
      }
    };

    // When becoming active: double-RAF to ensure CSS visibility change has settled,
    // then fit + refresh canvas + focus. A delayed safety fit catches edge cases.
    let safetyTimer;
    const rafId = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        fit();
        try {
          term.refresh(0, term.rows - 1);
        } catch (e) {
          // terminal may not be ready
        }
        term.focus();
        // Safety net: second fit after 150ms to catch late layout settling
        safetyTimer = setTimeout(() => {
          fit();
          try {
            term.refresh(0, term.rows - 1);
          } catch (e) {}
        }, 150);
      });
    });

    const observer = new ResizeObserver(fit);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(safetyTimer);
      observer.disconnect();
    };
  }, [isActive]);

  const focus = useCallback(() => {
    if (termRef.current) termRef.current.focus();
  }, []);

  const searchNext = useCallback((query, { regex = false, caseSensitive = false } = {}) => {
    if (!searchAddonRef.current || !query) return false;
    return searchAddonRef.current.findNext(query, {
      regex,
      caseSensitive,
      decorations: {
        matchBackground: '#d2a8ff40',
        matchBorder: '#d2a8ff',
        activeMatchBackground: '#58a6ff60',
        activeMatchBorder: '#58a6ff',
      },
    });
  }, []);

  const searchPrevious = useCallback((query, { regex = false, caseSensitive = false } = {}) => {
    if (!searchAddonRef.current || !query) return false;
    return searchAddonRef.current.findPrevious(query, {
      regex,
      caseSensitive,
      decorations: {
        matchBackground: '#d2a8ff40',
        matchBorder: '#d2a8ff',
        activeMatchBackground: '#58a6ff60',
        activeMatchBorder: '#58a6ff',
      },
    });
  }, []);

  const clearSearch = useCallback(() => {
    if (searchAddonRef.current) {
      searchAddonRef.current.clearDecorations();
    }
  }, []);

  // Clear the terminal buffer
  const clear = useCallback(() => {
    if (termRef.current) {
      termRef.current.clear();
    }
  }, []);

  // Get all text from the terminal buffer (Task 7.1)
  const getBufferContent = useCallback(() => {
    if (!termRef.current) return '';
    const buffer = termRef.current.buffer.active;
    const lines = [];
    for (let i = 0; i < buffer.length; i++) {
      const line = buffer.getLine(i);
      if (line) lines.push(line.translateToString(true));
    }
    // Trim trailing empty lines
    while (lines.length > 0 && lines[lines.length - 1].trim() === '') {
      lines.pop();
    }
    return lines.join('\n');
  }, []);

  // Count total matches in the terminal buffer for a given query (Task 21)
  const countMatches = useCallback((query, { regex = false, caseSensitive = false } = {}) => {
    if (!termRef.current || !query) return 0;
    const bufferText = getBufferContent();
    if (!bufferText) return 0;

    try {
      let flags = 'g';
      if (!caseSensitive) flags += 'i';
      const pattern = regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(pattern, flags);
      const matches = bufferText.match(re);
      return matches ? matches.length : 0;
    } catch (e) {
      // Invalid regex
      return 0;
    }
  }, [getBufferContent]);

  // Font size zoom functions (Task 32)
  const zoomIn = useCallback(() => {
    setFontSize(prev => {
      const newSize = Math.min(prev + 1, MAX_FONT_SIZE);
      localStorage.setItem('terminal-font-size', String(newSize));
      return newSize;
    });
  }, []);

  const zoomOut = useCallback(() => {
    setFontSize(prev => {
      const newSize = Math.max(prev - 1, MIN_FONT_SIZE);
      localStorage.setItem('terminal-font-size', String(newSize));
      return newSize;
    });
  }, []);

  const zoomReset = useCallback(() => {
    setFontSize(DEFAULT_FONT_SIZE);
    localStorage.setItem('terminal-font-size', String(DEFAULT_FONT_SIZE));
  }, []);

  // Update terminal font size when it changes
  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.fontSize = fontSize;
      // Re-fit to adjust for new font size
      setTimeout(() => {
        if (fitAddonRef.current) {
          try {
            fitAddonRef.current.fit();
          } catch (e) {
            // terminal may not be ready
          }
        }
      }, 0);
    }
  }, [fontSize]);

  // Scroll synchronization (Task 73)
  const getScrollPosition = useCallback(() => {
    if (!termRef.current) return 0;
    return termRef.current.buffer.active.viewportY;
  }, []);

  const scrollToLine = useCallback((line) => {
    if (!termRef.current) return;
    termRef.current.scrollToLine(line);
  }, []);

  const onScroll = useCallback((callback) => {
    if (!termRef.current) return () => {};
    const disposable = termRef.current.onScroll((newPosition) => {
      callback(newPosition);
    });
    return () => disposable.dispose();
  }, []);

  // Autocomplete: set whether autocomplete is consuming keys (Task 63)
  const setAutocompleteActive = useCallback((active) => {
    autocompleteActiveRef.current = active;
  }, []);

  // Autocomplete: replace current input with the suggestion (Task 63)
  const acceptSuggestion = useCallback((suggestion) => {
    if (!termRef.current) return;
    const currentInput = inputBufferRef.current;
    // Erase the current input by sending backspaces
    const backspaces = '\b \b'.repeat(currentInput.length);
    // Then write backspaces to clear, and the new suggestion
    window.api.writePty(ptyId, '\x15'); // Ctrl+U to clear line input
    window.api.writePty(ptyId, suggestion);
    inputBufferRef.current = suggestion;
    if (onInputChangeRef.current) onInputChangeRef.current(suggestion);
  }, [ptyId]);

  // Get current input buffer value (Task 63)
  const getCurrentInput = useCallback(() => {
    return inputBufferRef.current;
  }, []);

  return { focus, searchNext, searchPrevious, clearSearch, clear, zoomIn, zoomOut, zoomReset, getBufferContent, countMatches, setAutocompleteActive, acceptSuggestion, getCurrentInput, getScrollPosition, scrollToLine, onScroll };
}

export { TERMINAL_THEMES, registerCustomColorScheme, unregisterCustomColorScheme, setCustomColorSchemes };
