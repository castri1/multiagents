import React, { useState } from 'react';
import KanbanCard from './KanbanCard';

const COLUMN_STYLES = {
  pending: { badge: 'bg-gray-500/20 text-gray-400', dot: 'bg-gray-400' },
  'in-progress': { badge: 'bg-blue-500/20 text-blue-400', dot: 'bg-blue-400' },
  done: { badge: 'bg-green-500/20 text-green-400', dot: 'bg-green-400' },
  blocked: { badge: 'bg-red-500/20 text-red-400', dot: 'bg-red-400' },
};

export default function KanbanColumn({ state, label, tasks, onDrop, onUnlock, onEdit }) {
  const [dragOver, setDragOver] = useState(false);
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

  return (
    <div
      className={`flex flex-col min-w-0 flex-1 rounded-lg bg-surface-1 border transition ${
        dragOver ? 'border-blue-500 bg-blue-500/5' : 'border-surface-3'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Column header */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-surface-3">
        <span className={`w-2 h-2 rounded-full ${style.dot}`} />
        <h3 className="text-sm font-medium text-gray-300">{label}</h3>
        <span className={`text-xs px-1.5 py-0.5 rounded-full ${style.badge}`}>
          {tasks.length}
        </span>
      </div>

      {/* Card list */}
      <div className="p-2 space-y-2">
        {tasks.length === 0 && (
          <p className="text-xs text-gray-600 text-center py-4">No tasks</p>
        )}
        {tasks.map((task) => (
          <KanbanCard key={task.id} task={task} onUnlock={onUnlock} onEdit={onEdit} />
        ))}
      </div>
    </div>
  );
}
