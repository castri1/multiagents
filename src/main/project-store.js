const Store = require('electron-store');
const fs = require('fs');

const store = new Store({
  name: 'multiconsole-projects',
  defaults: {
    projects: [],
    terminalStates: {},
    commandHistory: [],
    theme: 'github-dark',
  },
});

function getProjects() {
  return store.get('projects');
}

function addProject(project) {
  const projects = getProjects();
  const newProject = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: project.name,
    path: project.path,
    createdAt: Date.now(),
  };
  projects.push(newProject);
  store.set('projects', projects);
  return newProject;
}

function removeProject(id) {
  const projects = getProjects().filter((p) => p.id !== id);
  store.set('projects', projects);
  // Clean up saved terminal state for this project
  const terminalStates = store.get('terminalStates', {});
  delete terminalStates[id];
  store.set('terminalStates', terminalStates);
  return projects;
}

function updateProject(id, updates) {
  const projects = getProjects().map((p) =>
    p.id === id ? { ...p, ...updates } : p
  );
  store.set('projects', projects);
  return projects.find((p) => p.id === id);
}

/**
 * Save terminal session state for a project.
 * State includes: terminal list (id, name, command, cwd), grid layout, and
 * optionally the last N lines of scrollback per terminal.
 */
function saveTerminalStates(projectId, sessionState) {
  const terminalStates = store.get('terminalStates', {});
  terminalStates[projectId] = {
    ...sessionState,
    savedAt: Date.now(),
  };
  store.set('terminalStates', terminalStates);
}

/**
 * Save terminal states for all projects at once (used on quit).
 */
function saveAllTerminalStates(allStates) {
  const terminalStates = store.get('terminalStates', {});
  for (const [projectId, sessionState] of Object.entries(allStates)) {
    terminalStates[projectId] = {
      ...sessionState,
      savedAt: Date.now(),
    };
  }
  store.set('terminalStates', terminalStates);
}

/**
 * Load saved terminal session state for a project.
 * Returns null if no saved state exists.
 */
function loadTerminalStates(projectId) {
  const terminalStates = store.get('terminalStates', {});
  return terminalStates[projectId] || null;
}

/**
 * Load all saved terminal states (used on app launch).
 */
function loadAllTerminalStates() {
  return store.get('terminalStates', {});
}

/**
 * Clear saved terminal state for a project.
 */
function clearTerminalStates(projectId) {
  const terminalStates = store.get('terminalStates', {});
  delete terminalStates[projectId];
  store.set('terminalStates', terminalStates);
}

/**
 * Validate that a saved cwd path still exists.
 */
function isValidPath(cwdPath) {
  try {
    return fs.existsSync(cwdPath) && fs.statSync(cwdPath).isDirectory();
  } catch {
    return false;
  }
}

const MAX_COMMAND_HISTORY = 200;

function getCommandHistory() {
  return store.get('commandHistory', []);
}

function addCommandHistory(command) {
  if (!command || typeof command !== 'string') return;
  const trimmed = command.trim();
  if (!trimmed) return;
  const history = store.get('commandHistory', []);
  // Remove duplicates, add to front
  const filtered = history.filter((c) => c !== trimmed);
  filtered.unshift(trimmed);
  store.set('commandHistory', filtered.slice(0, MAX_COMMAND_HISTORY));
}

// Per-project environment variables
function getProjectEnvVars(projectId) {
  const envVars = store.get('envVars', {});
  return envVars[projectId] || {};
}

function setProjectEnvVars(projectId, vars) {
  const envVars = store.get('envVars', {});
  envVars[projectId] = vars;
  store.set('envVars', envVars);
}

// Shell profiles (Task 6.2)
function getShellProfiles(projectId) {
  const profiles = store.get('shellProfiles', {});
  return profiles[projectId] || null;
}

function setShellProfiles(projectId, profileList) {
  const profiles = store.get('shellProfiles', {});
  profiles[projectId] = profileList;
  store.set('shellProfiles', profiles);
}

function getDefaultProfile(projectId) {
  const defaults = store.get('defaultProfile', {});
  return defaults[projectId] || null;
}

function setDefaultProfile(projectId, profileName) {
  const defaults = store.get('defaultProfile', {});
  defaults[projectId] = profileName;
  store.set('defaultProfile', defaults);
}

// Keyboard shortcuts
function getKeyboardShortcuts() {
  return store.get('keyboardShortcuts', null);
}

function setKeyboardShortcuts(shortcuts) {
  store.set('keyboardShortcuts', shortcuts);
}

function getTheme() {
  return store.get('theme', 'github-dark');
}

function setTheme(theme) {
  store.set('theme', theme);
}

// AI config (global, multi-provider)
function getAiConfig() {
  return store.get('aiConfig', null);
}

function setAiConfig(config) {
  store.set('aiConfig', config);
}

function clearAiConfig() {
  store.delete('aiConfig');
}

// AI chat history (per-project)
function getAiHistory(projectId) {
  const history = store.get('aiHistory', {});
  return history[projectId] || [];
}

