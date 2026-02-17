import React, { useState, useEffect, useCallback, useRef } from 'react';
import TerminalTab from './TerminalTab';
import MergedTerminalView from './MergedTerminalView';
import { useTerminalState } from '../contexts/TerminalStateContext';

const MIN_PANE_PCT = 15; // minimum pane size as percentage

export default function TerminalPanel({ project }) {
  const {
    getProjectState,
    createTerminal,
    closeTerminal,
    renameTerminal,
    setLayout,
    setPaneTerminal,
    focusPane,
    focusTerminal,
    revision,
  } = useTerminalState();

  const projectId = project.id;
  const state = getProjectState(projectId);
  const { terminals, grid } = state;

  const [editingTabId, setEditingTabId] = useState(null);
  const [editName, setEditName] = useState('');
  const [dropTargetPane, setDropTargetPane] = useState(null);
  const [draggedTabId, setDraggedTabId] = useState(null);
  const [showMergedView, setShowMergedView] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [syncScroll, setSyncScroll] = useState(false);
  const terminalRefs = useRef({});
  const syncScrollingRef = useRef(false); // guard against recursive scroll events

  // Split ratio state (percentages for first pane)
  const [splitRatioH, setSplitRatioH] = useState(50); // horizontal split: left pane %
  const [splitRatioV, setSplitRatioV] = useState(50); // vertical split: top pane %

  // Ref for the grid container (needed for resize calculations)
  const gridContainerRef = useRef(null);
  const resizingRef = useRef(null); // tracks active resize operation
  const fitDebounceRef = useRef(null);

  // Create initial terminal on first mount for this project (skip if session restored)
  useEffect(() => {
    if (terminals.length === 0) {
      createTerminal(projectId, project.path, 'Terminal 1');
    }
  }, [projectId]);

  // Reset split ratios when layout changes to single
  useEffect(() => {
    if (grid.layout === 'single') {
      setSplitRatioH(50);
      setSplitRatioV(50);
    }
  }, [grid.layout]);

  // Debounced fit for all visible terminals — ResizeObserver on each terminal
  // container handles re-fitting automatically when flex/calc dimensions change,
  // but we dispatch a resize event as a fallback for edge cases.
  const debouncedFitAll = useCallback(() => {
    if (fitDebounceRef.current) clearTimeout(fitDebounceRef.current);
    fitDebounceRef.current = setTimeout(() => {
      // Force a reflow so ResizeObservers pick up the new dimensions immediately
      if (gridContainerRef.current) {
        // Reading offsetHeight forces a synchronous layout/reflow
        void gridContainerRef.current.offsetHeight;
      }
    }, 30);
  }, []);

  // --- Synchronized scrolling (Task 73) ---
  useEffect(() => {
    if (!syncScroll || grid.layout === 'single') return;

    const disposables = [];

    // For each visible pane terminal, attach a scroll listener
    grid.panes.forEach((termId) => {
      if (!termId) return;
      const ref = terminalRefs.current[termId];
      if (!ref || !ref.onScroll) return;

      const dispose = ref.onScroll((scrollPosition) => {
        if (syncScrollingRef.current) return; // prevent recursion
        syncScrollingRef.current = true;

        // Propagate scroll to all other visible pane terminals
        grid.panes.forEach((otherTermId) => {
          if (!otherTermId || otherTermId === termId) return;
          const otherRef = terminalRefs.current[otherTermId];
          if (otherRef && otherRef.scrollToLine) {
            otherRef.scrollToLine(scrollPosition);
          }
        });

        // Release the guard after a micro-task
        Promise.resolve().then(() => {
          syncScrollingRef.current = false;
        });
      });

      disposables.push(dispose);
    });

    return () => {
      disposables.forEach((dispose) => {
        if (typeof dispose === 'function') dispose();
      });
    };
  }, [syncScroll, grid.layout, grid.panes, revision]);

  // --- Resize handle logic ---
  const handleResizeStart = useCallback((e, axis) => {
    e.preventDefault();
    e.stopPropagation();
    const container = gridContainerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    resizingRef.current = { axis, rect };

    // Add a full-screen overlay to capture mouse events and set cursor
    const overlay = document.createElement('div');
    overlay.id = 'resize-overlay';
    overlay.style.cssText = `position:fixed;top:0;left:0;right:0;bottom:0;z-index:9999;cursor:${
      axis === 'horizontal' ? 'col-resize' : 'row-resize'
    };`;
    document.body.appendChild(overlay);

    const handleMouseMove = (ev) => {
      if (!resizingRef.current) return;
      const { axis: a, rect: r } = resizingRef.current;
      let ratio;
      if (a === 'horizontal') {
        ratio = ((ev.clientX - r.left) / r.width) * 100;
        ratio = Math.max(MIN_PANE_PCT, Math.min(100 - MIN_PANE_PCT, ratio));
        setSplitRatioH(ratio);
      } else {
        ratio = ((ev.clientY - r.top) / r.height) * 100;
        ratio = Math.max(MIN_PANE_PCT, Math.min(100 - MIN_PANE_PCT, ratio));
        setSplitRatioV(ratio);
      }
      debouncedFitAll();
    };

    const handleMouseUp = () => {
      resizingRef.current = null;
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      const ov = document.getElementById('resize-overlay');
      if (ov) ov.remove();
      debouncedFitAll();
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  }, [debouncedFitAll]);

  const handleDividerDoubleClick = useCallback((axis) => {
    if (axis === 'horizontal') setSplitRatioH(50);
    else setSplitRatioV(50);
    debouncedFitAll();
  }, [debouncedFitAll]);

  const handleCreateTerminal = useCallback(() => {
    createTerminal(projectId, project.path);
  }, [projectId, project.path, createTerminal]);

  const handleCloseTerminal = useCallback((termId) => {
    closeTerminal(projectId, termId);
  }, [projectId, closeTerminal]);

  const handleDoubleClick = (tab) => {
    setEditingTabId(tab.id);
    setEditName(tab.name);
  };

  const commitRename = () => {
    if (editingTabId && editName.trim()) {
      renameTerminal(projectId, editingTabId, editName.trim());
    }
    setEditingTabId(null);
  };

  const handleTabClick = (termId) => {
    setShowMergedView(false);
    focusTerminal(projectId, termId);
  };

  const handleSplitRight = () => {
    const { layout } = grid;
    if (layout === 'single') setLayout(projectId, 'split-h');
    else if (layout === 'split-v') setLayout(projectId, 'quad');
  };

  const handleSplitDown = () => {
    const { layout } = grid;
    if (layout === 'single') setLayout(projectId, 'split-v');
    else if (layout === 'split-h') setLayout(projectId, 'quad');
  };

  const handleUnsplit = () => {
    const focusedTermId = grid.panes[grid.focusedPaneIndex];
    setLayout(projectId, 'single');
    if (focusedTermId) {
      setPaneTerminal(projectId, 0, focusedTermId);
    }
  };

  // --- Drag and drop ---
  const handleTabDragStart = (e, termId) => {
    e.dataTransfer.setData('terminal-id', termId);
    e.dataTransfer.setData('source-project', projectId);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedTabId(termId);
  };

  const handleTabDragEnd = () => {
    setDraggedTabId(null);
    setDropTargetPane(null);
  };

  const handlePaneDragOver = (e, paneIndex) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDropTargetPane(paneIndex);
  };

  const handlePaneDragLeave = (e, paneIndex) => {
    // Only clear if actually leaving the pane (not entering a child)
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDropTargetPane(null);
    }
  };

  const handlePaneDrop = (e, paneIndex) => {
    e.preventDefault();
    setDropTargetPane(null);
    setDraggedTabId(null);

    const termId = e.dataTransfer.getData('terminal-id');
    const sourceProject = e.dataTransfer.getData('source-project');
    if (!termId || sourceProject !== projectId) return;

    const currentTermInPane = grid.panes[paneIndex];
    const sourcePaneIndex = grid.panes.indexOf(termId);

    if (sourcePaneIndex !== -1 && sourcePaneIndex !== paneIndex) {
      // Swap: the dragged terminal goes to this pane, this pane's terminal goes to the source
      setPaneTerminal(projectId, paneIndex, termId);
      setPaneTerminal(projectId, sourcePaneIndex, currentTermInPane);
    } else if (sourcePaneIndex === -1) {
      // Dropping a tab that wasn't in any pane
      setPaneTerminal(projectId, paneIndex, termId);
    }
    focusPane(projectId, paneIndex);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key === 'f') {
        e.preventDefault();
        setSearchVisible(true);
      }
      if (mod && e.key === 't') {
        e.preventDefault();
        handleCreateTerminal();
      }
      if (mod && e.key === 'w') {
        e.preventDefault();
        const focusedId = grid.panes[grid.focusedPaneIndex];
        if (focusedId) handleCloseTerminal(focusedId);
      }
      if (mod && e.key === 'Tab') {
        e.preventDefault();
        if (terminals.length < 2) return;
        const currentId = grid.panes[grid.focusedPaneIndex];
        const idx = terminals.findIndex((t) => t.id === currentId);
        const nextIdx = (idx + 1) % terminals.length;
        focusTerminal(projectId, terminals[nextIdx].id);
      }
      if (mod && !e.shiftKey && e.key === '\\') {
        e.preventDefault();
        handleSplitRight();
      }
      if (mod && e.shiftKey && e.key === '\\') {
        e.preventDefault();
        handleSplitDown();
      }
      if (mod && e.shiftKey && e.key === 'M') {
        e.preventDefault();
        handleUnsplit();
      }
      // Terminal zoom shortcuts (Task 32)
      if (mod && e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      }
      if (mod && e.key === '-') {
        e.preventDefault();
        handleZoomOut();
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        handleZoomReset();
      }
      if (mod && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const { layout, focusedPaneIndex } = grid;
        let nextIdx = focusedPaneIndex;
        if (layout === 'split-h') {
          if (e.key === 'ArrowLeft') nextIdx = 0;
          if (e.key === 'ArrowRight') nextIdx = 1;
        } else if (layout === 'split-v') {
          if (e.key === 'ArrowUp') nextIdx = 0;
          if (e.key === 'ArrowDown') nextIdx = 1;
        } else if (layout === 'quad') {
          const col = focusedPaneIndex % 2;
          const row = Math.floor(focusedPaneIndex / 2);
          if (e.key === 'ArrowLeft' && col > 0) nextIdx = row * 2 + (col - 1);
          if (e.key === 'ArrowRight' && col < 1) nextIdx = row * 2 + (col + 1);
          if (e.key === 'ArrowUp' && row > 0) nextIdx = (row - 1) * 2 + col;
          if (e.key === 'ArrowDown' && row < 1) nextIdx = (row + 1) * 2 + col;
        }
        if (nextIdx !== focusedPaneIndex) focusPane(projectId, nextIdx);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [grid, terminals, projectId, handleCreateTerminal, handleCloseTerminal]);

  // Terminal output export (Task 7.1)
  const handleCopyOutput = useCallback(() => {
    const focusedId = grid.panes[grid.focusedPaneIndex];
    const ref = terminalRefs.current[focusedId];
    if (ref) {
      const content = ref.getBufferContent();
      navigator.clipboard.writeText(content);
    }
  }, [grid]);

  const handleSaveOutput = useCallback(async () => {
    const focusedId = grid.panes[grid.focusedPaneIndex];
    const ref = terminalRefs.current[focusedId];
    if (!ref) return;
    const content = ref.getBufferContent();
    const term = terminals.find((t) => t.id === focusedId);
    const name = term?.name || 'terminal';
    // Create a download by using a data URL
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name.replace(/\s+/g, '-').toLowerCase()}-output.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }, [grid, terminals]);

  // Clear terminal buffer (Task 31)
  const handleClearTerminal = useCallback(() => {
    const focusedId = grid.panes[grid.focusedPaneIndex];
    const ref = terminalRefs.current[focusedId];
    if (ref) {
      ref.clear();
    }
  }, [grid]);

  // Terminal zoom functions (Task 32)
  const handleZoomIn = useCallback(() => {
    const focusedId = grid.panes[grid.focusedPaneIndex];
    const ref = terminalRefs.current[focusedId];
    if (ref) ref.zoomIn();
  }, [grid]);

  const handleZoomOut = useCallback(() => {
    const focusedId = grid.panes[grid.focusedPaneIndex];
    const ref = terminalRefs.current[focusedId];
    if (ref) ref.zoomOut();
  }, [grid]);

  const handleZoomReset = useCallback(() => {
    const focusedId = grid.panes[grid.focusedPaneIndex];
    const ref = terminalRefs.current[focusedId];
    if (ref) ref.zoomReset();
  }, [grid]);

  const canSplitRight = grid.layout === 'single' || grid.layout === 'split-v';
  const canSplitDown = grid.layout === 'single' || grid.layout === 'split-h';
  const canUnsplit = grid.layout !== 'single';

  // --- Render a single pane ---
  const renderPane = (paneIndex, style) => {
    const termId = grid.panes[paneIndex];
    const isFocused = paneIndex === grid.focusedPaneIndex;
    const isDropTarget = dropTargetPane === paneIndex;
    const termName = termId ? terminals.find((t) => t.id === termId)?.name || 'Terminal' : 'Empty pane';
    return (
      <div
        key={`pane-${paneIndex}`}
        className="relative min-h-0 min-w-0 overflow-hidden"
        aria-label={termName}
        style={{
          ...style,
          backgroundColor: 'var(--surface-0, #0d1117)',
          outline: isDropTarget
            ? '2px solid #58a6ff'
            : isFocused && grid.layout !== 'single'
            ? '1px solid #58a6ff'
            : 'none',
          outlineOffset: '-1px',
        }}
        onClick={() => focusPane(projectId, paneIndex)}
        onDragOver={(e) => handlePaneDragOver(e, paneIndex)}
        onDragLeave={(e) => handlePaneDragLeave(e, paneIndex)}
        onDrop={(e) => handlePaneDrop(e, paneIndex)}
      >
        {isDropTarget && (
          <div
            className="absolute inset-0 z-10 pointer-events-none"
            style={{ backgroundColor: 'rgba(88, 166, 255, 0.08)' }}
          />
        )}
        {termId ? (
          <TerminalTab
            key={termId}
            ref={(el) => { if (el) terminalRefs.current[termId] = el; }}
            ptyId={termId}
            isActive={!showMergedView}
            searchVisible={searchVisible && paneIndex === grid.focusedPaneIndex}
            onSearchClose={() => setSearchVisible(false)}
            projectId={projectId}
            projectPath={project.path}
          />
        ) : (
          <div className="flex items-center justify-center h-full text-gray-600 text-xs">
            Empty pane — drag a terminal here
          </div>
        )}
      </div>
    );
  };

  // --- Render a resize divider ---
  const renderDivider = (axis, key) => {
    const isHorizontal = axis === 'horizontal'; // horizontal axis = col-resize (vertical bar)
    return (
      <div
        key={key || `divider-${axis}`}
        onMouseDown={(e) => handleResizeStart(e, axis)}
        onDoubleClick={() => handleDividerDoubleClick(axis)}
        style={{
          flexShrink: 0,
          width: isHorizontal ? '5px' : '100%',
          height: isHorizontal ? '100%' : '5px',
          cursor: isHorizontal ? 'col-resize' : 'row-resize',
          backgroundColor: '#30363d',
          transition: 'background-color 0.15s',
          zIndex: 5,
        }}
        className="resize-divider"
        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#58a6ff'; }}
        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#30363d'; }}
      />
    );
  };

  // --- Build the pane layout based on grid.layout ---
  const renderPanes = () => {
    const { layout } = grid;

    if (layout === 'single') {
      return renderPane(0, { flex: 1 });
    }

    if (layout === 'split-h') {
      return (
        <div style={{ display: 'flex', flexDirection: 'row', width: '100%', height: '100%' }}>
          {renderPane(0, { width: `calc(${splitRatioH}% - 2.5px)`, height: '100%' })}
          {renderDivider('horizontal')}
          {renderPane(1, { flex: 1, height: '100%' })}
        </div>
      );
    }

    if (layout === 'split-v') {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
          {renderPane(0, { height: `calc(${splitRatioV}% - 2.5px)`, width: '100%' })}
          {renderDivider('vertical')}
          {renderPane(1, { flex: 1, width: '100%' })}
        </div>
      );
    }

    if (layout === 'quad') {
      // Quad: 2x2 grid using nested flex
      // Top row: panes 0, 1 with horizontal divider
      // Bottom row: panes 2, 3 with horizontal divider
      // Vertical divider between rows
      return (
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
          {/* Top row */}
          <div style={{ display: 'flex', flexDirection: 'row', height: `calc(${splitRatioV}% - 2.5px)` }}>
            {renderPane(0, { width: `calc(${splitRatioH}% - 2.5px)`, height: '100%' })}
            {renderDivider('horizontal', 'divider-h-top')}
            {renderPane(1, { flex: 1, height: '100%' })}
          </div>
          {renderDivider('vertical', 'divider-v-quad')}
          {/* Bottom row */}
          <div style={{ display: 'flex', flexDirection: 'row', flex: 1 }}>
            {renderPane(2, { width: `calc(${splitRatioH}% - 2.5px)`, height: '100%' })}
            {renderDivider('horizontal', 'divider-h-bottom')}
            {renderPane(3, { flex: 1, height: '100%' })}
          </div>
        </div>
      );
    }

    // Fallback: render single
    return renderPane(0, { flex: 1 });
  };

  return (
    <div className="flex flex-col h-full">
      {/* Tab bar + split controls */}
      <div className="flex items-center bg-surface-1 border-b border-surface-3 px-1">
        <div className="flex-1 flex items-center overflow-x-auto" role="tablist" aria-label="Terminal tabs">
          {terminals.map((tab) => {
            const isInPane = grid.panes.includes(tab.id);
            const isFocused = grid.panes[grid.focusedPaneIndex] === tab.id;
            const isDragging = draggedTabId === tab.id;
            return (
              <div
                key={tab.id}
                draggable={editingTabId !== tab.id}
                onDragStart={(e) => handleTabDragStart(e, tab.id)}
                onDragEnd={handleTabDragEnd}
                onClick={() => handleTabClick(tab.id)}
                onDoubleClick={() => handleDoubleClick(tab)}
                role="tab"
                aria-selected={isFocused}
                aria-label={tab.name}
                tabIndex={isFocused ? 0 : -1}
                className={`group flex items-center gap-1 px-3 py-1.5 text-xs cursor-pointer border-b-2 shrink-0 transition ${
                  isDragging
                    ? 'opacity-40 border-accent text-white bg-surface-0'
                    : isFocused
                    ? 'border-accent text-white bg-surface-0'
                    : isInPane
                    ? 'border-accent/40 text-gray-300 bg-surface-2'
                    : 'border-transparent text-gray-400 hover:text-gray-200 hover:bg-surface-2'
                }`}
              >
                <span className="text-green-400 text-[10px]">&#9679;</span>
                {editingTabId === tab.id ? (
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setEditingTabId(null);
                    }}
                    className="bg-surface-0 border border-surface-3 rounded px-1 text-xs w-24 focus:outline-none focus:border-accent"
                    autoFocus
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <span className="truncate max-w-[120px]">{tab.name}</span>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseTerminal(tab.id);
                  }}
                  className="ml-1 w-4 h-4 flex items-center justify-center rounded opacity-0 group-hover:opacity-100 hover:bg-surface-3 text-gray-500 hover:text-white transition"
                  aria-label={`Close ${tab.name}`}
                >
                  x
                </button>
              </div>
            );
          })}
          <button
            onClick={handleCreateTerminal}
            className="px-2 py-1.5 text-gray-500 hover:text-white transition text-sm"
            title="New Terminal (Cmd+T)"
            aria-label="New Terminal"
          >
            +
          </button>
        </div>

        {/* Export controls (Task 7.1) */}
        <div className="flex items-center gap-0.5 px-1 border-l border-surface-3 ml-1">
          <button
            onClick={handleCopyOutput}
            className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition"
            title="Copy All Output"
            aria-label="Copy all terminal output"
          >
            Copy
          </button>
          <button
            onClick={handleSaveOutput}
            className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition"
            title="Save Output as .txt"
            aria-label="Save terminal output as text file"
          >
            Save
          </button>
          <button
            onClick={handleClearTerminal}
            className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition"
            title="Clear Terminal"
            aria-label="Clear terminal"
          >
            Clear
          </button>
        </div>

        {/* Zoom controls (Task 32) */}
        <div className="flex items-center gap-0.5 px-1 border-l border-surface-3 ml-1">
          <button
            onClick={handleZoomOut}
            className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition"
            title="Zoom Out (Cmd+-)"
            aria-label="Zoom out"
          >
            -
          </button>
          <button
            onClick={handleZoomReset}
            className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition"
            title="Reset Zoom (Cmd+0)"
            aria-label="Reset zoom to 100%"
          >
            100%
          </button>
          <button
            onClick={handleZoomIn}
            className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition"
            title="Zoom In (Cmd+=)"
            aria-label="Zoom in"
          >
            +
          </button>
        </div>

        {/* Split controls + merged view toggle */}
        <div className="flex items-center gap-0.5 px-1 border-l border-surface-3 ml-1">
          {/* Sync scroll toggle (Task 73) */}
          {grid.layout !== 'single' && (
            <button
              onClick={() => setSyncScroll(!syncScroll)}
              className={`px-1.5 py-1 text-[10px] rounded transition flex items-center gap-0.5 ${
                syncScroll
                  ? 'text-green-400 bg-surface-3 font-semibold'
                  : 'text-gray-400 hover:text-white hover:bg-surface-3'
              }`}
              title={syncScroll ? 'Disable Synchronized Scrolling' : 'Enable Synchronized Scrolling'}
              aria-label={syncScroll ? 'Disable synchronized scrolling' : 'Enable synchronized scrolling'}
            >
              {syncScroll ? 'SYNC' : 'Sync'}
            </button>
          )}
          <button
            onClick={() => setShowMergedView(!showMergedView)}
            className={`px-1.5 py-1 text-[10px] rounded transition ${
              showMergedView
                ? 'text-accent bg-surface-3'
                : 'text-gray-400 hover:text-white hover:bg-surface-3'
            }`}
            title="Merged Output View"
          >
            &#9776;
          </button>
          <button
            onClick={handleSplitRight}
            disabled={!canSplitRight || showMergedView}
            className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition disabled:opacity-30 disabled:cursor-not-allowed"
            title="Split Right (Cmd+\)"
          >
            &#9646;&#9646;
          </button>
          <button
            onClick={handleSplitDown}
            disabled={!canSplitDown || showMergedView}
            className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition disabled:opacity-30 disabled:cursor-not-allowed"
            title="Split Down (Cmd+Shift+\)"
          >
            &#9644;&#9644;
          </button>
          {canUnsplit && (
            <button
              onClick={handleUnsplit}
              disabled={showMergedView}
              className="px-1.5 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition disabled:opacity-30 disabled:cursor-not-allowed"
              title="Unsplit (Cmd+Shift+M)"
            >
              &#9634;
            </button>
          )}
        </div>
      </div>

      {/* Merged view */}
      {showMergedView && (
        <div className="flex-1 min-h-0">
          <MergedTerminalView terminals={terminals} />
        </div>
      )}

      {/* Panes area with resizable dividers */}
      <div
        ref={gridContainerRef}
        className="flex-1 min-h-0 relative"
        style={{
          display: showMergedView ? 'none' : 'flex',
          backgroundColor: 'var(--surface-0, #0d1117)',
        }}
      >
        {grid.panes.length === 0 ? (
          <div className="flex items-center justify-center h-full w-full text-gray-500 text-sm" style={{ backgroundColor: 'var(--surface-0, #0d1117)' }}>
            No terminals open. Press + or Cmd+T to create one.
          </div>
        ) : (
          renderPanes()
        )}
      </div>

      {/* Terminals not in any pane — kept alive but hidden */}
      {terminals
        .filter((t) => !grid.panes.includes(t.id))
        .map((tab) => (
          <TerminalTab key={tab.id} ptyId={tab.id} isActive={false} projectId={projectId} projectPath={project.path} />
        ))}
    </div>
  );
}
