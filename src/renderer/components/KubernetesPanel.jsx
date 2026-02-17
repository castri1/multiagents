import React, { useState, useEffect, useCallback, useRef } from 'react';

// Pod status colors
const STATUS_COLORS = {
  Running: 'text-success',
  Succeeded: 'text-success',
  Pending: 'text-warning',
  Failed: 'text-danger',
  CrashLoopBackOff: 'text-danger',
  Error: 'text-danger',
  ImagePullBackOff: 'text-danger',
  ErrImagePull: 'text-danger',
  Terminating: 'text-gray-400',
  NotReady: 'text-warning',
  Unknown: 'text-gray-500',
  Completed: 'text-gray-400',
  ContainerCreating: 'text-accent',
  Init: 'text-accent',
};

// Log level patterns and colors
const LOG_LEVELS = [
  { pattern: /\b(ERROR|FATAL|CRITICAL|SEVERE)\b/i, className: 'k8s-log-error', level: 'ERROR' },
  { pattern: /\b(WARN|WARNING)\b/i, className: 'k8s-log-warn', level: 'WARN' },
  { pattern: /\b(INFO|NOTICE)\b/i, className: 'k8s-log-info', level: 'INFO' },
  { pattern: /\b(DEBUG|TRACE|VERBOSE)\b/i, className: 'k8s-log-debug', level: 'DEBUG' },
];

function classifyLogLine(line) {
  for (const { pattern, className, level } of LOG_LEVELS) {
    if (pattern.test(line)) return { className, level };
  }
  return { className: '', level: '' };
}

// Try to extract timestamp from beginning of log line
function parseTimestamp(line) {
  // ISO 8601 format: 2024-01-15T10:30:00.123Z
  const isoMatch = line.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)\s/);
  if (isoMatch) {
    return { timestamp: isoMatch[1], rest: line.slice(isoMatch[0].length) };
  }
  // Common log timestamp: 2024-01-15 10:30:00
  const commonMatch = line.match(/^(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}(?:\.\d+)?)\s/);
  if (commonMatch) {
    return { timestamp: commonMatch[1], rest: line.slice(commonMatch[0].length) };
  }
  return { timestamp: null, rest: line };
}

let streamIdCounter = 0;

