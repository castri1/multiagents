import React, { useState, useEffect, useRef } from 'react';

const STATES = ['pending', 'in-progress', 'done', 'blocked'];
const PRIORITIES = ['High', 'Medium', 'Low'];

export default function TaskEditModal({ task, mode, onSave, onDelete, onClose }) {
  const isCreate = mode === 'create';
  const [title, setTitle] = useState(isCreate ? '' : task.title);
  const [description, setDescription] = useState(isCreate ? '' : task.description);
  const [state, setState] = useState(isCreate ? 'pending' : task.state);
  const [priority, setPriority] = useState(isCreate ? 'Medium' : task.priority);
  const [requirements, setRequirements] = useState(isCreate ? '' : task.requirements.join('\n'));
  const [files, setFiles] = useState(isCreate ? '' : task.files.join('\n'));
  const [dependencies, setDependencies] = useState(isCreate ? '' : (task.dependencies || []).join(', '));
  const backdropRef = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleBackdropClick = (e) => {
    if (e.target === backdropRef.current) onClose();
  };

  const handleSave = () => {
    const updates = {
      title: title.trim(),
      description: description.trim(),
      state,
      priority,
      requirements: requirements.split('\n').map((s) => s.trim()).filter(Boolean),
      files: files.split('\n').map((s) => s.trim()).filter(Boolean),
      dependencies: dependencies.split(',').map((s) => s.trim()).filter(Boolean),
    };
    onSave(isCreate ? null : task.id, updates);
  };

  const inputClass =
    'w-full bg-surface-2 border border-surface-3 rounded px-3 py-1.5 text-sm text-white focus:outline-none focus:border-accent';
  const labelClass = 'block text-xs font-medium text-gray-400 mb-1';

  return (
    <div
      ref={backdropRef}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
    >
      <div className="bg-surface-1 border border-surface-3 rounded-lg shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-surface-3">
          <h2 className="text-sm font-semibold text-white">
            {isCreate ? 'New Task' : `Edit Task ${task.id}`}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-300 transition text-lg leading-none"
          >
            &times;
          </button>
        </div>

        {/* Body — scrollable */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {/* Title */}
          <div>
            <label className={labelClass}>Title</label>
            <input
              className={inputClass}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {/* State + Priority row */}
          <div className="flex gap-3">
            <div className="flex-1">
              <label className={labelClass}>State</label>
              <select
                className={inputClass}
                value={state}
                onChange={(e) => setState(e.target.value)}
              >
                {STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1">
              <label className={labelClass}>Priority</label>
              <select
                className={inputClass}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className={labelClass}>Description</label>
            <textarea
              className={inputClass + ' resize-none'}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Requirements */}
          <div>
            <label className={labelClass}>Requirements (one per line)</label>
            <textarea
              className={inputClass + ' resize-none font-mono text-xs'}
              rows={4}
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
            />
          </div>

          {/* Files */}
          <div>
            <label className={labelClass}>Files to modify (one per line)</label>
            <textarea
              className={inputClass + ' resize-none font-mono text-xs'}
              rows={3}
              value={files}
              onChange={(e) => setFiles(e.target.value)}
            />
          </div>

          {/* Dependencies */}
          <div>
            <label className={labelClass}>Dependencies (comma-separated task IDs)</label>
            <input
              className={inputClass}
              value={dependencies}
              onChange={(e) => setDependencies(e.target.value)}
              placeholder="e.g. 1.1, 2.3"
            />
          </div>

          {/* Lock info (read-only) */}
          {!isCreate && task.lockedBy && (
            <div className="px-3 py-2 bg-yellow-500/10 rounded text-xs text-yellow-400">
              Locked by: {task.lockedBy}
            </div>
          )}

          {/* Phase (read-only) */}
          {!isCreate && <div className="text-xs text-gray-600">Phase: {task.phase}</div>}
        </div>

        {/* Footer */}
        <div className="flex justify-between px-4 py-3 border-t border-surface-3">
          <div>
            {!isCreate && onDelete && (
              <button
                onClick={() => { if (confirm('Delete this task?')) onDelete(task.id); }}
                className="px-3 py-1.5 text-sm text-red-400 hover:text-red-300 transition"
              >
                Delete
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-200 transition"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-1.5 text-sm bg-accent text-white rounded hover:opacity-90 transition"
            >
              {isCreate ? 'Create' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
