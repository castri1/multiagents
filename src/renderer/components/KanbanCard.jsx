import React from 'react';

const PRIORITY_COLORS = {
  High: 'border-red-500',
  Medium: 'border-orange-400',
  Low: 'border-gray-500',
};

export default function KanbanCard({ task, onUnlock, onEdit, onStartAgent }) {
  const handleDragStart = (e) => {
    e.dataTransfer.setData('text/plain', task.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const borderColor = PRIORITY_COLORS[task.priority] || PRIORITY_COLORS.Medium;

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onClick={() => onEdit && onEdit(task)}
      className={`bg-surface-2 rounded border-l-4 ${borderColor} p-3 cursor-pointer hover:bg-surface-3 transition select-none`}
      role="article"
      aria-label={`Task ${task.id}: ${task.title}, priority ${task.priority}${task.lockedBy ? `, locked by ${task.lockedBy}` : ''}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (onEdit) onEdit(task);
        }
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-xs text-gray-500 font-mono">{task.id}</span>
        <span
          className={`text-xs px-1.5 py-0.5 rounded ${
            task.priority === 'High'
              ? 'bg-red-500/20 text-red-400'
              : task.priority === 'Medium'
                ? 'bg-orange-500/20 text-orange-400'
                : 'bg-gray-500/20 text-gray-400'
          }`}
        >
          {task.priority}
        </span>
      </div>

      {/* Title */}
      <h4 className="text-sm font-medium text-white mb-1 leading-tight">{task.title}</h4>

      {/* Description (2 lines) */}
      <p className="text-xs text-gray-400 line-clamp-2">{task.description}</p>

      {/* Lock indicator */}
      {task.lockedBy && (
        <div className="flex items-center gap-1.5 mt-2 px-2 py-1 bg-yellow-500/10 rounded text-xs text-yellow-400">
          <svg className="w-3 h-3 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
              clipRule="evenodd"
            />
          </svg>
          <span className="truncate">{task.lockedBy}</span>
          {onUnlock && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onUnlock(task.id, task.lockedBy);
              }}
              className="ml-auto text-yellow-500 hover:text-yellow-300 text-xs"
              title="Force unlock"
              aria-label={`Force unlock task ${task.id}`}
            >
              &times;
            </button>
          )}
        </div>
      )}

      {/* Dependencies */}
      {task.dependencies && task.dependencies.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {task.dependencies.map((dep) => (
            <span key={dep} className="text-xs bg-surface-1 text-gray-500 px-1.5 py-0.5 rounded">
              &rarr; {dep}
            </span>
          ))}
        </div>
      )}

      {/* Start Agent button — only for pending tasks */}
      {task.state === 'pending' && onStartAgent && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onStartAgent(task);
          }}
          className="mt-2 w-full flex items-center justify-center gap-1.5 px-2 py-1 text-xs bg-accent/20 text-accent rounded hover:bg-accent/30 transition"
          title="Start an agent on this task"
          aria-label={`Start agent on task ${task.id}`}
        >
          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
          </svg>
          Start Agent
        </button>
      )}
    </div>
  );
}