function setAiHistory(projectId, messages) {
  const history = store.get('aiHistory', {});
  history[projectId] = messages;
  store.set('aiHistory', history);
}

function clearAiHistory(projectId) {
  const history = store.get('aiHistory', {});
  delete history[projectId];
  store.set('aiHistory', history);
}

// Command history per project (Task 39)
function getProjectCommandHistory(projectId) {
  const history = store.get('projectCommandHistory', {});
  return history[projectId] || [];
}

function addProjectCommandHistory(projectId, command) {
  if (!command || typeof command !== 'string') return;
  const trimmed = command.trim();
  if (!trimmed) return;
  const history = store.get('projectCommandHistory', {});
  const projectHistory = history[projectId] || [];
  // Remove duplicates and add to front
  const filtered = projectHistory.filter((c) => c !== trimmed);
  filtered.unshift(trimmed);
  history[projectId] = filtered.slice(0, 100); // Keep last 100 commands
  store.set('projectCommandHistory', history);
}

// Bookmarked commands (Task 38)
function getBookmarkedCommands(projectId) {
  const bookmarks = store.get('bookmarkedCommands', {});
  return bookmarks[projectId] || [];
}

function setBookmarkedCommands(projectId, commands) {
  const bookmarks = store.get('bookmarkedCommands', {});
  bookmarks[projectId] = commands;
  store.set('bookmarkedCommands', bookmarks);
}

function addBookmarkedCommand(projectId, command) {
  const commands = getBookmarkedCommands(projectId);
  const trimmed = command.trim();
  if (!trimmed || commands.includes(trimmed)) return commands;
  commands.push(trimmed);
  setBookmarkedCommands(projectId, commands);
  return commands;
}

function removeBookmarkedCommand(projectId, command) {
  const commands = getBookmarkedCommands(projectId);
  const filtered = commands.filter((c) => c !== command);
  setBookmarkedCommands(projectId, filtered);
  return filtered;
}

// Command suggestions (Task 63)
function getCommandSuggestions(projectId, partial) {
  if (!partial || typeof partial !== 'string') return [];
  const lower = partial.toLowerCase();

  // Gather project-specific history
  const projectHistory = getProjectCommandHistory(projectId) || [];
  // Gather global history
  const globalHistory = getCommandHistory() || [];

  // Merge and deduplicate, project history takes priority
  const seen = new Set();
  const results = [];

  for (const cmd of projectHistory) {
    if (cmd.toLowerCase().startsWith(lower) && !seen.has(cmd)) {
      seen.add(cmd);
      results.push({ text: cmd, source: 'history' });
    }
  }

  for (const cmd of globalHistory) {
    if (cmd.toLowerCase().startsWith(lower) && !seen.has(cmd)) {
      seen.add(cmd);
      results.push({ text: cmd, source: 'history' });
    }
  }

  // Common shell commands
  const commonCommands = [
    'ls', 'ls -la', 'cd', 'pwd', 'mkdir', 'rm', 'rm -rf', 'cp', 'mv',
    'cat', 'less', 'head', 'tail', 'grep', 'find', 'chmod', 'chown',
    'git status', 'git add .', 'git add -A', 'git commit -m', 'git push',
    'git pull', 'git checkout', 'git branch', 'git merge', 'git log',
    'git diff', 'git stash', 'git stash pop', 'git clone', 'git fetch',
    'git rebase', 'git reset', 'npm install', 'npm run', 'npm start',
    'npm test', 'npm run build', 'npm run dev', 'npx', 'yarn', 'yarn add',
    'yarn dev', 'yarn build', 'yarn start', 'pnpm install', 'pnpm run',
    'pnpm dev', 'pnpm build', 'docker ps', 'docker compose up',
    'docker compose down', 'docker build', 'docker run', 'python',
    'python3', 'pip install', 'node', 'curl', 'wget', 'ssh', 'scp',
    'tar', 'zip', 'unzip', 'echo', 'export', 'source', 'which', 'man',
    'clear', 'history', 'top', 'htop', 'kill', 'ps aux', 'df -h', 'du -sh',
  ];

  for (const cmd of commonCommands) {
    if (cmd.toLowerCase().startsWith(lower) && !seen.has(cmd)) {
      seen.add(cmd);
      results.push({ text: cmd, source: 'common' });
    }
  }

  return results.slice(0, 15);
}

// Clipboard history (Task 42)
const MAX_CLIPBOARD_HISTORY = 50;

function getClipboardHistory() {
  return store.get('clipboardHistory', []);
}

function addClipboardEntry(text) {
  if (!text || typeof text !== 'string') return;
  const trimmed = text.trim();
  if (!trimmed) return;
  const history = store.get('clipboardHistory', []);
  // Remove duplicates (keep newest)
  const filtered = history.filter((entry) => entry.text !== trimmed);
  filtered.unshift({ text: trimmed, timestamp: Date.now() });
  store.set('clipboardHistory', filtered.slice(0, MAX_CLIPBOARD_HISTORY));
}

