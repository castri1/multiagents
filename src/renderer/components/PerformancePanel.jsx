import React, { useState, useEffect, useCallback, useRef } from 'react';

function formatMemory(bytes) {
  if (!bytes) return '0 B';
  if (bytes > 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  if (bytes > 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes > 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatMemoryGB(bytes) {
  if (!bytes) return '0';
  return (bytes / (1024 * 1024 * 1024)).toFixed(1);
}

// Simple inline bar chart component
function UsageBar({ value, max, color, label, detail }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  const colorClass = pct > 90 ? 'bg-red-500' : pct > 70 ? 'bg-yellow-500' : color || 'bg-accent';
  return (
    <div className="flex-1">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] text-gray-400 uppercase tracking-wider">{label}</span>
        <span className="text-xs text-gray-300">{detail}</span>
      </div>
      <div className="h-3 bg-surface-3 rounded-full overflow-hidden">
        <div
          className={`h-full ${colorClass} rounded-full transition-all duration-500`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

// Mini spark-line chart for history
function SparkChart({ data, maxVal, height, color, label }) {
  if (!data || data.length < 2) return null;
  const w = 300;
  const h = height || 40;
  const effectiveMax = maxVal || Math.max(...data, 1);
  const points = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - (v / effectiveMax) * h;
    return `${x},${y}`;
  }).join(' ');

  const lastVal = data[data.length - 1] || 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[10px] text-gray-400 uppercase tracking-wider">{label}</span>
        <span className="text-xs text-gray-300">{lastVal.toFixed(1)}%</span>
      </div>
      <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="rounded">
        <rect width={w} height={h} fill="transparent" />
        <polyline
          points={points}
          fill="none"
          stroke={color || '#6366f1'}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Fill below the line */}
        <polygon
          points={`0,${h} ${points} ${w},${h}`}
          fill={color || '#6366f1'}
          fillOpacity="0.1"
        />
      </svg>
    </div>
  );
}

export default function PerformancePanel() {
  const [systemStats, setSystemStats] = useState(null);
  const [topProcesses, setTopProcesses] = useState([]);
  const [termProcesses, setTermProcesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshInterval, setRefreshInterval] = useState(5);

  // History arrays for charts (last 60 data points)
  const cpuHistory = useRef([]);
  const memHistory = useRef([]);
  const [chartRevision, setChartRevision] = useState(0);

  const fetchStats = useCallback(async () => {
    try {
      const [sysResult, procResult, termResult] = await Promise.all([
        window.api.perfSystemStats(),
        window.api.perfProcessStats(),
        window.api.getProcesses?.() || Promise.resolve([]),
      ]);

      if (sysResult?.success) {
        setSystemStats(sysResult);
        // Update history
        cpuHistory.current.push(sysResult.cpuUsage || 0);
        if (cpuHistory.current.length > 60) cpuHistory.current.shift();
        const memPct = sysResult.memoryTotal > 0
          ? ((sysResult.memoryUsed / sysResult.memoryTotal) * 100)
          : 0;
        memHistory.current.push(memPct);
        if (memHistory.current.length > 60) memHistory.current.shift();
        setChartRevision((r) => r + 1);
      }

      if (procResult?.success) {
        setTopProcesses(procResult.processes || []);
      }

      if (Array.isArray(termResult)) {
        setTermProcesses(termResult);
      }
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchStats();
    if (!autoRefresh) return;
    const interval = setInterval(fetchStats, refreshInterval * 1000);
    return () => clearInterval(interval);
  }, [fetchStats, autoRefresh, refreshInterval]);

  if (loading) {
    return <div className="p-4 text-xs text-gray-500">Loading performance data...</div>;
  }

  const memUsedGB = systemStats ? formatMemoryGB(systemStats.memoryUsed) : '0';
  const memTotalGB = systemStats ? formatMemoryGB(systemStats.memoryTotal) : '0';
  const memFreeMB = systemStats ? formatMemory(systemStats.memoryFree) : '0';

  return (
    <div className="p-4 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-300">Performance Metrics</h3>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-gray-400 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-surface-3 text-accent focus:ring-accent/50"
            />
            Auto-refresh
          </label>
          {autoRefresh && (
            <select
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
              className="text-xs bg-surface-2 border border-surface-3 rounded px-1.5 py-0.5 text-gray-300 focus:outline-none focus:border-accent"
            >
              <option value={2}>2s</option>
              <option value={5}>5s</option>
              <option value={10}>10s</option>
              <option value={30}>30s</option>
            </select>
          )}
          <button
            onClick={fetchStats}
            className="px-2 py-1 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* System Overview */}
      {systemStats && (
        <div className="border border-surface-3 rounded-lg p-4 bg-surface-2/30">
          <h4 className="text-xs font-semibold text-gray-300 mb-3">System Overview</h4>
          <div className="grid grid-cols-2 gap-4">
            <UsageBar
              value={systemStats.cpuUsage || 0}
              max={100}
              color="bg-blue-500"
              label="CPU"
              detail={`${(systemStats.cpuUsage || 0).toFixed(1)}%`}
            />
            <UsageBar
              value={systemStats.memoryUsed || 0}
              max={systemStats.memoryTotal || 1}
              color="bg-purple-500"
              label="Memory"
              detail={`${memUsedGB} / ${memTotalGB} GB (${memFreeMB} free)`}
            />
          </div>
        </div>
      )}

      {/* Usage History Charts */}
      {(cpuHistory.current.length > 1 || memHistory.current.length > 1) && (
        <div className="border border-surface-3 rounded-lg p-4 bg-surface-2/30">
          <h4 className="text-xs font-semibold text-gray-300 mb-3">Usage Over Time</h4>
          <div className="grid grid-cols-2 gap-4">
            <SparkChart
              data={[...cpuHistory.current]}
              maxVal={100}
              height={50}
              color="#3b82f6"
              label="CPU %"
            />
            <SparkChart
              data={[...memHistory.current]}
              maxVal={100}
              height={50}
              color="#a855f7"
              label="Memory %"
            />
          </div>
          <p className="text-[10px] text-gray-600 mt-2">
            Last {cpuHistory.current.length} samples ({refreshInterval}s interval)
          </p>
        </div>
      )}

      {/* Top Processes */}
      <div>
        <h4 className="text-xs font-semibold text-gray-300 mb-2">
          Top Processes
          <span className="ml-2 text-gray-500 font-normal">(by CPU)</span>
        </h4>
        {topProcesses.length === 0 ? (
          <p className="text-xs text-gray-600 py-2">No process data available.</p>
        ) : (
          <div className="border border-surface-3 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="text-[10px] text-gray-500 uppercase tracking-wider bg-surface-2">
                  <th className="text-left px-3 py-1.5 font-medium">PID</th>
                  <th className="text-left px-3 py-1.5 font-medium">Command</th>
                  <th className="text-right px-3 py-1.5 font-medium">CPU%</th>
                  <th className="text-right px-3 py-1.5 font-medium">RSS</th>
                  <th className="text-right px-3 py-1.5 font-medium">VSZ</th>
                </tr>
              </thead>
              <tbody>
                {topProcesses.map((proc, idx) => (
                  <tr key={`${proc.pid}-${idx}`} className="text-xs border-t border-surface-3 hover:bg-surface-2/30">
                    <td className="px-3 py-1.5 font-mono text-gray-400">{proc.pid}</td>
                    <td className="px-3 py-1.5 text-gray-300 truncate max-w-[200px]" title={proc.command}>
                      {proc.command}
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      <span className={proc.cpu > 50 ? 'text-danger' : proc.cpu > 10 ? 'text-warning' : 'text-gray-400'}>
                        {proc.cpu.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right text-gray-400">{formatMemory(proc.rss)}</td>
                    <td className="px-3 py-1.5 text-right text-gray-500">{formatMemory(proc.vsz)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Per-Terminal Process Info */}
      {termProcesses.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gray-300 mb-2">Terminal Processes</h4>
          <div className="space-y-2">
            {termProcesses.map((term) => {
              const totalCpu = term.processes.reduce((s, p) => s + p.cpu, 0);
              const totalMem = term.processes.reduce((s, p) => s + p.memory, 0);
              return (
                <div key={term.terminalId} className="border border-surface-3 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-surface-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-green-400 text-[8px]">&#9679;</span>
                      <span className="text-xs font-medium text-gray-200">{term.command}</span>
                      <span className="text-[10px] text-gray-500">PID {term.shellPid}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[10px] text-gray-500">
                        CPU: <span className="text-gray-300">{totalCpu.toFixed(1)}%</span>
                      </span>
                      <span className="text-[10px] text-gray-500">
                        Mem: <span className="text-gray-300">{formatMemory(totalMem)}</span>
                      </span>
                    </div>
                  </div>
                  {term.processes.length > 0 && (
                    <table className="w-full">
                      <tbody>
                        {term.processes.map((proc) => (
                          <tr key={proc.pid} className="text-xs border-t border-surface-3 hover:bg-surface-2/30">
                            <td className="px-3 py-1 text-gray-400 font-mono w-20">{proc.pid}</td>
                            <td className="px-3 py-1 text-gray-300 font-mono truncate">{proc.command}</td>
                            <td className="px-3 py-1 text-right w-16">
                              <span className={proc.cpu > 50 ? 'text-danger' : proc.cpu > 10 ? 'text-warning' : 'text-gray-400'}>
                                {proc.cpu.toFixed(1)}%
                              </span>
                            </td>
                            <td className="px-3 py-1 text-right text-gray-400 w-20">{formatMemory(proc.memory)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
