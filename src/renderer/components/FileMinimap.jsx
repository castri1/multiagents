import React, { useRef, useEffect, useCallback, useState, useMemo } from 'react';

// Simple token classification for syntax-aware coloring
const TOKEN_PATTERNS = [
  { type: 'comment', pattern: /\/\/.*$|\/\*[\s\S]*?\*\/|#.*$/gm },
  { type: 'string', pattern: /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g },
  { type: 'keyword', pattern: /\b(function|const|let|var|if|else|for|while|return|import|export|from|default|class|new|this|async|await|try|catch|throw|switch|case|break|continue|def|self|yield|lambda|print|elif|pass|raise|with|as|in|not|and|or|is|fn|pub|mod|use|impl|struct|enum|trait|match|loop|mut|ref|type|interface|extends|implements|static|final|public|private|protected|void|int|float|double|char|boolean|string|null|undefined|true|false|None|True|False)\b/g },
  { type: 'number', pattern: /\b\d+(\.\d+)?\b/g },
];

// Colors per token type (CSS variable-aware defaults)
const TOKEN_COLORS = {
  keyword: '#58a6ff',   // blue
  string: '#3fb950',    // green
  comment: '#6e7681',   // gray
  number: '#d2a8ff',    // purple
  default: '#8b949e',   // muted text
};

/**
 * Classify each character in a line by token type.
 * Returns an array of { start, end, type } spans.
 */
function tokenizeLine(line) {
  const spans = [];
  // Track covered ranges
  const covered = new Array(line.length).fill(false);

  for (const { type, pattern } of TOKEN_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    let m;
    while ((m = regex.exec(line)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      // Don't overlap with already-classified regions (earlier patterns have priority)
      let alreadyCovered = false;
      for (let i = start; i < end; i++) {
        if (covered[i]) { alreadyCovered = true; break; }
      }
      if (!alreadyCovered) {
        spans.push({ start, end, type });
        for (let i = start; i < end; i++) covered[i] = true;
      }
    }
  }

  return spans;
}

/**
 * FileMinimap - A narrow overview panel showing the entire file structure.
 *
 * Props:
 *  - content: string - the full file content
 *  - scrollTop: number - current scroll position of the editor
 *  - scrollHeight: number - total scrollable height of the editor
 *  - clientHeight: number - visible height of the editor
 *  - onScrollTo: (ratio: number) => void - callback to scroll editor to a 0-1 ratio
 *  - cursorLine: number|null - current cursor/caret line (0-indexed)
 *  - searchMatches: number[]|null - array of line numbers with search matches
 *  - language: string|null - file language hint
 */
export default function FileMinimap({
  content,
  scrollTop = 0,
  scrollHeight = 1,
  clientHeight = 1,
  onScrollTo,
  cursorLine = null,
  searchMatches = null,
  language = null,
}) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const isDraggingRef = useRef(false);
  const [containerHeight, setContainerHeight] = useState(0);

  const lines = useMemo(() => (content || '').split('\n'), [content]);

  // Line height in pixels on the minimap canvas
  const LINE_HEIGHT = 2;
  const MINIMAP_WIDTH = 90;
  const CHAR_WIDTH = 0.8;
  const MAX_CHARS = Math.floor(MINIMAP_WIDTH / CHAR_WIDTH);

  // Tokenize all lines (debounced via memo)
  const tokenizedLines = useMemo(() => {
    return lines.map((line) => ({
      text: line,
      tokens: tokenizeLine(line),
    }));
  }, [lines]);

  // Total canvas pixel height
  const canvasContentHeight = lines.length * LINE_HEIGHT;

  // Viewport indicator dimensions (how much of the minimap is visible)
  const viewportRatio = scrollHeight > 0 ? clientHeight / scrollHeight : 1;
  const viewportTop = scrollHeight > 0 ? (scrollTop / scrollHeight) : 0;

  // Observe container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerHeight(entry.contentRect.height);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Draw the minimap on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || containerHeight === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const displayWidth = MINIMAP_WIDTH;
    const displayHeight = containerHeight;

    canvas.width = displayWidth * dpr;
    canvas.height = displayHeight * dpr;
    canvas.style.width = `${displayWidth}px`;
    canvas.style.height = `${displayHeight}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, displayWidth, displayHeight);

    // Determine scale: if the file is tall, we need to compress
    const totalNeededHeight = lines.length * LINE_HEIGHT;
    const scale = totalNeededHeight > displayHeight
      ? displayHeight / totalNeededHeight
      : 1;
    const effectiveLineHeight = LINE_HEIGHT * scale;

    // Build a search match set for fast lookup
    const matchSet = searchMatches ? new Set(searchMatches) : null;

    // Draw each line
    for (let i = 0; i < tokenizedLines.length; i++) {
      const { text, tokens } = tokenizedLines[i];
      const y = i * effectiveLineHeight;

      if (y > displayHeight) break;

      // Search match highlight
      if (matchSet && matchSet.has(i)) {
        ctx.fillStyle = 'rgba(255, 165, 0, 0.35)';
        ctx.fillRect(0, y, displayWidth, effectiveLineHeight);
      }

      // Cursor line highlight
      if (cursorLine === i) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(0, y, displayWidth, effectiveLineHeight);
      }

      // Draw text pixels
      if (text.trim().length === 0) continue;

      // Find indentation
      const indent = text.search(/\S/);
      const trimmed = text.substring(indent);

      // Build a color map for this line
      const charColors = new Array(text.length).fill(TOKEN_COLORS.default);
      for (const { start, end, type } of tokens) {
        const color = TOKEN_COLORS[type] || TOKEN_COLORS.default;
        for (let c = start; c < end && c < text.length; c++) {
          charColors[c] = color;
        }
      }

      // Draw character blocks
      let prevColor = null;
      let blockStart = -1;
      for (let c = 0; c < text.length && c < MAX_CHARS; c++) {
        if (text[c] === ' ' || text[c] === '\t') {
          // Flush previous block
          if (blockStart >= 0 && prevColor) {
            ctx.fillStyle = prevColor;
            ctx.globalAlpha = 0.75;
            ctx.fillRect(blockStart * CHAR_WIDTH, y, (c - blockStart) * CHAR_WIDTH, Math.max(effectiveLineHeight - 0.5, 1));
            ctx.globalAlpha = 1;
          }
          prevColor = null;
          blockStart = -1;
          continue;
        }

        const color = charColors[c];
        if (color !== prevColor) {
          // Flush previous block
          if (blockStart >= 0 && prevColor) {
            ctx.fillStyle = prevColor;
            ctx.globalAlpha = 0.75;
            ctx.fillRect(blockStart * CHAR_WIDTH, y, (c - blockStart) * CHAR_WIDTH, Math.max(effectiveLineHeight - 0.5, 1));
            ctx.globalAlpha = 1;
          }
          prevColor = color;
          blockStart = c;
        }
      }
      // Flush remaining block
      if (blockStart >= 0 && prevColor) {
        const end = Math.min(text.length, MAX_CHARS);
        ctx.fillStyle = prevColor;
        ctx.globalAlpha = 0.75;
        ctx.fillRect(blockStart * CHAR_WIDTH, y, (end - blockStart) * CHAR_WIDTH, Math.max(effectiveLineHeight - 0.5, 1));
        ctx.globalAlpha = 1;
      }
    }
  }, [tokenizedLines, containerHeight, cursorLine, searchMatches, lines.length]);

  // Compute viewport indicator position in CSS
  const totalNeededHeight = lines.length * LINE_HEIGHT;
  const scale = totalNeededHeight > containerHeight && containerHeight > 0
    ? containerHeight / totalNeededHeight
    : 1;

  const viewportIndicatorTop = viewportTop * containerHeight * (scale < 1 ? 1 : (totalNeededHeight / containerHeight));
  const viewportIndicatorHeight = Math.max(viewportRatio * containerHeight * (scale < 1 ? 1 : (totalNeededHeight / containerHeight)), 12);

  // Clamp so the indicator stays within bounds
  const clampedTop = Math.min(Math.max(viewportIndicatorTop, 0), containerHeight - viewportIndicatorHeight);

  const handleClick = useCallback((e) => {
    if (!containerRef.current || !onScrollTo) return;
    const rect = containerRef.current.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const ratio = y / rect.height;
    onScrollTo(Math.max(0, Math.min(1, ratio)));
  }, [onScrollTo]);

  const handleMouseDown = useCallback((e) => {
    e.preventDefault();
    isDraggingRef.current = true;

    const handleMouseMove = (moveEvt) => {
      if (!isDraggingRef.current || !containerRef.current || !onScrollTo) return;
      const rect = containerRef.current.getBoundingClientRect();
      const y = moveEvt.clientY - rect.top;
      const ratio = y / rect.height;
      onScrollTo(Math.max(0, Math.min(1, ratio)));
    };

    const handleMouseUp = () => {
      isDraggingRef.current = false;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [onScrollTo]);

  return (
    <div
      ref={containerRef}
      className="file-minimap"
      onClick={handleClick}
      style={{ width: MINIMAP_WIDTH }}
      role="slider"
      aria-label="File minimap navigation"
      aria-valuenow={Math.round(viewportTop * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      tabIndex={0}
      onKeyDown={(e) => {
        if (!onScrollTo) return;
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          onScrollTo(Math.max(0, viewportTop - 0.05));
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          onScrollTo(Math.min(1, viewportTop + 0.05));
        }
      }}
    >
      <canvas
        ref={canvasRef}
        className="file-minimap-canvas"
      />
      {/* Viewport indicator */}
      <div
        className="file-minimap-viewport"
        style={{
          top: `${clampedTop}px`,
          height: `${viewportIndicatorHeight}px`,
        }}
        onMouseDown={handleMouseDown}
      />
    </div>
  );
}
