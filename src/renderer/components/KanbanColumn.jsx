import React, { useState } from 'react';
import KanbanCard from './KanbanCard';

const COLUMN_STYLES = {
  pending: { badge: 'bg-gray-500/20 text-gray-400', dot: 'bg-gray-400' },
  'in-progress': { badge: 'bg-blue-500/20 text-blue-400', dot: 'bg-blue-400' },
  done: { badge: 'bg-green-500/20 text-green-400', dot: 'bg-green-400' },
  blocked: { badge: 'bg-red-500/20 text-red-400', dot: 'bg-red-400' },
};

export default function KanbanColumn({ state, label, tasks, onDrop, onUnlock, onEdit, onStartAgent, onClearDone }) {
  const [dragOver, setDragOver] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const style = COLUMN_STYLES[state] || COLUMN_STYLES.pending;

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const taskId = e.dataTransfer.getData('text/plain');
    if (taskId) onDrop(taskId, state);
  };

  const handleClearClick = () => {
    setShowClearConfirm(true);
  };

  const handleConfirmClear = () => {
    setShowClearConfirm(false);
    if (onClearDone) onClearDone();
  };

  const handleCancelClear = () => {
    setShowClearConfirm(false);
  };

  return (
    <div
      className={`flex flex-col min-w-0 flex-1 rounded-lg bg-surface-1 border transition ${
        dragOver ? 'border-blue-500 bg-blue-500/5' : 'border-surface-3'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      role="region"
      aria-label={`Column: ${label}`}
    >
      {/* Column header */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-surface-3">
        <span className={`w-2 h-2 rounded-full ${style.dot}`} />
        <h3 className="text-sm font-medium text-gray-300">{label}</h3>
        <span className={`text-xs px-1.5 py-0.5 rounded-full ${style.badge}`}>
          {tasks.length}
        </span>
        {/* Clear Done button (Task 23) — only shown for the done column */}
        {onClearDone && tasks.length > 0 && (
          <button
            onClick={handleClearClick}
            className="ml-auto px-2 py-0.5 text-[10px] text-gray-400 hover:text-red-400 hover:bg-red-500/10 border border-transparent hover:border-red-500/30 rounded transition"
            title="Clear all done tasks"
            aria-label="Clear all done tasks"
          >
            Clear
          </button>
        )}
      </div>

      {/* Confirmation dialog (Task 23) */}
      {showClearConfirm && (
        <div className="mx-2 mt-2 p-2.5 rounded-md border border-red-500/30 bg-red-500/5">
          <p className="text-xs text-gray-300 mb-2">
            Delete all {tasks.length} done task{tasks.length !== 1 ? 's' : ''}? This cannot be undone.
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleConfirmClear}
              className="px-2.5 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition"
            >
              Delete All
            </button>
            <button
              onClick={handleCancelClear}
              className="px-2.5 py-1 text-xs text-gray-400 bg-surface-2 border border-surface-3 rounded hover:bg-surface-3 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Card list */}
      <div className="p-2 space-y-2">
        {tasks.length === 0 && !showClearConfirm && (
          <p className="text-xs text-gray-600 text-center py-4">No tasks</p>
        )}
        {tasks.map((task) => (
          <KanbanCard key={task.id} task={task} onUnlock={onUnlock} onEdit={onEdit} onStartAgent={onStartAgent} />
        ))}
      </div>
    </div>
  );
}
