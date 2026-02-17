import React, { useState, useEffect, useCallback, useRef } from 'react';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

const METHOD_COLORS = {
  GET: '#3fb950',
  POST: '#58a6ff',
  PUT: '#d29922',
  PATCH: '#d29922',
  DELETE: '#f85149',
  HEAD: '#8b949e',
  OPTIONS: '#8b949e',
};

function statusColor(code) {
  if (!code) return '#8b949e';
  if (code < 300) return '#3fb950';
  if (code < 400) return '#58a6ff';
  if (code < 500) return '#d29922';
  return '#f85149';
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function tryFormatJson(str) {
  try {
    const parsed = JSON.parse(str);
    return JSON.stringify(parsed, null, 2);
  } catch {
    return str;
  }
}

function isJsonResponse(headers) {
  const ct = headers?.['content-type'] || '';
  return ct.includes('json');
}

// Simple JSON syntax highlighting
function highlightJson(json) {
  if (!json) return '';
  return json
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(
      /("(\\u[\da-fA-F]{4}|\\[^u]|[^\\"])*"(\s*:)?)/g,
      (match) => {
        if (match.endsWith(':')) {
          return `<span style="color:#79c0ff">${match}</span>`;
        }
        return `<span style="color:#a5d6ff">${match}</span>`;
      }
    )
    .replace(/\b(true|false)\b/g, '<span style="color:#7ee787">$1</span>')
    .replace(/\bnull\b/g, '<span style="color:#8b949e">$1</span>')
    .replace(/\b(-?\d+\.?\d*([eE][+-]?\d+)?)\b/g, '<span style="color:#d2a8ff">$1</span>');
}

