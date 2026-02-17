import React, { useState, useEffect, useCallback } from 'react';

const EMPTY_FORWARD = {
  localPort: '',
  remoteHost: 'localhost',
  remotePort: '',
  sshHost: '',
};

export default function PortManager({ project }) {
  const [listeningPorts, setListeningPorts] = useState([]);
  const [activeForwards, setActiveForwards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ ...EMPTY_FORWARD });
  const [showForm, setShowForm] = useState(false);
  const [checkPort, setCheckPort] = useState('');
  const [checkResult, setCheckResult] = useState(null);
  const [error, setError] = useState(null);
  const [killConfirm, setKillConfirm] = useState(null);
  const [forwarding, setForwarding] = useState(false);

  const fetchPorts = useCallback(async () => {
    try {
      const result = await window.api.listListeningPorts();
      if (result?.success) {
        setListeningPorts(result.ports || []);
      }
    } catch { /* ignore */ }
    setLoading(false);
  }, []);

  const fetchForwards = useCallback(async () => {
    try {
      const result = await window.api.listPortForwards();
      if (result?.success) {
        setActiveForwards(result.forwards || []);
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    fetchPorts();
    fetchForwards();
    const interval = setInterval(() => {
      fetchPorts();
      fetchForwards();
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchPorts, fetchForwards]);

  const handleCheckPort = useCallback(async () => {
    if (!checkPort) return;
    const port = parseInt(checkPort, 10);
    if (isNaN(port) || port < 1 || port > 65535) {
      setCheckResult({ error: 'Invalid port number (1-65535)' });
      return;
    }
    try {
      const result = await window.api.checkPort(port);
      setCheckResult(result);
    } catch (e) {
      setCheckResult({ error: e.message });
    }
  }, [checkPort]);

  const handleForward = useCallback(async () => {
    setError(null);
    const localPort = parseInt(form.localPort, 10);
    const remotePort = parseInt(form.remotePort, 10);
    if (!localPort || !remotePort || !form.sshHost.trim()) {
      setError('Local port, remote port, and SSH host are required');
      return;
    }
    if (localPort < 1 || localPort > 65535 || remotePort < 1 || remotePort > 65535) {
      setError('Port must be between 1 and 65535');
      return;
    }
    setForwarding(true);
    try {
      const result = await window.api.portForward({
        localPort,
        remoteHost: form.remoteHost || 'localhost',
        remotePort,
        sshHost: form.sshHost.trim(),
      });
      if (result?.success) {
        setForm({ ...EMPTY_FORWARD });
        setShowForm(false);
        setTimeout(() => {
          fetchForwards();
          fetchPorts();
        }, 1000);
      } else {
        setError(result?.error || 'Failed to create port forward');
      }
    } catch (e) {
      setError(e.message);
    }
    setForwarding(false);
  }, [form, fetchForwards, fetchPorts]);

  const handleStopForward = useCallback(async (id) => {
    try {
      await window.api.stopPortForward(id);
      setTimeout(() => {
        fetchForwards();
        fetchPorts();
      }, 500);
    } catch { /* ignore */ }
  }, [fetchForwards, fetchPorts]);

  const handleKillProcess = useCallback(async (pid) => {
    try {
      await window.api.killProcess(pid);
      setKillConfirm(null);
      setTimeout(fetchPorts, 500);
    } catch { /* ignore */ }
  }, [fetchPorts]);

  if (loading) {
    return <div className="p-4 text-xs text-gray-500">Scanning ports...</div>;
  }

  return (
    <div className="p-4 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-300">Port Manager</h3>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowForm(!showForm)}
            className="px-3 py-1.5 text-xs bg-accent text-white rounded hover:bg-accent/80 transition"
          >
            {showForm ? 'Cancel' : '+ New Forward'}
          </button>
          <button
            onClick={() => { fetchPorts(); fetchForwards(); }}
            className="px-2 py-1.5 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Port Forward Form */}
      {showForm && (
        <div className="border border-surface-3 rounded-lg p-4 bg-surface-2/50">
          <h4 className="text-xs font-semibold text-gray-300 mb-3">SSH Port Forward</h4>
          {error && (
            <div className="mb-3 px-3 py-2 text-xs text-red-400 bg-red-900/20 border border-red-800/30 rounded">
              {error}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Local Port</label>
              <input
                type="number"
                value={form.localPort}
                onChange={(e) => setForm({ ...form, localPort: e.target.value })}
                placeholder="8080"
                className="w-full px-2 py-1.5 text-xs bg-surface-1 border border-surface-3 rounded text-gray-200 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Remote Host</label>
              <input
                type="text"
                value={form.remoteHost}
                onChange={(e) => setForm({ ...form, remoteHost: e.target.value })}
                placeholder="localhost"
                className="w-full px-2 py-1.5 text-xs bg-surface-1 border border-surface-3 rounded text-gray-200 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">Remote Port</label>
              <input
                type="number"
                value={form.remotePort}
                onChange={(e) => setForm({ ...form, remotePort: e.target.value })}
                placeholder="3000"
                className="w-full px-2 py-1.5 text-xs bg-surface-1 border border-surface-3 rounded text-gray-200 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-500 uppercase tracking-wider mb-1">SSH Host</label>
              <input
                type="text"
                value={form.sshHost}
                onChange={(e) => setForm({ ...form, sshHost: e.target.value })}
                placeholder="user@server.com"
                className="w-full px-2 py-1.5 text-xs bg-surface-1 border border-surface-3 rounded text-gray-200 focus:outline-none focus:border-accent"
              />
            </div>
          </div>
          <div className="mt-3 text-[10px] text-gray-500">
            Maps <span className="text-gray-400">localhost:{form.localPort || '?'}</span> to{' '}
            <span className="text-gray-400">{form.remoteHost || 'localhost'}:{form.remotePort || '?'}</span> via{' '}
            <span className="text-gray-400">{form.sshHost || '?'}</span>
          </div>
          <div className="mt-3 flex justify-end">
            <button
              onClick={handleForward}
              disabled={forwarding}
              className="px-4 py-1.5 text-xs bg-accent text-white rounded hover:bg-accent/80 transition disabled:opacity-50"
            >
              {forwarding ? 'Connecting...' : 'Start Forward'}
            </button>
          </div>
        </div>
      )}

      {/* Quick Port Check */}
      <div className="border border-surface-3 rounded-lg p-3 bg-surface-2/30">
        <h4 className="text-xs font-semibold text-gray-300 mb-2">Quick Port Check</h4>
        <div className="flex gap-2 items-center">
          <input
            type="number"
            value={checkPort}
            onChange={(e) => { setCheckPort(e.target.value); setCheckResult(null); }}
            onKeyDown={(e) => e.key === 'Enter' && handleCheckPort()}
            placeholder="Port number..."
            className="flex-1 px-2 py-1.5 text-xs bg-surface-1 border border-surface-3 rounded text-gray-200 focus:outline-none focus:border-accent"
          />
          <button
            onClick={handleCheckPort}
            className="px-3 py-1.5 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition"
          >
            Check
          </button>
        </div>
        {checkResult && (
          <div className="mt-2 text-xs">
            {checkResult.error ? (
              <span className="text-red-400">{checkResult.error}</span>
            ) : checkResult.inUse ? (
              <span className="text-warning">
                Port {checkPort} is in use by <span className="text-gray-300">{checkResult.command}</span> (PID {checkResult.pid})
              </span>
            ) : (
              <span className="text-green-400">Port {checkPort} is available</span>
            )}
          </div>
        )}
      </div>

      {/* Active Port Forwards */}
      {activeForwards.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-gray-300 mb-2">Active Forwards</h4>
          <div className="border border-surface-3 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="text-[10px] text-gray-500 uppercase tracking-wider bg-surface-2">
                  <th className="text-left px-3 py-1.5 font-medium">Local</th>
                  <th className="text-left px-3 py-1.5 font-medium">Remote</th>
                  <th className="text-left px-3 py-1.5 font-medium">SSH Host</th>
                  <th className="text-left px-3 py-1.5 font-medium">Status</th>
                  <th className="text-right px-3 py-1.5 font-medium w-16"></th>
                </tr>
              </thead>
              <tbody>
                {activeForwards.map((fwd) => (
                  <tr key={fwd.id} className="text-xs border-t border-surface-3 hover:bg-surface-2/30">
                    <td className="px-3 py-1.5 font-mono text-gray-300">:{fwd.localPort}</td>
                    <td className="px-3 py-1.5 font-mono text-gray-400">{fwd.remoteHost}:{fwd.remotePort}</td>
                    <td className="px-3 py-1.5 text-gray-400">{fwd.sshHost}</td>
                    <td className="px-3 py-1.5">
                      <span className="inline-flex items-center gap-1">
                        <span className={`w-1.5 h-1.5 rounded-full ${fwd.active ? 'bg-green-400' : 'bg-red-400'}`} />
                        <span className={fwd.active ? 'text-green-400' : 'text-red-400'}>
                          {fwd.active ? 'Active' : 'Stopped'}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-right">
                      {fwd.active && (
                        <button
                          onClick={() => handleStopForward(fwd.id)}
                          className="px-2 py-0.5 text-[10px] text-red-400 border border-red-800/40 rounded hover:bg-red-900/20 transition"
                        >
                          Stop
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Listening Ports */}
      <div>
        <h4 className="text-xs font-semibold text-gray-300 mb-2">
          Listening Ports
          <span className="ml-2 text-gray-500 font-normal">({listeningPorts.length})</span>
        </h4>
        {listeningPorts.length === 0 ? (
          <p className="text-xs text-gray-600 py-2">No listening ports detected.</p>
        ) : (
          <div className="border border-surface-3 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="text-[10px] text-gray-500 uppercase tracking-wider bg-surface-2">
                  <th className="text-left px-3 py-1.5 font-medium">Port</th>
                  <th className="text-left px-3 py-1.5 font-medium">PID</th>
                  <th className="text-left px-3 py-1.5 font-medium">Command</th>
                  <th className="text-left px-3 py-1.5 font-medium">Protocol</th>
                  <th className="text-right px-3 py-1.5 font-medium w-16"></th>
                </tr>
              </thead>
              <tbody>
                {listeningPorts.map((entry, idx) => (
                  <tr key={`${entry.port}-${entry.pid}-${idx}`} className="text-xs border-t border-surface-3 hover:bg-surface-2/30">
                    <td className="px-3 py-1.5 font-mono text-accent">{entry.port}</td>
                    <td className="px-3 py-1.5 font-mono text-gray-400">{entry.pid}</td>
                    <td className="px-3 py-1.5 text-gray-300 truncate max-w-[200px]" title={entry.command}>
                      {entry.command}
                    </td>
                    <td className="px-3 py-1.5 text-gray-500">{entry.protocol}</td>
                    <td className="px-3 py-1.5 text-right">
                      <button
                        onClick={() => setKillConfirm(entry)}
                        className="text-gray-500 hover:text-danger transition text-[10px]"
                        title="Kill process"
                      >
                        &#10005;
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Kill confirmation modal */}
      {killConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-surface-1 border border-surface-3 rounded-lg p-4 max-w-sm w-full mx-4">
            <h3 className="text-sm font-semibold text-gray-200 mb-2">Kill Process?</h3>
            <p className="text-xs text-gray-400 mb-4">
              Send SIGTERM to PID {killConfirm.pid} ({killConfirm.command}) listening on port {killConfirm.port}?
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setKillConfirm(null)}
                className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition"
              >
                Cancel
              </button>
              <button
                onClick={() => handleKillProcess(killConfirm.pid)}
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
