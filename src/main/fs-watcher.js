/**
 * File System Watcher (Task 3.1)
 *
 * Watches project directories for file changes using fs.watch (recursive).
 * Sends debounced IPC events to renderer windows.
 * Ignores node_modules, .git, and common build directories.
 */

const fs = require('fs');
const path = require('path');
const { BrowserWindow } = require('electron');

// Directories to ignore when watching
const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  '.nuxt',
  'dist',
  'build',
  'out',
  '.cache',
  '.turbo',
  'coverage',
  '__pycache__',
  '.pytest_cache',
  '.venv',
  'venv',
  '.tox',
]);

// Active watchers keyed by project path
const watchers = new Map();

/**
 * Check whether a changed file path should be ignored.
 */
function shouldIgnore(relativePath) {
  if (!relativePath) return true;
  const parts = relativePath.split(path.sep);
  return parts.some((part) => IGNORED_DIRS.has(part));
}

/**
 * Start watching a project directory for file changes.
 * Sends 'fs:file-changed' events to all renderer windows with debouncing.
 *
 * @param {string} projectPath - Absolute path of the project directory
 */
function watchProject(projectPath) {
  // Avoid duplicate watchers
  if (watchers.has(projectPath)) return;

  let debounceTimer = null;
  let pendingChanges = new Map(); // relativePath -> eventType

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
        if (shouldIgnore(filename)) return;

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

    watchers.set(projectPath, { watcher, debounceTimer: null });
  } catch (err) {
    console.error('[fs-watcher] Failed to watch ' + projectPath + ':', err.message);
  }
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

module.exports = { watchProject, unwatchProject, unwatchAll };
