import React, { useState, useEffect, useCallback } from 'react';

const STATE_COLORS = {
  running: 'text-success',
  exited: 'text-gray-500',
  paused: 'text-warning',
  created: 'text-gray-400',
  restarting: 'text-accent',
  dead: 'text-danger',
};

export default function DockerPanel({ project }) {
  const [containers, setContainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasCompose, setHasCompose] = useState(false);
  const [actionLoading, setActionLoading] = useState(null);

  const fetchContainers = useCallback(async () => {
    try {
      const result = await window.api.dockerContainers?.();
      if (result?.success) {
        setContainers(result.containers);
        setError(null);
      } else {
        setError(result?.error || 'Failed to fetch containers');
      }
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchContainers();
    const interval = setInterval(fetchContainers, 5000);
    return () => clearInterval(interval);
  }, [fetchContainers]);

  // Detect docker-compose
  useEffect(() => {
    if (!project?.path) return;
    window.api.readDir(project.path).then((entries) => {
      const names = entries.map((e) => e.name);
      setHasCompose(names.includes('docker-compose.yml') || names.includes('docker-compose.yaml'));
    });
  }, [project?.path]);

  const handleAction = async (containerId, action) => {
    setActionLoading(`${containerId}-${action}`);
    const result = await window.api.dockerAction?.(containerId, action);
    setActionLoading(null);
    if (result?.success) {
      setTimeout(fetchContainers, 500);
    }
  };

  const handleCompose = async (action) => {
    setActionLoading(`compose-${action}`);
    await window.api.dockerCompose?.(project.path, action);
    setActionLoading(null);
    setTimeout(fetchContainers, 1000);
  };

  if (loading) {
    return <div className="p-4 text-xs text-gray-500">Loading Docker info...</div>;
  }

  if (error) {
    return (
      <div className="p-4">
        <p className="text-xs text-gray-500">{error}</p>
      </div>
    );
  }

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-300">Docker</h3>
        <div className="flex gap-2">
          {hasCompose && (
            <>
              <button
                onClick={() => handleCompose('up -d')}
                disabled={!!actionLoading}
                className="px-2.5 py-1 text-xs bg-success/20 text-success rounded hover:bg-success/30 transition disabled:opacity-40"
              >
                {actionLoading === 'compose-up -d' ? 'Starting...' : 'Compose Up'}
              </button>
              <button
                onClick={() => handleCompose('down')}
                disabled={!!actionLoading}
                className="px-2.5 py-1 text-xs bg-danger/20 text-danger rounded hover:bg-danger/30 transition disabled:opacity-40"
              >
                {actionLoading === 'compose-down' ? 'Stopping...' : 'Compose Down'}
              </button>
            </>
          )}
          <button
            onClick={fetchContainers}
            className="px-2.5 py-1 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Refresh
          </button>
        </div>
      </div>

      {containers.length === 0 ? (
        <p className="text-xs text-gray-600 py-4">No containers found.</p>
      ) : (
        <div className="space-y-1.5">
          {containers.map((c) => (
            <div key={c.id} className="flex items-center justify-between px-3 py-2 border border-surface-3 rounded-lg hover:bg-surface-2/30 transition">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`text-[8px] ${STATE_COLORS[c.state] || 'text-gray-500'}`}>&#9679;</span>
                  <span className="text-xs font-medium text-gray-200">{c.name}</span>
                  <span className="text-[10px] text-gray-500 font-mono">{c.id.slice(0, 12)}</span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-gray-500">{c.image}</span>
                  <span className="text-[10px] text-gray-600">{c.status}</span>
                  {c.ports && <span className="text-[10px] text-gray-600 truncate max-w-[200px]">{c.ports}</span>}
                </div>
              </div>
              <div className="flex gap-1 ml-2">
                {c.state === 'running' ? (
                  <>
                    <button
                      onClick={() => handleAction(c.id, 'stop')}
                      disabled={!!actionLoading}
                      className="px-2 py-0.5 text-[10px] text-gray-400 hover:text-danger border border-surface-3 rounded transition"
                    >
                      Stop
                    </button>
                    <button
                      onClick={() => handleAction(c.id, 'restart')}
                      disabled={!!actionLoading}
                      className="px-2 py-0.5 text-[10px] text-gray-400 hover:text-accent border border-surface-3 rounded transition"
                    >
                      Restart
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => handleAction(c.id, 'start')}
                    disabled={!!actionLoading}
                    className="px-2 py-0.5 text-[10px] text-gray-400 hover:text-success border border-surface-3 rounded transition"
                  >
                    Start
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
