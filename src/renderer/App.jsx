import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import ProjectView from './components/ProjectView';
import AddProjectModal from './components/AddProjectModal';
import CommandPalette from './components/CommandPalette';
import GlobalSearch from './components/GlobalSearch';
import ClipboardHistory from './components/ClipboardHistory';
import StatusBar from './components/StatusBar';
import TerminalStateContext from './contexts/TerminalStateContext';
import useProjectTerminals from './hooks/useProjectTerminals';

export default function App() {
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [showClipboardHistory, setShowClipboardHistory] = useState(false);
  const [activeTab, setActiveTab] = useState('terminal');
  const [showRestoreBanner, setShowRestoreBanner] = useState(false);
  const [restoredCount, setRestoredCount] = useState(0);
  const sessionRestoreAttempted = useRef(false);

  const terminalState = useProjectTerminals();

  // Apply saved theme and compact mode on load
  useEffect(() => {
    window.api.getTheme?.().then((theme) => {
      if (theme) document.documentElement.setAttribute('data-theme', theme);
    });
    window.api.getCompactMode?.().then((compact) => {
      if (compact) document.documentElement.classList.add('compact-mode');
    });
  }, []);

  // Handle notification click to focus terminal (Task 5.1)
  useEffect(() => {
    const cleanup = window.api.onNotificationFocusTerminal?.(({ terminalId }) => {
      // Find which project owns this terminal and focus it
      for (const project of projects) {
        const state = terminalState.getProjectState(project.id);
        if (state.terminals.some((t) => t.id === terminalId)) {
          setActiveProjectId(project.id);
          setActiveTab('terminal');
          terminalState.focusTerminal(project.id, terminalId);
          break;
        }
      }
    });
    return () => cleanup?.();
  }, [projects, terminalState]);

  // Handle Telegram bot requests to create agent terminals
  useEffect(() => {
    const cleanup = window.api.onTelegramCreateAgentTerminal?.(async ({ projectId, projectPath, label, command }) => {
      try {
        const termId = await terminalState.createTerminal(projectId, projectPath, label, null);
        const cmd = `${command}\n`;
        // Wait for the shell prompt before sending the command
        const dataCleanup = window.api.onPtyData(termId, () => {
          dataCleanup();
          window.api.writePty(termId, cmd);
        });
        // Listen for exit to notify the bot
        const exitCleanup = window.api.onPtyExit(termId, (exitCode) => {
          exitCleanup();
          window.api.telegramAgentExited?.(label, exitCode);
        });
        // Switch to the project's terminal view
        setActiveProjectId(projectId);
        setActiveTab('terminal');
      } catch (err) {
        console.error('Failed to create Telegram agent terminal:', err);
      }
    });
    return () => cleanup?.();
  }, [terminalState]);

  const loadProjects = useCallback(async () => {
    const list = await window.api.listProjects();
    setProjects(list);

    // Attempt session restoration on first load
    if (!sessionRestoreAttempted.current && list.length > 0) {
      sessionRestoreAttempted.current = true;
      try {
        const restoredIds = await terminalState.loadAndRestoreSessions(list);
        if (restoredIds.size > 0) {
          setRestoredCount(restoredIds.size);
          setShowRestoreBanner(true);
          // Auto-hide the banner after 4 seconds
          setTimeout(() => setShowRestoreBanner(false), 4000);
        }
      } catch (err) {
        console.error('Session restore failed:', err);
      }
    }

    if (list.length > 0 && !activeProjectId) {
      setActiveProjectId(list[0].id);
    }
  }, [activeProjectId]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const handleAddProject = async (project) => {
    const newProject = await window.api.addProject(project);
    setProjects((prev) => [...prev, newProject]);
    setActiveProjectId(newProject.id);
    setShowAddModal(false);
  };

  const handleRemoveProject = async (id) => {
    await window.api.removeProject(id);
    // Also clear saved session for removed project
    await window.api.sessionClear(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    if (activeProjectId === id) {
      setActiveProjectId(projects.find((p) => p.id !== id)?.id || null);
    }
  };

  const activeProject = projects.find((p) => p.id === activeProjectId);

  // Fullscreen/distraction-free mode (Task 59)
  const [fullscreenMode, setFullscreenMode] = useState(false);

  const toggleFullscreen = useCallback(() => {
    setFullscreenMode(prev => {
      const newValue = !prev;
      if (newValue) {
        document.documentElement.classList.add('fullscreen-mode');
      } else {
        document.documentElement.classList.remove('fullscreen-mode');
      }
      return newValue;
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'b') {
        e.preventDefault();
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'p') {
        e.preventDefault();
        setShowCommandPalette((prev) => !prev);
      }
      // Quick project switching (Task 40)
      if ((e.ctrlKey || e.metaKey) && e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        const index = parseInt(e.key, 10) - 1;
        if (projects[index]) {
          setActiveProjectId(projects[index].id);
        }
      }
      // Fullscreen mode toggle (Task 59)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      }
      // Global search (Task 37)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'f') {
        e.preventDefault();
        setShowGlobalSearch(true);
      }
      // Clipboard history (Task 42)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'V') {
        e.preventDefault();
        setShowClipboardHistory((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [projects, toggleFullscreen]);

  return (
    <TerminalStateContext.Provider value={terminalState}>
      <div className="flex flex-col h-full">
        {/* Skip to content link for keyboard users */}
        <a href="#main-content" className="skip-to-content">
          Skip to main content
        </a>

        {/* Visually hidden live region for screen reader announcements */}
        <div
          id="sr-announcements"
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        />

        {/* Title bar drag region */}
        <div className="drag-region fixed top-0 left-0 right-0 h-8 z-50" aria-hidden="true" />

        <div className="flex flex-1 min-h-0">
          <Sidebar
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={setActiveProjectId}
            onAddProject={() => setShowAddModal(true)}
            onRemoveProject={handleRemoveProject}
            onSetActiveTab={setActiveTab}
          />

          <main id="main-content" className="flex-1 flex flex-col min-w-0 pt-8" role="main" aria-label="Project workspace">
            {/* Session restore banner */}
            {showRestoreBanner && (
              <div
                className="flex items-center justify-between px-4 py-2 text-sm border-b transition-all"
                style={{
                  backgroundColor: '#1c3a2a',
                  borderColor: '#2ea04370',
                  color: '#3fb950',
                }}
              >
                <span>
                  Restored {restoredCount} project session{restoredCount !== 1 ? 's' : ''} from previous workspace.
                </span>
                <button
                  onClick={() => setShowRestoreBanner(false)}
                  className="text-gray-400 hover:text-white transition ml-4"
                  aria-label="Dismiss restore notification"
                >
                  x
                </button>
              </div>
            )}

            {activeProject ? (
              <ProjectView project={activeProject} activeTab={activeTab} onSetActiveTab={setActiveTab} />
            ) : (
              <div className="flex-1 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <div className="text-6xl mb-4">&#9776;</div>
                  <p className="text-lg">Add a project to get started</p>
                  <button
                    onClick={() => setShowAddModal(true)}
                    className="mt-4 px-4 py-2 bg-accent text-white rounded hover:bg-accent-hover transition"
                  >
                    Add Project
                  </button>
                </div>
              </div>
            )}
          </main>

          <CommandPalette
            isOpen={showCommandPalette}
            onClose={() => setShowCommandPalette(false)}
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={setActiveProjectId}
            onSetActiveTab={setActiveTab}
            onCreateTerminal={terminalState.createTerminal}
            getProjectState={terminalState.getProjectState}
            onFocusTerminal={terminalState.focusTerminal}
          />

          <GlobalSearch
            isOpen={showGlobalSearch}
            onClose={() => setShowGlobalSearch(false)}
            projects={projects}
            onOpenFile={(projectId, filePath) => {
              setActiveProjectId(projectId);
              setActiveTab('files');
            }}
          />

          <ClipboardHistory
            isOpen={showClipboardHistory}
            onClose={() => setShowClipboardHistory(false)}
          />

          {showAddModal && (
            <AddProjectModal
              onAdd={handleAddProject}
              onClose={() => setShowAddModal(false)}
            />
          )}
        </div>
        <StatusBar
          activeProject={activeProject}
          projects={projects}
          terminalState={terminalState}
        />
      </div>
    </TerminalStateContext.Provider>
  );
}
