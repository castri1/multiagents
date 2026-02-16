import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import ProjectView from './components/ProjectView';
import AddProjectModal from './components/AddProjectModal';
import CommandPalette from './components/CommandPalette';
import TerminalStateContext from './contexts/TerminalStateContext';
import useProjectTerminals from './hooks/useProjectTerminals';

export default function App() {
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [activeTab, setActiveTab] = useState('terminal');
  const [showRestoreBanner, setShowRestoreBanner] = useState(false);
  const [restoredCount, setRestoredCount] = useState(0);
  const sessionRestoreAttempted = useRef(false);

  const terminalState = useProjectTerminals();

  // Apply saved theme on load
  useEffect(() => {
    window.api.getTheme?.().then((theme) => {
      if (theme) document.documentElement.setAttribute('data-theme', theme);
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
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <TerminalStateContext.Provider value={terminalState}>
      <div className="flex h-full">
        {/* Title bar drag region */}
        <div className="drag-region fixed top-0 left-0 right-0 h-8 z-50" />

        <Sidebar
          projects={projects}
          activeProjectId={activeProjectId}
          onSelectProject={setActiveProjectId}
          onAddProject={() => setShowAddModal(true)}
          onRemoveProject={handleRemoveProject}
          onSetActiveTab={setActiveTab}
        />

        <main className="flex-1 flex flex-col min-w-0 pt-8">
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

        {showAddModal && (
          <AddProjectModal
            onAdd={handleAddProject}
            onClose={() => setShowAddModal(false)}
          />
        )}
      </div>
    </TerminalStateContext.Provider>
  );
}
