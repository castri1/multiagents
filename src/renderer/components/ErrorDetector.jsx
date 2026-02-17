import React, { useState, useEffect, useRef, useCallback } from 'react';

const SEVERITY_STYLES = {
  error: {
    badge: 'bg-red-500/20 text-red-400 border-red-500/30',
    icon: '!',
    dot: 'bg-red-500',
    barBorder: 'border-red-500/40',
    barBg: 'bg-red-500/5',
  },
  warning: {
    badge: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    icon: '!',
    dot: 'bg-yellow-500',
    barBorder: 'border-yellow-500/40',
    barBg: 'bg-yellow-500/5',
  },
};

const AUTO_DISMISS_MS = 30000;

export default function ErrorDetector({ errors, onDismiss }) {
  const [expanded, setExpanded] = useState(false);
  const [explanations, setExplanations] = useState({});
  const [loadingExplanation, setLoadingExplanation] = useState({});
  const [dismissed, setDismissed] = useState(false);
  const autoDismissRef = useRef(null);
  const interactedRef = useRef(false);

  // Auto-dismiss after 30 seconds if not interacted with
  useEffect(() => {
    if (errors.length === 0) return;

    autoDismissRef.current = setTimeout(() => {
      if (!interactedRef.current) {
        setDismissed(true);
        if (onDismiss) onDismiss();
      }
    }, AUTO_DISMISS_MS);

    return () => {
      if (autoDismissRef.current) clearTimeout(autoDismissRef.current);
    };
  }, [errors, onDismiss]);

  // Reset dismissed state when new errors arrive
  useEffect(() => {
    if (errors.length > 0) {
      setDismissed(false);
      interactedRef.current = false;
    }
  }, [errors]);

  const handleInteraction = useCallback(() => {
    interactedRef.current = true;
    if (autoDismissRef.current) {
      clearTimeout(autoDismissRef.current);
      autoDismissRef.current = null;
    }
  }, []);

  const handleDismiss = useCallback((e) => {
    e.stopPropagation();
    setDismissed(true);
    setExpanded(false);
    if (onDismiss) onDismiss();
  }, [onDismiss]);

  const handleToggleExpand = useCallback(() => {
    handleInteraction();
    setExpanded((prev) => !prev);
  }, [handleInteraction]);

  const handleExplain = useCallback(async (errorIndex, errorText) => {
    handleInteraction();
    if (explanations[errorIndex]) {
      // Toggle off if already shown
      setExplanations((prev) => {
        const next = { ...prev };
        delete next[errorIndex];
        return next;
      });
      return;
    }

    setLoadingExplanation((prev) => ({ ...prev, [errorIndex]: true }));

    try {
      const result = await window.api.explainError(errorText);
      if (result.success) {
        setExplanations((prev) => ({ ...prev, [errorIndex]: result.explanation }));
      } else {
        setExplanations((prev) => ({
          ...prev,
          [errorIndex]: {
            summary: 'Failed to get explanation: ' + (result.error || 'Unknown error'),
            cause: '',
            fixes: [],
            commands: [],
          },
        }));
      }
    } catch (err) {
      setExplanations((prev) => ({
        ...prev,
        [errorIndex]: {
          summary: 'Error: ' + err.message,
          cause: '',
          fixes: [],
          commands: [],
        },
      }));
    } finally {
      setLoadingExplanation((prev) => ({ ...prev, [errorIndex]: false }));
    }
  }, [explanations, handleInteraction]);

  const handleCopyCommand = useCallback((cmd) => {
    navigator.clipboard.writeText(cmd);
  }, []);

  if (dismissed || !errors || errors.length === 0) return null;

  const errorCount = errors.filter((e) => e.severity === 'error').length;
  const warningCount = errors.filter((e) => e.severity === 'warning').length;
  const highestSeverity = errorCount > 0 ? 'error' : 'warning';
  const barStyle = SEVERITY_STYLES[highestSeverity];

  return (
    <div
      className={`absolute bottom-0 left-0 right-0 z-20 ${barStyle.barBg} border-t ${barStyle.barBorder} shadow-lg`}
      style={{
        maxHeight: expanded ? '60%' : 'auto',
        backgroundColor: expanded ? 'rgba(13, 17, 23, 0.97)' : 'rgba(13, 17, 23, 0.92)',
        backdropFilter: 'blur(4px)',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Notification bar */}
      <div
        className="flex items-center gap-2 px-3 py-1.5 cursor-pointer select-none"
        onClick={handleToggleExpand}
      >
        {/* Severity indicator dot */}
        <div className={`w-2 h-2 rounded-full ${barStyle.dot} animate-pulse`} />

        {/* Error/warning counts */}
        <div className="flex items-center gap-1.5 text-xs">
          {errorCount > 0 && (
            <span className="flex items-center gap-1">
              <span className="inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-bold bg-red-500/20 text-red-400">
                {errorCount}
              </span>
              <span className="text-red-400">
                {errorCount === 1 ? 'error' : 'errors'}
              </span>
            </span>
          )}
          {warningCount > 0 && (
            <span className="flex items-center gap-1">
              <span className="inline-flex items-center justify-center w-4 h-4 rounded text-[10px] font-bold bg-yellow-500/20 text-yellow-400">
                {warningCount}
              </span>
              <span className="text-yellow-400">
                {warningCount === 1 ? 'warning' : 'warnings'}
              </span>
            </span>
          )}
        </div>

        {/* First error preview when collapsed */}
        {!expanded && errors.length > 0 && (
          <span className="text-xs text-gray-400 truncate flex-1 ml-2 font-mono">
            {errors[0].matchedText.slice(0, 80)}
            {errors[0].matchedText.length > 80 ? '...' : ''}
          </span>
        )}

        <div className="flex-1" />

        {/* Expand/collapse indicator */}
        <span className="text-[10px] text-gray-500">
          {expanded ? 'Click to collapse' : 'Click to expand'}
        </span>

        {/* Dismiss button */}
        <button
          onClick={handleDismiss}
          className="ml-1 w-5 h-5 flex items-center justify-center rounded text-gray-500 hover:text-white hover:bg-surface-3 transition text-xs"
          title="Dismiss"
        >
          x
        </button>
      </div>

      {/* Expanded error list */}
      {expanded && (
        <div className="overflow-y-auto" style={{ maxHeight: 'calc(60vh - 40px)' }}>
          {errors.map((error, idx) => {
            const styles = SEVERITY_STYLES[error.severity] || SEVERITY_STYLES.warning;
            const explanation = explanations[idx];
            const isLoading = loadingExplanation[idx];

            return (
              <div
                key={`${error.lineNumber}-${idx}`}
                className="border-t border-surface-3"
              >
                {/* Error entry */}
                <div className="flex items-start gap-2 px-3 py-2">
                  {/* Severity badge */}
                  <span
                    className={`shrink-0 mt-0.5 inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${styles.badge}`}
                  >
                    {error.severity}
                  </span>

                  {/* Error type */}
                  <span className="shrink-0 mt-0.5 text-[10px] text-gray-500 uppercase font-medium">
                    {error.type}
                  </span>

                  {/* Error text */}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-200 font-mono break-words leading-relaxed">
                      {error.matchedText}
                    </p>
                    <p className="text-[10px] text-gray-500 mt-0.5">
                      Line {error.lineNumber}
                    </p>
                  </div>

                  {/* Explain button */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleExplain(idx, error.matchedText);
                    }}
                    disabled={isLoading}
                    className={`shrink-0 px-2 py-1 text-[10px] rounded transition border ${
                      explanation
                        ? 'text-accent border-accent/30 bg-accent/10'
                        : isLoading
                        ? 'text-gray-500 border-surface-3 bg-surface-2 cursor-wait'
                        : 'text-gray-400 border-surface-3 hover:text-white hover:bg-surface-2 hover:border-accent/30'
                    }`}
                    title={explanation ? 'Hide explanation' : 'Explain with AI'}
                  >
                    {isLoading ? 'Analyzing...' : explanation ? 'Hide' : 'Explain'}
                  </button>
                </div>

                {/* AI explanation panel */}
                {explanation && (
                  <div
                    className="mx-3 mb-2 p-3 rounded-md border border-surface-3"
                    style={{ backgroundColor: 'rgba(88, 166, 255, 0.04)' }}
                  >
                    {/* Summary */}
                    {explanation.summary && (
                      <div className="mb-2">
                        <p className="text-[10px] text-accent font-medium uppercase tracking-wide mb-1">
                          Explanation
                        </p>
                        <p className="text-xs text-gray-200 leading-relaxed">
                          {explanation.summary}
                        </p>
                      </div>
                    )}

                    {/* Cause */}
                    {explanation.cause && (
                      <div className="mb-2">
                        <p className="text-[10px] text-accent font-medium uppercase tracking-wide mb-1">
                          Likely Cause
                        </p>
                        <p className="text-xs text-gray-300 leading-relaxed">
                          {explanation.cause}
                        </p>
                      </div>
                    )}

                    {/* Suggested fixes */}
                    {explanation.fixes && explanation.fixes.length > 0 && (
                      <div className="mb-2">
                        <p className="text-[10px] text-accent font-medium uppercase tracking-wide mb-1">
                          Suggested Fixes
                        </p>
                        <ul className="space-y-1">
                          {explanation.fixes.map((fix, fIdx) => (
                            <li key={fIdx} className="flex items-start gap-1.5 text-xs text-gray-300">
                              <span className="text-accent mt-0.5 shrink-0">-</span>
                              <span className="leading-relaxed">{fix}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Suggested commands */}
                    {explanation.commands && explanation.commands.length > 0 && (
                      <div>
                        <p className="text-[10px] text-accent font-medium uppercase tracking-wide mb-1">
                          Commands to try
                        </p>
                        <div className="space-y-1">
                          {explanation.commands.map((cmd, cIdx) => (
                            <div
                              key={cIdx}
                              className="flex items-center gap-2 px-2 py-1 rounded font-mono text-xs bg-surface-0 border border-surface-3"
                            >
                              <span className="text-gray-300 flex-1 truncate">
                                {cmd}
                              </span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCopyCommand(cmd);
                                }}
                                className="shrink-0 px-1.5 py-0.5 text-[10px] text-gray-400 hover:text-white hover:bg-surface-3 rounded transition"
                                title="Copy to clipboard"
                              >
                                Copy
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