function clearClipboardHistory() {
  store.set('clipboardHistory', []);
}

function removeClipboardEntry(index) {
  const history = store.get('clipboardHistory', []);
  if (index >= 0 && index < history.length) {
    history.splice(index, 1);
    store.set('clipboardHistory', history);
  }
  return store.get('clipboardHistory', []);
}

// Workspace templates (Task 36)
function getWorkspaceTemplates() {
  return store.get('workspaceTemplates', []);
}

function saveWorkspaceTemplate(template) {
  if (!template || !template.name || typeof template.name !== 'string') {
    return { success: false, error: 'Template name is required' };
  }
  const templates = getWorkspaceTemplates();
  const trimmedName = template.name.trim();
  if (!trimmedName) {
    return { success: false, error: 'Template name cannot be empty' };
  }
  // Replace existing template with the same name
  const filtered = templates.filter((t) => t.name !== trimmedName);
  const newTemplate = {
    name: trimmedName,
    description: (template.description || '').trim(),
    terminals: Array.isArray(template.terminals) ? template.terminals : [],
    envVars: template.envVars && typeof template.envVars === 'object' ? template.envVars : {},
    tabs: Array.isArray(template.tabs) ? template.tabs : [],
    createdAt: Date.now(),
  };
  filtered.push(newTemplate);
  store.set('workspaceTemplates', filtered);
  return { success: true, template: newTemplate };
}

function deleteWorkspaceTemplate(name) {
  if (!name) return { success: false, error: 'Template name is required' };
  const templates = getWorkspaceTemplates();
  const filtered = templates.filter((t) => t.name !== name);
  if (filtered.length === templates.length) {
    return { success: false, error: 'Template not found' };
  }
  store.set('workspaceTemplates', filtered);
  return { success: true };
}

function applyWorkspaceTemplate(projectId, templateName) {
  const templates = getWorkspaceTemplates();
  const template = templates.find((t) => t.name === templateName);
  if (!template) {
    return { success: false, error: 'Template not found' };
  }
  // Apply env vars to the project if template has them
  if (template.envVars && Object.keys(template.envVars).length > 0) {
    const currentEnv = getProjectEnvVars(projectId);
    const merged = { ...currentEnv, ...template.envVars };
    setProjectEnvVars(projectId, merged);
  }
  return { success: true, template };
}

// Compact/dense UI mode (Task 56)
function getCompactMode() {
  return store.get('compactMode', false);
}

function setCompactMode(enabled) {
  store.set('compactMode', enabled);
}

// Terminal scrollback buffer size (Task 34)
function getScrollbackSize() {
  return store.get('scrollbackSize', 10000);
}

function setScrollbackSize(size) {
  store.set('scrollbackSize', Math.max(1000, Math.min(50000, size)));
}

// File watcher ignore patterns (Task 54)
const DEFAULT_IGNORE_PATTERNS = [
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
  '*.log',
  '.DS_Store',
  'Thumbs.db',
];

function getIgnorePatterns(projectId) {
  const patterns = store.get('ignorePatterns', {});
  return patterns[projectId] || null; // null means use defaults
}

function setIgnorePatterns(projectId, patternList) {
  const patterns = store.get('ignorePatterns', {});
  patterns[projectId] = patternList;
  store.set('ignorePatterns', patterns);
}

function getGlobalIgnorePatterns() {
  return store.get('globalIgnorePatterns', DEFAULT_IGNORE_PATTERNS);
}

function setGlobalIgnorePatterns(patternList) {
  store.set('globalIgnorePatterns', patternList);
}

function getDefaultIgnorePatterns() {
  return DEFAULT_IGNORE_PATTERNS;
}

// SSH Connections (Task 70)
function getSshConnections() {
  return store.get('sshConnections', []);
}

function saveSshConnection(conn) {
  if (!conn || !conn.name || !conn.host || !conn.username) {
    return { success: false, error: 'Name, host, and username are required' };
  }
  const connections = getSshConnections();
  const newConn = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: conn.name.trim(),
    host: conn.host.trim(),
    port: parseInt(conn.port, 10) || 22,
    username: conn.username.trim(),
    identityFile: (conn.identityFile || '').trim() || null,
    extraArgs: (conn.extraArgs || '').trim() || null,
    lastConnected: null,
    createdAt: Date.now(),
  };
  connections.push(newConn);
  store.set('sshConnections', connections);
  return { success: true, connection: newConn };
}

function updateSshConnection(id, updates) {
  if (!id) return { success: false, error: 'Connection ID is required' };
  const connections = getSshConnections();
  const index = connections.findIndex((c) => c.id === id);
  if (index === -1) return { success: false, error: 'Connection not found' };
  const allowed = ['name', 'host', 'port', 'username', 'identityFile', 'extraArgs', 'lastConnected'];
  const filtered = {};
  for (const key of allowed) {
    if (key in updates) {
      filtered[key] = updates[key];
    }
  }
  if (filtered.port) filtered.port = parseInt(filtered.port, 10) || 22;
  connections[index] = { ...connections[index], ...filtered };
  store.set('sshConnections', connections);
  return { success: true, connection: connections[index] };
}

