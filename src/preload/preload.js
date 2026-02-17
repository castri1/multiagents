const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  // Projects
  listProjects: () => ipcRenderer.invoke('projects:list'),
  addProject: (project) => ipcRenderer.invoke('projects:add', project),
  removeProject: (id) => ipcRenderer.invoke('projects:remove', id),
  pickFolder: () => ipcRenderer.invoke('projects:pick-folder'),

  // Terminal
  createPty: (opts) => ipcRenderer.invoke('pty:create', opts),
  writePty: (id, data) => ipcRenderer.send('pty:write', { id, data }),
  resizePty: (id, cols, rows) => ipcRenderer.send('pty:resize', { id, cols, rows }),
  killPty: (id) => ipcRenderer.invoke('pty:kill', id),
  onPtyData: (id, callback) => {
    const channel = `pty:data:${id}`;
    const listener = (_, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onPtyExit: (id, callback) => {
    const channel = `pty:exit:${id}`;
    const listener = (_, code) => callback(code);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },

  // File system
  readDir: (dirPath) => ipcRenderer.invoke('fs:readdir', dirPath),
  readDirRecursive: (projectPath, projectId) => ipcRenderer.invoke('fs:readdir-recursive', { projectPath, projectId }),
  readFile: (filePath) => ipcRenderer.invoke('fs:readfile', filePath),
  writeFile: (filePath, content) => ipcRenderer.invoke('fs:writefile', { filePath, content }),

  // Git (read)
  gitStatus: (projectPath) => ipcRenderer.invoke('git:status', projectPath),
  gitDiff: (projectPath, filePath) =>
    ipcRenderer.invoke('git:diff', { projectPath, filePath }),
  gitStagedDiff: (projectPath, filePath) =>
    ipcRenderer.invoke('git:staged-diff', { projectPath, filePath }),
  gitLog: (projectPath) => ipcRenderer.invoke('git:log', projectPath),

  // Git (write)
  gitStage: (projectPath, filePath) =>
    ipcRenderer.invoke('git:stage', { projectPath, filePath }),
  gitStageAll: (projectPath) =>
    ipcRenderer.invoke('git:stage-all', projectPath),
  gitUnstage: (projectPath, filePath) =>
    ipcRenderer.invoke('git:unstage', { projectPath, filePath }),
  gitUnstageAll: (projectPath) =>
    ipcRenderer.invoke('git:unstage-all', projectPath),
  gitCommit: (projectPath, message) =>
    ipcRenderer.invoke('git:commit', { projectPath, message }),
  gitPush: (projectPath) =>
    ipcRenderer.invoke('git:push', projectPath),
  gitPull: (projectPath) =>
    ipcRenderer.invoke('git:pull', projectPath),
  gitDiscard: (projectPath, filePath) =>
    ipcRenderer.invoke('git:discard', { projectPath, filePath }),
  gitDiscardAll: (projectPath) =>
    ipcRenderer.invoke('git:discard-all', projectPath),

  // Git (branches)
  gitBranches: (projectPath) => ipcRenderer.invoke('git:branches', projectPath),
  gitCheckout: (projectPath, branchName, force) =>
    ipcRenderer.invoke('git:checkout', { projectPath, branchName, force }),
  gitCreateBranch: (projectPath, branchName, startPoint) =>
    ipcRenderer.invoke('git:create-branch', { projectPath, branchName, startPoint }),
  gitDeleteBranch: (projectPath, branchName, force) =>
    ipcRenderer.invoke('git:delete-branch', { projectPath, branchName, force }),
  gitStash: (projectPath) => ipcRenderer.invoke('git:stash', projectPath),
  gitStashPop: (projectPath) => ipcRenderer.invoke('git:stash-pop', projectPath),
  gitStashList: (projectPath) => ipcRenderer.invoke('git:stash-list', projectPath),
  gitStashApply: (projectPath, index) => ipcRenderer.invoke('git:stash-apply', { projectPath, index }),
  gitStashDrop: (projectPath, index) => ipcRenderer.invoke('git:stash-drop', { projectPath, index }),
  gitStashPushWithMessage: (projectPath, message) => ipcRenderer.invoke('git:stash-push-message', { projectPath, message }),

  // Git (patch operations - Task 2.3)
  gitApplyPatch: (projectPath, patch, reverse) =>
    ipcRenderer.invoke('git:apply-patch', { projectPath, patch, reverse }),
  gitStagePatch: (projectPath, filePath, selectedLines) =>
    ipcRenderer.invoke('git:stage-patch', { projectPath, filePath, selectedLines }),

  // Git pull requests (Task 48)
  gitRemoteUrl: (projectPath) => ipcRenderer.invoke('git:remote-url', projectPath),
  gitPrList: (projectPath, state) => ipcRenderer.invoke('git:pr-list', { projectPath, state }),
  gitPrDetail: (projectPath, prNumber) => ipcRenderer.invoke('git:pr-detail', { projectPath, prNumber }),
  gitPrCheckout: (projectPath, prNumber) => ipcRenderer.invoke('git:pr-checkout', { projectPath, prNumber }),
  gitPrDiff: (projectPath, prNumber) => ipcRenderer.invoke('git:pr-diff', { projectPath, prNumber }),

  // Command history
  commandHistoryGet: () => ipcRenderer.invoke('command-history:get'),
  commandHistoryAdd: (command) => ipcRenderer.invoke('command-history:add', command),

  // Project-specific command history (Task 39)
  getProjectCommandHistory: (projectId) => ipcRenderer.invoke('project-history:get', projectId),
  addProjectCommandHistory: (projectId, command) => ipcRenderer.invoke('project-history:add', { projectId, command }),

  // Session persistence
  sessionSaveAll: (allStates) => ipcRenderer.invoke('session:save-all', allStates),
  sessionLoadAll: () => ipcRenderer.invoke('session:load-all'),
  sessionClear: (projectId) => ipcRenderer.invoke('session:clear', projectId),
  sessionValidatePath: (cwdPath) => ipcRenderer.invoke('session:validate-path', cwdPath),
  onBeforeQuit: (callback) => {
    const listener = () => callback();
    ipcRenderer.on('app:before-quit', listener);
    return () => ipcRenderer.removeListener('app:before-quit', listener);
  },

  // Kanban
  kanbanGetTasks: (projectPath) => ipcRenderer.invoke('kanban:get-tasks', projectPath),
  kanbanGetServerPort: () => ipcRenderer.invoke('kanban:get-server-port'),
  kanbanLockTask: (projectPath, taskId, agent) =>
    ipcRenderer.invoke('kanban:lock-task', { projectPath, taskId, agent }),
  kanbanUnlockTask: (projectPath, taskId, agent) =>
    ipcRenderer.invoke('kanban:unlock-task', { projectPath, taskId, agent }),
  kanbanUpdateTask: (projectPath, taskId, updates) =>
    ipcRenderer.invoke('kanban:update-task', { projectPath, taskId, updates }),
  kanbanMoveTask: (projectPath, taskId, newState, agent) =>
    ipcRenderer.invoke('kanban:move-task', { projectPath, taskId, newState, agent }),
  kanbanCreateTask: (projectPath, task) =>
    ipcRenderer.invoke('kanban:create-task', { projectPath, task }),
  kanbanDeleteTask: (projectPath, taskId) =>
    ipcRenderer.invoke('kanban:delete-task', { projectPath, taskId }),
  kanbanWatch: (projectPath) => ipcRenderer.invoke('kanban:watch', projectPath),
  onKanbanUpdate: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on('kanban:tasks-updated', listener);
    return () => ipcRenderer.removeListener('kanban:tasks-updated', listener);
  },

  // File system watching (Task 3.1, updated Task 54)
  watchFiles: (projectPath, projectId) => ipcRenderer.invoke('fs:watch', { projectPath, projectId }),
  unwatchFiles: (projectPath) => ipcRenderer.invoke('fs:unwatch', projectPath),
  onFileChange: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on('fs:file-changed', listener);
    return () => ipcRenderer.removeListener('fs:file-changed', listener);
  },

  // File operations (Task 3.2)
  createFile: (parentPath, name, isDirectory) =>
    ipcRenderer.invoke('fs:create', { parentPath, name, isDirectory }),
  renameFile: (oldPath, newName) =>
    ipcRenderer.invoke('fs:rename', { oldPath, newName }),
  deleteFile: (filePath, isDirectory) =>
    ipcRenderer.invoke('fs:delete', { filePath, isDirectory }),
  moveFile: (sourcePath, targetPath) =>
    ipcRenderer.invoke('fs:move', { sourcePath, targetPath }),

  // Docker integration (Task 8.1)
  dockerContainers: () => ipcRenderer.invoke('docker:containers'),
  dockerAction: (containerId, action) => ipcRenderer.invoke('docker:action', { containerId, action }),
  dockerCompose: (projectPath, action) => ipcRenderer.invoke('docker:compose', { projectPath, action }),

  // Process monitoring (Task 5.2)
  getProcesses: () => ipcRenderer.invoke('process:list'),
  killProcess: (pid) => ipcRenderer.invoke('process:kill', pid),

  // Environment variables (Task 6.1)
  getEnvVars: (projectId) => ipcRenderer.invoke('env:get', projectId),
  setEnvVars: (projectId, vars) => ipcRenderer.invoke('env:set', { projectId, vars }),
  loadDotEnv: (projectPath) => ipcRenderer.invoke('env:load-dotenv', projectPath),

  // Shell profiles (Task 6.2)
  getShellProfiles: (projectId) => ipcRenderer.invoke('profiles:get', projectId),
  setShellProfiles: (projectId, profiles) => ipcRenderer.invoke('profiles:set', { projectId, profiles }),
  getDefaultProfile: (projectId) => ipcRenderer.invoke('profiles:get-default', projectId),
  setDefaultProfile: (projectId, profileName) => ipcRenderer.invoke('profiles:set-default', { projectId, profileName }),

  // Keyboard shortcuts (Task 9.2)
  getShortcuts: () => ipcRenderer.invoke('shortcuts:get'),
  setShortcuts: (shortcuts) => ipcRenderer.invoke('shortcuts:set', shortcuts),

  // AI assistant
  getAiConfig: () => ipcRenderer.invoke('ai:get-config'),
  setAiConfig: (config) => ipcRenderer.invoke('ai:set-config', config),
  clearAiConfig: () => ipcRenderer.invoke('ai:clear-config'),
  aiChat: (messages, systemPrompt) => ipcRenderer.invoke('ai:chat', { messages, systemPrompt }),
  aiChatStream: (messages, systemPrompt, streamId) => ipcRenderer.invoke('ai:chat-stream', { messages, systemPrompt, streamId }),
  onAiStreamChunk: (streamId, callback) => {
    const channel = `ai:stream-chunk:${streamId}`;
    const listener = (_, text) => callback(text);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onAiStreamEnd: (streamId, callback) => {
    const channel = `ai:stream-end:${streamId}`;
    const listener = (_, result) => callback(result);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  aiValidateKey: (provider, apiKey) => ipcRenderer.invoke('ai:validate-key', { provider, apiKey }),
  aiReviewDiff: (diff, filePath) => ipcRenderer.invoke('ai:review-diff', { diff, filePath }),
  generateCommitMessage: (projectPath) => ipcRenderer.invoke('ai:generate-commit-message', { projectPath }),
  getAiHistory: (projectId) => ipcRenderer.invoke('ai:get-history', projectId),
  setAiHistory: (projectId, messages) => ipcRenderer.invoke('ai:set-history', { projectId, messages }),
  clearAiHistory: (projectId) => ipcRenderer.invoke('ai:clear-history', projectId),

  // Error detection and explanation (Task 64)
  detectErrors: (output) => ipcRenderer.invoke('errors:detect', output),
  explainError: (errorText) => ipcRenderer.invoke('errors:explain', errorText),

  // Plan generation
  writePlanPrompt: (projectPath, description) =>
    ipcRenderer.invoke('plan:write-prompt', { projectPath, description }),
  writeTaskPrompt: (projectPath, task) =>
    ipcRenderer.invoke('plan:write-task-prompt', { projectPath, task }),

  // Theme
  getTheme: () => ipcRenderer.invoke('theme:get'),
  setTheme: (theme) => ipcRenderer.invoke('theme:set', theme),

  // Custom terminal color schemes (Task 74)
  getCustomColorSchemes: () => ipcRenderer.invoke('color-schemes:list'),
  saveCustomColorScheme: (scheme) => ipcRenderer.invoke('color-schemes:save', scheme),
  deleteCustomColorScheme: (name) => ipcRenderer.invoke('color-schemes:delete', name),
  importColorScheme: (json) => ipcRenderer.invoke('color-schemes:import', json),
  exportColorScheme: (name) => ipcRenderer.invoke('color-schemes:export', name),

  // Notifications
  onNotificationFocusTerminal: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on('notification:focus-terminal', listener);
    return () => ipcRenderer.removeListener('notification:focus-terminal', listener);
  },

  // Bookmarked commands (Task 38)
  getBookmarkedCommands: (projectId) => ipcRenderer.invoke('bookmarks:get', projectId),
  setBookmarkedCommands: (projectId, commands) => ipcRenderer.invoke('bookmarks:set', { projectId, commands }),
  addBookmarkedCommand: (projectId, command) => ipcRenderer.invoke('bookmarks:add', { projectId, command }),
  removeBookmarkedCommand: (projectId, command) => ipcRenderer.invoke('bookmarks:remove', { projectId, command }),

  // Open in external editor (Task 53)
  openInExternalEditor: (filePath) => ipcRenderer.invoke('fs:open-external', filePath),

  // Compact/dense UI mode (Task 56)
  getCompactMode: () => ipcRenderer.invoke('ui:get-compact-mode'),
  setCompactMode: (enabled) => ipcRenderer.invoke('ui:set-compact-mode', enabled),

  // Terminal scrollback buffer size (Task 34)
  getScrollbackSize: () => ipcRenderer.invoke('terminal:get-scrollback'),
  setScrollbackSize: (size) => ipcRenderer.invoke('terminal:set-scrollback', size),

  // Terminal autocomplete suggestions (Task 63)
  getCommandSuggestions: (projectId, partial, projectPath) =>
    ipcRenderer.invoke('terminal:get-suggestions', { projectId, partial, projectPath }),

  // Workspace templates (Task 36)
  getWorkspaceTemplates: () => ipcRenderer.invoke('templates:list'),
  saveWorkspaceTemplate: (template) => ipcRenderer.invoke('templates:save', template),
  deleteWorkspaceTemplate: (name) => ipcRenderer.invoke('templates:delete', name),
  applyWorkspaceTemplate: (projectId, templateName) =>
    ipcRenderer.invoke('templates:apply', { projectId, templateName }),

  // File watcher ignore patterns (Task 54)
  getIgnorePatterns: (projectId) => ipcRenderer.invoke('ignore-patterns:get', projectId),
  setIgnorePatterns: (projectId, patterns) => ipcRenderer.invoke('ignore-patterns:set', { projectId, patterns }),
  getGlobalIgnorePatterns: () => ipcRenderer.invoke('ignore-patterns:get-global'),
  setGlobalIgnorePatterns: (patterns) => ipcRenderer.invoke('ignore-patterns:set-global', patterns),
  getDefaultIgnorePatterns: () => ipcRenderer.invoke('ignore-patterns:get-defaults'),

  // Kubernetes integration (Task 66)
  k8sGetContexts: () => ipcRenderer.invoke('k8s:get-contexts'),
  k8sSetContext: (context) => ipcRenderer.invoke('k8s:set-context', context),
  k8sGetNamespaces: () => ipcRenderer.invoke('k8s:get-namespaces'),
  k8sGetPods: (namespace) => ipcRenderer.invoke('k8s:get-pods', namespace),
  k8sStreamLogs: (streamId, namespace, pod, container) =>
    ipcRenderer.invoke('k8s:stream-logs', { streamId, namespace, pod, container }),
  k8sStopStream: (streamId) => ipcRenderer.invoke('k8s:stop-stream', streamId),
  onK8sLogData: (streamId, callback) => {
    const channel = `k8s:log-data:${streamId}`;
    const listener = (_, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onK8sLogError: (streamId, callback) => {
    const channel = `k8s:log-error:${streamId}`;
    const listener = (_, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onK8sLogEnd: (streamId, callback) => {
    const channel = `k8s:log-end:${streamId}`;
    const listener = (_, code) => callback(code);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },

  // Clipboard history (Task 42)
  getClipboardHistory: () => ipcRenderer.invoke('clipboard:get-history'),
  addClipboardEntry: (text) => ipcRenderer.invoke('clipboard:add', text),
  clearClipboardHistory: () => ipcRenderer.invoke('clipboard:clear'),
  removeClipboardEntry: (index) => ipcRenderer.invoke('clipboard:remove', index),
  writeClipboard: (text) => ipcRenderer.invoke('clipboard:write', text),
  onClipboardUpdate: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on('clipboard:updated', listener);
    return () => ipcRenderer.removeListener('clipboard:updated', listener);
  },

  // SSH Connection Manager (Task 70)
  getSshConnections: () => ipcRenderer.invoke('ssh:list'),
  saveSshConnection: (conn) => ipcRenderer.invoke('ssh:save', conn),
  updateSshConnection: (id, updates) => ipcRenderer.invoke('ssh:update', { id, updates }),
  deleteSshConnection: (id) => ipcRenderer.invoke('ssh:delete', id),
  parseSshConfig: () => ipcRenderer.invoke('ssh:parse-config'),

  // Command snippets library (Task 79)
  getBuiltinSnippets: () => ipcRenderer.invoke('snippets:get-builtins'),
  getCustomSnippets: () => ipcRenderer.invoke('snippets:get-custom'),
  addCustomSnippet: (snippet) => ipcRenderer.invoke('snippets:add', snippet),
  updateCustomSnippet: (id, updates) => ipcRenderer.invoke('snippets:update', { id, updates }),
  deleteCustomSnippet: (id) => ipcRenderer.invoke('snippets:delete', id),

  // Activity timeline (Task 60)
  addActivityEvent: (event) => ipcRenderer.invoke('activity:add', event),
  getActivityTimeline: (limit, projectFilter) => ipcRenderer.invoke('activity:get', { limit, projectFilter }),
  clearActivityTimeline: () => ipcRenderer.invoke('activity:clear'),

  // Test runner (Task 65)
  testDetect: (projectPath) => ipcRenderer.invoke('test:detect', projectPath),
  testRun: (projectPath, framework, testFile, failedOnly) =>
    ipcRenderer.invoke('test:run', { projectPath, framework, testFile, failedOnly }),
  testRunFile: (projectPath, framework, testFile) =>
    ipcRenderer.invoke('test:run-file', { projectPath, framework, testFile }),
  testStop: (projectPath) => ipcRenderer.invoke('test:stop', projectPath),
  onTestOutput: (streamId, callback) => {
    const channel = `test:output:${streamId}`;
    const listener = (_, data) => callback(data);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
  onTestComplete: (streamId, callback) => {
    const channel = `test:complete:${streamId}`;
    const listener = (_, result) => callback(result);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },

  // CI/CD Pipeline Status (Task 69)
  ciGetRuns: (projectPath, branch) => ipcRenderer.invoke('ci:get-runs', { projectPath, branch }),
  ciGetRunDetail: (projectPath, runId) => ipcRenderer.invoke('ci:get-run-detail', { projectPath, runId }),
  ciGetRunLogs: (projectPath, runId) => ipcRenderer.invoke('ci:get-run-logs', { projectPath, runId }),
  ciRerun: (projectPath, runId) => ipcRenderer.invoke('ci:rerun', { projectPath, runId }),
  ciCancel: (projectPath, runId) => ipcRenderer.invoke('ci:cancel', { projectPath, runId }),

  // Database Browser (Task 67)
  dbListConnections: () => ipcRenderer.invoke('db:list-connections'),
  dbSaveConnection: (conn) => ipcRenderer.invoke('db:save-connection', conn),
  dbUpdateConnection: (id, updates) => ipcRenderer.invoke('db:update-connection', { id, updates }),
  dbDeleteConnection: (id) => ipcRenderer.invoke('db:delete-connection', id),
  dbTestConnection: (config) => ipcRenderer.invoke('db:test-connection', config),
  dbListDatabases: (config) => ipcRenderer.invoke('db:list-databases', config),
  dbListTables: (config) => ipcRenderer.invoke('db:list-tables', config),
  dbDescribeTable: (config, tableName) => ipcRenderer.invoke('db:describe-table', { config, tableName }),
  dbExecuteQuery: (config, query, limit) => ipcRenderer.invoke('db:execute-query', { config, query, limit }),
  dbTablePreview: (config, tableName, limit) => ipcRenderer.invoke('db:table-preview', { config, tableName, limit }),
  dbPickSqliteFile: () => ipcRenderer.invoke('db:pick-sqlite-file'),

  // API Client (Task 68)
  httpSendRequest: (opts) => ipcRenderer.invoke('http:send-request', opts),
  apiClientGetSaved: (projectId) => ipcRenderer.invoke('api-client:get-saved', projectId),
  apiClientSave: (projectId, request) => ipcRenderer.invoke('api-client:save', { projectId, request }),
  apiClientDelete: (projectId, requestId) => ipcRenderer.invoke('api-client:delete', { projectId, requestId }),
  apiClientGetHistory: (projectId) => ipcRenderer.invoke('api-client:get-history', projectId),
  apiClientAddHistory: (projectId, entry) => ipcRenderer.invoke('api-client:add-history', { projectId, entry }),

  // Port forwarding manager (Task 71)
  listListeningPorts: () => ipcRenderer.invoke('ports:list-listening'),
  portForward: (opts) => ipcRenderer.invoke('ports:forward', opts),
  stopPortForward: (id) => ipcRenderer.invoke('ports:stop-forward', id),
  listPortForwards: () => ipcRenderer.invoke('ports:list-forwards'),
  checkPort: (port) => ipcRenderer.invoke('ports:check', port),

  // Performance metrics (Task 72)
  perfSystemStats: () => ipcRenderer.invoke('perf:system-stats'),
  perfProcessStats: () => ipcRenderer.invoke('perf:process-stats'),

  // Plugin system (Task 76)
  pluginsList: () => ipcRenderer.invoke('plugins:list'),
  pluginsEnable: (pluginName) => ipcRenderer.invoke('plugins:enable', pluginName),
  pluginsDisable: (pluginName) => ipcRenderer.invoke('plugins:disable', pluginName),
  pluginsGetDir: () => ipcRenderer.invoke('plugins:get-dir'),
  pluginsGetEnabled: () => ipcRenderer.invoke('plugins:get-enabled'),
  pluginsSetEnabled: (plugins) => ipcRenderer.invoke('plugins:set-enabled', plugins),
  pluginsGetCommands: () => ipcRenderer.invoke('plugins:get-commands'),
  pluginsGetMenuItems: () => ipcRenderer.invoke('plugins:get-menu-items'),
  pluginsGetToolbarButtons: () => ipcRenderer.invoke('plugins:get-toolbar-buttons'),
  pluginsOpenDir: () => ipcRenderer.invoke('plugins:open-dir'),

  // Backup & Sync settings (Task 77)
  settingsExport: (options) => ipcRenderer.invoke('settings:export', options),
  settingsImport: () => ipcRenderer.invoke('settings:import'),
  settingsExportJson: (options) => ipcRenderer.invoke('settings:export-json', options),
  settingsImportJson: (jsonString) => ipcRenderer.invoke('settings:import-json', jsonString),
  settingsGetLastBackup: () => ipcRenderer.invoke('settings:get-last-backup'),

  // Workspace export/import (Task 78)
  workspaceExport: () => ipcRenderer.invoke('workspace:export'),
  workspaceImport: () => ipcRenderer.invoke('workspace:import'),
  workspaceImportApply: (data, mode) => ipcRenderer.invoke('workspace:import-apply', { data, mode }),
  workspaceInfo: () => ipcRenderer.invoke('workspace:info'),

  // Telegram Bot
  getTelegramConfig: () => ipcRenderer.invoke('telegram:get-config'),
  setTelegramConfig: (cfg) => ipcRenderer.invoke('telegram:set-config', cfg),
  getTelegramPrompts: () => ipcRenderer.invoke('telegram:get-prompts'),
  setTelegramPrompts: (prompts) => ipcRenderer.invoke('telegram:set-prompts', prompts),
  getDefaultTelegramPrompts: () => ipcRenderer.invoke('telegram:get-default-prompts'),
  startTelegram: () => ipcRenderer.invoke('telegram:start'),
  stopTelegram: () => ipcRenderer.invoke('telegram:stop'),
  getTelegramStatus: () => ipcRenderer.invoke('telegram:status'),
  testTelegramToken: (token) => ipcRenderer.invoke('telegram:test', token),
  onTelegramCreateAgentTerminal: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on('telegram:create-agent-terminal', listener);
    return () => ipcRenderer.removeListener('telegram:create-agent-terminal', listener);
  },
  telegramAgentExited: (label, exitCode) =>
    ipcRenderer.invoke('telegram:agent-exited', { label, exitCode }),
});
