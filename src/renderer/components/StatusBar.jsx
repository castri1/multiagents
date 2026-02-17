import React, { useState, useEffect } from 'react';

export default function StatusBar({ activeProject, projects, terminalState }) {
  const [time, setTime] = useState(new Date());
  const [gitBranch, setGitBranch] = useState(null);

  // Update clock
  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  // Get git branch for active project
  useEffect(() => {
    if (!activeProject?.path) {
      setGitBranch(null);
      return;
    }
    const fetchBranch = async () => {
      try {
        const result = await window.api.gitStatus(activeProject.path);
        if (result.isRepo) {
          setGitBranch(result.current);
        } else {
          setGitBranch(null);
        }
      } catch {
        setGitBranch(null);
      }
    };
    fetchBranch();
    const interval = setInterval(fetchBranch, 5000);
    return () => clearInterval(interval);
  }, [activeProject?.path]);

  // Get terminal count
  const terminalCount = activeProject
    ? terminalState?.getProjectState(activeProject.id)?.terminals?.length || 0
    : 0;

  return (
    <div className="h-6 bg-surface-1 border-t border-surface-3 flex items-center px-3 text-[10px] text-gray-500 select-none" role="status" aria-label="Application status bar">
      {/* Left: Project info */}
      <div className="flex items-center gap-3 flex-1">
        {activeProject ? (
          <>
            <span className="text-gray-400 truncate max-w-[200px]">
              {activeProject.name}
            </span>
            {gitBranch && (
              <span className="flex items-center gap-1">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="6" cy="6" r="3"></circle>
                  <circle cx="6" cy="18" r="3"></circle>
                  <line x1="6" y1="9" x2="6" y2="15"></line>
                </svg>
                {gitBranch}
              </span>
            )}
            <span className="text-gray-600">
              {terminalCount} terminal{terminalCount !== 1 ? 's' : ''}
            </span>
          </>
        ) : (
          <span className="text-gray-600">No project selected</span>
        )}
      </div>

      {/* Right: System info */}
      <div className="flex items-center gap-3">
        <span className="text-gray-600">
          {projects.length} project{projects.length !== 1 ? 's' : ''}
        </span>
        <span className="text-gray-600 font-mono">
          {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    </div>
  );
}
