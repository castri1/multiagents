import React, { useState, useEffect, useRef, useCallback } from 'react';

export default function BranchSelector({ projectPath, currentBranch, onBranchChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [stashPrompt, setStashPrompt] = useState(null);
  const [error, setError] = useState(null);
  const dropdownRef = useRef(null);
  const filterRef = useRef(null);

  const fetchBranches = useCallback(async () => {
    setLoading(true);
    try {
      const result = await window.api.gitBranches(projectPath);
      setBranches(result.branches || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [projectPath]);

  useEffect(() => {
    if (isOpen) {
      fetchBranches();
      setFilter('');
      setTimeout(() => filterRef.current?.focus(), 50);
    }
  }, [isOpen, fetchBranches]);

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
        setShowCreate(false);
        setConfirmDelete(null);
        setStashPrompt(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen]);

  const handleCheckout = useCallback(async (branchName) => {
    setError(null);
    // Check for uncommitted changes
    const status = await window.api.gitStatus(projectPath);
    if (status.files && status.files.length > 0) {
      setStashPrompt({ branchName });
      return;
    }
    const result = await window.api.gitCheckout(projectPath, branchName);
    if (result.success) {
      setIsOpen(false);
      onBranchChange?.();
    } else {
      setError(result.error);
    }
  }, [projectPath, onBranchChange]);

  const handleStashAndCheckout = useCallback(async (branchName) => {
    setError(null);
    const stashResult = await window.api.gitStash(projectPath);
    if (!stashResult.success) {
      setError(stashResult.error);
      return;
    }
    const result = await window.api.gitCheckout(projectPath, branchName);
    if (result.success) {
      setStashPrompt(null);
      setIsOpen(false);
      onBranchChange?.();
    } else {
      setError(result.error);
      // Try to pop stash back
      await window.api.gitStashPop(projectPath);
    }
  }, [projectPath, onBranchChange]);

  const handleForceCheckout = useCallback(async (branchName) => {
    setError(null);
    const result = await window.api.gitCheckout(projectPath, branchName, true);
    if (result.success) {
      setStashPrompt(null);
      setIsOpen(false);
      onBranchChange?.();
    } else {
      setError(result.error);
    }
  }, [projectPath, onBranchChange]);

  const handleCreateBranch = useCallback(async () => {
    if (!newBranchName.trim()) return;
    setError(null);
    const result = await window.api.gitCreateBranch(projectPath, newBranchName.trim());
    if (result.success) {
      setShowCreate(false);
      setNewBranchName('');
      setIsOpen(false);
      onBranchChange?.();
    } else {
      setError(result.error);
    }
  }, [projectPath, newBranchName, onBranchChange]);

  const handleDeleteBranch = useCallback(async (branchName) => {
    setError(null);
    const result = await window.api.gitDeleteBranch(projectPath, branchName);
    if (result.success) {
      setConfirmDelete(null);
      fetchBranches();
      onBranchChange?.();
    } else {
      setError(result.error);
    }
  }, [projectPath, fetchBranches, onBranchChange]);

  const localBranches = branches.filter((b) => !b.isRemote);
  const remoteBranches = branches.filter((b) => b.isRemote);

  const filteredLocal = filter
    ? localBranches.filter((b) => b.name.toLowerCase().includes(filter.toLowerCase()))
    : localBranches;
  const filteredRemote = filter
    ? remoteBranches.filter((b) => b.name.toLowerCase().includes(filter.toLowerCase()))
    : remoteBranches;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 text-sm hover:bg-surface-3 px-2 py-1 rounded transition"
      >
        <span className="text-accent">&#9741;</span>
        <span className="font-medium truncate max-w-[140px]">{currentBranch || 'HEAD'}</span>
        <span className="text-gray-500 text-[10px]">&#9660;</span>
      </button>

      {isOpen && (
        <div
          className="absolute top-full left-0 mt-1 w-72 rounded-lg shadow-xl overflow-hidden z-50"
          style={{ backgroundColor: '#1c2128', border: '1px solid #30363d' }}
        >
          {/* Filter input */}
          <div className="px-2 py-1.5 border-b" style={{ borderColor: '#30363d' }}>
            <input
              ref={filterRef}
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter branches..."
              className="w-full bg-transparent text-sm text-gray-200 focus:outline-none placeholder-gray-500 px-1"
            />
          </div>

          {/* Error */}
          {error && (
            <div className="px-3 py-1.5 text-xs text-danger bg-red-900/20 border-b" style={{ borderColor: '#30363d' }}>
              {error}
            </div>
          )}

          {/* Stash prompt */}
          {stashPrompt && (
            <div className="px-3 py-2 bg-yellow-900/20 border-b text-xs" style={{ borderColor: '#30363d' }}>
              <p className="text-warning mb-2">You have uncommitted changes.</p>
              <div className="flex gap-1.5">
                <button
                  onClick={() => handleStashAndCheckout(stashPrompt.branchName)}
                  className="px-2 py-1 bg-accent text-white rounded text-[10px] hover:bg-accent-hover transition"
                >
                  Stash & Switch
                </button>
                <button
                  onClick={() => handleForceCheckout(stashPrompt.branchName)}
                  className="px-2 py-1 bg-surface-3 text-gray-300 rounded text-[10px] hover:bg-surface-2 transition"
                >
                  Force
                </button>
                <button
                  onClick={() => setStashPrompt(null)}
                  className="px-2 py-1 text-gray-400 text-[10px] hover:text-white transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Branch list */}
          <div className="max-h-64 overflow-y-auto">
            {loading ? (
              <div className="px-3 py-4 text-center text-gray-500 text-xs">Loading...</div>
            ) : (
              <>
                {/* Local branches */}
                {filteredLocal.length > 0 && (
                  <div>
                    <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                      Local
                    </div>
                    {filteredLocal.map((branch) => (
                      <div
                        key={branch.name}
                        className={`flex items-center px-3 py-1 text-xs cursor-pointer transition group ${
                          branch.current ? 'bg-accent/10 text-white' : 'text-gray-300 hover:bg-surface-3'
                        }`}
                      >
                        <div
                          className="flex-1 truncate flex items-center gap-1.5"
                          onClick={() => !branch.current && handleCheckout(branch.name)}
                        >
                          {branch.current && <span className="text-accent text-[10px]">&#10003;</span>}
                          <span className="truncate">{branch.name}</span>
                          {branch.ahead > 0 && (
                            <span className="text-success text-[10px]">&uarr;{branch.ahead}</span>
                          )}
                          {branch.behind > 0 && (
                            <span className="text-danger text-[10px]">&darr;{branch.behind}</span>
                          )}
                        </div>
                        {!branch.current && (
                          <button
                            onClick={(e) => { e.stopPropagation(); setConfirmDelete(branch.name); }}
                            className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-danger transition text-[10px] ml-1"
                            title="Delete branch"
                          >
                            &#10005;
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Remote branches */}
                {filteredRemote.length > 0 && (
                  <div>
                    <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-gray-500 font-semibold">
                      Remote
                    </div>
                    {filteredRemote.map((branch) => (
                      <div
                        key={branch.name}
                        className="flex items-center px-3 py-1 text-xs text-gray-400 cursor-pointer hover:bg-surface-3 transition"
                        onClick={() => {
                          // Checkout remote branch as local tracking branch
                          const localName = branch.name.replace(/^remotes\/origin\//, '');
                          handleCheckout(localName);
                        }}
                      >
                        <span className="truncate">{branch.name}</span>
                      </div>
                    ))}
                  </div>
                )}

                {filteredLocal.length === 0 && filteredRemote.length === 0 && (
                  <div className="px-3 py-4 text-center text-gray-500 text-xs">No branches found</div>
                )}
              </>
            )}
          </div>

          {/* Delete confirmation */}
          {confirmDelete && (
            <div className="px-3 py-2 bg-red-900/20 border-t text-xs" style={{ borderColor: '#30363d' }}>
              <p className="text-danger mb-1.5">Delete <strong>{confirmDelete}</strong>?</p>
              <div className="flex gap-1.5">
                <button
                  onClick={() => handleDeleteBranch(confirmDelete)}
                  className="px-2 py-1 bg-danger text-white rounded text-[10px] hover:opacity-80 transition"
                >
                  Delete
                </button>
                <button
                  onClick={() => setConfirmDelete(null)}
                  className="px-2 py-1 text-gray-400 text-[10px] hover:text-white transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Create branch */}
          <div className="border-t px-2 py-1.5" style={{ borderColor: '#30363d' }}>
            {showCreate ? (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateBranch()}
                  placeholder="Branch name..."
                  className="flex-1 bg-transparent text-xs text-gray-200 focus:outline-none placeholder-gray-500 px-1"
                  autoFocus
                />
                <button
                  onClick={handleCreateBranch}
                  className="px-2 py-0.5 bg-accent text-white rounded text-[10px] hover:bg-accent-hover transition"
                >
                  Create
                </button>
                <button
                  onClick={() => { setShowCreate(false); setNewBranchName(''); }}
                  className="text-gray-400 text-[10px] hover:text-white transition"
                >
                  x
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowCreate(true)}
                className="w-full text-left text-xs text-gray-400 hover:text-white transition px-1 py-0.5"
              >
                + New branch
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
