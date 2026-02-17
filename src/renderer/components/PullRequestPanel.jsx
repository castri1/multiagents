import React, { useState, useEffect, useCallback, useMemo } from 'react';

function StateBadge({ state }) {
  const styles = {
    OPEN: 'bg-green-600 text-white',
    CLOSED: 'bg-red-600 text-white',
    MERGED: 'bg-purple-600 text-white',
  };
  const label = (state || 'OPEN').toUpperCase();
  return (
    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${styles[label] || 'bg-gray-600 text-white'}`}>
      {label}
    </span>
  );
}

function GhInstallBanner() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
      <div className="text-center max-w-md">
        <div className="text-4xl mb-4">&#x2699;</div>
        <h3 className="text-lg font-semibold text-gray-300 mb-2">GitHub CLI not found</h3>
        <p className="text-sm mb-4">
          Pull request integration requires the <code className="bg-surface-2 px-1 rounded text-accent">gh</code> CLI tool.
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

function PrDiffView({ diff }) {
  if (!diff) return null;

  const lines = diff.split('\n');

  return (
    <div className="text-xs font-mono leading-relaxed overflow-auto">
      {lines.map((line, i) => {
        let bgClass = '';
        let textClass = 'text-gray-400';

        if (line.startsWith('+') && !line.startsWith('+++')) {
          bgClass = 'bg-green-900/20';
          textClass = 'text-green-400';
        } else if (line.startsWith('-') && !line.startsWith('---')) {
          bgClass = 'bg-red-900/20';
          textClass = 'text-red-400';
        } else if (line.startsWith('@@')) {
          textClass = 'text-accent';
          bgClass = 'bg-surface-1';
        } else if (line.startsWith('diff --git')) {
          textClass = 'text-white font-semibold';
          bgClass = 'bg-surface-2';
        }

        return (
          <div key={i} className={`${bgClass} px-2 whitespace-pre overflow-hidden`}>
            <span className={textClass}>{line}</span>
          </div>
        );
      })}
    </div>
  );
}

function PrDetailView({ pr, projectPath, onBack, onCheckout, onRefresh }) {
  const [diff, setDiff] = useState(null);
  const [showDiff, setShowDiff] = useState(false);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [toast, setToast] = useState(null);

  const handleViewDiff = async () => {
    if (showDiff && diff) {
      setShowDiff(false);
      return;
    }
    setLoadingDiff(true);
    try {
      const result = await window.api.gitPrDiff(projectPath, pr.number);
      if (result.success) {
        setDiff(result.diff);
        setShowDiff(true);
      } else {
        setToast({ message: result.error || 'Failed to load diff', type: 'error' });
      }
    } catch (e) {
      setToast({ message: `Failed to load diff: ${e.message}`, type: 'error' });
    } finally {
      setLoadingDiff(false);
    }
  };

  const handleCheckout = async () => {
    setCheckingOut(true);
    try {
      const result = await window.api.gitPrCheckout(projectPath, pr.number);
      if (result.success) {
        setToast({ message: `Checked out PR #${pr.number}`, type: 'success' });
        if (onCheckout) onCheckout();
      } else {
        setToast({ message: result.error || 'Checkout failed', type: 'error' });
      }
    } catch (e) {
      setToast({ message: `Checkout failed: ${e.message}`, type: 'error' });
    } finally {
      setCheckingOut(false);
    }
  };

  const handleOpenInBrowser = () => {
    if (pr.url) {
      window.open(pr.url, '_blank');
    }
  };

  const authorName = pr.author?.login || pr.author?.name || 'unknown';
  const additions = pr.additions ?? 0;
  const deletions = pr.deletions ?? 0;
  const files = pr.files || [];

  return (
    <div className="flex flex-col h-full">
      {/* Toast */}
      {toast && (
        <div className={`${toast.type === 'error' ? 'bg-red-600' : 'bg-green-600'} text-white px-4 py-2 text-sm flex items-center justify-between`}>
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
          <StateBadge state={pr.state} />
          <span className="text-gray-500 text-xs font-mono">#{pr.number}</span>
        </div>
        <h2 className="text-sm font-semibold text-gray-200 mb-1">{pr.title}</h2>
        <div className="flex items-center gap-3 text-xs text-gray-500">
          <span>{authorName}</span>
          <span>{pr.headRefName} &rarr; {pr.baseRefName}</span>
          <span className="text-green-400">+{additions}</span>
          <span className="text-red-400">-{deletions}</span>
        </div>

        {/* Action buttons */}
        <div className="flex gap-2 mt-3">
          <button
            onClick={handleCheckout}
            disabled={checkingOut}
            className="text-xs px-3 py-1.5 rounded bg-accent text-white hover:bg-blue-500 transition disabled:opacity-50"
          >
            {checkingOut ? 'Checking out...' : 'Checkout'}
          </button>
          <button
            onClick={handleViewDiff}
            disabled={loadingDiff}
            className="text-xs px-3 py-1.5 rounded bg-surface-3 text-gray-300 hover:bg-surface-2 transition disabled:opacity-50"
          >
            {loadingDiff ? 'Loading...' : showDiff ? 'Hide Diff' : 'View Diff'}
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
        {/* Description */}
        {pr.body && (
          <div className="mb-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">Description</h3>
            <div className="bg-surface-1 border border-surface-3 rounded p-3 text-xs text-gray-300 whitespace-pre-wrap leading-relaxed">
              {pr.body}
            </div>
          </div>
        )}

        {/* Files changed */}
        {files.length > 0 && (
          <div className="mb-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">
              Files Changed ({files.length})
            </h3>
            <div className="bg-surface-1 border border-surface-3 rounded divide-y divide-surface-3">
              {files.map((file, i) => (
                <div key={i} className="px-3 py-1.5 text-xs flex items-center gap-2">
                  <span className="text-gray-300 flex-1 truncate font-mono">{file.path}</span>
                  <span className="text-green-400 shrink-0">+{file.additions}</span>
                  <span className="text-red-400 shrink-0">-{file.deletions}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reviews */}
        {pr.reviews && pr.reviews.length > 0 && (
          <div className="mb-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">
              Reviews ({pr.reviews.length})
            </h3>
            <div className="space-y-2">
              {pr.reviews.map((review, i) => {
                const reviewerName = review.author?.login || 'unknown';
                const stateColors = {
                  APPROVED: 'text-green-400',
                  CHANGES_REQUESTED: 'text-red-400',
                  COMMENTED: 'text-gray-400',
                  PENDING: 'text-yellow-400',
                };
                return (
                  <div key={i} className="bg-surface-1 border border-surface-3 rounded p-2 text-xs">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-gray-300 font-semibold">{reviewerName}</span>
                      <span className={stateColors[review.state] || 'text-gray-500'}>
                        {(review.state || '').replace(/_/g, ' ')}
                      </span>
                    </div>
                    {review.body && (
                      <p className="text-gray-400 whitespace-pre-wrap">{review.body}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Comments */}
        {pr.comments && pr.comments.length > 0 && (
          <div className="mb-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">
              Comments ({pr.comments.length})
            </h3>
            <div className="space-y-2">
              {pr.comments.map((comment, i) => {
                const commenterName = comment.author?.login || 'unknown';
                return (
                  <div key={i} className="bg-surface-1 border border-surface-3 rounded p-2 text-xs">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-gray-300 font-semibold">{commenterName}</span>
                      <span className="text-gray-600">
                        {comment.createdAt ? new Date(comment.createdAt).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <p className="text-gray-400 whitespace-pre-wrap">{comment.body}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Diff */}
        {showDiff && diff && (
          <div className="mb-4">
            <h3 className="text-xs font-semibold text-gray-400 uppercase mb-2">Diff</h3>
            <div className="bg-surface-0 border border-surface-3 rounded overflow-hidden max-h-[600px] overflow-y-auto">
              <PrDiffView diff={diff} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PullRequestPanel({ project }) {
  const [prs, setPrs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [ghMissing, setGhMissing] = useState(false);
  const [stateFilter, setStateFilter] = useState('open');
  const [selectedPr, setSelectedPr] = useState(null);
  const [prDetail, setPrDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const fetchPrs = useCallback(async () => {
    setLoading(true);
    setError(null);
    setGhMissing(false);
    try {
      const result = await window.api.gitPrList(project.path, stateFilter);
      if (!result.success) {
        if (result.error === 'gh_not_installed') {
          setGhMissing(true);
        } else {
          setError(result.error);
        }
        setPrs([]);
      } else {
        setPrs(result.pullRequests || []);
      }
    } catch (e) {
      setError(e.message);
      setPrs([]);
    } finally {
      setLoading(false);
    }
  }, [project.path, stateFilter]);

  useEffect(() => {
    fetchPrs();
  }, [fetchPrs]);

  const handlePrClick = async (pr) => {
    setSelectedPr(pr.number);
    setLoadingDetail(true);
    try {
      const result = await window.api.gitPrDetail(project.path, pr.number);
      if (result.success) {
        setPrDetail(result.pullRequest);
      } else {
        setPrDetail(null);
        setError(result.error);
      }
    } catch (e) {
      setPrDetail(null);
      setError(e.message);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleBack = () => {
    setSelectedPr(null);
    setPrDetail(null);
  };

  // If gh CLI is not installed, show install instructions
  if (ghMissing) {
    return <GhInstallBanner />;
  }

  // Detail view
  if (selectedPr && prDetail) {
    return (
      <PrDetailView
        pr={prDetail}
        projectPath={project.path}
        onBack={handleBack}
        onCheckout={fetchPrs}
        onRefresh={fetchPrs}
      />
    );
  }

  if (selectedPr && loadingDetail) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        Loading PR #{selectedPr}...
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-4 py-3 bg-surface-1 border-b border-surface-3 flex items-center justify-between shrink-0">
        <h3 className="text-sm font-semibold text-gray-300">Pull Requests</h3>
        <div className="flex items-center gap-2">
          {/* State filter */}
          <div className="flex items-center bg-surface-2 rounded">
            {['open', 'closed', 'all'].map((state) => (
              <button
                key={state}
                onClick={() => setStateFilter(state)}
                className={`text-xs px-2 py-1 rounded transition capitalize ${
                  stateFilter === state
                    ? 'bg-accent text-white'
                    : 'text-gray-400 hover:text-gray-200'
                }`}
              >
                {state}
              </button>
            ))}
          </div>

          {/* Refresh */}
          <button
            onClick={fetchPrs}
            disabled={loading}
            className="text-gray-400 hover:text-white transition text-sm disabled:opacity-50"
            title="Refresh"
          >
            &#8635;
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {loading && prs.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            Loading pull requests...
          </div>
        ) : error ? (
          <div className="flex items-center justify-center h-full text-gray-500 p-4">
            <div className="text-center">
              <p className="text-sm text-red-400 mb-2">Failed to load pull requests</p>
              <p className="text-xs text-gray-500 max-w-md">{error}</p>
              <button
                onClick={fetchPrs}
                className="mt-3 text-xs px-3 py-1.5 rounded bg-surface-3 text-gray-300 hover:bg-surface-2 transition"
              >
                Retry
              </button>
            </div>
          </div>
        ) : prs.length === 0 ? (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            No {stateFilter !== 'all' ? stateFilter : ''} pull requests found
          </div>
        ) : (
          <div className="divide-y divide-surface-3">
            {prs.map((pr) => {
              const authorName = pr.author?.login || pr.author?.name || 'unknown';
              const createdDate = pr.createdAt
                ? new Date(pr.createdAt).toLocaleDateString()
                : '';
              const labels = pr.labels || [];

              return (
                <button
                  key={pr.number}
                  onClick={() => handlePrClick(pr)}
                  className="w-full text-left px-4 py-3 hover:bg-surface-1 transition group"
                >
                  <div className="flex items-start gap-2">
                    <StateBadge state={pr.state} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-gray-500">#{pr.number}</span>
                        <span className="text-sm text-gray-200 group-hover:text-white truncate">
                          {pr.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                        <span>{authorName}</span>
                        <span className="font-mono text-gray-600">{pr.headRefName}</span>
                        <span>{createdDate}</span>
                      </div>
                      {labels.length > 0 && (
                        <div className="flex items-center gap-1 mt-1">
                          {labels.map((label, i) => (
                            <span
                              key={i}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-surface-2 text-gray-400 border border-surface-3"
                            >
                              {label.name || label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
