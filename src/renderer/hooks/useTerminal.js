import { useEffect, useRef, useCallback } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';

const THEME = {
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
};

export default function useTerminal(containerRef, ptyId, isActive) {
  const termRef = useRef(null);
  const fitAddonRef = useRef(null);
  const searchAddonRef = useRef(null);
  const cleanupRef = useRef(null);

  // Initialize terminal
  useEffect(() => {
    if (!containerRef.current || !ptyId) return;

    const term = new Terminal({
      theme: THEME,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      fontSize: 13,
      lineHeight: 1.3,
      cursorBlink: true,
      cursorStyle: 'bar',
      scrollback: 10000,
      allowProposedApi: true,
    });

    const fitAddon = new FitAddon();
    const webLinksAddon = new WebLinksAddon();
    const searchAddon = new SearchAddon();

    term.loadAddon(fitAddon);
    term.loadAddon(webLinksAddon);
    term.loadAddon(searchAddon);
    term.open(containerRef.current);

    // Fit after opening
    setTimeout(() => fitAddon.fit(), 0);

    // Send user input to pty
    term.onData((data) => {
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
      removeDataListener();
      removeExitListener();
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

    // When becoming active: fit, refresh canvas, and focus with a small delay
    // to ensure the container has its final dimensions after CSS visibility change
    const rafId = requestAnimationFrame(() => {
      fit();
      // Force xterm to repaint its canvas from the buffer — fixes blank screen
      // after CSS visibility changes
      try {
        term.refresh(0, term.rows - 1);
      } catch (e) {
        // terminal may not be ready
      }
      term.focus();
    });

    const observer = new ResizeObserver(fit);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      cancelAnimationFrame(rafId);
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

  return { focus, searchNext, searchPrevious, clearSearch, getBufferContent };
}