function deleteSshConnection(id) {
  if (!id) return { success: false, error: 'Connection ID is required' };
  const connections = getSshConnections();
  const filtered = connections.filter((c) => c.id !== id);
  if (filtered.length === connections.length) {
    return { success: false, error: 'Connection not found' };
  }
  store.set('sshConnections', filtered);
  return { success: true };
}

// Activity timeline (Task 60)
const MAX_ACTIVITY_EVENTS = 500;

function addActivityEvent(event) {
  if (!event || !event.type || !event.description) return;
  const events = store.get('activityTimeline', []);
  const newEvent = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    type: event.type, // git-commit, file-change, terminal-command, git-push, git-pull, git-stash, git-checkout
    project: event.project || '',
    projectPath: event.projectPath || '',
    description: event.description,
    timestamp: Date.now(),
    metadata: event.metadata || {},
  };
  events.unshift(newEvent);
  store.set('activityTimeline', events.slice(0, MAX_ACTIVITY_EVENTS));
  return newEvent;
}

function getActivityTimeline(limit, projectFilter) {
  let events = store.get('activityTimeline', []);
  if (projectFilter) {
    events = events.filter((e) => e.project === projectFilter || e.projectPath === projectFilter);
  }
  if (limit && limit > 0) {
    events = events.slice(0, limit);
  }
  return events;
}

function clearActivityTimeline() {
  store.set('activityTimeline', []);
}

// Database connections (Task 67)
function getSavedDatabaseConnections() {
  return store.get('databaseConnections', []);
}

function saveDatabaseConnection(conn) {
  if (!conn || !conn.name || !conn.type) {
    return { success: false, error: 'Connection name and type are required' };
  }
  const connections = getSavedDatabaseConnections();
  const newConn = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: conn.name.trim(),
    type: conn.type, // sqlite, postgresql, mysql
    host: (conn.host || '').trim() || null,
    port: conn.port ? parseInt(conn.port, 10) : null,
    username: (conn.username || '').trim() || null,
    database: (conn.database || '').trim() || null,
    filePath: (conn.filePath || '').trim() || null, // SQLite only
    // SECURITY: Never store passwords
    createdAt: Date.now(),
  };
  connections.push(newConn);
  store.set('databaseConnections', connections);
  return { success: true, connection: newConn };
}

function updateDatabaseConnection(id, updates) {
  if (!id) return { success: false, error: 'Connection ID is required' };
  const connections = getSavedDatabaseConnections();
  const index = connections.findIndex((c) => c.id === id);
  if (index === -1) return { success: false, error: 'Connection not found' };
  const allowed = ['name', 'type', 'host', 'port', 'username', 'database', 'filePath'];
  const filtered = {};
  for (const key of allowed) {
    if (key in updates) {
      filtered[key] = updates[key];
    }
  }
  if (filtered.port) filtered.port = parseInt(filtered.port, 10);
  connections[index] = { ...connections[index], ...filtered };
  store.set('databaseConnections', connections);
  return { success: true, connection: connections[index] };
}

function deleteDatabaseConnection(id) {
  if (!id) return { success: false, error: 'Connection ID is required' };
  const connections = getSavedDatabaseConnections();
  const filtered = connections.filter((c) => c.id !== id);
  if (filtered.length === connections.length) {
    return { success: false, error: 'Connection not found' };
  }
  store.set('databaseConnections', filtered);
  return { success: true };
}

// API Client saved requests and history (Task 68)
const MAX_API_HISTORY = 50;

function getApiSavedRequests(projectId) {
  const saved = store.get('apiSavedRequests', {});
  return saved[projectId] || [];
}

function saveApiRequest(projectId, request) {
  if (!request || !request.name || !request.url) {
    return { success: false, error: 'Request name and URL are required' };
  }
  const saved = store.get('apiSavedRequests', {});
  const projectRequests = saved[projectId] || [];
  const newRequest = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name: request.name.trim(),
    method: request.method || 'GET',
    url: request.url.trim(),
    headers: Array.isArray(request.headers) ? request.headers : [],
    body: request.body || '',
    contentType: request.contentType || 'application/json',
    collection: (request.collection || '').trim() || null,
    createdAt: Date.now(),
  };
  projectRequests.push(newRequest);
  saved[projectId] = projectRequests;
  store.set('apiSavedRequests', saved);
  return { success: true, request: newRequest };
}

function deleteApiRequest(projectId, requestId) {
  if (!requestId) return { success: false, error: 'Request ID is required' };
  const saved = store.get('apiSavedRequests', {});
  const projectRequests = saved[projectId] || [];
  const filtered = projectRequests.filter((r) => r.id !== requestId);
  if (filtered.length === projectRequests.length) {
    return { success: false, error: 'Request not found' };
  }
  saved[projectId] = filtered;
  store.set('apiSavedRequests', saved);
  return { success: true };
}