export default function KubernetesPanel() {
  // Connection state
  const [contexts, setContexts] = useState([]);
  const [currentContext, setCurrentContext] = useState('');
  const [namespaces, setNamespaces] = useState([]);
  const [selectedNamespace, setSelectedNamespace] = useState('default');
  const [pods, setPods] = useState([]);
  const [selectedPod, setSelectedPod] = useState(null);
  const [selectedContainer, setSelectedContainer] = useState('');

  // Loading / error states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [podsLoading, setPodsLoading] = useState(false);

  // Log state
  const [logLines, setLogLines] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState(null);
  const [filterText, setFilterText] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [regexError, setRegexError] = useState(null);
  const [autoScroll, setAutoScroll] = useState(true);

  // Refs
  const logContainerRef = useRef(null);
  const streamIdRef = useRef(null);
  const cleanupFnsRef = useRef([]);
  const podRefreshRef = useRef(null);

  // Fetch contexts on mount
  useEffect(() => {
    fetchContexts();
  }, []);

  const fetchContexts = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await window.api.k8sGetContexts();
      if (result.success) {
        setContexts(result.contexts);
        setCurrentContext(result.current);
        // Fetch namespaces for current context
        if (result.current) {
          await fetchNamespaces();
        }
      } else {
        setError(result.error);
      }
    } catch (e) {
      setError(e.message);
    }
    setLoading(false);
  };

  const handleSetContext = async (ctx) => {
    setError(null);
    const result = await window.api.k8sSetContext(ctx);
    if (result.success) {
      setCurrentContext(ctx);
      setSelectedPod(null);
      stopStream();
      setLogLines([]);
      await fetchNamespaces();
    } else {
      setError(result.error);
    }
  };

  const fetchNamespaces = async () => {
    try {
      const result = await window.api.k8sGetNamespaces();
      if (result.success) {
        setNamespaces(result.namespaces);
        if (result.namespaces.length > 0 && !result.namespaces.includes(selectedNamespace)) {
          setSelectedNamespace(result.namespaces.includes('default') ? 'default' : result.namespaces[0]);
        }
      } else {
        setError(result.error);
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const fetchPods = useCallback(async () => {
    if (!selectedNamespace) return;
    setPodsLoading(true);
    try {
      const result = await window.api.k8sGetPods(selectedNamespace);
      if (result.success) {
        setPods(result.pods);
      } else {
        setError(result.error);
      }
    } catch (e) {
      setError(e.message);
    }
    setPodsLoading(false);
  }, [selectedNamespace]);

  // Fetch pods when namespace changes and auto-refresh every 10s
  useEffect(() => {
    if (!selectedNamespace) return;
    fetchPods();
    podRefreshRef.current = setInterval(fetchPods, 10000);
    return () => {
      if (podRefreshRef.current) clearInterval(podRefreshRef.current);
    };
  }, [selectedNamespace, fetchPods]);

  // Handle namespace change
  const handleNamespaceChange = (ns) => {
    setSelectedNamespace(ns);
    setSelectedPod(null);
    stopStream();
    setLogLines([]);
    setPods([]);
  };

  // Stop current log stream
  const stopStream = useCallback(() => {
    if (streamIdRef.current) {
      window.api.k8sStopStream(streamIdRef.current);
      // Clean up IPC listeners
      cleanupFnsRef.current.forEach((fn) => fn());
      cleanupFnsRef.current = [];
      streamIdRef.current = null;
    }
    setIsStreaming(false);
    setStreamError(null);
  }, []);

  // Start streaming logs for a pod
  const startStream = useCallback(
    async (pod, container) => {
      // Stop existing stream first
      stopStream();

      const newStreamId = `k8s-log-${++streamIdCounter}`;
      streamIdRef.current = newStreamId;
      setLogLines([]);
      setStreamError(null);
      setIsStreaming(true);
      setAutoScroll(true);

      // Set up IPC listeners
      const cleanupData = window.api.onK8sLogData(newStreamId, (data) => {
        const lines = data.split('\n').filter((l) => l.length > 0);
        setLogLines((prev) => {
          const newLines = [...prev, ...lines];
          // Keep max 10000 lines to prevent memory issues
          if (newLines.length > 10000) {
            return newLines.slice(newLines.length - 10000);
          }
          return newLines;
        });
      });

      const cleanupError = window.api.onK8sLogError(newStreamId, (errMsg) => {
        setStreamError(errMsg);
      });

      const cleanupEnd = window.api.onK8sLogEnd(newStreamId, () => {
        setIsStreaming(false);
      });

      cleanupFnsRef.current = [cleanupData, cleanupError, cleanupEnd];

      // Start the stream
      const result = await window.api.k8sStreamLogs(
        newStreamId,
        selectedNamespace,
        pod.name,
        container || ''
      );

      if (!result.success) {
        setStreamError(result.error || 'Failed to start log stream');
        setIsStreaming(false);
      }
    },
    [selectedNamespace, stopStream]
  );

  // Cleanup streams on unmount
  useEffect(() => {
    return () => {
      if (streamIdRef.current) {
        window.api.k8sStopStream(streamIdRef.current);
        cleanupFnsRef.current.forEach((fn) => fn());
      }
    };
  }, []);

  // Handle pod selection
  const handlePodClick = (pod) => {
    setSelectedPod(pod);
    const container = pod.containers.length > 1 ? pod.containers[0] : '';
    setSelectedContainer(container);
    startStream(pod, container);
  };

  // Handle container change for multi-container pods
  const handleContainerChange = (container) => {
    setSelectedContainer(container);
    if (selectedPod) {
      startStream(selectedPod, container);
    }
  };

  // Auto-scroll log viewer
  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logLines, autoScroll]);

  // Detect manual scroll up to pause auto-scroll
  const handleLogScroll = () => {
    if (!logContainerRef.current) return;
    const el = logContainerRef.current;
    const isAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 50;
    setAutoScroll(isAtBottom);
  };

  // Filter logic
  const getFilteredLines = () => {
    if (!filterText) return logLines;

    if (useRegex) {
      try {
        const re = new RegExp(filterText, 'i');
        if (regexError) setRegexError(null);
        return logLines.filter((line) => re.test(line));
      } catch (e) {
        if (!regexError) setRegexError(e.message);
        return logLines;
      }
    } else {
      const lower = filterText.toLowerCase();
      return logLines.filter((line) => line.toLowerCase().includes(lower));
    }
  };

  // Validate regex on change
  useEffect(() => {
    if (useRegex && filterText) {
      try {
        new RegExp(filterText, 'i');
        setRegexError(null);
      } catch (e) {
        setRegexError(e.message);
      }
    } else {
      setRegexError(null);
    }
  }, [filterText, useRegex]);

  const handleCopyAll = () => {
    const text = getFilteredLines().join('\n');
    if (window.api.writeClipboard) {
      window.api.writeClipboard(text);
    }
  };

  const handleClearLogs = () => {
    setLogLines([]);
  };

  const filteredLines = getFilteredLines();

  // Render loading state
  if (loading) {
    return <div className="p-4 text-xs text-gray-500">Connecting to Kubernetes cluster...</div>;
  }

  // Render error state (kubectl not installed or no cluster)
  if (error && contexts.length === 0) {
    return (
      <div className="p-4">
        <div className="flex items-center gap-2 mb-3">
          <K8sIcon />
          <h3 className="text-sm font-semibold text-gray-300">Kubernetes</h3>
        </div>
        <div className="p-4 bg-surface-2 rounded-lg border border-surface-3">
          <p className="text-xs text-gray-400 mb-2">Unable to connect to Kubernetes:</p>
          <p className="text-xs text-danger font-mono">{error}</p>
          <button
            onClick={fetchContexts}
            className="mt-3 px-3 py-1.5 text-xs bg-surface-3 text-gray-300 rounded hover:bg-surface-3/80 transition"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header bar */}
      <div className="flex items-center gap-3 px-4 py-2 bg-surface-1 border-b border-surface-3 flex-wrap">
        <div className="flex items-center gap-2">
          <K8sIcon />
          <span className="text-xs font-semibold text-gray-300">K8s</span>
        </div>

        {/* Context selector */}
        <div className="flex items-center gap-1.5">
          <label className="text-[10px] text-gray-500 uppercase">Context</label>
          <select
            value={currentContext}
            onChange={(e) => handleSetContext(e.target.value)}
            className="text-xs bg-surface-2 border border-surface-3 text-gray-300 rounded px-2 py-1 focus:outline-none focus:border-accent max-w-[200px]"
          >
            {contexts.map((ctx) => (
              <option key={ctx} value={ctx}>
                {ctx}
              </option>
            ))}
          </select>
        </div>

        {/* Namespace selector */}
        <div className="flex items-center gap-1.5">
          <label className="text-[10px] text-gray-500 uppercase">Namespace</label>
          <select
            value={selectedNamespace}
            onChange={(e) => handleNamespaceChange(e.target.value)}
            className="text-xs bg-surface-2 border border-surface-3 text-gray-300 rounded px-2 py-1 focus:outline-none focus:border-accent max-w-[200px]"
          >
            {namespaces.map((ns) => (
              <option key={ns} value={ns}>
                {ns}
              </option>
            ))}
          </select>
        </div>

        {/* Refresh button */}
        <button
          onClick={fetchPods}
          disabled={podsLoading}
          className="px-2 py-1 text-xs bg-surface-2 text-gray-400 rounded hover:bg-surface-3 hover:text-gray-200 transition disabled:opacity-40"
        >
          {podsLoading ? 'Loading...' : 'Refresh'}
        </button>

        {error && (
          <span className="text-[10px] text-danger truncate max-w-[300px]">{error}</span>
        )}
      </div>

      {/* Main content: Pod list + Log viewer */}
      <div className="flex flex-1 min-h-0">
        {/* Pod list sidebar */}
        <div className="w-64 flex-shrink-0 border-r border-surface-3 overflow-y-auto bg-surface-0">
          <div className="px-3 py-2 text-[10px] text-gray-500 uppercase tracking-wider font-semibold border-b border-surface-3">
            Pods ({pods.length})
          </div>
          {pods.length === 0 && !podsLoading && (
            <div className="px-3 py-4 text-xs text-gray-600 text-center">No pods found</div>
          )}
          {pods.map((pod) => {
            const statusColor = STATUS_COLORS[pod.status] || 'text-gray-500';
            const isSelected = selectedPod?.name === pod.name;
            return (
              <div
                key={pod.name}
                onClick={() => handlePodClick(pod)}
                className={`px-3 py-2 cursor-pointer border-b border-surface-3/50 transition ${
                  isSelected
                    ? 'bg-accent/10 border-l-2 border-l-accent'
                    : 'hover:bg-surface-2/50 border-l-2 border-l-transparent'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span className={`text-[8px] ${statusColor}`}>&#9679;</span>
                  <span className="text-xs font-medium text-gray-200 truncate">{pod.name}</span>
                </div>
                <div className="flex items-center gap-2 mt-0.5 pl-3.5">
                  <span className={`text-[10px] ${statusColor}`}>{pod.status}</span>
                  {pod.restartCount > 0 && (
                    <span className="text-[10px] text-warning">
                      {pod.restartCount} restart{pod.restartCount !== 1 ? 's' : ''}
                    </span>
                  )}
                  {pod.containers.length > 1 && (
                    <span className="text-[10px] text-gray-600">
                      {pod.containers.length}c
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Log viewer */}
        <div className="flex-1 flex flex-col min-w-0">
          {!selectedPod ? (
            <div className="flex-1 flex items-center justify-center">
              <div className="text-center">
                <K8sIcon size={32} muted />
                <p className="text-xs text-gray-600 mt-2">Select a pod to view logs</p>
              </div>
            </div>
          ) : (
            <>
              {/* Log toolbar */}
              <div className="flex items-center gap-2 px-3 py-1.5 bg-surface-1 border-b border-surface-3">
                <span className="text-xs text-gray-300 font-medium truncate">
                  {selectedPod.name}
                </span>

                {/* Container selector for multi-container pods */}
                {selectedPod.containers.length > 1 && (
                  <select
                    value={selectedContainer}
                    onChange={(e) => handleContainerChange(e.target.value)}
                    className="text-[11px] bg-surface-2 border border-surface-3 text-gray-300 rounded px-1.5 py-0.5 focus:outline-none focus:border-accent"
                  >
                    {selectedPod.containers.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}

                {/* Streaming indicator */}
                {isStreaming && (
                  <span className="flex items-center gap-1 text-[10px] text-success">
                    <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                    Streaming
                  </span>
                )}

                <div className="flex-1" />

                {/* Filter bar */}
                <div className="flex items-center gap-1">
                  <div className="relative">
                    <input
                      type="text"
                      value={filterText}
                      onChange={(e) => setFilterText(e.target.value)}
                      placeholder="Filter logs..."
                      className={`text-[11px] bg-surface-2 border rounded px-2 py-0.5 w-48 focus:outline-none focus:border-accent text-gray-300 placeholder-gray-600 ${
                        regexError ? 'border-danger' : 'border-surface-3'
                      }`}
                    />
                    {filterText && (
                      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] text-gray-600">
                        {filteredLines.length}/{logLines.length}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setUseRegex(!useRegex)}
                    className={`px-1.5 py-0.5 text-[10px] rounded border transition ${
                      useRegex
                        ? 'border-accent text-accent bg-accent/10'
                        : 'border-surface-3 text-gray-500 hover:text-gray-300'
                    }`}
                    title="Toggle regex filter"
                  >
                    .*
                  </button>
                </div>

                {/* Action buttons */}
                <div className="flex items-center gap-1 ml-1">
                  {!autoScroll && (
                    <button
                      onClick={() => {
                        setAutoScroll(true);
                        if (logContainerRef.current) {
                          logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
                        }
                      }}
                      className="px-1.5 py-0.5 text-[10px] bg-accent/20 text-accent rounded hover:bg-accent/30 transition"
                      title="Resume auto-scroll"
                    >
                      Scroll to Bottom
                    </button>
                  )}
                  <button
                    onClick={handleCopyAll}
                    className="px-1.5 py-0.5 text-[10px] text-gray-400 border border-surface-3 rounded hover:text-gray-200 hover:bg-surface-2 transition"
                    title="Copy all visible logs"
                  >
                    Copy
                  </button>
                  <button
                    onClick={handleClearLogs}
                    className="px-1.5 py-0.5 text-[10px] text-gray-400 border border-surface-3 rounded hover:text-gray-200 hover:bg-surface-2 transition"
                    title="Clear log buffer"
                  >
                    Clear
                  </button>
                  {isStreaming ? (
                    <button
                      onClick={stopStream}
                      className="px-1.5 py-0.5 text-[10px] text-danger border border-danger/30 rounded hover:bg-danger/10 transition"
                    >
                      Stop
                    </button>
                  ) : (
                    <button
                      onClick={() => selectedPod && startStream(selectedPod, selectedContainer)}
                      className="px-1.5 py-0.5 text-[10px] text-success border border-success/30 rounded hover:bg-success/10 transition"
                    >
                      Reconnect
                    </button>
                  )}
                </div>
              </div>

              {/* Stream error banner */}
              {streamError && (
                <div className="px-3 py-1.5 bg-danger/10 border-b border-danger/20 text-[11px] text-danger">
                  {streamError}
                </div>
              )}

              {/* Regex error banner */}
              {regexError && (
                <div className="px-3 py-1 bg-warning/10 border-b border-warning/20 text-[10px] text-warning">
                  Invalid regex: {regexError}
                </div>
              )}

              {/* Log output area */}
              <div
                ref={logContainerRef}
                onScroll={handleLogScroll}
                className="flex-1 overflow-auto bg-surface-0 p-2 font-mono text-[11px] leading-relaxed"
              >
                {filteredLines.length === 0 && logLines.length === 0 && isStreaming && (
                  <div className="text-gray-600 text-center py-8">Waiting for log output...</div>
                )}
                {filteredLines.length === 0 && logLines.length > 0 && filterText && (
                  <div className="text-gray-600 text-center py-8">
                    No lines match the current filter
                  </div>
                )}
                {filteredLines.map((line, idx) => {
                  const { className: levelClass } = classifyLogLine(line);
                  const { timestamp, rest } = parseTimestamp(line);
                  return (
                    <div key={idx} className={`whitespace-pre-wrap break-all ${levelClass}`}>
                      {timestamp && (
                        <span className="k8s-log-timestamp">{timestamp} </span>
                      )}
                      {timestamp ? rest : line}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// K8s wheel/helm icon
function K8sIcon({ size = 16, muted = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={muted ? 'text-gray-600' : 'text-accent'}
    >
      <circle cx="12" cy="12" r="10" />
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="2" x2="12" y2="8" />
      <line x1="12" y1="16" x2="12" y2="22" />
      <line x1="2" y1="12" x2="8" y2="12" />
      <line x1="16" y1="12" x2="22" y2="12" />
      <line x1="4.93" y1="4.93" x2="8.46" y2="8.46" />
      <line x1="15.54" y1="15.54" x2="19.07" y2="19.07" />
      <line x1="4.93" y1="19.07" x2="8.46" y2="15.54" />
      <line x1="15.54" y1="8.46" x2="19.07" y2="4.93" />
    </svg>
  );
}
