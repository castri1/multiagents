import React, { useState, useCallback, useEffect } from 'react';
import { useTerminalState } from '../contexts/TerminalStateContext';
import ThemeSelector from './ThemeSelector';
import AISettingsModal from './AISettingsModal';

export default function Sidebar({ projects, activeProjectId, onSelectProject, onAddProject, onRemoveProject, onSetActiveTab }) {
  const [contextMenu, setContextMenu] = useState(null);
  const [editingTerminal, setEditingTerminal] = useState(null);
  const [editName, setEditName] = useState('');
  const [showAISettings, setShowAISettings] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(240);
  const [isResizing, setIsResizing] = useState(false);
  const { getProjectState, focusTerminal, renameTerminal, closeTerminal, revision } = useTerminalState();

  // Resize handlers for sidebar (Task 55)
  const handleResizeStart = useCallback(() => {
    setIsResizing(true);
  }, []);

  const handleResizeMove = useCallback((e) => {
    if (!isResizing) return;
    const newWidth = Math.max(180, Math.min(400, e.clientX));
    setSidebarWidth(newWidth);
  }, [isResizing]);

  const handleResizeEnd = useCallback(() => {
    setIsResizing(false);
  }, []);

  useEffect(() => {
    if (isResizing) {
      document.addEventListener('mousemove', handleResizeMove);
      document.addEventListener('mouseup', handleResizeEnd);
      return () => {
        document.removeEventListener('mousemove', handleResizeMove);
        document.removeEventListener('mouseup', handleResizeEnd);
      };
    }
  }, [isResizing, handleResizeMove, handleResizeEnd]);

  const handleProjectContextMenu = (e, projectId) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, type: 'project', projectId });
  };

  const handleTerminalContextMenu = (e, projectId, terminalId, termName) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, type: 'terminal', projectId, terminalId, termName });
  };

  const handleClickOutside = () => setContextMenu(null);

  const handleTerminalClick = (e, projectId, terminalId) => {
    e.stopPropagation();
    onSelectProject(projectId);
    onSetActiveTab("terminal");
    focusTerminal(projectId, terminalId);
  };

  const startRename = (projectId, terminalId, currentName) => {
    setEditingTerminal({ projectId, terminalId });
    setEditName(currentName);
    setContextMenu(null);
  };

  const commitRename = () => {
    if (editingTerminal && editName.trim()) {
      renameTerminal(editingTerminal.projectId, editingTerminal.terminalId, editName.trim());
    }
    setEditingTerminal(null);
  };

  const handleTerminalDragStart = (e, projectId, terminalId) => {
    e.dataTransfer.setData('terminal-id', terminalId);
    e.dataTransfer.setData('source-project', projectId);
    e.dataTransfer.effectAllowed = 'move';
  };

  return (
    <>
      <aside
        className="bg-surface-1 border-r border-surface-3 flex flex-col pt-10 no-drag relative"
        style={{ width: sidebarWidth }}
        onClick={handleClickOutside}
        role="navigation"
        aria-label="Project navigation"
      >
      <div className="px-4 pb-3 flex items-center justify-between">
        <h1 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">
          Projects
        </h1>
        <button
          onClick={onAddProject}
          className="w-6 h-6 flex items-center justify-center rounded hover:bg-surface-3 text-gray-400 hover:text-white transition"
          title="Add project"
          aria-label="Add project"
        >
          +
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto">
        {projects.map((project) => {
          const projectState = getProjectState(project.id);
          const terminals = projectState.terminals;
          const isActive = activeProjectId === project.id;

          return (
            <div key={project.id}>
              <div
                onClick={() => onSelectProject(project.id)}
                onContextMenu={(e) => handleProjectContextMenu(e, project.id)}
                className={`px-4 py-2.5 cursor-pointer flex items-center gap-2 transition border-l-2 ${
                  isActive
                    ? 'bg-surface-2 border-accent text-white'
                    : 'border-transparent text-gray-400 hover:bg-surface-2 hover:text-gray-200'
                }`}
                role="button"
                tabIndex={0}
                aria-current={isActive ? 'true' : undefined}
                aria-label={`Project: ${project.name}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectProject(project.id);
                  }
                }}
              >
                <span className="text-lg">&#128193;</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{project.name}</div>
                  <div className="text-xs text-gray-500 truncate">{project.path}</div>
                </div>
              </div>

              {/* Terminal instances under this project */}
              {terminals.length > 0 && (
                <div className={isActive ? '' : 'hidden'}>
                  {terminals.map((term) => {
                    const grid = projectState.grid;
                    const isFocused = grid.panes[grid.focusedPaneIndex] === term.id;
                    const isEditing = editingTerminal?.terminalId === term.id && editingTerminal?.projectId === project.id;

                    return (
                      <div
                        key={term.id}
                        draggable={!isEditing}
                        onDragStart={(e) => handleTerminalDragStart(e, project.id, term.id)}
                        onClick={(e) => handleTerminalClick(e, project.id, term.id)}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          startRename(project.id, term.id, term.name);
                        }}
                        onContextMenu={(e) => handleTerminalContextMenu(e, project.id, term.id, term.name)}
                        className={`pl-10 pr-4 py-1.5 cursor-pointer flex items-center gap-2 text-xs transition ${
                          isFocused
                            ? 'text-white bg-surface-2/50'
                            : 'text-gray-500 hover:text-gray-300 hover:bg-surface-2/30'
                        }`}
                      >
                        <span className="text-green-400 text-[8px]">&#9679;</span>
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            onBlur={commitRename}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename();
                              if (e.key === 'Escape') setEditingTerminal(null);
                            }}
                            className="bg-surface-0 border border-surface-3 rounded px-1 text-xs w-full focus:outline-none focus:border-accent"
                            autoFocus
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <span className="truncate">{term.name}</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
        {projects.length === 0 && (
          <p className="px-4 py-8 text-sm text-gray-600 text-center">
            No projects yet
          </p>
        )}
      </nav>

      {/* Theme selector + AI settings */}
      <div className="px-3 py-2 border-t border-surface-3 flex items-center gap-2">
        <div className="flex-1">
          <ThemeSelector />
        </div>
        <button
          onClick={() => setShowAISettings(true)}
          className="w-7 h-7 flex items-center justify-center rounded hover:bg-surface-3 text-gray-400 hover:text-white transition"
          title="AI Settings"
          aria-label="AI Settings"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
          </svg>
        </button>
      </div>

      {showAISettings && <AISettingsModal onClose={() => setShowAISettings(false)} />}

      {/* Context menu */}
      {contextMenu && contextMenu.type === 'project' && (
        <div
          className="fixed z-50 bg-surface-2 border border-surface-3 rounded shadow-lg py-1"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          role="menu"
          aria-label="Project actions"
        >
          <button
            onClick={() => {
              onRemoveProject(contextMenu.projectId);
              setContextMenu(null);
            }}
            className="w-full px-4 py-1.5 text-sm text-left text-danger hover:bg-surface-3 transition"
          >
            Remove Project
          </button>
        </div>
      )}

      {contextMenu && contextMenu.type === 'terminal' && (
        <div
          className="fixed z-50 bg-surface-2 border border-surface-3 rounded shadow-lg py-1"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          role="menu"
          aria-label="Terminal actions"
        >
          <button
            onClick={() => startRename(contextMenu.projectId, contextMenu.terminalId, contextMenu.termName)}
            className="w-full px-4 py-1.5 text-sm text-left text-gray-300 hover:bg-surface-3 transition"
          >
            Rename
          </button>
          <button
            onClick={() => {
              closeTerminal(contextMenu.projectId, contextMenu.terminalId);
              setContextMenu(null);
            }}
            className="w-full px-4 py-1.5 text-sm text-left text-danger hover:bg-surface-3 transition"
          >
            Close Terminal
          </button>
        </div>
      )}

      {/* Resize handle (Task 55) */}
      <div
        className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-accent transition-colors z-10"
        onMouseDown={handleResizeStart}
        style={{ backgroundColor: isResizing ? '#58a6ff' : 'transparent' }}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setSidebarWidth((w) => Math.max(180, w - 10));
          } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            setSidebarWidth((w) => Math.min(400, w + 10));
          }
        }}
      />
      </aside>
    </>
  );
}
