import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';

// --- Status helpers ---

const STATUS_CONFIG = {
  completed_success: { label: 'Success', color: 'text-green-400', bg: 'bg-green-400', icon: '\u2713' },
  completed_failure: { label: 'Failed', color: 'text-red-400', bg: 'bg-red-400', icon: '\u2717' },
  completed_cancelled: { label: 'Cancelled', color: 'text-gray-500', bg: 'bg-gray-500', icon: '\u25CF' },
  completed_skipped: { label: 'Skipped', color: 'text-gray-500', bg: 'bg-gray-500', icon: '\u2014' },
  completed_startup_failure: { label: 'Startup Failure', color: 'text-red-400', bg: 'bg-red-400', icon: '\u2717' },
  completed_timed_out: { label: 'Timed Out', color: 'text-yellow-400', bg: 'bg-yellow-400', icon: '\u26A0' },
  completed_action_required: { label: 'Action Required', color: 'text-yellow-400', bg: 'bg-yellow-400', icon: '\u26A0' },
  in_progress: { label: 'In Progress', color: 'text-yellow-400', bg: 'bg-yellow-400', icon: null },
  queued: { label: 'Queued', color: 'text-gray-400', bg: 'bg-gray-400', icon: '\u25CB' },
  requested: { label: 'Requested', color: 'text-gray-400', bg: 'bg-gray-400', icon: '\u25CB' },
  waiting: { label: 'Waiting', color: 'text-gray-400', bg: 'bg-gray-400', icon: '\u25CB' },
  pending: { label: 'Pending', color: 'text-gray-400', bg: 'bg-gray-400', icon: '\u25CB' },
};

function getStatusConfig(status, conclusion) {
  if (status === 'completed' && conclusion) {
    return STATUS_CONFIG[`completed_${conclusion}`] || STATUS_CONFIG.completed_success;
  }
  return STATUS_CONFIG[status] || { label: status || 'Unknown', color: 'text-gray-500', bg: 'bg-gray-500', icon: '?' };
}

function StatusIcon({ status, conclusion, size = 'sm' }) {
  const config = getStatusConfig(status, conclusion);
  const sizeClass = size === 'sm' ? 'w-3 h-3' : 'w-4 h-4';

  if (status === 'in_progress') {
    return (
      <span className={`inline-block ${sizeClass} border-2 border-yellow-400 border-t-transparent rounded-full animate-spin`} title={config.label} />
    );
  }

  return (
    <span className={`${config.color} text-xs font-bold`} title={config.label}>
      {config.icon}
    </span>
  );
}

