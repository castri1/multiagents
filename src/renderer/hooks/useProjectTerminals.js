import { useCallback, useEffect, useRef, useState } from 'react';

let termCounter = 0;

function defaultProjectState() {
  return {
    terminals: [],
    grid: {
      layout: 'single',
      panes: [],
      focusedPaneIndex: 0,
    },
  };
}

export default function useProjectTerminals() {
  const stateMapRef = useRef(new Map());
  const [revision, setRevision] = useState(0);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const bump = () => setRevision((r) => r + 1);

  const getProjectState = useCallback((projectId) => {
    if (!projectId) return defaultProjectState();
    if (!stateMapRef.current.has(projectId)) {
      stateMapRef.current.set(projectId, defaultProjectState());
    }
    return stateMapRef.current.get(projectId);
  }, []);

  const updateProjectState = useCallback((projectId, updater) => {
    const current = getProjectState(projectId);
    const next = updater(current);
    stateMapRef.current.set(projectId, next);
    bump();
  }, [getProjectState]);

  const createTerminal = useCallback(async (projectId, projectPath, name, command) => {
    termCounter++;
    const id = `term-${projectId}-${termCounter}-${Date.now()}`;
    const label = name || `Terminal ${termCounter}`;

    await window.api.createPty({
      id,
      cwd: projectPath,
      command: command || null,
      projectId,
    });

    updateProjectState(projectId, (state) => {
      const newTerminals = [...state.terminals, { id, name: label, command, cwd: projectPath }];
      const newGrid = { ...state.grid };
      const emptyIdx = newGrid.panes.findIndex((p) => p === null);
      if (emptyIdx !== -1) {
        newGrid.panes = [...newGrid.panes];
        newGrid.panes[emptyIdx] = id;
      } else if (newGrid.panes.length === 0) {
        newGrid.panes = [id];
      } else {
        // No empty pane - assign to focused pane
        newGrid.panes = [...newGrid.panes];
        newGrid.panes[newGrid.focusedPaneIndex] = id;
      }
      return { terminals: newTerminals, grid: newGrid };
    });

    return id;
  }, [updateProjectState]);

  const closeTerminal = useCallback(async (projectId, terminalId) => {
    await window.api.killPty(terminalId);
    updateProjectState(projectId, (state) => {
      const newTerminals = state.terminals.filter((t) => t.id !== terminalId);
      const newGrid = { ...state.grid };
      newGrid.panes = newGrid.panes.map((p) => {
        if (p !== terminalId) return p;
        const inPanes = new Set(newGrid.panes.filter((x) => x !== terminalId));
        const replacement = newTerminals.find((t) => !inPanes.has(t.id));
        return replacement ? replacement.id : null;
      });
      if (newGrid.focusedPaneIndex >= newGrid.panes.length) {
        newGrid.focusedPaneIndex = Math.max(0, newGrid.panes.length - 1);
      }
      return { terminals: newTerminals, grid: newGrid };
    });
  }, [updateProjectState]);

  const renameTerminal = useCallback((projectId, terminalId, newName) => {
    updateProjectState(projectId, (state) => ({
      ...state,
      terminals: state.terminals.map((t) =>
        t.id === terminalId ? { ...t, name: newName } : t
      ),
    }));
  }, [updateProjectState]);

  const setLayout = useCallback((projectId, layout) => {
    updateProjectState(projectId, (state) => {
      const newGrid = { ...state.grid, layout };
      const needed = layout === 'quad' ? 4 : layout === 'single' ? 1 : 2;
      while (newGrid.panes.length < needed) {
        const inPanes = new Set(newGrid.panes.filter(Boolean));
        const available = state.terminals.find((t) => !inPanes.has(t.id));
        newGrid.panes = [...newGrid.panes, available ? available.id : null];
      }
      if (newGrid.panes.length > needed) {
        newGrid.panes = newGrid.panes.slice(0, needed);
      }
      newGrid.focusedPaneIndex = Math.min(newGrid.focusedPaneIndex, needed - 1);
      return { ...state, grid: newGrid };
    });
  }, [updateProjectState]);

  const setPaneTerminal = useCallback((projectId, paneIndex, terminalId) => {
    updateProjectState(projectId, (state) => {
      const newPanes = [...state.grid.panes];
      newPanes[paneIndex] = terminalId;
      return { ...state, grid: { ...state.grid, panes: newPanes } };
    });
  }, [updateProjectState]);

  const focusPane = useCallback((projectId, paneIndex) => {
    updateProjectState(projectId, (state) => ({
      ...state,
      grid: { ...state.grid, focusedPaneIndex: paneIndex },
    }));
  }, [updateProjectState]);

  const focusTerminal = useCallback((projectId, terminalId) => {
    const state = getProjectState(projectId);
    const paneIdx = state.grid.panes.indexOf(terminalId);
    if (paneIdx !== -1) {
      focusPane(projectId, paneIdx);
    } else {
      updateProjectState(projectId, (s) => {
        const newPanes = [...s.grid.panes];
        newPanes[s.grid.focusedPaneIndex] = terminalId;
        return { ...s, grid: { ...s.grid, panes: newPanes } };
      });
    }
  }, [getProjectState, focusPane, updateProjectState]);

  const getAllProjectStates = useCallback(() => {
    return stateMapRef.current;
  }, []);

  /**
   * Serialize all project terminal states for persistence.
   * Returns a plain object suitable for JSON storage.
   */
  const serializeAllStates = useCallback(() => {
    const result = {};
    for (const [projectId, state] of stateMapRef.current.entries()) {
      if (state.terminals.length === 0) continue;
      result[projectId] = {
        terminals: state.terminals.map((t) => ({
          name: t.name,
          command: t.command || null,
          cwd: t.cwd || null,
        })),
        grid: {
          layout: state.grid.layout,
          paneIndices: state.grid.panes.map((paneId) => {
            if (!paneId) return null;
            const idx = state.terminals.findIndex((t) => t.id === paneId);
            return idx !== -1 ? idx : null;
          }),
          focusedPaneIndex: state.grid.focusedPaneIndex,
        },
      };
    }
    return result;
  }, []);

  /**
   * Save all terminal states to persistent storage.
   */
  const saveSession = useCallback(async () => {
    const allStates = serializeAllStates();
    if (Object.keys(allStates).length > 0) {
      await window.api.sessionSaveAll(allStates);
    }
  }, [serializeAllStates]);

  /**
   * Restore terminal sessions for a specific project from saved state.
   * Creates new PTY processes for each saved terminal.
   */
  const restoreProject = useCallback(async (projectId, projectPath, savedState) => {
    if (!savedState || !savedState.terminals || savedState.terminals.length === 0) {
      return false;
    }

    const newTerminals = [];
    const idMap = [];

    for (const saved of savedState.terminals) {
      termCounter++;
      const id = `term-${projectId}-${termCounter}-${Date.now()}`;
      const label = saved.name || `Terminal ${termCounter}`;

      // Validate the saved cwd; fall back to project path if stale
      let cwd = projectPath;
      if (saved.cwd) {
        const isValid = await window.api.sessionValidatePath(saved.cwd);
        if (isValid) {
          cwd = saved.cwd;
        }
      }

      await window.api.createPty({
        id,
        cwd,
        command: saved.command || null,
      });

      newTerminals.push({ id, name: label, command: saved.command || null, cwd });
      idMap.push(id);
    }

    // Restore grid layout
    const gridLayout = savedState.grid ? savedState.grid.layout : 'single';
    const paneIndices = savedState.grid ? (savedState.grid.paneIndices || []) : [];
    const panes = paneIndices.map((idx) => {
      if (idx === null || idx === undefined || idx >= idMap.length) return null;
      return idMap[idx];
    });

    // Ensure at least one pane
    if (panes.length === 0 && newTerminals.length > 0) {
      panes.push(newTerminals[0].id);
    }

    const focusedPaneIndex = savedState.grid
      ? Math.min(savedState.grid.focusedPaneIndex || 0, Math.max(panes.length - 1, 0))
      : 0;

    stateMapRef.current.set(projectId, {
      terminals: newTerminals,
      grid: {
        layout: gridLayout,
        panes,
        focusedPaneIndex,
      },
    });
    bump();

    return true;
  }, []);

  /**
   * Load saved sessions and restore them for given projects.
   * Returns the set of project IDs that were successfully restored.
   */
  const loadAndRestoreSessions = useCallback(async (projects) => {
    try {
      const allSaved = await window.api.sessionLoadAll();
      const restoredIds = new Set();

      for (const project of projects) {
        const saved = allSaved[project.id];
        if (saved && saved.terminals && saved.terminals.length > 0) {
          const success = await restoreProject(project.id, project.path, saved);
          if (success) {
            restoredIds.add(project.id);
          }
        }
      }

      setSessionLoaded(true);
      return restoredIds;
    } catch (err) {
      console.error('Failed to restore sessions:', err);
      setSessionLoaded(true);
      return new Set();
    }
  }, [restoreProject]);

  // Listen for app quit to save session
  useEffect(() => {
    const cleanup = window.api.onBeforeQuit(() => {
      const allStates = serializeAllStates();
      if (Object.keys(allStates).length > 0) {
        window.api.sessionSaveAll(allStates);
      }
    });
    return cleanup;
  }, [serializeAllStates]);

  return {
    revision,
    sessionLoaded,
    getProjectState,
    createTerminal,
    closeTerminal,
    renameTerminal,
    setLayout,
    setPaneTerminal,
    focusPane,
    focusTerminal,
    getAllProjectStates,
    serializeAllStates,
    saveSession,
    loadAndRestoreSessions,
  };
}
