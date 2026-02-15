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
};
