import React, { useMemo, useState, useCallback } from 'react';
import { useKanban } from '../hooks/useKanban';
import { useTerminalState } from '../contexts/TerminalStateContext';
import KanbanColumn from './KanbanColumn';
import TaskEditModal from './TaskEditModal';
import GeneratePlanModal from './GeneratePlanModal';

const COLUMNS = [
  { state: 'pending', label: 'Pending' },
  { state: 'in-progress', label: 'In Progress' },
  { state: 'done', label: 'Done' },
  { state: 'blocked', label: 'Blocked' },
];

export default function KanbanBoard({ project, onSwitchToTerminal }) {
  const { tasks, loading, serverPort, moveTask, unlockTask, updateTask, createTask, deleteTask } = useKanban(project.path);
  const { createTerminal } = useTerminalState();
  const [editingTask, setEditingTask] = useState(null);
  const [creatingTask, setCreatingTask] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);

  const grouped = useMemo(() => {
    const groups = {};
    for (const col of COLUMNS) {
      groups[col.state] = [];
    }
    for (const task of tasks) {
      const key = groups[task.state] ? task.state : 'pending';
      groups[key].push(task);
    }
    for (const key of Object.keys(groups)) {
      groups[key].sort((a, b) => parseFloat(a.id) - parseFloat(b.id));
    }
    return groups;
  }, [tasks]);

  const handleDrop = async (taskId, newState) => {
    const result = await moveTask(taskId, newState);
    if (!result.success) {
      console.warn('Move failed:', result.error);
    }
  };

  const handleUnlock = async (taskId, agent) => {
    await unlockTask(taskId, agent);
  };

  const handleEdit = useCallback((task) => {
    setEditingTask(task);
  }, []);

  const handleSave = useCallback(async (taskId, updates) => {
    const result = await updateTask(taskId, updates);
    if (result.success) {
      setEditingTask(null);
    } else {
      console.warn('Update failed:', result.error);
    }
  }, [updateTask]);

  const handleCreate = useCallback(async (_, taskData) => {
    const result = await createTask(taskData);
    if (result.success) {
      setCreatingTask(false);
    } else {
      console.warn('Create failed:', result.error);
    }
  }, [createTask]);

  const handleDelete = useCallback(async (taskId) => {
    const result = await deleteTask(taskId);
    if (result.success) {
      setEditingTask(null);
    } else {
      console.warn('Delete failed:', result.error);
    }
  }, [deleteTask]);

  // Clear all done tasks (Task 23)
  const handleClearDone = useCallback(async () => {
    const doneTasks = grouped['done'] || [];
    if (doneTasks.length === 0) return;
    // Delete all done tasks in parallel
    const results = await Promise.all(
      doneTasks.map((task) => deleteTask(task.id))
    );
    const failures = results.filter((r) => !r.success);
    if (failures.length > 0) {
      console.warn(`Failed to delete ${failures.length} task(s)`);
    }
  }, [grouped, deleteTask]);

  const handleStartAgent = useCallback(async (task) => {
    try {
      const { promptFile } = await window.api.writeTaskPrompt(project.path, task);
      const termId = await createTerminal(project.id, project.path, `Agent: Task ${task.id}`, null);
      const cmd = `claude -p "$(cat '${promptFile}')"\n`;
      // Wait for the shell prompt before sending the command
      const cleanup = window.api.onPtyData(termId, () => {
        cleanup();
        window.api.writePty(termId, cmd);
      });
      if (onSwitchToTerminal) onSwitchToTerminal();
    } catch (err) {
      console.error('Failed to start agent:', err);
    }
  }, [project, createTerminal, onSwitchToTerminal]);

  const handleGeneratePlan = useCallback(async ({ agentId, command, description }) => {
    setShowPlanModal(false);
    try {
      const { promptFile } = await window.api.writePlanPrompt(project.path, description);
      const agentLabel = agentId === 'custom' ? 'Agent' : agentId.charAt(0).toUpperCase() + agentId.slice(1);
      const termId = await createTerminal(project.id, project.path, `Plan: ${agentLabel}`, null);
      const cmd = `${command} "$(cat '${promptFile}')"\n`;
      // Wait for the shell prompt before sending the command
      const cleanup = window.api.onPtyData(termId, () => {
        cleanup();
        window.api.writePty(termId, cmd);
      });
      if (onSwitchToTerminal) onSwitchToTerminal();
    } catch (err) {
      console.error('Failed to generate plan:', err);
    }
  }, [project, createTerminal, onSwitchToTerminal]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-500 text-sm">
        Loading tasks...
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-gray-500 gap-3">
        <p className="text-sm">No tasks yet. Create one or generate a plan.</p>
        <div className="flex gap-2">
          <button
            onClick={() => setCreatingTask(true)}
            className="px-4 py-1.5 text-sm bg-accent text-white rounded hover:opacity-90 transition"
          >
            + New Task
          </button>
          <button
            onClick={() => setShowPlanModal(true)}
            className="px-4 py-1.5 text-sm bg-surface-2 border border-surface-3 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Generate Plan
          </button>
        </div>
        {creatingTask && (
          <TaskEditModal
            mode="create"
            onSave={handleCreate}
            onClose={() => setCreatingTask(false)}
          />
        )}
        {showPlanModal && (
          <GeneratePlanModal
            projectPath={project.path}
            onGenerate={handleGeneratePlan}
            onClose={() => setShowPlanModal(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-surface-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-surface-3 bg-surface-1 flex-shrink-0">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-medium text-gray-300">
            {tasks.length} task{tasks.length !== 1 ? 's' : ''}
          </h3>
          <button
            onClick={() => setCreatingTask(true)}
            className="px-2 py-0.5 text-xs bg-accent text-white rounded hover:opacity-90 transition"
            title="Create task"
          >
            +
          </button>
          <button
            onClick={() => setShowPlanModal(true)}
            className="px-2 py-0.5 text-xs bg-surface-2 border border-surface-3 text-gray-300 rounded hover:bg-surface-3 transition"
            title="Generate plan with AI agent"
          >
            Generate Plan
          </button>
        </div>
        {serverPort && (
          <span className="text-xs text-gray-500 font-mono">
            Agent API: localhost:{serverPort}
          </span>
        )}
      </div>

      {/* Board — scrollable */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden min-h-0" role="region" aria-label="Task board">
        <div className="flex gap-3 p-3">
          {COLUMNS.map((col) => (
            <KanbanColumn
              key={col.state}
              state={col.state}
              label={col.label}
              tasks={grouped[col.state] || []}
              onDrop={handleDrop}
              onUnlock={handleUnlock}
              onEdit={handleEdit}
              onStartAgent={handleStartAgent}
              onClearDone={col.state === 'done' ? handleClearDone : undefined}
            />
          ))}
        </div>
      </div>

      {/* Edit modal */}
      {editingTask && (
        <TaskEditModal
          task={editingTask}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setEditingTask(null)}
        />
      )}

      {/* Create modal */}
      {creatingTask && (
        <TaskEditModal
          mode="create"
          onSave={handleCreate}
          onClose={() => setCreatingTask(false)}
        />
      )}

      {/* Generate Plan modal */}
      {showPlanModal && (
        <GeneratePlanModal
          projectPath={project.path}
          onGenerate={handleGeneratePlan}
          onClose={() => setShowPlanModal(false)}
        />
      )}
    </div>
  );
}
