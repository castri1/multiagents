/**
 * Error Detection Engine (Task 64)
 * Scans terminal output for common error patterns and returns structured results.
 */

const ERROR_PATTERNS = [
  // Node.js errors
  { type: 'nodejs', pattern: /\b(TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError):\s*.+/gm, severity: 'error' },
  { type: 'nodejs', pattern: /\bError:\s*.+/gm, severity: 'error' },
  { type: 'nodejs', pattern: /\bMODULE_NOT_FOUND\b/gm, severity: 'error' },
  { type: 'nodejs', pattern: /\bENOENT\b.*no such file or directory/gim, severity: 'error' },
  { type: 'nodejs', pattern: /\bEACCES\b.*permission denied/gim, severity: 'error' },
  { type: 'nodejs', pattern: /\bEADDRINUSE\b.*address already in use/gim, severity: 'error' },
  { type: 'nodejs', pattern: /\bUnhandledPromiseRejection/gm, severity: 'error' },

  // Python errors
  { type: 'python', pattern: /Traceback \(most recent call last\)/gm, severity: 'error' },
  { type: 'python', pattern: /\b(ImportError|ModuleNotFoundError):\s*.+/gm, severity: 'error' },
  { type: 'python', pattern: /\b(SyntaxError|IndentationError|TabError):\s*.+/gm, severity: 'error' },
  { type: 'python', pattern: /\b(NameError|AttributeError|KeyError|ValueError|TypeError|IndexError|ZeroDivisionError):\s*.+/gm, severity: 'error' },

  // Git errors
  { type: 'git', pattern: /^fatal:\s*.+/gm, severity: 'error' },
  { type: 'git', pattern: /^CONFLICT\s*\(.+\)/gm, severity: 'warning' },
  { type: 'git', pattern: /error: failed to push/gm, severity: 'error' },
  { type: 'git', pattern: /error: Your local changes .+ would be overwritten/gm, severity: 'error' },

  // Shell errors
  { type: 'shell', pattern: /: command not found$/gm, severity: 'error' },
  { type: 'shell', pattern: /Permission denied/gm, severity: 'error' },
  { type: 'shell', pattern: /No such file or directory/gm, severity: 'error' },
  { type: 'shell', pattern: /\bkilled\b.*signal/gim, severity: 'warning' },

  // Build tools
  { type: 'build', pattern: /\bFATAL ERROR\b/gm, severity: 'error' },
  { type: 'build', pattern: /\bBuild failed\b/gim, severity: 'error' },
  { type: 'build', pattern: /\bCompilation failed\b/gim, severity: 'error' },
  { type: 'build', pattern: /webpack.*error/gim, severity: 'error' },
  { type: 'build', pattern: /ERROR in\s+.+/gm, severity: 'error' },
  { type: 'build', pattern: /\bSegmentation fault\b/gim, severity: 'error' },

  // Docker errors
  { type: 'docker', pattern: /Error response from daemon/gm, severity: 'error' },
  { type: 'docker', pattern: /Cannot connect to the Docker daemon/gm, severity: 'error' },

  // Rust errors
  { type: 'rust', pattern: /^error\[E\d+\]:/gm, severity: 'error' },
  { type: 'rust', pattern: /^warning\[.+\]:/gm, severity: 'warning' },

  // General warnings
  { type: 'general', pattern: /\bDeprecationWarning\b/gm, severity: 'warning' },
  { type: 'general', pattern: /\bExperimentalWarning\b/gm, severity: 'warning' },
];

// Rate limiting: track recent detections to avoid duplicates
const recentDetections = new Map();
const RATE_LIMIT_MS = 5000;

/**
 * Clean up old entries from the rate limit cache.
 */
function cleanRateLimit() {
  const now = Date.now();
  for (const [key, timestamp] of recentDetections) {
    if (now - timestamp > RATE_LIMIT_MS) {
      recentDetections.delete(key);
    }
  }
}

/**
 * Detect errors in terminal output text.
 * @param {string} terminalOutput - Raw terminal text to scan
 * @returns {Array<{type: string, pattern: string, matchedText: string, lineNumber: number, severity: string}>}
 */
function detectErrors(terminalOutput) {
  if (!terminalOutput || typeof terminalOutput !== 'string') {
    return [];
  }

  cleanRateLimit();

  const lines = terminalOutput.split('\n');
  const results = [];
  const now = Date.now();

  for (const patternDef of ERROR_PATTERNS) {
    // Reset regex lastIndex since we reuse them
    patternDef.pattern.lastIndex = 0;

    let match;
    while ((match = patternDef.pattern.exec(terminalOutput)) !== null) {
      const matchedText = match[0].trim();

      // Skip very short matches that are likely false positives
      if (matchedText.length < 5) continue;

      // Rate limit: create a key from the matched text (first 100 chars)
      const rateKey = matchedText.slice(0, 100);
      if (recentDetections.has(rateKey)) {
        continue;
      }
      recentDetections.set(rateKey, now);

      // Calculate line number from match index
      const beforeMatch = terminalOutput.slice(0, match.index);
      const lineNumber = beforeMatch.split('\n').length;

      results.push({
        type: patternDef.type,
        pattern: patternDef.pattern.source,
        matchedText: matchedText.slice(0, 500), // Truncate long matches
        lineNumber,
        severity: patternDef.severity,
      });
    }
  }

  // Sort by line number and deduplicate overlapping matches
  results.sort((a, b) => a.lineNumber - b.lineNumber);

  // Deduplicate: if two detections are on the same line and one contains the other, keep the longer one
  const deduped = [];
  for (const result of results) {
    const existing = deduped.find(
      (d) => d.lineNumber === result.lineNumber && (
        d.matchedText.includes(result.matchedText) || result.matchedText.includes(d.matchedText)
      )
    );
    if (existing) {
      // Keep the longer match
      if (result.matchedText.length > existing.matchedText.length) {
        const idx = deduped.indexOf(existing);
        deduped[idx] = result;
      }
    } else {
      deduped.push(result);
    }
  }

  return deduped;
}

module.exports = { detectErrors };