function getApiRequestHistory(projectId) {
  const history = store.get('apiRequestHistory', {});
  return (history[projectId] || []).slice(0, MAX_API_HISTORY);
}

function addApiRequestHistory(projectId, entry) {
  if (!entry || !entry.url) return;
  const history = store.get('apiRequestHistory', {});
  const projectHistory = history[projectId] || [];
  const newEntry = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    method: entry.method || 'GET',
    url: entry.url,
    status: entry.status || null,
    duration: entry.duration || null,
    timestamp: Date.now(),
  };
  projectHistory.unshift(newEntry);
  history[projectId] = projectHistory.slice(0, MAX_API_HISTORY);
  store.set('apiRequestHistory', history);
  return newEntry;
}

// Custom command snippets (Task 79)
function getCustomSnippets() {
  return store.get('customSnippets', []);
}

function addCustomSnippet(snippet) {
  if (!snippet || !snippet.command || typeof snippet.command !== 'string') {
    return { success: false, error: 'Command is required' };
  }
  const snippets = getCustomSnippets();
  const newSnippet = {
    id: 'custom-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    command: snippet.command.trim(),
    description: (snippet.description || '').trim(),
    category: (snippet.category || 'Custom').trim(),
    variables: Array.isArray(snippet.variables) ? snippet.variables : [],
    createdAt: Date.now(),
  };
  snippets.push(newSnippet);
  store.set('customSnippets', snippets);
  return { success: true, snippet: newSnippet };
}

function updateCustomSnippet(id, updates) {
  if (!id) return { success: false, error: 'Snippet ID is required' };
  const snippets = getCustomSnippets();
  const index = snippets.findIndex((s) => s.id === id);
  if (index === -1) return { success: false, error: 'Snippet not found' };
  const allowed = ['command', 'description', 'category', 'variables'];
  const filtered = {};
  for (const key of allowed) {
    if (key in updates) {
      filtered[key] = updates[key];
    }
  }
  snippets[index] = { ...snippets[index], ...filtered };
  store.set('customSnippets', snippets);
  return { success: true, snippet: snippets[index] };
}

function deleteCustomSnippet(id) {
  if (!id) return { success: false, error: 'Snippet ID is required' };
  const snippets = getCustomSnippets();
  const filtered = snippets.filter((s) => s.id !== id);
  if (filtered.length === snippets.length) {
    return { success: false, error: 'Snippet not found' };
  }
  store.set('customSnippets', filtered);
  return { success: true };
}

// Custom terminal color schemes (Task 74)
const COLOR_SCHEME_KEYS = [
  'background', 'foreground', 'cursor', 'cursorAccent', 'selectionBackground',
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
  'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue',
  'brightMagenta', 'brightCyan', 'brightWhite',
];

function getCustomColorSchemes() {
  return store.get('customColorSchemes', []);
}

function saveCustomColorScheme(scheme) {
  if (!scheme || !scheme.name || typeof scheme.name !== 'string') {
    return { success: false, error: 'Scheme name is required' };
  }
  if (!scheme.colors || typeof scheme.colors !== 'object') {
    return { success: false, error: 'Scheme colors are required' };
  }
  const trimmedName = scheme.name.trim();
  if (!trimmedName) {
    return { success: false, error: 'Scheme name cannot be empty' };
  }
  // Validate that at least background and foreground are provided
  if (!scheme.colors.background || !scheme.colors.foreground) {
    return { success: false, error: 'Background and foreground colors are required' };
  }
  const schemes = getCustomColorSchemes();
  // Replace existing scheme with the same name
  const filtered = schemes.filter((s) => s.name !== trimmedName);
  const newScheme = {
    name: trimmedName,
    colors: {},
    createdAt: Date.now(),
  };
  // Only copy valid color keys
  for (const key of COLOR_SCHEME_KEYS) {
    if (scheme.colors[key] && typeof scheme.colors[key] === 'string') {
      newScheme.colors[key] = scheme.colors[key];
    }
  }
  filtered.push(newScheme);
  store.set('customColorSchemes', filtered);
  return { success: true, scheme: newScheme };
}

function deleteCustomColorScheme(name) {
  if (!name) return { success: false, error: 'Scheme name is required' };
  const schemes = getCustomColorSchemes();
  const filtered = schemes.filter((s) => s.name !== name);
  if (filtered.length === schemes.length) {
    return { success: false, error: 'Scheme not found' };
  }
  store.set('customColorSchemes', filtered);
  return { success: true };
}

function importColorScheme(json) {
  try {
    let data;
    if (typeof json === 'string') {
      data = JSON.parse(json);
    } else {
      data = json;
    }
    if (!data || !data.name || !data.colors) {
      return { success: false, error: 'Invalid scheme format: name and colors are required' };
    }
    if (!data.colors.background || !data.colors.foreground) {
      return { success: false, error: 'Invalid scheme format: background and foreground colors are required' };
    }
    return saveCustomColorScheme(data);
  } catch (e) {
    return { success: false, error: 'Invalid JSON: ' + e.message };
  }
}

