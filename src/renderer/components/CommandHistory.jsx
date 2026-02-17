import React, { useState, useEffect, useCallback } from 'react';

export default function CommandHistory({ project, onRunCommand }) {
  const [commands, setCommands] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showModal, setShowModal] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!project?.id) return;
    try {
      const history = await window.api.getProjectCommandHistory(project.id);
      setCommands(history || []);
    } catch (e) {
      console.error('Failed to load command history:', e);
    }
  }, [project?.id]);

  useEffect(() => {
    if (showModal) {
      loadHistory();
    }
  }, [showModal, loadHistory]);

  const filteredCommands = searchQuery.trim()
    ? commands.filter((cmd) =>
        cmd.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : commands;

  const handleRun = (command) => {
    if (onRunCommand) {
      onRunCommand(command);
    }
    setShowModal(false);
    setSearchQuery('');
  };

  return (
    <>
      <button
        onClick={() => setShowModal(true)}
        className="px-2.5 py-1 rounded text-xs font-medium text-gray-400 border border-surface-3 hover:text-white hover:border-gray-500 transition"
        title="Command History"
      >
        History
      </button>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-surface-1 border border-surface-3 rounded-lg shadow-xl w-[500px] max-h-[70vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-surface-3">
              <h3 className="text-sm font-semibold text-white mb-2">Command History</h3>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search commands..."
                className="w-full px-3 py-2 bg-surface-0 border border-surface-3 rounded text-sm text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                autoFocus
              />
            </div>

            <div className="flex-1 overflow-y-auto py-2">
              {filteredCommands.length === 0 ? (
                <div className="px-4 py-8 text-center text-gray-500 text-sm">
                  {searchQuery ? 'No matching commands' : 'No commands in history'}
                </div>
              ) : (
                filteredCommands.map((command, index) => (
                  <button
                    key={index}
                    onClick={() => handleRun(command)}
                    className="w-full px-4 py-2 text-left text-sm text-gray-300 hover:bg-surface-2 hover:text-white transition flex items-center gap-2"
                  >
                    <span className="text-gray-500 font-mono text-xs">{index + 1}.</span>
                    <span className="font-mono truncate">{command}</span>
                  </button>
                ))
              )}
            </div>

            <div className="px-4 py-3 border-t border-surface-3 text-xs text-gray-500 flex justify-between">
              <span>Press Enter to run</span>
              <span>Esc to close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