export default function ApiClient({ project }) {
  // Request builder state
  const [method, setMethod] = useState('GET');
  const [url, setUrl] = useState('');
  const [headers, setHeaders] = useState([{ key: '', value: '' }]);
  const [body, setBody] = useState('');
  const [contentType, setContentType] = useState('application/json');
  const [loading, setLoading] = useState(false);

  // Response state
  const [response, setResponse] = useState(null);
  const [responseViewMode, setResponseViewMode] = useState('pretty');
  const [showResponseHeaders, setShowResponseHeaders] = useState(false);

  // Saved requests & history
  const [savedRequests, setSavedRequests] = useState([]);
  const [requestHistory, setRequestHistory] = useState([]);
  const [saveName, setSaveName] = useState('');
  const [saveCollection, setSaveCollection] = useState('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [sidebarTab, setSidebarTab] = useState('saved');
  const [collectionFilter, setCollectionFilter] = useState(null);

  const urlInputRef = useRef(null);

  // Load saved requests and history
  useEffect(() => {
    if (!project?.id) return;
    const load = async () => {
      const saved = await window.api.apiClientGetSaved(project.id);
      setSavedRequests(saved || []);
      const hist = await window.api.apiClientGetHistory(project.id);
      setRequestHistory(hist || []);
    };
    load();
  }, [project?.id]);

  const handleSend = useCallback(async () => {
    if (!url.trim()) return;
    setLoading(true);
    setResponse(null);

    try {
      const activeHeaders = headers.filter((h) => h.key.trim());
      // Add content-type header for body-bearing methods
      const hasBody = body.trim() && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
      if (hasBody && !activeHeaders.some((h) => h.key.toLowerCase() === 'content-type')) {
        activeHeaders.push({ key: 'Content-Type', value: contentType });
      }

      const result = await window.api.httpSendRequest({
        method,
        url: url.trim(),
        headers: activeHeaders,
        body: hasBody ? body : undefined,
        timeout: 30000,
      });

      setResponse(result);

      // Add to history
      await window.api.apiClientAddHistory(project.id, {
        method,
        url: url.trim(),
        status: result.status || null,
        duration: result.duration || null,
      });

      // Refresh history
      const hist = await window.api.apiClientGetHistory(project.id);
      setRequestHistory(hist || []);
    } catch (err) {
      setResponse({ success: false, error: err.message, duration: 0 });
    } finally {
      setLoading(false);
    }
  }, [method, url, headers, body, contentType, project?.id]);

  const handleSaveRequest = useCallback(async () => {
    if (!saveName.trim() || !url.trim()) return;
    const result = await window.api.apiClientSave(project.id, {
      name: saveName.trim(),
      method,
      url: url.trim(),
      headers: headers.filter((h) => h.key.trim()),
      body,
      contentType,
      collection: saveCollection.trim() || null,
    });
    if (result.success) {
      const saved = await window.api.apiClientGetSaved(project.id);
      setSavedRequests(saved || []);
      setShowSaveDialog(false);
      setSaveName('');
      setSaveCollection('');
    }
  }, [saveName, saveCollection, method, url, headers, body, contentType, project?.id]);

  const handleLoadRequest = useCallback((req) => {
    setMethod(req.method || 'GET');
    setUrl(req.url || '');
    setHeaders(req.headers?.length ? req.headers : [{ key: '', value: '' }]);
    setBody(req.body || '');
    setContentType(req.contentType || 'application/json');
    setResponse(null);
  }, []);

  const handleDeleteRequest = useCallback(async (requestId) => {
    await window.api.apiClientDelete(project.id, requestId);
    const saved = await window.api.apiClientGetSaved(project.id);
    setSavedRequests(saved || []);
  }, [project?.id]);

  const handleReplayHistory = useCallback((entry) => {
    setMethod(entry.method || 'GET');
    setUrl(entry.url || '');
    setResponse(null);
  }, []);

  const addHeader = useCallback(() => {
    setHeaders((prev) => [...prev, { key: '', value: '' }]);
  }, []);

  const removeHeader = useCallback((index) => {
    setHeaders((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updateHeader = useCallback((index, field, value) => {
    setHeaders((prev) => prev.map((h, i) => (i === index ? { ...h, [field]: value } : h)));
  }, []);

  const formatBody = useCallback(() => {
    if (contentType === 'application/json') {
      setBody(tryFormatJson(body));
    }
  }, [body, contentType]);

  const copyResponse = useCallback(() => {
    if (response?.body) {
      window.api.writeClipboard(response.body);
    }
  }, [response]);

  // Keyboard: Ctrl+Enter to send
  const handleKeyDown = useCallback(
    (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSend();
      }
    },
    [handleSend]
  );

  // Get unique collections
  const collections = [...new Set(savedRequests.filter((r) => r.collection).map((r) => r.collection))];

  // Filter saved requests by collection
  const filteredSaved = collectionFilter
    ? savedRequests.filter((r) => r.collection === collectionFilter)
    : savedRequests;

  const showBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

  return (
    <div className="flex h-full" onKeyDown={handleKeyDown}>
      {/* Sidebar */}
      <div className="w-64 flex-shrink-0 border-r border-surface-3 bg-surface-1 flex flex-col">
        {/* Sidebar tabs */}
        <div className="flex border-b border-surface-3">
          <button
            type="button"
            onClick={() => setSidebarTab('saved')}
            className={`flex-1 px-3 py-2 text-xs font-medium transition ${
              sidebarTab === 'saved' ? 'text-white border-b-2 border-accent' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            Saved ({savedRequests.length})
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('history')}
            className={`flex-1 px-3 py-2 text-xs font-medium transition ${
              sidebarTab === 'history' ? 'text-white border-b-2 border-accent' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            History ({requestHistory.length})
          </button>
        </div>

        {sidebarTab === 'saved' && (
          <div className="flex-1 overflow-y-auto">
            {/* Collection filter */}
            {collections.length > 0 && (
              <div className="px-3 py-2 border-b border-surface-3">
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setCollectionFilter(null)}
                    className={`px-2 py-0.5 text-[10px] rounded transition ${
                      !collectionFilter ? 'bg-accent/30 text-white' : 'bg-surface-2 text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    All
                  </button>
                  {collections.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => setCollectionFilter(collectionFilter === col ? null : col)}
                      className={`px-2 py-0.5 text-[10px] rounded transition ${
                        collectionFilter === col
                          ? 'bg-accent/30 text-white'
                          : 'bg-surface-2 text-gray-400 hover:text-gray-200'
                      }`}
                    >
                      {col}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {filteredSaved.length === 0 && (
              <div className="px-3 py-6 text-xs text-gray-500 text-center">
                No saved requests yet.
                <br />
                Send a request and click Save.
              </div>
            )}

            {filteredSaved.map((req) => (
              <div
                key={req.id}
                className="group px-3 py-2 border-b border-surface-3/50 hover:bg-surface-2 cursor-pointer transition"
                onClick={() => handleLoadRequest(req)}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="text-[10px] font-bold flex-shrink-0"
                    style={{ color: METHOD_COLORS[req.method] || '#8b949e' }}
                  >
                    {req.method}
                  </span>
                  <span className="text-xs text-white truncate">{req.name}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteRequest(req.id);
                    }}
                    className="ml-auto opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition text-xs"
                    title="Delete"
                  >
                    x
                  </button>
                </div>
                <div className="text-[10px] text-gray-500 truncate mt-0.5">{req.url}</div>
                {req.collection && (
                  <span className="inline-block mt-1 px-1.5 py-0 text-[9px] bg-surface-3 text-gray-400 rounded">
                    {req.collection}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}

        {sidebarTab === 'history' && (
          <div className="flex-1 overflow-y-auto">
            {requestHistory.length === 0 && (
              <div className="px-3 py-6 text-xs text-gray-500 text-center">No request history yet.</div>
            )}

            {requestHistory.map((entry) => (
              <div
                key={entry.id}
                className="group px-3 py-2 border-b border-surface-3/50 hover:bg-surface-2 cursor-pointer transition"
                onClick={() => handleReplayHistory(entry)}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="text-[10px] font-bold flex-shrink-0"
                    style={{ color: METHOD_COLORS[entry.method] || '#8b949e' }}
                  >
                    {entry.method}
                  </span>
                  {entry.status && (
                    <span className="text-[10px] font-mono" style={{ color: statusColor(entry.status) }}>
                      {entry.status}
                    </span>
                  )}
                  {entry.duration && (
                    <span className="text-[10px] text-gray-500">{formatDuration(entry.duration)}</span>
                  )}
                </div>
                <div className="text-[10px] text-gray-400 truncate mt-0.5">{entry.url}</div>
                <div className="text-[9px] text-gray-600 mt-0.5">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* URL bar */}
        <div className="flex items-center gap-2 px-4 py-3 bg-surface-1 border-b border-surface-3">
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="px-2 py-1.5 text-xs font-bold rounded bg-surface-2 border border-surface-3 text-white focus:outline-none focus:border-accent min-w-[80px]"
            style={{ color: METHOD_COLORS[method] || '#fff' }}
          >
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <input
            ref={urlInputRef}
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="https://api.example.com/endpoint"
            className="flex-1 px-3 py-1.5 text-sm bg-surface-0 border border-surface-3 rounded text-white placeholder-gray-600 focus:outline-none focus:border-accent font-mono"
          />

          <button
            type="button"
            onClick={handleSend}
            disabled={loading || !url.trim()}
            className={`px-4 py-1.5 text-xs font-semibold rounded transition ${
              loading || !url.trim()
                ? 'bg-surface-3 text-gray-500 cursor-not-allowed'
                : 'bg-accent hover:bg-accent-hover text-white'
            }`}
          >
            {loading ? (
              <span className="flex items-center gap-1.5">
                <svg className="animate-spin h-3 w-3" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Sending...
              </span>
            ) : (
              'Send'
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowSaveDialog(true)}
            disabled={!url.trim()}
            className="px-3 py-1.5 text-xs rounded bg-surface-2 border border-surface-3 text-gray-400 hover:text-white hover:border-accent transition disabled:opacity-40 disabled:cursor-not-allowed"
            title="Save request"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" />
              <polyline points="17 21 17 13 7 13 7 21" />
              <polyline points="7 3 7 8 15 8" />
            </svg>
          </button>
        </div>

        {/* Save dialog */}
        {showSaveDialog && (
          <div className="px-4 py-3 bg-surface-2 border-b border-surface-3 flex items-center gap-3">
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Request name"
              className="flex-1 px-2 py-1 text-xs bg-surface-0 border border-surface-3 rounded text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveRequest();
                if (e.key === 'Escape') setShowSaveDialog(false);
              }}
            />
            <input
              type="text"
              value={saveCollection}
              onChange={(e) => setSaveCollection(e.target.value)}
              placeholder="Collection (optional)"
              className="w-40 px-2 py-1 text-xs bg-surface-0 border border-surface-3 rounded text-white placeholder-gray-600 focus:outline-none focus:border-accent"
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveRequest();
                if (e.key === 'Escape') setShowSaveDialog(false);
              }}
            />
            <button
              type="button"
              onClick={handleSaveRequest}
              disabled={!saveName.trim()}
              className="px-3 py-1 text-xs font-medium rounded bg-accent text-white hover:bg-accent-hover transition disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowSaveDialog(false)}
              className="px-2 py-1 text-xs text-gray-400 hover:text-white transition"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Request options */}
        <div className="flex-shrink-0 border-b border-surface-3">
          <RequestOptions
            headers={headers}
            body={body}
            contentType={contentType}
            showBody={showBody}
            onAddHeader={addHeader}
            onRemoveHeader={removeHeader}
            onUpdateHeader={updateHeader}
            onSetBody={setBody}
            onSetContentType={setContentType}
            onFormatBody={formatBody}
          />
        </div>

        {/* Response */}
        <div className="flex-1 overflow-auto">
          {!response && !loading && (
            <div className="flex items-center justify-center h-full text-gray-500 text-sm">
              <div className="text-center">
                <svg
                  className="mx-auto mb-3 opacity-30"
                  width="48"
                  height="48"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 8v8M8 12h8" />
                </svg>
                <p>Enter a URL and click Send</p>
                <p className="text-xs text-gray-600 mt-1">Ctrl+Enter to send from anywhere</p>
              </div>
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center h-32">
              <div className="flex items-center gap-2 text-gray-400 text-sm">
                <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Sending request...
              </div>
            </div>
          )}

          {response && (
            <ResponseViewer
              response={response}
              viewMode={responseViewMode}
              onSetViewMode={setResponseViewMode}
              showHeaders={showResponseHeaders}
              onToggleHeaders={() => setShowResponseHeaders(!showResponseHeaders)}
              onCopy={copyResponse}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function RequestOptions({
  headers,
  body,
  contentType,
  showBody,
  onAddHeader,
  onRemoveHeader,
  onUpdateHeader,
  onSetBody,
  onSetContentType,
  onFormatBody,
}) {
  const [activeSection, setActiveSection] = useState('headers');

  return (
    <div>
      <div className="flex border-b border-surface-3 bg-surface-1">
        <button
          type="button"
          onClick={() => setActiveSection('headers')}
          className={`px-4 py-2 text-xs font-medium transition border-b-2 ${
            activeSection === 'headers' ? 'border-accent text-white' : 'border-transparent text-gray-400 hover:text-gray-200'
          }`}
        >
          Headers
          {headers.filter((h) => h.key.trim()).length > 0 && (
            <span className="ml-1.5 px-1.5 py-0 text-[9px] bg-surface-3 rounded-full">
              {headers.filter((h) => h.key.trim()).length}
            </span>
          )}
        </button>
        {showBody && (
          <button
            type="button"
            onClick={() => setActiveSection('body')}
            className={`px-4 py-2 text-xs font-medium transition border-b-2 ${
              activeSection === 'body' ? 'border-accent text-white' : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            Body
            {body.trim() && <span className="ml-1.5 w-1.5 h-1.5 inline-block rounded-full bg-accent" />}
          </button>
        )}
      </div>

      {activeSection === 'headers' && (
        <div className="px-4 py-2 max-h-40 overflow-y-auto">
          {headers.map((header, index) => (
            <div key={index} className="flex items-center gap-2 mb-1.5">
              <input
                type="text"
                value={header.key}
                onChange={(e) => onUpdateHeader(index, 'key', e.target.value)}
                placeholder="Header name"
                className="flex-1 px-2 py-1 text-xs bg-surface-0 border border-surface-3 rounded text-white placeholder-gray-600 focus:outline-none focus:border-accent font-mono"
              />
              <input
                type="text"
                value={header.value}
                onChange={(e) => onUpdateHeader(index, 'value', e.target.value)}
                placeholder="Value"
                className="flex-1 px-2 py-1 text-xs bg-surface-0 border border-surface-3 rounded text-white placeholder-gray-600 focus:outline-none focus:border-accent font-mono"
              />
              <button
                type="button"
                onClick={() => onRemoveHeader(index)}
                className="p-1 text-gray-500 hover:text-red-400 transition"
                title="Remove header"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={onAddHeader}
            className="text-xs text-accent hover:text-accent-hover transition mt-1"
          >
            + Add header
          </button>
        </div>
      )}

      {activeSection === 'body' && showBody && (
        <div className="px-4 py-2">
          <div className="flex items-center gap-2 mb-2">
            <label className="text-[10px] text-gray-400 uppercase tracking-wider">Content-Type:</label>
            <select
              value={contentType}
              onChange={(e) => onSetContentType(e.target.value)}
              className="px-2 py-0.5 text-xs bg-surface-2 border border-surface-3 rounded text-gray-300 focus:outline-none focus:border-accent"
            >
              <option value="application/json">JSON</option>
              <option value="application/x-www-form-urlencoded">Form URL Encoded</option>
              <option value="text/plain">Plain Text</option>
              <option value="text/xml">XML</option>
              <option value="text/html">HTML</option>
            </select>
            {contentType === 'application/json' && (
              <button
                type="button"
                onClick={onFormatBody}
                className="text-[10px] text-accent hover:text-accent-hover transition ml-auto"
              >
                Format JSON
              </button>
            )}
          </div>
          <textarea
            value={body}
            onChange={(e) => onSetBody(e.target.value)}
            placeholder={
              contentType === 'application/json'
                ? '{\n  "key": "value"\n}'
                : 'Request body...'
            }
            className="w-full h-32 px-3 py-2 text-xs bg-surface-0 border border-surface-3 rounded text-white placeholder-gray-600 focus:outline-none focus:border-accent font-mono resize-y"
            spellCheck={false}
          />
        </div>
      )}
    </div>
  );
}

function ResponseViewer({ response, viewMode, onSetViewMode, showHeaders, onToggleHeaders, onCopy }) {
  const isJson = response.success && isJsonResponse(response.headers);
  const formattedBody =
    viewMode === 'pretty' && isJson ? tryFormatJson(response.body) : response.body || '';

  return (
    <div className="flex flex-col h-full">
      {/* Response status bar */}
      <div className="flex items-center gap-3 px-4 py-2 bg-surface-1 border-b border-surface-3 flex-shrink-0">
        {response.success ? (
          <>
            <span className="text-sm font-bold font-mono" style={{ color: statusColor(response.status) }}>
              {response.status}
            </span>
            <span className="text-xs text-gray-400">{response.statusText}</span>
          </>
        ) : (
          <span className="text-sm font-bold text-red-400">Error</span>
        )}

        {response.duration != null && (
          <span className="text-xs text-gray-500 font-mono">{formatDuration(response.duration)}</span>
        )}

        {response.success && response.body && (
          <span className="text-xs text-gray-500">
            {(new TextEncoder().encode(response.body).length / 1024).toFixed(1)} KB
          </span>
        )}

        <div className="ml-auto flex items-center gap-2">
          {response.success && (
            <>
              <button
                type="button"
                onClick={onToggleHeaders}
                className={`px-2 py-0.5 text-[10px] rounded transition ${
                  showHeaders ? 'bg-accent/20 text-accent' : 'bg-surface-2 text-gray-400 hover:text-gray-200'
                }`}
              >
                Headers
                {response.headers && (
                  <span className="ml-1 opacity-60">({Object.keys(response.headers).length})</span>
                )}
              </button>

              <div className="flex bg-surface-2 rounded overflow-hidden">
                <button
                  type="button"
                  onClick={() => onSetViewMode('pretty')}
                  className={`px-2 py-0.5 text-[10px] transition ${
                    viewMode === 'pretty' ? 'bg-accent/30 text-white' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Pretty
                </button>
                <button
                  type="button"
                  onClick={() => onSetViewMode('raw')}
                  className={`px-2 py-0.5 text-[10px] transition ${
                    viewMode === 'raw' ? 'bg-accent/30 text-white' : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Raw
                </button>
              </div>

              <button
                type="button"
                onClick={onCopy}
                className="px-2 py-0.5 text-[10px] rounded bg-surface-2 text-gray-400 hover:text-white transition"
                title="Copy response body"
              >
                Copy
              </button>
            </>
          )}
        </div>
      </div>

      {/* Response headers (collapsible) */}
      {showHeaders && response.success && response.headers && (
        <div className="px-4 py-2 bg-surface-2/50 border-b border-surface-3 max-h-40 overflow-y-auto flex-shrink-0">
          <table className="w-full text-xs">
            <tbody>
              {Object.entries(response.headers).map(([key, value]) => (
                <tr key={key} className="border-b border-surface-3/30">
                  <td className="py-0.5 pr-3 text-accent font-mono whitespace-nowrap align-top">{key}</td>
                  <td className="py-0.5 text-gray-300 font-mono break-all">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Response body */}
      <div className="flex-1 overflow-auto">
        {!response.success && (
          <div className="px-4 py-4 text-sm text-red-400">
            <div className="font-semibold mb-1">Request Failed</div>
            <div className="text-xs text-gray-400">{response.error}</div>
          </div>
        )}

        {response.success && response.body && (
          <pre className="px-4 py-3 text-xs font-mono text-gray-300 whitespace-pre-wrap break-words">
            {viewMode === 'pretty' && isJson ? (
              <code dangerouslySetInnerHTML={{ __html: highlightJson(formattedBody) }} />
            ) : (
              formattedBody
            )}
          </pre>
        )}

        {response.success && !response.body && (
          <div className="px-4 py-4 text-xs text-gray-500">No response body</div>
        )}
      </div>
    </div>
  );
}