function exportColorScheme(name) {
  const schemes = getCustomColorSchemes();
  const scheme = schemes.find((s) => s.name === name);
  if (!scheme) {
    return { success: false, error: 'Scheme not found' };
  }
  return { success: true, json: JSON.stringify({ name: scheme.name, colors: scheme.colors }, null, 2) };
}

// Enabled plugins (Task 76)
function getEnabledPlugins() {
  return store.get('enabledPlugins', []);
}

function setEnabledPlugins(plugins) {
  store.set('enabledPlugins', plugins);
}

// Backup & Sync settings (Task 77)
function exportAllSettings(options = {}) {
  const {
    includeTheme = true,
    includeShortcuts = true,
    includeEnvVars = true,
    includeShellProfiles = true,
    includeAiConfig = true,
    includeBookmarks = true,
    includeSnippets = true,
    includeSshConnections = true,
    includeIgnorePatterns = true,
    includeCompactMode = true,
    includeScrollback = true,
    includeTemplates = true,
  } = options;

  const data = {
    _exportVersion: 1,
    _exportedAt: Date.now(),
    _app: 'multiconsole',
  };

  if (includeTheme) data.theme = getTheme();
  if (includeShortcuts) data.keyboardShortcuts = getKeyboardShortcuts();
  if (includeEnvVars) data.envVars = store.get('envVars', {});
  if (includeShellProfiles) {
    data.shellProfiles = store.get('shellProfiles', {});
    data.defaultProfile = store.get('defaultProfile', {});
  }
  if (includeAiConfig) data.aiConfig = getAiConfig();
  if (includeBookmarks) data.bookmarkedCommands = store.get('bookmarkedCommands', {});
  if (includeSnippets) data.customSnippets = getCustomSnippets();
  if (includeSshConnections) data.sshConnections = getSshConnections();
  if (includeIgnorePatterns) {
    data.globalIgnorePatterns = getGlobalIgnorePatterns();
    data.ignorePatterns = store.get('ignorePatterns', {});
  }
  if (includeCompactMode) data.compactMode = getCompactMode();
  if (includeScrollback) data.scrollbackSize = getScrollbackSize();
  if (includeTemplates) data.workspaceTemplates = getWorkspaceTemplates();

  return data;
}

function importAllSettings(data) {
  if (!data || typeof data !== 'object') {
    return { success: false, error: 'Invalid settings data' };
  }
  if (data._app && data._app !== 'multiconsole') {
    return { success: false, error: 'Settings file is not from multiconsole' };
  }

  const imported = [];

  if (data.theme !== undefined) {
    setTheme(data.theme);
    imported.push('theme');
  }
  if (data.keyboardShortcuts !== undefined) {
    setKeyboardShortcuts(data.keyboardShortcuts);
    imported.push('keyboardShortcuts');
  }
  if (data.envVars !== undefined && typeof data.envVars === 'object') {
    const existing = store.get('envVars', {});
    for (const [projectId, vars] of Object.entries(data.envVars)) {
      existing[projectId] = { ...(existing[projectId] || {}), ...vars };
    }
    store.set('envVars', existing);
    imported.push('envVars');
  }
  if (data.shellProfiles !== undefined && typeof data.shellProfiles === 'object') {
    const existing = store.get('shellProfiles', {});
    Object.assign(existing, data.shellProfiles);
    store.set('shellProfiles', existing);
    imported.push('shellProfiles');
  }
  if (data.defaultProfile !== undefined && typeof data.defaultProfile === 'object') {
    const existing = store.get('defaultProfile', {});
    Object.assign(existing, data.defaultProfile);
    store.set('defaultProfile', existing);
  }
  if (data.aiConfig !== undefined) {
    setAiConfig(data.aiConfig);
    imported.push('aiConfig');
  }
  if (data.bookmarkedCommands !== undefined && typeof data.bookmarkedCommands === 'object') {
    const existing = store.get('bookmarkedCommands', {});
    Object.assign(existing, data.bookmarkedCommands);
    store.set('bookmarkedCommands', existing);
    imported.push('bookmarks');
  }
  if (Array.isArray(data.customSnippets)) {
    const existing = getCustomSnippets();
    const existingIds = new Set(existing.map((s) => s.id));
    for (const snippet of data.customSnippets) {
      if (!existingIds.has(snippet.id)) {
        existing.push(snippet);
      }
    }
    store.set('customSnippets', existing);
    imported.push('snippets');
  }
  if (Array.isArray(data.sshConnections)) {
    const existing = getSshConnections();
    const existingNames = new Set(existing.map((c) => c.name));
    for (const conn of data.sshConnections) {
      if (!existingNames.has(conn.name)) {
        existing.push(conn);
        existingNames.add(conn.name);
      }
    }
    store.set('sshConnections', existing);
    imported.push('sshConnections');
  }
  if (Array.isArray(data.globalIgnorePatterns)) {
    setGlobalIgnorePatterns(data.globalIgnorePatterns);
    imported.push('globalIgnorePatterns');
  }
  if (data.ignorePatterns !== undefined && typeof data.ignorePatterns === 'object') {
    const existing = store.get('ignorePatterns', {});
    Object.assign(existing, data.ignorePatterns);
    store.set('ignorePatterns', existing);
  }
  if (data.compactMode !== undefined) {
    setCompactMode(!!data.compactMode);
    imported.push('compactMode');
  }
  if (data.scrollbackSize !== undefined) {
    const size = parseInt(data.scrollbackSize, 10);
    if (size >= 1000 && size <= 50000) {
      setScrollbackSize(size);
      imported.push('scrollbackSize');
    }
  }
  if (Array.isArray(data.workspaceTemplates)) {
    const existing = getWorkspaceTemplates();
    const existingNames = new Set(existing.map((t) => t.name));
    for (const template of data.workspaceTemplates) {
      if (!existingNames.has(template.name)) {
        existing.push(template);
        existingNames.add(template.name);
      }
    }
    store.set('workspaceTemplates', existing);
    imported.push('templates');
  }

  store.set('lastSettingsImport', Date.now());

  return { success: true, imported };
}

