import React, { useState, useEffect, useCallback } from 'react';

function formatMemory(bytes) {
  if (!bytes) return '0 B';
  if (bytes > 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes > 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatUptime(startTime) {
  const elapsed = Date.now() - startTime;
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

export default function ProcessMonitor({ terminals }) {
  const [processData, setProcessData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [killConfirm, setKillConfirm] = useState(null);

  const fetchProcesses = useCallback(async () => {
    try {
      const data = await window.api.getProcesses?.();
      if (data) setProcessData(data);
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchProcesses();
    const interval = setInterval(fetchProcesses, 3000);
    return () => clearInterval(interval);
  }, [fetchProcesses]);

  const handleKill = async (pid) => {
    const result = await window.api.killProcess?.(pid);
    setKillConfirm(null);
    if (result?.success) {
      setTimeout(fetchProcesses, 500);
    }
  };

  // Aggregate stats
  const totalCpu = processData.reduce(
    (sum, t) => sum + t.processes.reduce((s, p) => s + p.cpu, 0), 0
  );
  const totalMem = processData.reduce(
    (sum, t) => sum + t.processes.reduce((s, p) => s + p.memory, 0), 0
  );

  if (loading) {
    return <div className="p-4 text-xs text-gray-500">Loading processes...</div>;
  }

  return (
    <div className="p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-300">Process Monitor</h3>
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-500">
            CPU: <span className="text-gray-300">{totalCpu.toFixed(1)}%</span>
          </span>
          <span className="text-xs text-gray-500">
            Memory: <span className="text-gray-300">{formatMemory(totalMem)}</span>
          </span>
          <button
            onClick={fetchProcesses}
            className="px-2 py-1 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Refresh
          </button>
        </div>
      </div>

      {processData.length === 0 ? (
        <p className="text-xs text-gray-600 py-4">No running terminals.</p>
      ) : (
        <div className="space-y-3">
          {processData.map((term) => {
            const termInfo = terminals?.find((t) => t.id === term.terminalId);
            const termName = termInfo?.name || term.command;

            return (
              <div key={term.terminalId} className="border border-surface-3 rounded-lg overflow-hidden">
                <div className="px-3 py-2 bg-surface-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-green-400 text-[8px]">&#9679;</span>
                    <span className="text-xs font-medium text-gray-200">{termName}</span>
                    <span className="text-[10px] text-gray-500">PID {term.shellPid}</span>
                    <span className="text-[10px] text-gray-500">{formatUptime(term.startTime)}</span>
                  </div>
                </div>

                {term.processes.length > 0 ? (
                  <table className="w-full">
                    <thead>
                      <tr className="text-[10px] text-gray-500 uppercase tracking-wider">
                        <th className="text-left px-3 py-1 font-medium">PID</th>
                        <th className="text-left px-3 py-1 font-medium">Command</th>
                        <th className="text-right px-3 py-1 font-medium">CPU%</th>
                        <th className="text-right px-3 py-1 font-medium">Memory</th>
                        <th className="text-right px-3 py-1 font-medium w-12"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {term.processes.map((proc) => (
                        <tr key={proc.pid} className="text-xs border-t border-surface-3 hover:bg-surface-2/30">
                          <td className="px-3 py-1.5 text-gray-400 font-mono">{proc.pid}</td>
                          <td className="px-3 py-1.5 text-gray-300 font-mono truncate max-w-[200px]">{proc.command}</td>
                          <td className="px-3 py-1.5 text-right">
                            <span className={proc.cpu > 50 ? 'text-danger' : proc.cpu > 10 ? 'text-warning' : 'text-gray-400'}>
                              {proc.cpu.toFixed(1)}%
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-right text-gray-400">{formatMemory(proc.memory)}</td>
                          <td className="px-3 py-1.5 text-right">
                            {proc.pid !== term.shellPid && (
                              <button
                                onClick={() => setKillConfirm(proc)}
                                className="text-gray-500 hover:text-danger transition text-[10px]"
                                title="Kill process"
                              >
                                &#10005;
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="px-3 py-2 text-xs text-gray-600">No child processes</div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Kill confirmation */}
      {killConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-surface-1 border border-surface-3 rounded-lg p-4 max-w-sm w-full mx-4">
            <h3 className="text-sm font-semibold text-gray-200 mb-2">Kill Process?</h3>
            <p className="text-xs text-gray-400 mb-4">
              Send SIGTERM to PID {killConfirm.pid} ({killConfirm.command})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setKillConfirm(null)}
                className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => handleKill(killConfirm.pid)}
                className="px-3 py-1.5 text-xs bg-red-600 text-white rounded hover:bg-red-700 transition"
              >
                Kill
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
