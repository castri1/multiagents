/**
 * File System Watcher (Task 3.1, updated Task 54)
 *
 * Watches project directories for file changes using fs.watch (recursive).
 * Sends debounced IPC events to renderer windows.
 * Uses configurable ignore patterns from project-store (global + per-project).
 */

const fs = require('fs');
const path = require('path');
const { BrowserWindow } = require('electron');
const minimatch = require('minimatch');
const { getGlobalIgnorePatterns, getIgnorePatterns } = require('./project-store');

// Active watchers keyed by project path
const watchers = new Map();

/**
 * Build the combined ignore patterns for a project.
 * Merges global patterns with project-specific patterns.
 *
 * @param {string} [projectId] - Optional project ID for per-project patterns
 * @returns {string[]} Combined array of ignore patterns
 */
function buildIgnorePatterns(projectId) {
  const globalPatterns = getGlobalIgnorePatterns();
  const projectPatterns = projectId ? (getIgnorePatterns(projectId) || []) : [];
  // Deduplicate while preserving order
  const seen = new Set();
  const combined = [];
  for (const p of [...globalPatterns, ...projectPatterns]) {
    if (!seen.has(p)) {
      seen.add(p);
      combined.push(p);
    }
  }
  return combined;
}

/**
 * Check whether a changed file path should be ignored based on patterns.
 * Supports both exact directory-name matching and glob patterns.
 *
 * @param {string} relativePath - Relative path from the project root
 * @param {string[]} patterns - Array of ignore patterns
 * @returns {boolean} True if the file should be ignored
 */
function shouldIgnore(relativePath, patterns) {
  if (!relativePath) return true;
  const parts = relativePath.split(path.sep);

  for (const pattern of patterns) {
    // Check if any path segment matches the pattern exactly (directory name)
    if (!pattern.includes('/') && !pattern.includes('*') && !pattern.includes('?')) {
      if (parts.some((part) => part === pattern)) return true;
    }
    // Use minimatch for glob pattern matching against the full relative path
    if (minimatch(relativePath, pattern, { dot: true, matchBase: true })) return true;
    // Also match against each path segment for patterns like *.log
    if (parts.some((part) => minimatch(part, pattern, { dot: true }))) return true;
  }
  return false;
}

/**
 * Start watching a project directory for file changes.
 * Sends 'fs:file-changed' events to all renderer windows with debouncing.
 *
 * @param {string} projectPath - Absolute path of the project directory
 * @param {string} [projectId] - Optional project ID for per-project ignore patterns
 */
function watchProject(projectPath, projectId) {
  // Avoid duplicate watchers
  if (watchers.has(projectPath)) return;

  let debounceTimer = null;
  let pendingChanges = new Map(); // relativePath -> eventType

  // Build initial ignore patterns
  let ignorePatterns = buildIgnorePatterns(projectId);

  function flushChanges() {
    if (pendingChanges.size === 0) return;

    const changes = Array.from(pendingChanges.entries()).map(([filePath, eventType]) => ({
      filePath,
      eventType,
      absolutePath: path.join(projectPath, filePath),
    }));

    pendingChanges.clear();

    // Send to all windows
    const windows = BrowserWindow.getAllWindows();
    for (const win of windows) {
      if (!win.isDestroyed()) {
        win.webContents.send('fs:file-changed', {
          projectPath,
          changes,
        });
      }
    }
  }

  try {
    const watcher = fs.watch(
      projectPath,
      { recursive: true, persistent: false },
      (eventType, filename) => {
        if (!filename) return;
        if (shouldIgnore(filename, ignorePatterns)) return;

        // Map fs.watch event types: 'rename' = created/deleted/renamed, 'change' = modified
        pendingChanges.set(filename, eventType);

        // Debounce: wait 500ms of inactivity before flushing
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(flushChanges, 500);
      }
    );

    watcher.on('error', (err) => {
      console.error('[fs-watcher] Error watching ' + projectPath + ':', err.message);
      unwatchProject(projectPath);
    });

    watchers.set(projectPath, { watcher, debounceTimer: null, projectId });
  } catch (err) {
    console.error('[fs-watcher] Failed to watch ' + projectPath + ':', err.message);
  }
}

/**
 * Reload ignore patterns for a project watcher without restarting the watcher.
 * Called when the user updates ignore patterns in settings.
 *
 * @param {string} projectPath - Absolute path of the project directory
 */
function reloadIgnorePatterns(projectPath) {
  const entry = watchers.get(projectPath);
  if (!entry) return;
  // The watcher callback captures ignorePatterns via closure, so we need to
  // restart the watcher to pick up the new patterns.
  const { projectId } = entry;
  unwatchProject(projectPath);
  watchProject(projectPath, projectId);
}

/**
 * Stop watching a project directory.
 *
 * @param {string} projectPath - Absolute path of the project directory
 */
function unwatchProject(projectPath) {
  const entry = watchers.get(projectPath);
  if (!entry) return;

  try {
    entry.watcher.close();
  } catch {
    // Ignore close errors
  }
  watchers.delete(projectPath);
}

/**
 * Stop all active watchers (call on app quit).
 */
function unwatchAll() {
  for (const projectPath of watchers.keys()) {
    unwatchProject(projectPath);
  }
}

module.exports = {
  watchProject,
  unwatchProject,
  unwatchAll,
  reloadIgnorePatterns,
  buildIgnorePatterns,
  shouldIgnore,
};