function getLastBackupTimestamp() {
  return store.get('lastSettingsExport', null);
}

function setLastBackupTimestamp() {
  store.set('lastSettingsExport', Date.now());
}

// Telegram bot configuration
function getTelegramConfig() {
  return store.get('telegramConfig', {
    botToken: '',
    enabled: false,
    chatProjectMappings: {},
  });
}

function setTelegramConfig(cfg) {
  const current = getTelegramConfig();
  store.set('telegramConfig', { ...current, ...cfg });
}

// Telegram prompt templates
const DEFAULT_TELEGRAM_PROMPTS = {
  planPrompt: `# Goal

{{message}}

# Instructions

You are a planning agent. Your job is to:

1. Explore the project codebase at \`{{projectPath}}\` to understand its structure
2. Design a plan to accomplish the goal described above
3. Break the plan into individual tasks and create them via the HTTP task API

## Creating Tasks

Create tasks by making HTTP POST requests:

\`\`\`bash
curl -s -X POST "http://localhost:{{taskPort}}/tasks?project={{projectPath}}" \\
  -H 'Content-Type: application/json' \\
  -d '{
    "title": "Task title",
    "description": "Detailed description of what to do",
    "priority": "High|Medium|Low",
    "requirements": ["requirement 1", "requirement 2"],
    "files": ["src/file1.js", "src/file2.js"],
    "dependencies": ["1.1", "1.2"]
  }'
\`\`\`

## Guidelines

- Create tasks in dependency order (earlier tasks first)
- Use the \`dependencies\` field to reference prerequisite task IDs
- Be specific in task descriptions — another agent will implement them
- Include relevant file paths in the \`files\` field
- Set appropriate priority levels (High for critical path, Medium for standard, Low for nice-to-have)
- Keep tasks focused — each should be completable independently once dependencies are met`,

  taskPrompt: `# Task: {{taskId}} — {{taskTitle}}

## Details
- **Priority:** {{taskPriority}}
- **Dependencies:** {{taskDependencies}}

## Description
{{taskDescription}}

## Requirements
{{taskRequirements}}

## Files to modify
{{taskFiles}}

# Instructions

Follow the guidelines defined in the project's CLAUDE.md file. Start working on this task now.`,

  agentCommand: 'claude -p',
};

function getTelegramPrompts() {
  return store.get('telegramPrompts', { ...DEFAULT_TELEGRAM_PROMPTS });
}

function setTelegramPrompts(prompts) {
  store.set('telegramPrompts', prompts);
}

function getDefaultTelegramPrompts() {
  return { ...DEFAULT_TELEGRAM_PROMPTS };
}

// Workspace export/import (Task 78)
function exportWorkspace() {
  const data = {
    _exportVersion: 1,
    _exportedAt: Date.now(),
    _app: 'multiconsole',
    _type: 'workspace',
    projects: getProjects(),
    terminalStates: store.get('terminalStates', {}),
    envVars: store.get('envVars', {}),
    shellProfiles: store.get('shellProfiles', {}),
    defaultProfile: store.get('defaultProfile', {}),
    settings: exportAllSettings(),
  };
  return data;
}

