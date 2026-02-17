import React, { useState, useEffect, useCallback } from 'react';

const EMPTY_FORM = {
  name: '',
  host: '',
  port: '22',
  username: '',
  identityFile: '',
  extraArgs: '',
};

export default function SshManager({ project, onConnect }) {
  const [connections, setConnections] = useState([]);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [quickConnect, setQuickConnect] = useState('');
  const [importHosts, setImportHosts] = useState(null);
  const [importLoading, setImportLoading] = useState(false);
  const [error, setError] = useState(null);
  const [searchFilter, setSearchFilter] = useState('');

  // Load connections on mount
  useEffect(() => {
    loadConnections();
  }, []);

  const loadConnections = useCallback(async () => {
    try {
      const conns = await window.api.getSshConnections();
      setConnections(conns || []);
    } catch (e) {
      setError('Failed to load SSH connections');
    }
  }, []);

  const handleSave = useCallback(async () => {
    setError(null);
    if (!form.name.trim() || !form.host.trim() || !form.username.trim()) {
      setError('Name, host, and username are required');
      return;
    }

    if (editingId) {
      const result = await window.api.updateSshConnection(editingId, {
        name: form.name.trim(),
        host: form.host.trim(),
        port: parseInt(form.port, 10) || 22,
        username: form.username.trim(),
        identityFile: form.identityFile.trim() || null,
        extraArgs: form.extraArgs.trim() || null,
      });
      if (!result.success) {
        setError(result.error || 'Failed to update connection');
        return;
      }
    } else {
      const result = await window.api.saveSshConnection({
        name: form.name.trim(),
        host: form.host.trim(),
        port: parseInt(form.port, 10) || 22,
        username: form.username.trim(),
        identityFile: form.identityFile.trim() || null,
        extraArgs: form.extraArgs.trim() || null,
      });
      if (!result.success) {
        setError(result.error || 'Failed to save connection');
        return;
      }
    }

    setForm({ ...EMPTY_FORM });
    setEditingId(null);
    setShowForm(false);
    await loadConnections();
  }, [form, editingId, loadConnections]);

  const handleEdit = useCallback((conn) => {
    setForm({
      name: conn.name || '',
      host: conn.host || '',
      port: String(conn.port || 22),
      username: conn.username || '',
      identityFile: conn.identityFile || '',
      extraArgs: conn.extraArgs || '',
    });
    setEditingId(conn.id);
    setShowForm(true);
    setError(null);
  }, []);

  const handleDelete = useCallback(async (id) => {
    const result = await window.api.deleteSshConnection(id);
    if (result.success) {
      setDeleteConfirm(null);
      await loadConnections();
    } else {
      setError(result.error || 'Failed to delete connection');
    }
  }, [loadConnections]);

  const handleCancel = useCallback(() => {
    setForm({ ...EMPTY_FORM });
    setEditingId(null);
    setShowForm(false);
    setError(null);
  }, []);

  const buildSshCommand = useCallback((conn) => {
    const parts = ['ssh'];
    if (conn.port && conn.port !== 22) {
      parts.push('-p', String(conn.port));
    }
    if (conn.identityFile) {
      parts.push('-i', conn.identityFile);
    }
    parts.push(`${conn.username}@${conn.host}`);
    if (conn.extraArgs) {
      parts.push(conn.extraArgs);
    }
    return parts.join(' ');
  }, []);

  const handleConnect = useCallback(async (conn) => {
    const command = buildSshCommand(conn);
    // Update lastConnected timestamp
    await window.api.updateSshConnection(conn.id, { lastConnected: Date.now() });
    await loadConnections();
    if (onConnect) {
      onConnect(command, `SSH: ${conn.name}`);
    }
  }, [buildSshCommand, onConnect, loadConnections]);

  const handleQuickConnect = useCallback(() => {
    const input = quickConnect.trim();
    if (!input) return;

    // Parse user@host:port or user@host format
    let username = '';
    let host = '';
    let port = 22;

    const atIndex = input.indexOf('@');
    if (atIndex !== -1) {
      username = input.slice(0, atIndex);
      const hostPart = input.slice(atIndex + 1);
      const colonIndex = hostPart.indexOf(':');
      if (colonIndex !== -1) {
        host = hostPart.slice(0, colonIndex);
        port = parseInt(hostPart.slice(colonIndex + 1), 10) || 22;
      } else {
        host = hostPart;
      }
    } else {
      host = input;
    }

    if (!host) return;

    const parts = ['ssh'];
    if (port !== 22) parts.push('-p', String(port));
    if (username) {
      parts.push(`${username}@${host}`);
    } else {
      parts.push(host);
    }
    const command = parts.join(' ');

    if (onConnect) {
      onConnect(command, `SSH: ${username ? username + '@' : ''}${host}`);
    }
    setQuickConnect('');
  }, [quickConnect, onConnect]);

  const handleImportFromConfig = useCallback(async () => {
    setImportLoading(true);
    setError(null);
    try {
      const result = await window.api.parseSshConfig();
      if (result.success) {
        setImportHosts(result.hosts || []);
      } else {
        setError(result.error || 'Failed to parse SSH config');
      }
    } catch (e) {
      setError('Failed to read SSH config');
    }
    setImportLoading(false);
  }, []);

  const handleImportHost = useCallback(async (host) => {
    const result = await window.api.saveSshConnection({
      name: host.name,
      host: host.host,
      port: host.port || 22,
      username: host.username || '',
      identityFile: host.identityFile || null,
      extraArgs: null,
    });
    if (result.success) {
      // Remove from import list
      setImportHosts((prev) => prev.filter((h) => h.name !== host.name));
      await loadConnections();
    }
  }, [loadConnections]);

  const handleImportAll = useCallback(async () => {
    if (!importHosts) return;
    for (const host of importHosts) {
      await window.api.saveSshConnection({
        name: host.name,
        host: host.host,
        port: host.port || 22,
        username: host.username || '',
        identityFile: host.identityFile || null,
        extraArgs: null,
      });
    }
    setImportHosts(null);
    await loadConnections();
  }, [importHosts, loadConnections]);

  const formatTimestamp = (ts) => {
    if (!ts) return 'Never';
    const d = new Date(ts);
    const now = new Date();
    const diff = now - d;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return d.toLocaleDateString();
  };

  const filteredConnections = searchFilter
    ? connections.filter(
        (c) =>
          c.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
          c.host.toLowerCase().includes(searchFilter.toLowerCase()) ||
          c.username.toLowerCase().includes(searchFilter.toLowerCase())
      )
    : connections;

  return (
    <div className="p-4 h-full overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-white">SSH Connections</h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleImportFromConfig}
            disabled={importLoading}
            className="px-3 py-1.5 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors disabled:opacity-40"
          >
            {importLoading ? 'Loading...' : 'Import from SSH Config'}
          </button>
          <button
            type="button"
            onClick={() => {
              setForm({ ...EMPTY_FORM });
              setEditingId(null);
              setShowForm(true);
              setError(null);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors"
          >
            + Add Connection
          </button>
        </div>
      </div>

      {/* Quick Connect */}
      <div className="mb-4 p-3 bg-surface-0 border border-surface-3 rounded">
        <label className="block text-xs text-gray-400 mb-1.5">
          Quick Connect (user@host:port)
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={quickConnect}
            onChange={(e) => setQuickConnect(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleQuickConnect();
            }}
            placeholder="root@192.168.1.1:22"
            className="flex-1 px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={handleQuickConnect}
            disabled={!quickConnect.trim()}
            className="px-3 py-1.5 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Connect
          </button>
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div className="mb-4 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded text-xs text-red-400">
          {error}
          <button
            type="button"
            onClick={() => setError(null)}
            className="ml-2 text-red-300 hover:text-white"
          >
            x
          </button>
        </div>
      )}

      {/* Import from SSH Config panel */}
      {importHosts && (
        <div className="mb-4 p-3 bg-surface-0 border border-accent/30 rounded">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-medium text-white">
              SSH Config Hosts ({importHosts.length})
            </h4>
            <div className="flex gap-2">
              {importHosts.length > 0 && (
                <button
                  type="button"
                  onClick={handleImportAll}
                  className="px-2 py-1 text-[10px] font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors"
                >
                  Import All
                </button>
              )}
              <button
                type="button"
                onClick={() => setImportHosts(null)}
                className="px-2 py-1 text-[10px] text-gray-400 hover:text-white transition"
              >
                Close
              </button>
            </div>
          </div>
          {importHosts.length === 0 ? (
            <p className="text-xs text-gray-500">No hosts found in SSH config, or all have been imported.</p>
          ) : (
            <div className="max-h-[200px] overflow-y-auto space-y-1">
              {importHosts.map((host) => (
                <div
                  key={host.name}
                  className="flex items-center justify-between px-2 py-1.5 bg-surface-1 rounded text-xs"
                >
                  <div className="min-w-0">
                    <span className="text-white font-medium">{host.name}</span>
                    <span className="text-gray-500 ml-2">
                      {host.username ? `${host.username}@` : ''}{host.host}
                      {host.port !== 22 ? `:${host.port}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleImportHost(host)}
                    className="px-2 py-0.5 text-[10px] bg-accent/20 text-accent rounded hover:bg-accent/30 transition-colors shrink-0 ml-2"
                  >
                    Import
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Form */}
      {showForm && (
        <div className="mb-4 p-4 bg-surface-0 border border-surface-3 rounded">
          <h4 className="text-xs font-medium text-white mb-3">
            {editingId ? 'Edit Connection' : 'New Connection'}
          </h4>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="My Server"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">Host *</label>
              <input
                type="text"
                value={form.host}
                onChange={(e) => setForm((f) => ({ ...f, host: e.target.value }))}
                placeholder="192.168.1.1 or server.example.com"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">Username *</label>
              <input
                type="text"
                value={form.username}
                onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                placeholder="root"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">Port</label>
              <input
                type="number"
                value={form.port}
                onChange={(e) => setForm((f) => ({ ...f, port: e.target.value }))}
                placeholder="22"
                min="1"
                max="65535"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">Identity File (SSH Key)</label>
              <input
                type="text"
                value={form.identityFile}
                onChange={(e) => setForm((f) => ({ ...f, identityFile: e.target.value }))}
                placeholder="~/.ssh/id_rsa"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              />
            </div>
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">Extra SSH Args</label>
              <input
                type="text"
                value={form.extraArgs}
                onChange={(e) => setForm((f) => ({ ...f, extraArgs: e.target.value }))}
                placeholder="-o StrictHostKeyChecking=no"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 mt-3">
            <button
              type="button"
              onClick={handleCancel}
              className="px-3 py-1.5 text-xs text-gray-400 hover:text-white transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors"
            >
              {editingId ? 'Update' : 'Save'}
            </button>
          </div>
        </div>
      )}

      {/* Search filter */}
      {connections.length > 3 && (
        <div className="mb-3">
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder="Search connections..."
            className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
          />
        </div>
      )}

      {/* Connection List */}
      <div className="space-y-1">
        {filteredConnections.length === 0 ? (
          <div className="text-center py-8 text-xs text-gray-600">
            {connections.length === 0
              ? 'No SSH connections saved. Add one above or import from SSH config.'
              : 'No connections match your search.'}
          </div>
        ) : (
          filteredConnections.map((conn) => (
            <div
              key={conn.id}
              className="flex items-center justify-between p-3 bg-surface-0 border border-surface-3 rounded hover:border-surface-3/80 transition group"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white truncate">{conn.name}</span>
                  {conn.lastConnected && (
                    <span
                      className="w-2 h-2 rounded-full bg-green-500 shrink-0"
                      title={`Last connected: ${new Date(conn.lastConnected).toLocaleString()}`}
                    />
                  )}
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  <span className="text-gray-400">
                    {conn.username}@{conn.host}
                    {conn.port !== 22 ? `:${conn.port}` : ''}
                  </span>
                  {conn.identityFile && (
                    <span className="ml-2 text-gray-600" title={conn.identityFile}>
                      key: {conn.identityFile.split('/').pop()}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-gray-600 mt-0.5">
                  Last connected: {formatTimestamp(conn.lastConnected)}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0 ml-3">
                {/* Delete confirmation */}
                {deleteConfirm === conn.id ? (
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-red-400 mr-1">Delete?</span>
                    <button
                      type="button"
                      onClick={() => handleDelete(conn.id)}
                      className="px-2 py-1 text-[10px] bg-red-600 text-white rounded hover:bg-red-500 transition-colors"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirm(null)}
                      className="px-2 py-1 text-[10px] text-gray-400 hover:text-white transition"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEdit(conn)}
                      className="px-2 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-2 rounded transition opacity-0 group-hover:opacity-100"
                      title="Edit connection"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirm(conn.id)}
                      className="px-2 py-1 text-[10px] text-gray-400 hover:text-red-400 hover:bg-surface-2 rounded transition opacity-0 group-hover:opacity-100"
                      title="Delete connection"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConnect(conn)}
                      className="px-3 py-1 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-500 transition-colors"
                      title={buildSshCommand(conn)}
                    >
                      Connect
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Info footer */}
      <div className="mt-4 text-[10px] text-gray-600">
        {connections.length} connection{connections.length === 1 ? '' : 's'} saved.
        Passwords are never stored -- use SSH keys for authentication.
      </div>
    </div>
  );
}
