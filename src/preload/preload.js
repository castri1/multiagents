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
  readDirRecursive: (projectPath) => ipcRenderer.invoke('fs:readdir-recursive', projectPath),
  readFile: (filePath) => ipcRenderer.invoke('fs:readfile', filePath),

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

  // Git (patch operations - Task 2.3)
  gitApplyPatch: (projectPath, patch, reverse) =>
    ipcRenderer.invoke('git:apply-patch', { projectPath, patch, reverse }),
  gitStagePatch: (projectPath, filePath, selectedLines) =>
    ipcRenderer.invoke('git:stage-patch', { projectPath, filePath, selectedLines }),

  // Command history
  commandHistoryGet: () => ipcRenderer.invoke('command-history:get'),
  commandHistoryAdd: (command) => ipcRenderer.invoke('command-history:add', command),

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

  // File system watching (Task 3.1)
  watchFiles: (projectPath) => ipcRenderer.invoke('fs:watch', projectPath),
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
  aiValidateKey: (provider, apiKey) => ipcRenderer.invoke('ai:validate-key', { provider, apiKey }),
  getAiHistory: (projectId) => ipcRenderer.invoke('ai:get-history', projectId),
  setAiHistory: (projectId, messages) => ipcRenderer.invoke('ai:set-history', { projectId, messages }),
  clearAiHistory: (projectId) => ipcRenderer.invoke('ai:clear-history', projectId),

  // Plan generation
  writePlanPrompt: (projectPath, description) =>
    ipcRenderer.invoke('plan:write-prompt', { projectPath, description }),

  // Theme
  getTheme: () => ipcRenderer.invoke('theme:get'),
  setTheme: (theme) => ipcRenderer.invoke('theme:set', theme),

  // Notifications
  onNotificationFocusTerminal: (callback) => {
    const listener = (_, data) => callback(data);
    ipcRenderer.on('notification:focus-terminal', listener);
    return () => ipcRenderer.removeListener('notification:focus-terminal', listener);
  },
});
