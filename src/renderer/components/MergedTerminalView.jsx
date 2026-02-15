import React, { useState, useEffect, useRef, useCallback } from 'react';

const TERM_COLORS = [
  '#58a6ff', // blue
  '#3fb950', // green
  '#d29922', // yellow
  '#f85149', // red
  '#bc8cff', // purple
  '#39d353', // cyan
  '#ffa198', // pink
  '#79c0ff', // light blue
];

// Strip ANSI escape sequences for plain text rendering
function stripAnsi(str) {
  return str.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, '')
            .replace(/\x1b\][^\x07]*\x07/g, '')
            .replace(/\x1b[()][0-9A-B]/g, '')
            .replace(/\r/g, '');
}

let blockIdCounter = 0;

export default function MergedTerminalView({ terminals }) {
  const [blocks, setBlocks] = useState([]);
  const [collapsedBlocks, setCollapsedBlocks] = useState(new Set());
  const scrollRef = useRef(null);
  const autoScrollRef = useRef(true);
  const lastTermRef = useRef(null);
  const partialLineRef = useRef(new Map());
  const colorMapRef = useRef(new Map());

  const getTermColor = useCallback((termId) => {
    if (!colorMapRef.current.has(termId)) {
      colorMapRef.current.set(termId, TERM_COLORS[colorMapRef.current.size % TERM_COLORS.length]);
    }
    return colorMapRef.current.get(termId);
  }, []);

  const getTermName = useCallback((termId) => {
    const t = terminals.find((t) => t.id === termId);
    return t ? t.name : termId;
  }, [terminals]);

  // Subscribe to all terminal PTY data
  useEffect(() => {
    const cleanups = [];

    for (const term of terminals) {
      const removeListener = window.api.onPtyData(term.id, (rawData) => {
        const cleaned = stripAnsi(rawData);
        if (!cleaned) return;

        // Handle partial lines
        const partial = partialLineRef.current.get(term.id) || '';
        const full = partial + cleaned;
        const parts = full.split('\n');

        // Last element is either empty (ended with \n) or a partial line
        const remainder = parts.pop();
        partialLineRef.current.set(term.id, remainder);

        const lines = parts.filter((l) => l.length > 0);
        if (lines.length === 0 && remainder.length > 0) {
          // Only partial data so far, flush it as a line
          lines.push(remainder);
          partialLineRef.current.set(term.id, '');
        }
        if (lines.length === 0) return;

        setBlocks((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.termId === term.id) {
            // Append to existing block
            const updated = [...prev];
            updated[updated.length - 1] = {
              ...last,
              lines: [...last.lines, ...lines],
            };
            return updated;
          }
          // New block
          blockIdCounter++;
          return [...prev, {
            id: blockIdCounter,
            termId: term.id,
            lines,
            timestamp: new Date(),
          }];
        });
      });
      cleanups.push(removeListener);
    }

    return () => cleanups.forEach((fn) => fn());
  }, [terminals.map((t) => t.id).join(',')]);

  // Auto-scroll
  useEffect(() => {
    if (autoScrollRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [blocks]);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    autoScrollRef.current = scrollHeight - scrollTop - clientHeight < 40;
  };

  const toggleCollapse = (blockId) => {
    setCollapsedBlocks((prev) => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId);
      else next.add(blockId);
      return next;
    });
  };

  const handleClear = () => {
    setBlocks([]);
    partialLineRef.current.clear();
  };

  const collapseAll = () => {
    setCollapsedBlocks(new Set(blocks.map((b) => b.id)));
  };

  const expandAll = () => {
    setCollapsedBlocks(new Set());
  };

  return (
    <div className="flex flex-col h-full" style={{ backgroundColor: '#0d1117' }}>
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-surface-3 bg-surface-1">
        <span className="text-xs text-gray-400 font-medium">Merged Output</span>
        <div className="flex-1" />
        <button
          onClick={expandAll}
          className="text-[10px] text-gray-500 hover:text-white transition px-1.5 py-0.5 rounded hover:bg-surface-3"
        >
          Expand All
        </button>
        <button
          onClick={collapseAll}
          className="text-[10px] text-gray-500 hover:text-white transition px-1.5 py-0.5 rounded hover:bg-surface-3"
        >
          Collapse All
        </button>
        <button
          onClick={handleClear}
          className="text-[10px] text-gray-500 hover:text-white transition px-1.5 py-0.5 rounded hover:bg-surface-3"
        >
          Clear
        </button>
      </div>

      {/* Blocks */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto font-mono text-xs"
        style={{ padding: '4px 0' }}
      >
        {blocks.length === 0 && (
          <div className="flex items-center justify-center h-full text-gray-600 text-sm">
            Waiting for terminal output...
          </div>
        )}
        {blocks.map((block) => {
          const color = getTermColor(block.termId);
          const name = getTermName(block.termId);
          const isCollapsed = collapsedBlocks.has(block.id);
          const lineCount = block.lines.length;

          return (
            <div key={block.id} className="group">
              {/* Block header */}
              <div
                onClick={() => toggleCollapse(block.id)}
                className="flex items-center gap-2 px-3 py-0.5 cursor-pointer hover:bg-surface-2/30 select-none sticky top-0"
                style={{ backgroundColor: '#0d1117' }}
              >
                <span
                  className="text-[10px]"
                  style={{ color, opacity: 0.7 }}
                >
                  {isCollapsed ? '\u25B6' : '\u25BC'}
                </span>
                <span
                  className="text-[10px] font-semibold px-1.5 py-0 rounded"
                  style={{
                    color: '#0d1117',
                    backgroundColor: color,
                  }}
                >
                  {name}
                </span>
                {isCollapsed && (
                  <span className="text-[10px] text-gray-600">
                    {lineCount} line{lineCount !== 1 ? 's' : ''}
                  </span>
                )}
                <span className="text-[10px] text-gray-700 ml-auto">
                  {block.timestamp.toLocaleTimeString()}
                </span>
              </div>

              {/* Block content */}
              {!isCollapsed && (
                <div className="pl-3 border-l-2 ml-3 mb-1" style={{ borderColor: color + '40' }}>
                  {block.lines.map((line, i) => (
                    <div
                      key={i}
                      className="px-2 py-0 text-gray-300 whitespace-pre-wrap break-all leading-5"
                    >
                      {line}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
