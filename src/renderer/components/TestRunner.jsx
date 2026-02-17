import React, { useState, useEffect, useCallback, useRef } from 'react';

const STATUS_ICONS = {
  passed: { symbol: '\u2713', color: 'text-success' },     // checkmark
  failed: { symbol: '\u2717', color: 'text-danger' },      // X
  skipped: { symbol: '\u2014', color: 'text-warning' },    // dash
};

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'passed', label: 'Passed' },
  { id: 'failed', label: 'Failed' },
  { id: 'skipped', label: 'Skipped' },
];

export default function TestRunner({ project }) {
  const [framework, setFramework] = useState(null);
  const [configFile, setConfigFile] = useState(null);
  const [detecting, setDetecting] = useState(false);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState(null);
  const [rawOutput, setRawOutput] = useState('');
  const [filter, setFilter] = useState('all');
  const [expandedTests, setExpandedTests] = useState(new Set());
  const [showOutput, setShowOutput] = useState(false);
  const [testFile, setTestFile] = useState('');
  const [watchMode, setWatchMode] = useState(false);
  const [error, setError] = useState(null);
  const outputRef = useRef(null);
  const streamCleanupRef = useRef([]);
  const watchIntervalRef = useRef(null);
  const lastRunArgsRef = useRef(null);

  // Auto-detect on mount
  useEffect(() => {
    if (project?.path) {
      handleDetect();
    }
    return () => {
      // Cleanup stream listeners
      for (const cleanup of streamCleanupRef.current) {
        cleanup();
      }
      streamCleanupRef.current = [];
      // Stop watch mode
      if (watchIntervalRef.current) {
        clearInterval(watchIntervalRef.current);
        watchIntervalRef.current = null;
      }
    };
  }, [project?.path]);

  // Watch mode: re-run tests when files change
  useEffect(() => {
    if (!watchMode || !framework || !project?.path) {
      if (watchIntervalRef.current) {
        clearInterval(watchIntervalRef.current);
        watchIntervalRef.current = null;
      }
      return;
    }

    // Set up file watcher listener
    const cleanup = window.api.onFileChange?.((data) => {
      if (data.projectPath === project.path && !running) {
        // Re-run with last args
        if (lastRunArgsRef.current) {
          handleRunTests(lastRunArgsRef.current);
        } else {
          handleRunTests({});
        }
      }
    });

    return () => {
      cleanup?.();
    };
  }, [watchMode, framework, project?.path, running]);

  const handleDetect = useCallback(async () => {
    if (!project?.path) return;
    setDetecting(true);
    setError(null);
    try {
      const result = await window.api.testDetect(project.path);
      if (result.success && result.framework) {
        setFramework(result.framework);
        setConfigFile(result.configFile);
      } else {
        setFramework(null);
        setConfigFile(null);
        if (!result.framework) {
          setError('No test framework detected. Ensure your project has test dependencies configured.');
        }
      }
    } catch (e) {
      setError(e.message);
    }
    setDetecting(false);
  }, [project?.path]);

  const handleRunTests = useCallback(async (options = {}) => {
    if (!project?.path || !framework) return;
    setRunning(true);
    setRawOutput('');
    setError(null);
    lastRunArgsRef.current = options;

    // Clean up previous listeners
    for (const cleanup of streamCleanupRef.current) {
      cleanup();
    }
    streamCleanupRef.current = [];

    try {
      const result = await window.api.testRun(
        project.path,
        framework,
        options.testFile || null,
        options.failedOnly || false
      );

      if (!result.success) {
        setError('Failed to start test runner');
        setRunning(false);
        return;
      }

      const streamId = result.streamId;

      // Listen for output
      const outputCleanup = window.api.onTestOutput(streamId, (text) => {
        setRawOutput((prev) => prev + text);
      });
      streamCleanupRef.current.push(outputCleanup);

      // Listen for completion
      const completeCleanup = window.api.onTestComplete(streamId, (data) => {
        setRunning(false);
        if (data.error) {
          setError(data.error);
        }
        if (data.results) {
          setResults(data.results);
          // Auto-expand failed tests
          const failedNames = new Set();
          for (const t of data.results.tests) {
            if (t.status === 'failed' && t.error) {
              failedNames.add(t.name);
            }
          }
          setExpandedTests(failedNames);
        }
      });
      streamCleanupRef.current.push(completeCleanup);
    } catch (e) {
      setError(e.message);
      setRunning(false);
    }
  }, [project?.path, framework]);

  const handleStopTests = useCallback(async () => {
    if (!project?.path) return;
    try {
      await window.api.testStop(project.path);
    } catch { /* ignore */ }
    setRunning(false);
  }, [project?.path]);

  const handleRunFile = useCallback(() => {
    if (!testFile.trim()) return;
    handleRunTests({ testFile: testFile.trim() });
  }, [testFile, handleRunTests]);

  const handleRerunFailed = useCallback(() => {
    handleRunTests({ failedOnly: true });
  }, [handleRunTests]);

  const toggleExpand = useCallback((testName) => {
    setExpandedTests((prev) => {
      const next = new Set(prev);
      if (next.has(testName)) {
        next.delete(testName);
      } else {
        next.add(testName);
      }
      return next;
    });
  }, []);

  // Scroll output to bottom when new output arrives
  useEffect(() => {
    if (outputRef.current && showOutput) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [rawOutput, showOutput]);

  // Group tests by suite
  const groupedTests = React.useMemo(() => {
    if (!results?.tests?.length) return {};
    const groups = {};
    for (const test of results.tests) {
      const suite = test.suite || 'Default';
      if (!groups[suite]) groups[suite] = [];
      groups[suite].push(test);
    }
    return groups;
  }, [results]);

  // Filter tests
  const filteredGroups = React.useMemo(() => {
    if (filter === 'all') return groupedTests;
    const filtered = {};
    for (const [suite, tests] of Object.entries(groupedTests)) {
      const matching = tests.filter((t) => t.status === filter);
      if (matching.length > 0) {
        filtered[suite] = matching;
      }
    }
    return filtered;
  }, [groupedTests, filter]);

  const filteredTestCount = React.useMemo(() => {
    return Object.values(filteredGroups).reduce((sum, tests) => sum + tests.length, 0);
  }, [filteredGroups]);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-surface-3 bg-surface-1">
        <div className="flex items-center gap-3">
          <h3 className="text-sm font-semibold text-gray-300">Test Runner</h3>
          {framework && (
            <span className="px-2 py-0.5 text-[10px] font-medium bg-accent/20 text-accent rounded">
              {framework}
            </span>
          )}
          {configFile && (
            <span className="text-[10px] text-gray-500">{configFile}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {/* Watch mode toggle */}
          <button
            type="button"
            onClick={() => setWatchMode(!watchMode)}
            className={`px-2.5 py-1 text-[10px] rounded border transition ${
              watchMode
                ? 'border-accent/50 bg-accent/20 text-accent'
                : 'border-surface-3 text-gray-500 hover:text-gray-300 hover:bg-surface-2'
            }`}
            title="Watch mode: re-run tests on file changes"
          >
            <span className="flex items-center gap-1">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              Watch
            </span>
          </button>

          {/* Detect button */}
          <button
            type="button"
            onClick={handleDetect}
            disabled={detecting}
            className="px-2.5 py-1 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition disabled:opacity-40"
          >
            {detecting ? 'Detecting...' : 'Detect'}
          </button>

          {/* Run/Stop buttons */}
          {running ? (
            <button
              type="button"
              onClick={handleStopTests}
              className="px-3 py-1 text-xs bg-danger/20 text-danger rounded hover:bg-danger/30 transition"
            >
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleRunTests({})}
              disabled={!framework}
              className="px-3 py-1 text-xs bg-success/20 text-success rounded hover:bg-success/30 transition disabled:opacity-40"
            >
              Run All
            </button>
          )}
        </div>
      </div>

      {/* Error display */}
      {error && (
        <div className="px-4 py-2 text-xs text-danger bg-danger/10 border-b border-surface-3">
          {error}
        </div>
      )}

      {/* No framework detected */}
      {!framework && !detecting && !error && (
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center p-8">
            <div className="text-4xl mb-4 text-gray-600">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="mx-auto opacity-40">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
              </svg>
            </div>
            <p className="text-sm text-gray-500 mb-3">No test framework detected</p>
            <p className="text-xs text-gray-600 mb-4 max-w-xs">
              Supported: Jest, Mocha, Vitest, AVA, Playwright, Cypress, pytest, Go, Cargo
            </p>
            <button
              type="button"
              onClick={handleDetect}
              className="px-4 py-2 text-xs bg-accent text-white rounded hover:bg-accent-hover transition"
            >
              Re-detect
            </button>
          </div>
        </div>
      )}

      {/* Main content when framework is detected */}
      {framework && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Run specific file */}
          <div className="flex items-center gap-2 px-4 py-2 border-b border-surface-3 bg-surface-1/50">
            <input
              type="text"
              placeholder="Test file path (e.g. src/app.test.js)"
              value={testFile}
              onChange={(e) => setTestFile(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRunFile();
              }}
              className="flex-1 px-2.5 py-1.5 text-xs bg-surface-0 border border-surface-3 rounded text-gray-300 placeholder-gray-600 focus:border-accent/50 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleRunFile}
              disabled={!testFile.trim() || running}
              className="px-2.5 py-1.5 text-xs bg-surface-2 text-gray-300 rounded hover:bg-surface-3 transition disabled:opacity-40 whitespace-nowrap"
            >
              Run File
            </button>
            {results && results.failed > 0 && (
              <button
                type="button"
                onClick={handleRerunFailed}
                disabled={running}
                className="px-2.5 py-1.5 text-xs bg-danger/10 text-danger rounded hover:bg-danger/20 transition disabled:opacity-40 whitespace-nowrap"
              >
                Re-run Failed
              </button>
            )}
          </div>

          {/* Summary bar */}
          {results && (
            <div className="flex items-center gap-4 px-4 py-2 border-b border-surface-3 bg-surface-1/30">
              <span className="text-xs font-medium text-gray-300">
                {results.total} test{results.total !== 1 ? 's' : ''}
              </span>
              <span className="flex items-center gap-1 text-xs text-success">
                <span>{STATUS_ICONS.passed.symbol}</span>
                {results.passed} passed
              </span>
              {results.failed > 0 && (
                <span className="flex items-center gap-1 text-xs text-danger">
                  <span>{STATUS_ICONS.failed.symbol}</span>
                  {results.failed} failed
                </span>
              )}
              {results.skipped > 0 && (
                <span className="flex items-center gap-1 text-xs text-warning">
                  <span>{STATUS_ICONS.skipped.symbol}</span>
                  {results.skipped} skipped
                </span>
              )}
              {results.duration > 0 && (
                <span className="text-[10px] text-gray-500 ml-auto">
                  {results.duration >= 1000
                    ? `${(results.duration / 1000).toFixed(2)}s`
                    : `${results.duration}ms`}
                </span>
              )}
            </div>
          )}

          {/* Filter + output toggle */}
          {results && results.tests.length > 0 && (
            <div className="flex items-center justify-between px-4 py-1.5 border-b border-surface-3">
              <div className="flex items-center gap-1">
                {FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilter(opt.id)}
                    className={`px-2 py-0.5 text-[10px] rounded transition ${
                      filter === opt.id
                        ? 'bg-accent/20 text-accent'
                        : 'text-gray-500 hover:text-gray-300 hover:bg-surface-2'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                {filter !== 'all' && (
                  <span className="text-[10px] text-gray-600 ml-2">
                    {filteredTestCount} of {results.tests.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowOutput(!showOutput)}
                className={`text-[10px] px-2 py-0.5 rounded transition ${
                  showOutput
                    ? 'text-accent bg-accent/10'
                    : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                {showOutput ? 'Hide Output' : 'Show Output'}
              </button>
            </div>
          )}

          {/* Running spinner */}
          {running && !results && (
            <div className="flex items-center gap-2 px-4 py-3">
              <div className="w-3 h-3 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <span className="text-xs text-gray-400">Running tests...</span>
            </div>
          )}

          {/* Test results tree */}
          <div className="flex-1 min-h-0 overflow-auto">
            {Object.entries(filteredGroups).length > 0 ? (
              <div className="py-1">
                {Object.entries(filteredGroups).map(([suite, tests]) => (
                  <div key={suite} className="mb-1">
                    {/* Suite header */}
                    {suite !== 'Default' && (
                      <div className="flex items-center gap-2 px-4 py-1">
                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-500">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                          <polyline points="14 2 14 8 20 8"></polyline>
                        </svg>
                        <span className="text-[10px] font-medium text-gray-400 truncate">
                          {suite}
                        </span>
                        <span className="text-[10px] text-gray-600">
                          ({tests.length})
                        </span>
                      </div>
                    )}

                    {/* Individual tests */}
                    {tests.map((test, i) => {
                      const icon = STATUS_ICONS[test.status] || STATUS_ICONS.skipped;
                      const isExpanded = expandedTests.has(test.name);

                      return (
                        <div key={`${test.name}-${i}`}>
                          <button
                            type="button"
                            onClick={() => test.error && toggleExpand(test.name)}
                            className={`w-full text-left flex items-center gap-2 px-4 py-1 hover:bg-surface-2/30 transition ${
                              test.error ? 'cursor-pointer' : 'cursor-default'
                            }`}
                          >
                            {/* Expand arrow */}
                            <span className="w-3 text-[8px] text-gray-600 flex-shrink-0">
                              {test.error ? (isExpanded ? '\u25BC' : '\u25B6') : ''}
                            </span>

                            {/* Status icon */}
                            <span className={`text-xs flex-shrink-0 ${icon.color}`}>
                              {icon.symbol}
                            </span>

                            {/* Test name */}
                            <span className={`text-xs truncate ${
                              test.status === 'failed' ? 'text-gray-200' : 'text-gray-400'
                            }`}>
                              {test.name}
                            </span>

                            {/* Duration */}
                            {test.duration > 0 && (
                              <span className="text-[10px] text-gray-600 ml-auto flex-shrink-0">
                                {test.duration >= 1000
                                  ? `${(test.duration / 1000).toFixed(1)}s`
                                  : `${test.duration}ms`}
                              </span>
                            )}
                          </button>

                          {/* Error details */}
                          {isExpanded && test.error && (
                            <div className="ml-9 mr-4 mb-2 px-3 py-2 bg-danger/5 border border-danger/20 rounded text-[10px] text-gray-400 font-mono whitespace-pre-wrap overflow-x-auto max-h-48 overflow-y-auto">
                              {test.error}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            ) : (
              results && results.tests.length === 0 && !running && (
                <div className="flex items-center justify-center py-8">
                  <p className="text-xs text-gray-600">
                    {results.total > 0
                      ? `${results.passed} passed, ${results.failed} failed (no detailed test info available)`
                      : 'No test results. Check the raw output for details.'}
                  </p>
                </div>
              )
            )}

            {/* Raw output section */}
            {showOutput && rawOutput && (
              <div className="border-t border-surface-3">
                <div className="px-4 py-1.5 text-[10px] font-semibold text-gray-500 uppercase tracking-wider bg-surface-1">
                  Raw Output
                </div>
                <pre
                  ref={outputRef}
                  className="px-4 py-2 text-[10px] text-gray-400 font-mono whitespace-pre-wrap overflow-auto max-h-64 bg-surface-0"
                >
                  {rawOutput}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
