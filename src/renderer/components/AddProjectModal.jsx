import React, { useState } from 'react';

export default function AddProjectModal({ onAdd, onClose }) {
  const [name, setName] = useState('');
  const [path, setPath] = useState('');

  const handlePickFolder = async () => {
    const folder = await window.api.pickFolder();
    if (folder) {
      setPath(folder);
      if (!name) {
        // Auto-fill name from folder name
        const parts = folder.split('/');
        setName(parts[parts.length - 1]);
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (name && path) {
      onAdd({ name, path });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onClose}>
      <div
        className="bg-surface-1 border border-surface-3 rounded-lg shadow-2xl w-[450px] p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold mb-4">Add Project</h2>
        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label className="block text-sm text-gray-400 mb-1">Project Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My Project"
              className="w-full px-3 py-2 bg-surface-0 border border-surface-3 rounded text-sm text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              autoFocus
            />
          </div>
          <div className="mb-6">
            <label className="block text-sm text-gray-400 mb-1">Folder Path</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={path}
                onChange={(e) => setPath(e.target.value)}
                placeholder="/path/to/project"
                className="flex-1 px-3 py-2 bg-surface-0 border border-surface-3 rounded text-sm text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              />
              <button
                type="button"
                onClick={handlePickFolder}
                className="px-3 py-2 bg-surface-2 border border-surface-3 rounded text-sm hover:bg-surface-3 transition"
              >
                Browse
              </button>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm text-gray-400 hover:text-white transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name || !path}
              className="px-4 py-2 text-sm bg-accent text-white rounded hover:bg-accent-hover transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Add
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