function StatusBadge({ status, conclusion }) {
  const config = getStatusConfig(status, conclusion);
  const bgMap = {
    'text-green-400': 'bg-green-900/30 text-green-400 border-green-800/50',
    'text-red-400': 'bg-red-900/30 text-red-400 border-red-800/50',
    'text-yellow-400': 'bg-yellow-900/30 text-yellow-400 border-yellow-800/50',
    'text-gray-500': 'bg-gray-800/30 text-gray-400 border-gray-700/50',
    'text-gray-400': 'bg-gray-800/30 text-gray-400 border-gray-700/50',
  };
  const cls = bgMap[config.color] || 'bg-gray-800/30 text-gray-400 border-gray-700/50';

  return (
    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${cls}`}>
      {config.label}
    </span>
  );
}

// --- Time helpers ---

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const seconds = Math.floor((now - date) / 1000);

  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

function duration(startStr, endStr) {
  if (!startStr) return '';
  const start = new Date(startStr);
  const end = endStr ? new Date(endStr) : new Date();
  const seconds = Math.floor((end - start) / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const remainingSec = seconds % 60;
  if (minutes < 60) return `${minutes}m ${remainingSec}s`;
  const hours = Math.floor(minutes / 60);
  const remainingMin = minutes % 60;
  return `${hours}h ${remainingMin}m`;
}

// --- Event label helper ---

function eventLabel(event) {
  const labels = {
    push: 'push',
    pull_request: 'PR',
    pull_request_target: 'PR target',
    workflow_dispatch: 'manual',
    schedule: 'scheduled',
    release: 'release',
    deployment: 'deploy',
    repository_dispatch: 'dispatch',
  };
  return labels[event] || event || '';
}

// --- GH not installed banner ---

function GhInstallBanner() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
      <div className="text-center max-w-md">
        <div className="text-4xl mb-4">&#x2699;</div>
        <h3 className="text-lg font-semibold text-gray-300 mb-2">GitHub CLI not found</h3>
        <p className="text-sm mb-4">
          CI/CD pipeline integration requires the <code className="bg-surface-2 px-1 rounded text-accent">gh</code> CLI tool.
        </p>
        <div className="bg-surface-1 border border-surface-3 rounded p-4 text-left text-xs space-y-2">
          <p className="text-gray-300 font-semibold">Install instructions:</p>
          <div>
            <span className="text-gray-500">macOS:</span>
            <code className="ml-2 text-accent">brew install gh</code>
          </div>
          <div>
            <span className="text-gray-500">Ubuntu/Debian:</span>
            <code className="ml-2 text-accent">sudo apt install gh</code>
          </div>
          <div>
            <span className="text-gray-500">Windows:</span>
            <code className="ml-2 text-accent">winget install GitHub.cli</code>
          </div>
          <div className="pt-2 border-t border-surface-3">
            <span className="text-gray-500">Then authenticate:</span>
            <code className="ml-2 text-accent">gh auth login</code>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Run detail view ---

function RunDetailView({ run, projectPath, onBack, onRefresh }) {
  const [detail, setDetail] = useState(null);
  const [logs, setLogs] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [showLogs, setShowLogs] = useState(false);
  const [expandedJobs, setExpandedJobs] = useState(new Set());
  const [toast, setToast] = useState(null);
  const [actionPending, setActionPending] = useState(null); // 'rerun' | 'cancel'
  const logRef = useRef(null);

  const runId = run.databaseId;

  useEffect(() => {
    let cancelled = false;
    const fetchDetail = async () => {
      setLoadingDetail(true);
      try {
        const result = await window.api.ciGetRunDetail(projectPath, runId);
        if (!cancelled) {
          if (result.success) {
            setDetail(result.detail);
            // Auto-expand failed jobs
            const failedNames = new Set();
            if (result.detail?.jobs) {
              for (const job of result.detail.jobs) {
                if (job.conclusion === 'failure') {
                  failedNames.add(job.name);
                }
              }
            }
            setExpandedJobs(failedNames);
          } else {
            setToast({ message: result.error || 'Failed to load run detail', type: 'error' });
          }
        }
      } catch (e) {
        if (!cancelled) {
          setToast({ message: e.message, type: 'error' });
        }
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    };
    fetchDetail();
    return () => { cancelled = true; };
  }, [projectPath, runId]);

  const handleViewLogs = async () => {
    if (showLogs && logs) {
      setShowLogs(false);
      return;
    }
    setLoadingLogs(true);
    try {
      const result = await window.api.ciGetRunLogs(projectPath, runId);
      if (result.success) {
        setLogs(result.logs);
        setShowLogs(true);
      } else {
        setToast({ message: result.error || 'Failed to load logs', type: 'error' });
      }
    } catch (e) {
      setToast({ message: e.message, type: 'error' });
    } finally {
      setLoadingLogs(false);
    }
  };

  // Scroll logs to bottom when they load
  useEffect(() => {
    if (logRef.current && showLogs) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs, showLogs]);

  const handleRerun = async () => {
    setActionPending('rerun');
    try {
      const result = await window.api.ciRerun(projectPath, runId);
      if (result.success) {
        setToast({ message: 'Re-run triggered successfully', type: 'success' });
        if (onRefresh) onRefresh();
      } else {
        setToast({ message: result.error || 'Failed to re-run', type: 'error' });
      }
    } catch (e) {
      setToast({ message: e.message, type: 'error' });
    } finally {
      setActionPending(null);
    }
  };

  const handleCancel = async () => {
    setActionPending('cancel');
    try {
      const result = await window.api.ciCancel(projectPath, runId);
      if (result.success) {
        setToast({ message: 'Run cancelled', type: 'success' });
        if (onRefresh) onRefresh();
      } else {
        setToast({ message: result.error || 'Failed to cancel', type: 'error' });
      }
    } catch (e) {
      setToast({ message: e.message, type: 'error' });
    } finally {
      setActionPending(null);
    }
  };

  const handleOpenInBrowser = () => {
    const url = (detail && detail.url) || run.url;
    if (url) {
      window.open(url, '_blank');
    }
  };

  const toggleJob = (jobName) => {
    setExpandedJobs((prev) => {
      const next = new Set(prev);
      if (next.has(jobName)) {
        next.delete(jobName);
      } else {
        next.add(jobName);
      }
      return next;
    });
  };

  const isActive = run.status === 'in_progress' || run.status === 'queued' || run.status === 'requested' || run.status === 'waiting';
  const jobs = detail?.jobs || [];

  return (
    <div className="flex flex-col h-full">
      {/* Toast */}
      {toast && (
        <div className={`${toast.type === 'error' ? 'bg-red-600' : 'bg-green-600'} text-white px-4 py-2 text-sm flex items-center justify-between shrink-0`}>
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="ml-2 text-white/70 hover:text-white">&times;</button>
        </div>
      )}

      {/* Header */}
      <div className="px-4 py-3 bg-surface-1 border-b border-surface-3 shrink-0">
        <div className="flex items-center gap-2 mb-2">
          <button
            onClick={onBack}
            className="text-gray-400 hover:text-white transition text-sm"
            title="Back to list"
          >
            &larr; Back
          </button>
          <StatusBadge status={run.status} conclusion={run.conclusion} />
        </div>
        <h2 className="text-sm font-semibold text-gray-200 mb-1">
          {run.displayTitle || detail?.name || 'Workflow Run'}
        </h2>
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <span className="font-mono text-gray-400">{run.headBranch}</span>
          <span className="bg-surface-2 px-1.5 py-0.5 rounded text-[10px]">{eventLabel(run.event)}</span>
          <span>{timeAgo(run.createdAt)}</span>
          {run.createdAt && run.updatedAt && (
            <span className="text-gray-600">{duration(run.createdAt, run.updatedAt)}</span>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex gap-2 mt-3">
          {isActive ? (
            <button
              onClick={handleCancel}
              disabled={actionPending === 'cancel'}
              className="text-xs px-3 py-1.5 rounded bg-red-600/20 text-red-400 hover:bg-red-600/30 transition disabled:opacity-50"
            >
              {actionPending === 'cancel' ? 'Cancelling...' : 'Cancel Run'}
            </button>
          ) : (
            <button
              onClick={handleRerun}
              disabled={actionPending === 'rerun'}
              className="text-xs px-3 py-1.5 rounded bg-accent text-white hover:bg-blue-500 transition disabled:opacity-50"
            >
              {actionPending === 'rerun' ? 'Re-running...' : 'Re-run'}
            </button>
          )}
          <button
            onClick={handleViewLogs}
            disabled={loadingLogs}
            className="text-xs px-3 py-1.5 rounded bg-surface-3 text-gray-300 hover:bg-surface-2 transition disabled:opacity-50"
          >
            {loadingLogs ? 'Loading...' : showLogs ? 'Hide Logs' : 'View Logs'}
          </button>
          <button
            onClick={handleOpenInBrowser}
            className="text-xs px-3 py-1.5 rounded bg-surface-3 text-gray-300 hover:bg-surface-2 transition"
            title="Open in browser"
          >
            Open in Browser
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4">
        {loadingDetail ? (
          <div className="flex items-center gap-2 py-4">
            <div className="w-3 h-3 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            <span className="text-xs text-gray-400">Loading run details...</span>
          </div>
        ) : (
          <>
            {/* Jobs */}
            {jobs.length > 0 && (
              <div className="mb-4">
                <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">
                  Jobs ({jobs.length})
                </h3>
                <div className="bg-surface-1 border border-surface-3 rounded divide-y divide-surface-3">
                  {jobs.map((job, i) => {
                    const isExpanded = expandedJobs.has(job.name);
                    const steps = job.steps || [];
                    return (
                      <div key={i}>
                        <button
                          type="button"
                          onClick={() => toggleJob(job.name)}
                          className="w-full text-left px-3 py-2 hover:bg-surface-2/30 transition flex items-center gap-2"
                        >
                          <span className="w-3 text-[8px] text-gray-600 flex-shrink-0">
                            {steps.length > 0 ? (isExpanded ? '\u25BC' : '\u25B6') : ''}
                          </span>
                          <StatusIcon status={job.status} conclusion={job.conclusion} />
                          <span className="text-xs text-gray-300 flex-1 truncate">{job.name}</span>
                          {job.startedAt && (
                            <span className="text-[10px] text-gray-600 ml-auto">
                              {duration(job.startedAt, job.completedAt)}
                            </span>
                          )}
                        </button>

                        {/* Job steps */}
                        {isExpanded && steps.length > 0 && (
                          <div className="bg-surface-0 border-t border-surface-3 py-1">
                            {steps.map((step, si) => (
                              <div key={si} className="flex items-center gap-2 px-5 py-1 text-xs">
                                <StatusIcon status={step.status} conclusion={step.conclusion} />
                                <span className={`truncate ${
                                  step.conclusion === 'failure' ? 'text-red-400' : 'text-gray-400'
                                }`}>
                                  {step.name}
                                </span>
                                {step.number != null && (
                                  <span className="text-[10px] text-gray-600 ml-auto">
                                    #{step.number}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Logs */}
            {showLogs && logs && (
              <div className="mb-4">
                <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">Logs</h3>
                <pre
                  ref={logRef}
                  className="bg-surface-0 border border-surface-3 rounded p-3 text-[10px] text-gray-400 font-mono whitespace-pre-wrap overflow-auto max-h-[500px] leading-relaxed"
                >
                  {logs}
                </pre>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// --- Main Panel ---

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'success', label: 'Success' },
  { id: 'failure', label: 'Failed' },
  { id: 'in_progress', label: 'Active' },
];

export default function CiCdPanel({ project }) {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [ghMissing, setGhMissing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [branchFilter, setBranchFilter] = useState('');
  const [selectedRun, setSelectedRun] = useState(null);
  const pollRef = useRef(null);

  const fetchRuns = useCallback(async (showLoadingSpinner = true) => {
    if (showLoadingSpinner) setLoading(true);
    setError(null);
    setGhMissing(false);
    try {
      const result = await window.api.ciGetRuns(project.path, branchFilter || undefined);
      if (!result.success) {
        if (result.error === 'gh_not_installed') {
          setGhMissing(true);
        } else {
          setError(result.error);
        }
        setRuns([]);
      } else {
        setRuns(result.runs || []);
      }
    } catch (e) {
      setError(e.message);
      setRuns([]);
    } finally {
      setLoading(false);
    }
  }, [project.path, branchFilter]);

  // Initial fetch
  useEffect(() => {
    fetchRuns();
  }, [fetchRuns]);

  // Auto-refresh every 30 seconds when there are active runs
  useEffect(() => {
    const hasActiveRuns = runs.some(
      (r) => r.status === 'in_progress' || r.status === 'queued' || r.status === 'requested' || r.status === 'waiting'
    );

    if (hasActiveRuns) {
      pollRef.current = setInterval(() => {
        fetchRuns(false);
      }, 30000);
    }

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [runs, fetchRuns]);

  // Filter runs by status
  const filteredRuns = useMemo(() => {
    if (statusFilter === 'all') return runs;
    if (statusFilter === 'in_progress') {
      return runs.filter((r) => r.status === 'in_progress' || r.status === 'queued' || r.status === 'requested' || r.status === 'waiting');
    }
    if (statusFilter === 'success') {
      return runs.filter((r) => r.status === 'completed' && r.conclusion === 'success');
    }
    if (statusFilter === 'failure') {
      return runs.filter((r) => r.status === 'completed' && (r.conclusion === 'failure' || r.conclusion === 'startup_failure' || r.conclusion === 'timed_out'));
    }
    return runs;
  }, [runs, statusFilter]);

  // Get unique branches for display
  const branches = useMemo(() => {
    const set = new Set(runs.map((r) => r.headBranch).filter(Boolean));
    return Array.from(set).sort();
  }, [runs]);

  const hasActiveRuns = runs.some(
    (r) => r.status === 'in_progress' || r.status === 'queued' || r.status === 'requested' || r.status === 'waiting'
  );

  // If gh CLI is not installed
  if (ghMissing) {
    return <GhInstallBanner />;
  }

  // Detail view
  if (selectedRun) {
    return (
      <RunDetailView
        run={selectedRun}
        projectPath={project.path}
        onBack={() => setSelectedRun(null)}
        onRefresh={() => {
          setSelectedRun(null);
          fetchRuns();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 bg-surface-1 border-b border-surface-3 shrink-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-gray-300">CI/CD Pipelines</h3>
            {hasActiveRuns && (
              <span className="flex items-center gap-1 text-[10px] text-yellow-400">
                <span className="inline-block w-2 h-2 border border-yellow-400 border-t-transparent rounded-full animate-spin" />
                Active
              </span>
            )}
          </div>
          <button
            onClick={() => fetchRuns()}
            disabled={loading}
            className="text-gray-400 hover:text-white transition text-sm disabled:opacity-50"
            title="Refresh"
          >
            &#8635;
          </button>
        </div>

        {/* Filters row */}
        <div className="flex items-center gap-3">
          {/* Status filter */}
          <div className="flex items-center bg-surface-2 rounded">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setStatusFilter(opt.id)}
                className={`text-[10px] px-2 py-1 rounded transition ${
                  statusFilter === opt.id
                    ? 'bg-accent text-white'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Branch filter */}
          <div className="flex items-center gap-1">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="bg-surface-2 border border-surface-3 rounded text-[10px] text-gray-300 px-2 py-1 focus:outline-none focus:border-accent/50"
            >
              <option value="">All branches</option>
              {branches.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {loading && runs.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              Loading workflow runs...
            </div>
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-full text-gray-500 p-4">
            <div className="text-center">
              <p className="text-sm text-red-400 mb-2">Failed to load CI/CD runs</p>
              <p className="text-xs text-gray-500 max-w-md">{error}</p>
              <button
                onClick={() => fetchRuns()}
                className="mt-3 text-xs px-3 py-1.5 rounded bg-surface-3 text-gray-300 hover:bg-surface-2 transition"
              >
                Retry
              </button>
            </div>
          </div>
        ) : filteredRuns.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            {runs.length === 0
              ? 'No workflow runs found'
              : `No ${statusFilter !== 'all' ? statusFilter.replace('_', ' ') : ''} runs found`
            }
          </div>
        ) : (
          <div className="divide-y divide-surface-3">
            {filteredRuns.map((run) => (
              <button
                key={run.databaseId}
                onClick={() => setSelectedRun(run)}
                className="w-full text-left px-4 py-3 hover:bg-surface-1 transition group"
              >
                <div className="flex items-start gap-3">
                  <div className="pt-0.5">
                    <StatusIcon status={run.status} conclusion={run.conclusion} size="md" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-gray-200 group-hover:text-white truncate">
                        {run.displayTitle || 'Workflow Run'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                      <span className="font-mono text-gray-400">{run.headBranch}</span>
                      <span className="bg-surface-2 px-1.5 py-0.5 rounded text-[10px]">
                        {eventLabel(run.event)}
                      </span>
                      <span>{timeAgo(run.createdAt)}</span>
                      {run.status === 'completed' && run.createdAt && run.updatedAt && (
                        <span className="text-gray-600">
                          {duration(run.createdAt, run.updatedAt)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <StatusBadge status={run.status} conclusion={run.conclusion} />
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
