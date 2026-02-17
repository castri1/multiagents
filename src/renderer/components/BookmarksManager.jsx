import React, { useState, useEffect, useCallback } from 'react';

export default function BookmarksManager({ project, onRunCommand }) {
  const [bookmarks, setBookmarks] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCommand, setNewCommand] = useState('');
  const [newName, setNewName] = useState('');

  // Load bookmarks on mount
  useEffect(() => {
    if (project?.id) {
      loadBookmarks();
    }
  }, [project?.id]);

  const loadBookmarks = async () => {
    try {
      const commands = await window.api.getBookmarkedCommands(project.id);
      setBookmarks(commands || []);
    } catch (e) {
      console.error('Failed to load bookmarks:', e);
    }
  };

  const handleAddBookmark = async () => {
    if (!newCommand.trim()) return;
    
    const command = newCommand.trim();
    const name = newName.trim() || command.split(' ')[0];
    
    try {
      await window.api.addBookmarkedCommand(project.id, command, name);
      await loadBookmarks();
      setNewCommand('');
      setNewName('');
      setShowAddModal(false);
    } catch (e) {
      console.error('Failed to add bookmark:', e);
    }
  };

  const handleRemoveBookmark = async (command) => {
    try {
      await window.api.removeBookmarkedCommand(project.id, command);
      await loadBookmarks();
    } catch (e) {
      console.error('Failed to remove bookmark:', e);
    }
  };

  const handleRun = (command) => {
    if (onRunCommand) {
      onRunCommand(command);
    }
  };

  return (
    <div className="relative">
      {/* Bookmarks Dropdown */}
      <div className="group relative inline-block">
        <button
          className="px-2.5 py-1 rounded text-xs font-medium text-gray-400 border border-surface-3 hover:text-white hover:border-gray-500 transition flex items-center gap-1"
        >
          Bookmarks
          <span className="text-[8px]">▼</span>
          {bookmarks.length > 0 && (
            <span className="ml-1 px-1 py-0.5 bg-accent text-white rounded-full text-[8px] min-w-[14px]">
              {bookmarks.length}
            </span>
          )}
        </button>

        {/* Dropdown Menu */}
        <div className="absolute right-0 top-full mt-1 w-64 bg-surface-1 border border-surface-3 rounded shadow-lg z-50 py-1 hidden group-hover:block">
          <div className="px-3 py-1.5 text-[10px] font-semibold text-gray-500 uppercase tracking-wider border-b border-surface-3 flex justify-between items-center">
            <span>Bookmarked Commands</span>
            <button
              onClick={() => setShowAddModal(true)}
              className="text-accent hover:text-accent-hover text-xs"
            >
              + Add
            </button>
          </div>
          
          {bookmarks.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-600 text-center">
              No bookmarks yet
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto">
              {bookmarks.map((bookmark, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 px-3 py-2 hover:bg-surface-2 group/item"
                >
                  <button
                    onClick={() => handleRun(bookmark.command)}
                    className="flex-1 text-left text-xs text-gray-300 truncate hover:text-white"
                    title={bookmark.command}
                  >
                    <div className="font-medium">{bookmark.name}</div>
                    <div className="text-[10px] text-gray-500 truncate">{bookmark.command}</div>
                  </button>
                  <button
                    onClick={() => handleRemoveBookmark(bookmark.command)}
                    className="opacity-0 group-hover/item:opacity-100 text-gray-500 hover:text-danger text-xs px-1"
                    title="Remove bookmark"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Bookmark Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-surface-2 rounded-lg p-4 w-80 shadow-xl border border-surface-3">
            <h3 className="text-sm font-medium text-gray-200 mb-3">Add Bookmark</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-gray-500 block mb-1">Command</label>
                <input
                  type="text"
                  value={newCommand}
                  onChange={(e) => setNewCommand(e.target.value)}
                  placeholder="e.g., npm run dev"
                  className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddBookmark();
                    if (e.key === 'Escape') setShowAddModal(false);
                  }}
                />
              </div>
              <div>
                <label className="text-xs text-gray-500 block mb-1">Name (optional)</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Start Dev Server"
                  className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddBookmark();
                    if (e.key === 'Escape') setShowAddModal(false);
                  }}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-3 py-1.5 text-xs rounded bg-surface-3 text-gray-300 hover:bg-surface-1 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleAddBookmark}
                disabled={!newCommand.trim()}
                className="px-3 py-1.5 text-xs rounded bg-accent text-white hover:bg-accent-hover transition disabled:opacity-40"
              >
                Add Bookmark
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
