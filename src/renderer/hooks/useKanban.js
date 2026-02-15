import { useState, useEffect, useCallback } from 'react';

export function useKanban(projectPath) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [serverPort, setServerPort] = useState(null);

  useEffect(() => {
    if (!projectPath) return;

    let cancelled = false;

    async function init() {
      setLoading(true);
      const [fetchedTasks, port] = await Promise.all([
        window.api.kanbanGetTasks(projectPath),
        window.api.kanbanGetServerPort(),
      ]);
      if (!cancelled) {
        setTasks(fetchedTasks || []);
        setServerPort(port);
        setLoading(false);
      }

      // Start watching for updates
      window.api.kanbanWatch(projectPath);
    }

    init();

    // Subscribe to real-time updates
    const unsub = window.api.onKanbanUpdate(({ projectPath: updatedPath, tasks: updatedTasks }) => {
      if (updatedPath === projectPath && !cancelled) {
        setTasks(updatedTasks || []);
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [projectPath]);

  const moveTask = useCallback(
    async (taskId, newState) => {
      return window.api.kanbanMoveTask(projectPath, taskId, newState);
    },
    [projectPath]
  );

  const lockTask = useCallback(
    async (taskId, agent) => {
      return window.api.kanbanLockTask(projectPath, taskId, agent);
    },
    [projectPath]
  );

  const unlockTask = useCallback(
    async (taskId, agent) => {
      return window.api.kanbanUnlockTask(projectPath, taskId, agent);
    },
    [projectPath]
  );

  const updateTask = useCallback(
    async (taskId, updates) => {
      return window.api.kanbanUpdateTask(projectPath, taskId, updates);
    },
    [projectPath]
  );

  const createTask = useCallback(
    async (task) => {
      return window.api.kanbanCreateTask(projectPath, task);
    },
    [projectPath]
  );

  const deleteTask = useCallback(
    async (taskId) => {
      return window.api.kanbanDeleteTask(projectPath, taskId);
    },
    [projectPath]
  );

  return { tasks, loading, serverPort, moveTask, lockTask, unlockTask, updateTask, createTask, deleteTask };
}