function importWorkspace(data, mode = 'merge') {
  if (!data || typeof data !== 'object') {
    return { success: false, error: 'Invalid workspace data' };
  }
  if (data._app && data._app !== 'multiconsole') {
    return { success: false, error: 'Workspace file is not from multiconsole' };
  }

  const summary = {
    projectsAdded: 0,
    projectsSkipped: 0,
    settingsImported: false,
  };

  if (Array.isArray(data.projects)) {
    if (mode === 'replace') {
      store.set('projects', data.projects);
      summary.projectsAdded = data.projects.length;
    } else {
      const existing = getProjects();
      const existingPaths = new Set(existing.map((p) => p.path));
      for (const project of data.projects) {
        if (!existingPaths.has(project.path)) {
          existing.push(project);
          existingPaths.add(project.path);
          summary.projectsAdded++;
        } else {
          summary.projectsSkipped++;
        }
      }
      store.set('projects', existing);
    }
  }

  if (data.terminalStates && typeof data.terminalStates === 'object') {
    if (mode === 'replace') {
      store.set('terminalStates', data.terminalStates);
    } else {
      const existing = store.get('terminalStates', {});
      Object.assign(existing, data.terminalStates);
      store.set('terminalStates', existing);
    }
  }

  if (data.envVars && typeof data.envVars === 'object') {
    if (mode === 'replace') {
      store.set('envVars', data.envVars);
    } else {
      const existing = store.get('envVars', {});
      for (const [key, val] of Object.entries(data.envVars)) {
        existing[key] = { ...(existing[key] || {}), ...val };
      }
      store.set('envVars', existing);
    }
  }

  if (data.shellProfiles && typeof data.shellProfiles === 'object') {
    if (mode === 'replace') {
      store.set('shellProfiles', data.shellProfiles);
    } else {
      const existing = store.get('shellProfiles', {});
      Object.assign(existing, data.shellProfiles);
      store.set('shellProfiles', existing);
    }
  }
  if (data.defaultProfile && typeof data.defaultProfile === 'object') {
    if (mode === 'replace') {
      store.set('defaultProfile', data.defaultProfile);
    } else {
      const existing = store.get('defaultProfile', {});
      Object.assign(existing, data.defaultProfile);
      store.set('defaultProfile', existing);
    }
  }

  if (data.settings && typeof data.settings === 'object') {
    importAllSettings(data.settings);
    summary.settingsImported = true;
  }

  return { success: true, summary };
}

function getWorkspaceInfo() {
  const projects = getProjects();
  const terminalStates = store.get('terminalStates', {});
  const envVars = store.get('envVars', {});
  const templates = getWorkspaceTemplates();
  const snippets = getCustomSnippets();
  const sshConns = getSshConnections();

  return {
    projectCount: projects.length,
    terminalStateCount: Object.keys(terminalStates).length,
    envVarProjectCount: Object.keys(envVars).length,
    templateCount: templates.length,
    snippetCount: snippets.length,
    sshConnectionCount: sshConns.length,
    theme: getTheme(),
    compactMode: getCompactMode(),
  };
}

module.exports = {
  getProjects,
  addProject,
  removeProject,
  updateProject,
  saveTerminalStates,
  saveAllTerminalStates,
  loadTerminalStates,
  loadAllTerminalStates,
  clearTerminalStates,
  isValidPath,
  getCommandHistory,
  addCommandHistory,
  getProjectCommandHistory,
  addProjectCommandHistory,
  getProjectEnvVars,
  setProjectEnvVars,
  getShellProfiles,
  setShellProfiles,
  getDefaultProfile,
  setDefaultProfile,
  getKeyboardShortcuts,
  setKeyboardShortcuts,
  getTheme,
  setTheme,
  getAiConfig,
  setAiConfig,
  clearAiConfig,
  getAiHistory,
  setAiHistory,
  clearAiHistory,
  getBookmarkedCommands,
  setBookmarkedCommands,
  addBookmarkedCommand,
  removeBookmarkedCommand,
  getCompactMode,
  setCompactMode,
  getScrollbackSize,
  setScrollbackSize,
  getClipboardHistory,
  addClipboardEntry,
  clearClipboardHistory,
  removeClipboardEntry,
  getWorkspaceTemplates,
  saveWorkspaceTemplate,
  deleteWorkspaceTemplate,
  applyWorkspaceTemplate,
  getCommandSuggestions,
  getIgnorePatterns,
  setIgnorePatterns,
  getGlobalIgnorePatterns,
  setGlobalIgnorePatterns,
  getDefaultIgnorePatterns,
  getSshConnections,
  saveSshConnection,
  updateSshConnection,
  deleteSshConnection,
  getCustomSnippets,
  addCustomSnippet,
  updateCustomSnippet,
  deleteCustomSnippet,
  addActivityEvent,
  getActivityTimeline,
  clearActivityTimeline,
  getSavedDatabaseConnections,
  saveDatabaseConnection,
  updateDatabaseConnection,
  deleteDatabaseConnection,
  getApiSavedRequests,
  saveApiRequest,
  deleteApiRequest,
  getApiRequestHistory,
  addApiRequestHistory,
  getCustomColorSchemes,
  saveCustomColorScheme,
  deleteCustomColorScheme,
  importColorScheme,
  exportColorScheme,
  // Task 76: Plugin system
  getEnabledPlugins,
  setEnabledPlugins,
  // Task 77: Backup & Sync
  exportAllSettings,
  importAllSettings,
  getLastBackupTimestamp,
  setLastBackupTimestamp,
  // Task 78: Workspace export/import
  exportWorkspace,
  importWorkspace,
  getWorkspaceInfo,
  // Telegram bot
  getTelegramConfig,
  setTelegramConfig,
  getTelegramPrompts,
  setTelegramPrompts,
  getDefaultTelegramPrompts,
};
