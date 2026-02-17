import React, { useState, useEffect, useCallback } from 'react';

export default function StashManager({ projectPath, onStashChange }) {
  const [stashes, setStashes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showStashModal, setShowStashModal] = useState(false);
  const [stashMessage, setStashMessage] = useState('');
  const [toast, setToast] = useState(null);

  const loadStashes = useCallback(async () => {
    if (!projectPath) return;
    try {
      const result = await window.api.gitStashList(projectPath);
      if (result.success) {
        setStashes(result.stashes || []);
      }
    } catch (e) {
      console.error('Failed to load stashes:', e);
    }
  }, [projectPath]);

  useEffect(() => {
    loadStashes();
    const interval = setInterval(loadStashes, 5000);
    return () => clearInterval(interval);
  }, [loadStashes]);

  const showToastMessage = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleStash = async () => {
    if (!stashMessage.trim()) return;
    setLoading(true);
    try {
      const result = await window.api.gitStashPushWithMessage(projectPath, stashMessage.trim());
      if (result.success) {
        showToastMessage('Changes stashed');
        setShowStashModal(false);
        setStashMessage('');
        await loadStashes();
        if (onStashChange) onStashChange();
      } else {
        showToastMessage(result.error || 'Failed to stash', 'error');
      }
    } catch (e) {
      showToastMessage(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async (index) => {
    setLoading(true);
    try {
      const result = await window.api.gitStashApply(projectPath, index);
      if (result.success) {
        showToastMessage('Stash applied');
        if (onStashChange) onStashChange();
      } else {
        showToastMessage(result.error || 'Failed to apply stash', 'error');
      }
    } catch (e) {
      showToastMessage(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handlePop = async () => {
    setLoading(true);
    try {
      const result = await window.api.gitStashPop(projectPath);
      if (result.success) {
        showToastMessage('Stash popped');
        await loadStashes();
        if (onStashChange) onStashChange();
      } else {
        showToastMessage(result.error || 'Failed to pop stash', 'error');
      }
    } catch (e) {
      showToastMessage(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDrop = async (index) => {
    if (!confirm('Are you sure you want to drop this stash?')) return;
    setLoading(true);
    try {
      const result = await window.api.gitStashDrop(projectPath, index);
      if (result.success) {
        showToastMessage('Stash dropped');
        await loadStashes();
      } else {
        showToastMessage(result.error || 'Failed to drop stash', 'error');
      }
    } catch (e) {
      showToastMessage(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border-t border-surface-3">
      {toast && (
        <div className={`fixed bottom-4 right-4 px-4 py-2 rounded shadow-lg text-sm z-50 ${
          toast.type === 'error' ? 'bg-red-600' : 'bg-green-600'
        } text-white`}>
          {toast.message}
        </div>
      )}

      <div className="px-3 py-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold text-gray-400 uppercase">
          Stashes ({stashes.length})
        </h3>
        <div className="flex gap-1">
          {stashes.length > 0 && (
            <button
              onClick={handlePop}
              disabled={loading}
              className="text-[10px] px-2 py-1 rounded bg-surface-3 text-gray-300 hover:bg-surface-2 hover:text-white transition disabled:opacity-50"
              title="Pop latest stash"
            >
              Pop
            </button>
          )}
          <button
            onClick={() => setShowStashModal(true)}
            disabled={loading}
            className="text-[10px] px-2 py-1 rounded bg-accent text-white hover:bg-accent-hover transition disabled:opacity-50"
          >
            Stash
          </button>
        </div>
      </div>

      {stashes.length === 0 ? (
        <p className="px-3 pb-2 text-xs text-gray-600">No stashes</p>
      ) : (
        <div className="px-3 pb-2 space-y-1 max-h-32 overflow-y-auto">
          {stashes.map((stash) => (
            <div
              key={stash.index}
              className="flex items-center gap-2 px-2 py-1.5 rounded bg-surface-1 group"
            >
              <div className="flex-1 min-w-0">
                <div className="text-xs text-gray-300 truncate" title={stash.message}>
                  stash@&#123;{stash.index}&#125;: {stash.message}
                </div>
                <div className="text-[10px] text-gray-500">
                  {stash.hash} • {new Date(stash.date).toLocaleDateString()}
                </div>
              </div>
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition">
                <button
                  onClick={() => handleApply(stash.index)}
                  disabled={loading}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-surface-3 text-gray-300 hover:text-white transition disabled:opacity-50"
                  title="Apply"
                >
                  Apply
                </button>
                <button
                  onClick={() => handleDrop(stash.index)}
                  disabled={loading}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-red-900/40 text-red-400 hover:bg-red-900/60 transition disabled:opacity-50"
                  title="Drop"
                >
                  Drop
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Stash Modal */}
      {showStashModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-surface-2 rounded-lg p-4 w-80 shadow-xl border border-surface-3">
            <h3 className="text-sm font-medium text-gray-200 mb-3">Create Stash</h3>
            <input
              type="text"
              value={stashMessage}
              onChange={(e) => setStashMessage(e.target.value)}
              placeholder="Stash message..."
              className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent mb-3"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleStash();
                if (e.key === 'Escape') setShowStashModal(false);
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowStashModal(false)}
                className="px-3 py-1.5 text-xs rounded bg-surface-3 text-gray-300 hover:bg-surface-1 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleStash}
                disabled={!stashMessage.trim() || loading}
                className="px-3 py-1.5 text-xs rounded bg-accent text-white hover:bg-accent-hover transition disabled:opacity-40"
              >
                {loading ? 'Stashing...' : 'Stash Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
