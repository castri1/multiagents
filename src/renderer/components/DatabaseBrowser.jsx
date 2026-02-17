import React, { useState, useEffect, useCallback, useRef } from 'react';

const DB_TYPES = [
  { value: 'sqlite', label: 'SQLite' },
  { value: 'postgresql', label: 'PostgreSQL' },
  { value: 'mysql', label: 'MySQL' },
];

const DEFAULT_PORTS = {
  postgresql: 5432,
  mysql: 3306,
};

const EMPTY_FORM = {
  name: '',
  type: 'sqlite',
  host: 'localhost',
  port: '',
  username: '',
  password: '',
  database: '',
  filePath: '',
};

function DatabaseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse>
      <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path>
      <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path>
    </svg>
  );
}

function TableIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
      <line x1="3" y1="9" x2="21" y2="9"></line>
      <line x1="3" y1="15" x2="21" y2="15"></line>
      <line x1="9" y1="3" x2="9" y2="21"></line>
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="5 3 19 12 5 21 5 3"></polygon>
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
      <polyline points="7 10 12 15 17 10"></polyline>
      <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10"></polyline>
      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
    </svg>
  );
}

export default function DatabaseBrowser({ project }) {
  // Connection state
  const [connections, setConnections] = useState([]);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [showForm, setShowForm] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // Active connection state
  const [activeConnection, setActiveConnection] = useState(null); // The config used for queries
  const [activeConnId, setActiveConnId] = useState(null); // ID of the saved connection

  // Browser state
  const [tables, setTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [tableColumns, setTableColumns] = useState([]);
  const [loadingTables, setLoadingTables] = useState(false);

  // Query / results state
  const [viewMode, setViewMode] = useState('table'); // 'table' or 'query'
  const [queryText, setQueryText] = useState('');
  const [queryResult, setQueryResult] = useState(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const [queryError, setQueryError] = useState(null);
  const [previewLimit, setPreviewLimit] = useState(100);

  const queryTextareaRef = useRef(null);

  // Load saved connections on mount
  useEffect(() => {
    loadConnections();
  }, []);

  const loadConnections = useCallback(async () => {
    try {
      const conns = await window.api.dbListConnections();
      setConnections(conns || []);
    } catch (e) {
      setError('Failed to load database connections');
    }
  }, []);

  // Handle form changes
  const updateForm = useCallback((updates) => {
    setForm((f) => {
      const next = { ...f, ...updates };
      // Auto-fill port based on type
      if (updates.type && updates.type !== f.type) {
        next.port = DEFAULT_PORTS[updates.type] ? String(DEFAULT_PORTS[updates.type]) : '';
        // Reset fields based on type
        if (updates.type === 'sqlite') {
          next.host = '';
          next.username = '';
          next.database = '';
        } else {
          next.host = next.host || 'localhost';
          next.filePath = '';
        }
      }
      return next;
    });
    setTestResult(null);
  }, []);

  // Build config from form for API calls (includes password for runtime use only)
  const buildConfigFromForm = useCallback(() => {
    const config = {
      type: form.type,
    };
    if (form.type === 'sqlite') {
      config.filePath = form.filePath;
      config.database = form.filePath;
    } else {
      config.host = form.host || 'localhost';
      config.port = parseInt(form.port, 10) || DEFAULT_PORTS[form.type] || 5432;
      config.username = form.username;
      config.password = form.password; // Only used at runtime, never persisted
      config.database = form.database;
    }
    return config;
  }, [form]);

  // Test connection
  const handleTestConnection = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const config = buildConfigFromForm();
      const result = await window.api.dbTestConnection(config);
      setTestResult(result);
    } catch (e) {
      setTestResult({ success: false, error: e.message });
    }
    setTesting(false);
  }, [buildConfigFromForm]);

  // Save connection (without password)
  const handleSaveConnection = useCallback(async () => {
    setError(null);
    if (!form.name.trim()) {
      setError('Connection name is required');
      return;
    }
    if (form.type === 'sqlite' && !form.filePath.trim()) {
      setError('File path is required for SQLite');
      return;
    }
    if (form.type !== 'sqlite' && !form.database.trim()) {
      setError('Database name is required');
      return;
    }

    const result = await window.api.dbSaveConnection({
      name: form.name.trim(),
      type: form.type,
      host: form.type !== 'sqlite' ? form.host.trim() : null,
      port: form.type !== 'sqlite' ? (parseInt(form.port, 10) || DEFAULT_PORTS[form.type]) : null,
      username: form.type !== 'sqlite' ? form.username.trim() : null,
      database: form.type === 'sqlite' ? null : form.database.trim(),
      filePath: form.type === 'sqlite' ? form.filePath.trim() : null,
    });

    if (!result.success) {
      setError(result.error || 'Failed to save connection');
      return;
    }

    setForm({ ...EMPTY_FORM });
    setShowForm(false);
    setTestResult(null);
    await loadConnections();
  }, [form, loadConnections]);

  // Connect to a saved connection
  const handleConnect = useCallback(async (conn, password) => {
    setError(null);
    const config = {
      type: conn.type,
    };
    if (conn.type === 'sqlite') {
      config.filePath = conn.filePath;
      config.database = conn.filePath;
    } else {
      config.host = conn.host || 'localhost';
      config.port = conn.port || DEFAULT_PORTS[conn.type] || 5432;
      config.username = conn.username;
      config.password = password || '';
      config.database = conn.database;
    }

    // Test first
    const testRes = await window.api.dbTestConnection(config);
    if (!testRes.success) {
      setError(`Connection failed: ${testRes.error}`);
      return;
    }

    setActiveConnection(config);
    setActiveConnId(conn.id);
    setSelectedTable(null);
    setQueryResult(null);
    setQueryText('');
    setViewMode('table');

    // Load tables
    await loadTableList(config);
  }, []);

  // Connect directly from form
  const handleConnectFromForm = useCallback(async () => {
    const config = buildConfigFromForm();
    const testRes = await window.api.dbTestConnection(config);
    if (!testRes.success) {
      setError(`Connection failed: ${testRes.error}`);
      return;
    }

    setActiveConnection(config);
    setActiveConnId(null);
    setSelectedTable(null);
    setQueryResult(null);
    setQueryText('');
    setViewMode('table');
    setShowForm(false);

    await loadTableList(config);
  }, [buildConfigFromForm]);

  // Load table list
  const loadTableList = useCallback(async (config) => {
    setLoadingTables(true);
    try {
      const result = await window.api.dbListTables(config);
      if (result.success) {
        setTables(result.tables || []);
      } else {
        setError(`Failed to list tables: ${result.error}`);
        setTables([]);
      }
    } catch (e) {
      setError(`Failed to list tables: ${e.message}`);
      setTables([]);
    }
    setLoadingTables(false);
  }, []);

  // Select a table
  const handleSelectTable = useCallback(async (tableName) => {
    if (!activeConnection) return;
    setSelectedTable(tableName);
    setViewMode('table');
    setQueryError(null);

    // Load column info
    try {
      const descResult = await window.api.dbDescribeTable(activeConnection, tableName);
      if (descResult.success) {
        setTableColumns(descResult.columns || []);
      } else {
        setTableColumns([]);
      }
    } catch {
      setTableColumns([]);
    }

    // Load preview data
    setQueryLoading(true);
    try {
      const previewResult = await window.api.dbTablePreview(activeConnection, tableName, previewLimit);
      if (previewResult.success) {
        setQueryResult(previewResult);
      } else {
        setQueryError(previewResult.error);
        setQueryResult(null);
      }
    } catch (e) {
      setQueryError(e.message);
      setQueryResult(null);
    }
    setQueryLoading(false);
  }, [activeConnection, previewLimit]);

  // Run custom query
  const handleRunQuery = useCallback(async () => {
    if (!activeConnection || !queryText.trim()) return;
    setQueryLoading(true);
    setQueryError(null);
    setQueryResult(null);
    try {
      const result = await window.api.dbExecuteQuery(activeConnection, queryText.trim(), previewLimit);
      if (result.success) {
        setQueryResult(result);
      } else {
        setQueryError(result.error);
      }
    } catch (e) {
      setQueryError(e.message);
    }
    setQueryLoading(false);
  }, [activeConnection, queryText, previewLimit]);

  // Key handler for query editor (Cmd+Enter to run)
  const handleQueryKeyDown = useCallback((e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleRunQuery();
    }
  }, [handleRunQuery]);

  // Export as CSV
  const handleExportCSV = useCallback(() => {
    if (!queryResult || !queryResult.rows || queryResult.rows.length === 0) return;
    const columns = queryResult.columns || Object.keys(queryResult.rows[0]);
    const csvRows = [columns.join(',')];
    for (const row of queryResult.rows) {
      const values = columns.map((col) => {
        const val = row[col];
        if (val === null || val === undefined) return '';
        const str = String(val);
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      });
      csvRows.push(values.join(','));
    }
    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedTable || 'query_results'}_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [queryResult, selectedTable]);

  // Delete a saved connection
  const handleDeleteConnection = useCallback(async (id) => {
    const result = await window.api.dbDeleteConnection(id);
    if (result.success) {
      setDeleteConfirm(null);
      if (activeConnId === id) {
        setActiveConnection(null);
        setActiveConnId(null);
        setTables([]);
        setSelectedTable(null);
        setQueryResult(null);
      }
      await loadConnections();
    } else {
      setError(result.error || 'Failed to delete connection');
    }
  }, [activeConnId, loadConnections]);

  // Disconnect
  const handleDisconnect = useCallback(() => {
    setActiveConnection(null);
    setActiveConnId(null);
    setTables([]);
    setSelectedTable(null);
    setTableColumns([]);
    setQueryResult(null);
    setQueryText('');
    setQueryError(null);
  }, []);

  // Pick SQLite file
  const handlePickSqliteFile = useCallback(async () => {
    const filePath = await window.api.dbPickSqliteFile();
    if (filePath) {
      updateForm({ filePath });
    }
  }, [updateForm]);

  // Password prompt state for non-SQLite connections
  const [passwordPrompt, setPasswordPrompt] = useState(null);
  const [promptPassword, setPromptPassword] = useState('');

  const handleConnectWithPassword = useCallback((conn) => {
    if (conn.type === 'sqlite') {
      handleConnect(conn, '');
    } else {
      setPasswordPrompt(conn);
      setPromptPassword('');
    }
  }, [handleConnect]);

  const handlePasswordSubmit = useCallback(() => {
    if (!passwordPrompt) return;
    handleConnect(passwordPrompt, promptPassword);
    setPasswordPrompt(null);
    setPromptPassword('');
  }, [passwordPrompt, promptPassword, handleConnect]);

  // ==================================================
  // RENDER: Connected view (browser + query)
  // ==================================================
  if (activeConnection) {
    const connLabel = activeConnection.type === 'sqlite'
      ? activeConnection.filePath?.split('/').pop()
      : `${activeConnection.username || ''}@${activeConnection.host}:${activeConnection.port}/${activeConnection.database}`;

    return (
      <div className="flex flex-col h-full">
        {/* Connected header */}
        <div className="flex items-center justify-between px-4 py-2 bg-surface-1 border-b border-surface-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="w-2 h-2 rounded-full bg-green-500" />
            <DatabaseIcon />
            <span className="text-white font-medium">
              {activeConnection.type.toUpperCase()}
            </span>
            <span className="text-gray-400">{connLabel}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadTableList(activeConnection)}
              className="px-2 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-2 rounded transition flex items-center gap-1"
              title="Refresh tables"
            >
              <RefreshIcon /> Refresh
            </button>
            <button
              type="button"
              onClick={handleDisconnect}
              className="px-2 py-1 text-[10px] text-red-400 hover:text-red-300 hover:bg-surface-2 rounded transition"
            >
              Disconnect
            </button>
          </div>
        </div>

        {/* Error display */}
        {error && (
          <div className="mx-4 mt-2 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded text-xs text-red-400">
            {error}
            <button type="button" onClick={() => setError(null)} className="ml-2 text-red-300 hover:text-white">x</button>
          </div>
        )}

        {/* Main content: sidebar + panel */}
        <div className="flex flex-1 min-h-0">
          {/* Left sidebar: table list */}
          <div className="w-52 border-r border-surface-3 bg-surface-0 overflow-y-auto shrink-0">
            <div className="p-2 border-b border-surface-3">
              <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-1">Tables</div>
              {loadingTables && <div className="text-[10px] text-gray-600">Loading...</div>}
            </div>
            <div className="py-1">
              {tables.length === 0 && !loadingTables && (
                <div className="px-3 py-2 text-[10px] text-gray-600">No tables found</div>
              )}
              {tables.map((table) => (
                <button
                  key={table}
                  type="button"
                  onClick={() => handleSelectTable(table)}
                  className={`w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 transition ${
                    selectedTable === table
                      ? 'bg-accent/20 text-white'
                      : 'text-gray-400 hover:bg-surface-2 hover:text-gray-200'
                  }`}
                >
                  <TableIcon />
                  <span className="truncate">{table}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Right panel */}
          <div className="flex-1 flex flex-col min-w-0">
            {/* View mode toggle */}
            <div className="flex items-center gap-2 px-4 py-2 border-b border-surface-3 bg-surface-1">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1 text-xs rounded transition ${
                  viewMode === 'table'
                    ? 'bg-accent/20 text-accent font-medium'
                    : 'text-gray-400 hover:text-white hover:bg-surface-2'
                }`}
              >
                Table View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('query')}
                className={`px-3 py-1 text-xs rounded transition ${
                  viewMode === 'query'
                    ? 'bg-accent/20 text-accent font-medium'
                    : 'text-gray-400 hover:text-white hover:bg-surface-2'
                }`}
              >
                Query Editor
              </button>
              <div className="flex-1" />
              {/* Limit selector */}
              <label className="text-[10px] text-gray-500 flex items-center gap-1">
                Limit:
                <select
                  value={previewLimit}
                  onChange={(e) => setPreviewLimit(Number(e.target.value))}
                  className="bg-surface-2 border border-surface-3 text-xs text-white rounded px-1 py-0.5"
                >
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={250}>250</option>
                  <option value={500}>500</option>
                  <option value={1000}>1000</option>
                </select>
              </label>
            </div>

            {viewMode === 'table' && selectedTable && (
              <div className="flex-1 flex flex-col min-h-0">
                {/* Column info */}
                {tableColumns.length > 0 && (
                  <div className="px-4 py-2 border-b border-surface-3 bg-surface-0">
                    <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1">
                      Columns ({tableColumns.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {tableColumns.map((col) => (
                        <span
                          key={col.name}
                          className="inline-flex items-center gap-1 px-2 py-0.5 bg-surface-2 rounded text-[10px]"
                          title={`${col.type}${col.primaryKey ? ' (PK)' : ''}${col.nullable ? '' : ' NOT NULL'}`}
                        >
                          {col.primaryKey && <span className="text-yellow-400">PK</span>}
                          <span className="text-white">{col.name}</span>
                          <span className="text-gray-500">{col.type}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {/* Results table */}
                <ResultsTable
                  result={queryResult}
                  loading={queryLoading}
                  error={queryError}
                  onExport={handleExportCSV}
                  tableName={selectedTable}
                />
              </div>
            )}

            {viewMode === 'table' && !selectedTable && (
              <div className="flex-1 flex items-center justify-center text-gray-600 text-sm">
                Select a table from the sidebar to browse its data
              </div>
            )}

            {viewMode === 'query' && (
              <div className="flex-1 flex flex-col min-h-0">
                {/* Query editor */}
                <div className="p-4 border-b border-surface-3">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs text-gray-400">SQL Query</label>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-gray-600">Cmd+Enter to run</span>
                      <button
                        type="button"
                        onClick={handleRunQuery}
                        disabled={queryLoading || !queryText.trim()}
                        className="px-3 py-1 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                      >
                        <PlayIcon />
                        {queryLoading ? 'Running...' : 'Run Query'}
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={queryTextareaRef}
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    onKeyDown={handleQueryKeyDown}
                    placeholder="SELECT * FROM table_name LIMIT 100;"
                    className="w-full h-32 px-3 py-2 bg-surface-0 border border-surface-3 rounded text-xs text-white font-mono placeholder-gray-600 focus:outline-none focus:border-accent resize-y"
                    spellCheck={false}
                  />
                </div>
                {/* Results */}
                <ResultsTable
                  result={queryResult}
                  loading={queryLoading}
                  error={queryError}
                  onExport={handleExportCSV}
                  tableName="query_results"
                />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ==================================================
  // RENDER: Connection manager (not connected)
  // ==================================================
  return (
    <div className="p-4 h-full overflow-y-auto">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-medium text-white flex items-center gap-2">
          <DatabaseIcon />
          Database Browser
        </h3>
        <button
          type="button"
          onClick={() => {
            setForm({ ...EMPTY_FORM });
            setShowForm(true);
            setTestResult(null);
            setError(null);
          }}
          className="px-3 py-1.5 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors"
        >
          + New Connection
        </button>
      </div>

      {/* Error message */}
      {error && (
        <div className="mb-4 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded text-xs text-red-400">
          {error}
          <button type="button" onClick={() => setError(null)} className="ml-2 text-red-300 hover:text-white">x</button>
        </div>
      )}

      {/* Password prompt modal */}
      {passwordPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="bg-surface-1 border border-surface-3 rounded-lg p-4 w-80 shadow-xl">
            <h4 className="text-xs font-medium text-white mb-3">
              Enter password for {passwordPrompt.name}
            </h4>
            <p className="text-[10px] text-gray-400 mb-2">
              {passwordPrompt.username}@{passwordPrompt.host}:{passwordPrompt.port}/{passwordPrompt.database}
            </p>
            <input
              type="password"
              value={promptPassword}
              onChange={(e) => setPromptPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handlePasswordSubmit();
                if (e.key === 'Escape') { setPasswordPrompt(null); setPromptPassword(''); }
              }}
              placeholder="Password"
              className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent mb-3"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setPasswordPrompt(null); setPromptPassword(''); }}
                className="px-3 py-1.5 text-xs text-gray-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePasswordSubmit}
                className="px-4 py-1.5 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-500 transition-colors"
              >
                Connect
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New connection form */}
      {showForm && (
        <div className="mb-4 p-4 bg-surface-0 border border-surface-3 rounded">
          <h4 className="text-xs font-medium text-white mb-3">New Connection</h4>

          {/* Type selector */}
          <div className="mb-3">
            <label className="block text-[10px] text-gray-400 mb-1">Database Type</label>
            <div className="flex gap-2">
              {DB_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => updateForm({ type: t.value })}
                  className={`px-3 py-1.5 text-xs rounded transition border ${
                    form.type === t.value
                      ? 'bg-accent/20 border-accent text-accent font-medium'
                      : 'bg-surface-1 border-surface-3 text-gray-400 hover:text-white hover:border-gray-500'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Connection name */}
            <div>
              <label className="block text-[10px] text-gray-400 mb-1">Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateForm({ name: e.target.value })}
                placeholder="My Database"
                className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              />
            </div>

            {/* SQLite: file path */}
            {form.type === 'sqlite' && (
              <div>
                <label className="block text-[10px] text-gray-400 mb-1">File Path *</label>
                <div className="flex gap-1">
                  <input
                    type="text"
                    value={form.filePath}
                    onChange={(e) => updateForm({ filePath: e.target.value })}
                    placeholder="/path/to/database.db"
                    className="flex-1 px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={handlePickSqliteFile}
                    className="px-2 py-1.5 text-xs bg-surface-2 border border-surface-3 rounded hover:bg-surface-3 text-gray-400 hover:text-white transition"
                    title="Browse for file"
                  >
                    ...
                  </button>
                </div>
              </div>
            )}

            {/* PostgreSQL/MySQL fields */}
            {form.type !== 'sqlite' && (
              <>
                <div>
                  <label className="block text-[10px] text-gray-400 mb-1">Host</label>
                  <input
                    type="text"
                    value={form.host}
                    onChange={(e) => updateForm({ host: e.target.value })}
                    placeholder="localhost"
                    className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-400 mb-1">Port</label>
                  <input
                    type="number"
                    value={form.port}
                    onChange={(e) => updateForm({ port: e.target.value })}
                    placeholder={String(DEFAULT_PORTS[form.type] || '')}
                    min="1"
                    max="65535"
                    className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-400 mb-1">Username</label>
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => updateForm({ username: e.target.value })}
                    placeholder={form.type === 'postgresql' ? 'postgres' : 'root'}
                    className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-400 mb-1">Password</label>
                  <input
                    type="password"
                    value={form.password}
                    onChange={(e) => updateForm({ password: e.target.value })}
                    placeholder="Enter password"
                    className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-gray-400 mb-1">Database *</label>
                  <input
                    type="text"
                    value={form.database}
                    onChange={(e) => updateForm({ database: e.target.value })}
                    placeholder="mydb"
                    className="w-full px-2 py-1.5 bg-surface-1 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
                  />
                </div>
              </>
            )}
          </div>

          {/* Test result */}
          {testResult && (
            <div
              className={`mt-3 px-3 py-2 rounded text-xs ${
                testResult.success
                  ? 'bg-green-500/10 border border-green-500/30 text-green-400'
                  : 'bg-red-500/10 border border-red-500/30 text-red-400'
              }`}
            >
              {testResult.success
                ? `Connection successful! ${testResult.version || ''}`
                : `Connection failed: ${testResult.error}`}
            </div>
          )}

          {/* Form actions */}
          <div className="flex items-center justify-between mt-3">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="px-3 py-1.5 text-xs font-medium bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition-colors disabled:opacity-40"
            >
              {testing ? 'Testing...' : 'Test Connection'}
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setTestResult(null);
                  setError(null);
                }}
                className="px-3 py-1.5 text-xs text-gray-400 hover:text-white transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConnectFromForm}
                className="px-3 py-1.5 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-500 transition-colors"
              >
                Connect
              </button>
              <button
                type="button"
                onClick={handleSaveConnection}
                className="px-4 py-1.5 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors"
              >
                Save & Connect Later
              </button>
            </div>
          </div>

          {form.type !== 'sqlite' && (
            <div className="mt-2 text-[10px] text-gray-600">
              Passwords are never stored. You will be prompted each time you connect.
            </div>
          )}
        </div>
      )}

      {/* Saved connections list */}
      <div className="space-y-1">
        {connections.length === 0 && !showForm && (
          <div className="text-center py-12 text-xs text-gray-600">
            <div className="text-3xl mb-3 opacity-30">
              <DatabaseIcon />
            </div>
            <p>No database connections saved.</p>
            <p className="mt-1 text-gray-700">Click "New Connection" to get started.</p>
          </div>
        )}
        {connections.map((conn) => (
          <div
            key={conn.id}
            className="flex items-center justify-between p-3 bg-surface-0 border border-surface-3 rounded hover:border-surface-3/80 transition group"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <DatabaseIcon />
                <span className="text-sm font-medium text-white truncate">{conn.name}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-2 text-gray-400 uppercase tracking-wider">
                  {conn.type}
                </span>
              </div>
              <div className="text-xs text-gray-500 mt-0.5 ml-5">
                {conn.type === 'sqlite' ? (
                  <span className="text-gray-400">{conn.filePath}</span>
                ) : (
                  <span className="text-gray-400">
                    {conn.username || ''}@{conn.host || 'localhost'}
                    {conn.port ? `:${conn.port}` : ''}/{conn.database || ''}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0 ml-3">
              {deleteConfirm === conn.id ? (
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-red-400 mr-1">Delete?</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteConnection(conn.id)}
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
                    onClick={() => setDeleteConfirm(conn.id)}
                    className="px-2 py-1 text-[10px] text-gray-400 hover:text-red-400 hover:bg-surface-2 rounded transition opacity-0 group-hover:opacity-100"
                    title="Delete connection"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConnectWithPassword(conn)}
                    className="px-3 py-1 text-xs font-medium bg-green-600 text-white rounded hover:bg-green-500 transition-colors"
                  >
                    Connect
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Footer info */}
      <div className="mt-4 text-[10px] text-gray-600">
        {connections.length} connection{connections.length === 1 ? '' : 's'} saved.
        Supports SQLite, PostgreSQL (via psql), and MySQL (via mysql CLI).
      </div>
    </div>
  );
}

// ==================================================
// Results Table Component
// ==================================================

function ResultsTable({ result, loading, error, onExport, tableName }) {
  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-600 text-sm">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-gray-600 border-t-accent rounded-full animate-spin" />
          Loading...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="m-4 px-3 py-2 bg-red-500/10 border border-red-500/30 rounded text-xs text-red-400">
        <div className="font-medium mb-1">Query Error</div>
        <pre className="whitespace-pre-wrap font-mono text-[10px]">{error}</pre>
      </div>
    );
  }

  if (!result || !result.rows) {
    return null;
  }

  if (result.rows.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-600 text-sm">
        No rows returned
      </div>
    );
  }

  const columns = result.columns || Object.keys(result.rows[0]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Row count + export */}
      <div className="flex items-center justify-between px-4 py-1.5 bg-surface-1 border-b border-surface-3">
        <span className="text-[10px] text-gray-500">
          {result.rowCount || result.rows.length} row{(result.rowCount || result.rows.length) !== 1 ? 's' : ''} returned
        </span>
        <button
          type="button"
          onClick={onExport}
          className="px-2 py-1 text-[10px] text-gray-400 hover:text-white hover:bg-surface-2 rounded transition flex items-center gap-1"
          title="Export as CSV"
        >
          <DownloadIcon /> Export CSV
        </button>
      </div>

      {/* Scrollable table */}
      <div className="flex-1 overflow-auto">
        <table className="w-full text-xs border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-surface-2">
              <th className="px-3 py-1.5 text-left text-[10px] font-semibold text-gray-400 border-b border-surface-3 w-8">
                #
              </th>
              {columns.map((col) => (
                <th
                  key={col}
                  className="px-3 py-1.5 text-left text-[10px] font-semibold text-gray-400 border-b border-surface-3 whitespace-nowrap"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, i) => (
              <tr
                key={i}
                className="hover:bg-surface-2/50 transition-colors"
              >
                <td className="px-3 py-1 text-gray-600 border-b border-surface-3/50 font-mono text-[10px]">
                  {i + 1}
                </td>
                {columns.map((col) => {
                  const val = row[col];
                  const isNull = val === null || val === undefined;
                  return (
                    <td
                      key={col}
                      className="px-3 py-1 border-b border-surface-3/50 max-w-xs truncate"
                      title={isNull ? 'NULL' : String(val)}
                    >
                      {isNull ? (
                        <span className="text-gray-600 italic">NULL</span>
                      ) : (
                        <span className="text-gray-300">{String(val)}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
