const { ipcMain, dialog, BrowserWindow, clipboard } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { getProjects, addProject, removeProject, saveAllTerminalStates, loadAllTerminalStates, clearTerminalStates, isValidPath, getCommandHistory, addCommandHistory, getProjectCommandHistory, addProjectCommandHistory, getProjectEnvVars, setProjectEnvVars, getShellProfiles, setShellProfiles, getDefaultProfile, setDefaultProfile, getKeyboardShortcuts, setKeyboardShortcuts, getTheme, setTheme, getAiConfig, setAiConfig, clearAiConfig, getAiHistory, setAiHistory, clearAiHistory, getBookmarkedCommands, setBookmarkedCommands, addBookmarkedCommand, removeBookmarkedCommand, getCompactMode, setCompactMode, getScrollbackSize, setScrollbackSize, getClipboardHistory, addClipboardEntry, clearClipboardHistory, removeClipboardEntry, getWorkspaceTemplates, saveWorkspaceTemplate, deleteWorkspaceTemplate, applyWorkspaceTemplate, getCommandSuggestions, getIgnorePatterns, setIgnorePatterns, getGlobalIgnorePatterns, setGlobalIgnorePatterns, getDefaultIgnorePatterns, getSshConnections, saveSshConnection, updateSshConnection, deleteSshConnection, getCustomSnippets, addCustomSnippet, updateCustomSnippet, deleteCustomSnippet, addActivityEvent, getActivityTimeline, clearActivityTimeline, getSavedDatabaseConnections, saveDatabaseConnection, updateDatabaseConnection, deleteDatabaseConnection, getApiSavedRequests, saveApiRequest, deleteApiRequest, getApiRequestHistory, addApiRequestHistory, getCustomColorSchemes, saveCustomColorScheme, deleteCustomColorScheme, importColorScheme, exportColorScheme, getEnabledPlugins, setEnabledPlugins, exportAllSettings, importAllSettings, getLastBackupTimestamp, setLastBackupTimestamp, exportWorkspace, importWorkspace, getWorkspaceInfo, getTelegramConfig, setTelegramConfig, getTelegramPrompts, setTelegramPrompts, getDefaultTelegramPrompts } = require('./project-store');
const telegramBot = require('./telegram-bot');
const pluginManager = require('./plugin-manager');
const http = require('http');
const https = require('https');
const { getBuiltinSnippets, getCategories: getSnippetCategories } = require('./command-snippets');
const dbBrowser = require('./db-browser');
const { callAI, streamAI, validateKey } = require('./ai-service');
const { detectErrors } = require('./error-detector');
const { createPty, writeToPty, resizePty, killPty, getPtyMeta, getAllPtyInfo } = require('./pty-manager');
const { execSync, spawn } = require('child_process');
const { Notification } = require('electron');
const { getGitStatus, getGitDiff, getGitStagedDiff, getGitLog, gitStage, gitStageAll, gitUnstage, gitUnstageAll, gitCommit, gitPush, gitPull, gitDiscard, gitDiscardAll, gitBranches, gitCheckout, gitCreateBranch, gitDeleteBranch, gitStash, gitStashPop, gitStashList, gitStashApply, gitStashDrop, gitStashPushWithMessage, gitApplyPatch, gitStagePatch, getRemoteUrl, listPullRequests, getPullRequestDetail, checkoutPullRequest, getPrDiff } = require('./git-manager');
const taskStore = require('./task-store');
const { watchProject, unwatchProject, unwatchAll, reloadIgnorePatterns, buildIgnorePatterns, shouldIgnore } = require('./fs-watcher');
const minimatch = require('minimatch');
const { detectTestFramework, runTests, stopTests } = require('./test-runner');

function registerIpcHandlers() {
  // Project management
  ipcMain.handle('projects:list', () => getProjects());
  ipcMain.handle('projects:add', (_, project) => addProject(project));
  ipcMain.handle('projects:remove', (_, id) => removeProject(id));

  ipcMain.handle('projects:pick-folder', async () => {
    const win = BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win, {
      properties: ['openDirectory'],
    });
    if (result.canceled) return null;
    return result.filePaths[0];
  });

  // Terminal management
  ipcMain.handle('pty:create', (event, { id, cwd, command, projectId }) => {
    // Inject per-project env vars (Task 6.1)
    const extraEnv = projectId ? getProjectEnvVars(projectId) : {};
    const ptyProcess = createPty(id, cwd, command, extraEnv);
    const webContents = event.sender;

    ptyProcess.onData((data) => {
      if (!webContents.isDestroyed()) {
        webContents.send(`pty:data:${id}`, data);
      }
    });

    ptyProcess.onExit(({ exitCode }) => {
      if (!webContents.isDestroyed()) {
        webContents.send(`pty:exit:${id}`, exitCode);
      }

      // Desktop notification for long-running commands (Task 5.1)
      const meta = getPtyMeta(id);
      if (meta) {
        const duration = Date.now() - meta.startTime;
        const thresholdMs = (global.notificationThreshold || 30) * 1000;
        const win = BrowserWindow.getAllWindows()[0];
        const appFocused = win && win.isFocused();

        if (duration >= thresholdMs && !appFocused && Notification.isSupported()) {
          const cmdName = meta.command.split('/').pop().split(' ')[0];
          const notification = new Notification({
            title: exitCode === 0
              ? `Command completed: ${cmdName}`
              : `Command failed: ${cmdName}`,
            body: exitCode === 0
              ? `Finished after ${Math.round(duration / 1000)}s`
              : `Exited with code ${exitCode} after ${Math.round(duration / 1000)}s`,
            silent: false,
          });
          notification.on('click', () => {
            if (win && !win.isDestroyed()) {
              win.show();
              win.focus();
              win.webContents.send('notification:focus-terminal', { terminalId: id });
            }
          });
          notification.show();
        }
      }
    });

    return { id };
  });

  ipcMain.on('pty:write', (_, { id, data }) => writeToPty(id, data));
  ipcMain.on('pty:resize', (_, { id, cols, rows }) => resizePty(id, cols, rows));
  ipcMain.handle('pty:kill', (_, id) => killPty(id));

  // Session persistence
  ipcMain.handle('session:save-all', (_, allStates) => {
    saveAllTerminalStates(allStates);
    return { success: true };
  });

  ipcMain.handle('session:load-all', () => {
    return loadAllTerminalStates();
  });

  ipcMain.handle('session:clear', (_, projectId) => {
    clearTerminalStates(projectId);
    return { success: true };
  });

  ipcMain.handle('session:validate-path', (_, cwdPath) => {
    return isValidPath(cwdPath);
  });

  // Command history
  ipcMain.handle('command-history:get', () => getCommandHistory());
  ipcMain.handle('command-history:add', (_, command) => {
    addCommandHistory(command);
    return { success: true };
  });

  // Project-specific command history (Task 39)
  ipcMain.handle('project-history:get', (_, projectId) => getProjectCommandHistory(projectId));
  ipcMain.handle('project-history:add', (_, { projectId, command }) => {
    addProjectCommandHistory(projectId, command);
    // Also log as an activity event (Task 60)
    if (command && command.trim()) {
      const projects = getProjects();
      const proj = projects.find((p) => p.id === projectId);
      addActivityEvent({
        type: 'terminal-command',
        project: proj ? proj.name : '',
        projectPath: proj ? proj.path : '',
        description: `Ran: ${command.trim().slice(0, 100)}`,
        metadata: { command: command.trim() },
      });
    }
    return { success: true };
  });

  // File system
  ipcMain.handle('fs:readdir', async (_, dirPath) => {
    try {
      const entries = await fs.promises.readdir(dirPath, { withFileTypes: true });
      return entries
        .filter((e) => !e.name.startsWith('.'))
        .map((e) => ({
          name: e.name,
          isDirectory: e.isDirectory(),
          path: path.join(dirPath, e.name),
        }))
        .sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
          return a.name.localeCompare(b.name);
        });
    } catch (e) {
      return [];
    }
  });

  ipcMain.handle('fs:readdir-recursive', async (_, { projectPath, projectId }) => {
    // Use configurable ignore patterns (Task 54)
    const ignorePatterns = buildIgnorePatterns(projectId || null);
    const MAX_FILES = 10000;
    const results = [];

    async function walk(dir, rel) {
      if (results.length >= MAX_FILES) return;
      let entries;
      try {
        entries = await fs.promises.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (results.length >= MAX_FILES) break;
        if (entry.name.startsWith('.')) continue;
        const relPath = rel ? rel + '/' + entry.name : entry.name;
        if (shouldIgnore(relPath, ignorePatterns)) continue;
        if (entry.isDirectory()) {
          await walk(path.join(dir, entry.name), relPath);
        } else {
          results.push(relPath);
        }
      }
    }

    await walk(projectPath, '');
    return results;
  });

  ipcMain.handle('fs:readfile', async (_, filePath) => {
    try {
      const stats = await fs.promises.stat(filePath);
      // For very large files, read only first 2MB
      const maxSize = 2 * 1024 * 1024;
      const truncated = stats.size > maxSize;
      const buffer = Buffer.alloc(Math.min(stats.size, maxSize));
      const fd = await fs.promises.open(filePath, 'r');
      await fd.read(buffer, 0, buffer.length, 0);
      await fd.close();
      const content = buffer.toString('utf-8');
      return { content, size: stats.size, truncated };
    } catch (e) {
      return { error: e.message };
    }
  });

  // Write file contents (Task 15 - inline editor)
  ipcMain.handle('fs:writefile', async (_, { filePath, content }) => {
    try {
      await fs.promises.writeFile(filePath, content, 'utf-8');
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Git operations (read)
  ipcMain.handle('git:status', (_, projectPath) => getGitStatus(projectPath));
  ipcMain.handle('git:diff', (_, { projectPath, filePath }) =>
    getGitDiff(projectPath, filePath)
  );
  ipcMain.handle('git:staged-diff', (_, { projectPath, filePath }) =>
    getGitStagedDiff(projectPath, filePath)
  );
  ipcMain.handle('git:log', (_, projectPath) => getGitLog(projectPath));

  // Git operations (write)
  ipcMain.handle('git:stage', (_, { projectPath, filePath }) =>
    gitStage(projectPath, filePath)
  );
  ipcMain.handle('git:stage-all', (_, projectPath) =>
    gitStageAll(projectPath)
  );
  ipcMain.handle('git:unstage', (_, { projectPath, filePath }) =>
    gitUnstage(projectPath, filePath)
  );
  ipcMain.handle('git:unstage-all', (_, projectPath) =>
    gitUnstageAll(projectPath)
  );
  ipcMain.handle('git:commit', async (_, { projectPath, message }) => {
    const result = await gitCommit(projectPath, message);
    if (result.success) {
      const projectName = path.basename(projectPath);
      addActivityEvent({
        type: 'git-commit',
        project: projectName,
        projectPath,
        description: `Committed: ${message.trim().split('\n')[0].slice(0, 80)}`,
        metadata: { branch: result.summary?.branch, commit: result.summary?.commit, message: message.trim() },
      });
    }
    return result;
  });
  ipcMain.handle('git:push', async (_, projectPath) => {
    const result = await gitPush(projectPath);
    if (result.success) {
      const projectName = path.basename(projectPath);
      addActivityEvent({
        type: 'git-push',
        project: projectName,
        projectPath,
        description: `Pushed changes to remote`,
        metadata: {},
      });
    }
    return result;
  });
  ipcMain.handle('git:pull', async (_, projectPath) => {
    const result = await gitPull(projectPath);
    if (result.success) {
      const projectName = path.basename(projectPath);
      const summary = result.summary || {};
      addActivityEvent({
        type: 'git-pull',
        project: projectName,
        projectPath,
        description: `Pulled from remote (${summary.changes || 0} changes, +${summary.insertions || 0}/-${summary.deletions || 0})`,
        metadata: { summary },
      });
    }
    return result;
  });
  ipcMain.handle('git:discard', (_, { projectPath, filePath }) =>
    gitDiscard(projectPath, filePath)
  );
  ipcMain.handle('git:discard-all', (_, projectPath) =>
    gitDiscardAll(projectPath)
  );

  // Git branch operations
  ipcMain.handle('git:branches', (_, projectPath) => gitBranches(projectPath));
  ipcMain.handle('git:checkout', async (_, { projectPath, branchName, force }) => {
    const result = await gitCheckout(projectPath, branchName, force);
    if (result.success) {
      const projectName = path.basename(projectPath);
      addActivityEvent({
        type: 'git-checkout',
        project: projectName,
        projectPath,
        description: `Checked out branch: ${branchName}`,
        metadata: { branch: branchName },
      });
    }
    return result;
  });
  ipcMain.handle('git:create-branch', (_, { projectPath, branchName, startPoint }) =>
    gitCreateBranch(projectPath, branchName, startPoint)
  );
  ipcMain.handle('git:delete-branch', (_, { projectPath, branchName, force }) =>
    gitDeleteBranch(projectPath, branchName, force)
  );
  ipcMain.handle('git:stash', async (_, projectPath) => {
    const result = await gitStash(projectPath);
    if (result.success) {
      const projectName = path.basename(projectPath);
      addActivityEvent({
        type: 'git-stash',
        project: projectName,
        projectPath,
        description: 'Stashed changes',
        metadata: {},
      });
    }
    return result;
  });
  ipcMain.handle('git:stash-pop', async (_, projectPath) => {
    const result = await gitStashPop(projectPath);
    if (result.success) {
      const projectName = path.basename(projectPath);
      addActivityEvent({
        type: 'git-stash',
        project: projectName,
        projectPath,
        description: 'Popped stash',
        metadata: {},
      });
    }
    return result;
  });
  ipcMain.handle('git:stash-list', (_, projectPath) => gitStashList(projectPath));
  ipcMain.handle('git:stash-apply', (_, { projectPath, index }) => gitStashApply(projectPath, index));
  ipcMain.handle('git:stash-drop', (_, { projectPath, index }) => gitStashDrop(projectPath, index));
  ipcMain.handle('git:stash-push-message', (_, { projectPath, message }) => gitStashPushWithMessage(projectPath, message));

  // Git patch operations (Task 2.3)
  ipcMain.handle('git:apply-patch', (_, { projectPath, patch, reverse }) =>
    gitApplyPatch(projectPath, patch, reverse)
  );
  ipcMain.handle('git:stage-patch', (_, { projectPath, filePath, selectedLines }) =>
    gitStagePatch(projectPath, filePath, selectedLines)
  );

  // Git pull request operations (Task 48)
  ipcMain.handle('git:remote-url', (_, projectPath) => getRemoteUrl(projectPath));
  ipcMain.handle('git:pr-list', (_, { projectPath, state }) => listPullRequests(projectPath, state));
  ipcMain.handle('git:pr-detail', (_, { projectPath, prNumber }) => getPullRequestDetail(projectPath, prNumber));
  ipcMain.handle('git:pr-checkout', (_, { projectPath, prNumber }) => checkoutPullRequest(projectPath, prNumber));
  ipcMain.handle('git:pr-diff', (_, { projectPath, prNumber }) => getPrDiff(projectPath, prNumber));

  // Kanban / Task management
  ipcMain.handle('kanban:get-tasks', (_, projectPath) => {
    return taskStore.getTasks(projectPath);
  });

  ipcMain.handle('kanban:get-server-port', () => {
    return global.taskServerPort || null;
  });

  ipcMain.handle('kanban:lock-task', (_, { projectPath, taskId, agent }) => {
    const result = taskStore.lockTask(projectPath, taskId, agent);
    if (result.success) pushKanbanUpdate(projectPath);
    return result;
  });

  ipcMain.handle('kanban:unlock-task', (_, { projectPath, taskId, agent }) => {
    const result = taskStore.unlockTask(projectPath, taskId, agent);
    if (result.success) pushKanbanUpdate(projectPath);
    return result;
  });

  ipcMain.handle('kanban:update-task', (_, { projectPath, taskId, updates }) => {
    const result = taskStore.updateTask(projectPath, taskId, updates);
    if (result.success) pushKanbanUpdate(projectPath);
    return result;
  });

  ipcMain.handle('kanban:move-task', (_, { projectPath, taskId, newState, agent }) => {
    const result = taskStore.updateTaskState(projectPath, taskId, newState, agent);
    if (result.success) pushKanbanUpdate(projectPath);
    return result;
  });

  ipcMain.handle('kanban:watch', (_, projectPath) => {
    const win = BrowserWindow.getFocusedWindow();
    if (!win) return;

    // Set up store listener to push updates to renderer
    taskStore.onChange(projectPath, (tasks) => {
      if (!win.isDestroyed()) {
        win.webContents.send('kanban:tasks-updated', { projectPath, tasks });
      }
    });
  });

  ipcMain.handle('kanban:create-task', (_, { projectPath, task }) => {
    const result = taskStore.createTask(projectPath, task);
    if (result.success) pushKanbanUpdate(projectPath);
    return result;
  });

  ipcMain.handle('kanban:delete-task', (_, { projectPath, taskId }) => {
    const result = taskStore.deleteTask(projectPath, taskId);
    if (result.success) pushKanbanUpdate(projectPath);
    return result;
  });

  // Process monitoring (Task 5.2)
  ipcMain.handle('process:list', () => {
    const ptyInfos = getAllPtyInfo();
    const result = [];
    for (const info of ptyInfos) {
      try {
        // Get child processes of the pty shell
        const psOutput = execSync(
          `ps -o pid,ppid,%cpu,rss,comm -p ${info.pid} 2>/dev/null || true`,
          { encoding: 'utf-8', timeout: 3000 }
        );
        // Also get children
        const childOutput = execSync(
          `pgrep -P ${info.pid} 2>/dev/null | xargs -I{} ps -o pid,ppid,%cpu,rss,comm -p {} 2>/dev/null || true`,
          { encoding: 'utf-8', timeout: 3000 }
        );
        const processes = [];
        const lines = (psOutput + '\n' + childOutput).trim().split('\n');
        for (const line of lines) {
          const parts = line.trim().split(/\s+/);
          if (parts.length >= 5 && !isNaN(parseInt(parts[0]))) {
            processes.push({
              pid: parseInt(parts[0]),
              ppid: parseInt(parts[1]),
              cpu: parseFloat(parts[2]) || 0,
              memory: parseInt(parts[3]) * 1024, // RSS is in KB
              command: parts.slice(4).join(' '),
            });
          }
        }
        result.push({
          terminalId: info.id,
          shellPid: info.pid,
          command: info.command,
          startTime: info.startTime,
          processes,
        });
      } catch {
        result.push({
          terminalId: info.id,
          shellPid: info.pid,
          command: info.command,
          startTime: info.startTime,
          processes: [],
        });
      }
    }
    return result;
  });

  ipcMain.handle('process:kill', (_, pid) => {
    try {
      process.kill(pid, 'SIGTERM');
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Environment variables (Task 6.1)
  ipcMain.handle('env:get', (_, projectId) => getProjectEnvVars(projectId));
  ipcMain.handle('env:set', (_, { projectId, vars }) => {
    setProjectEnvVars(projectId, vars);
    return { success: true };
  });
  ipcMain.handle('env:load-dotenv', async (_, projectPath) => {
    try {
      const envPath = path.join(projectPath, '.env');
      const content = await fs.promises.readFile(envPath, 'utf-8');
      const vars = {};
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let value = trimmed.slice(eqIdx + 1).trim();
        // Remove surrounding quotes
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        if (key) vars[key] = value;
      }
      return { success: true, vars };
    } catch (e) {
      return { success: false, error: e.code === 'ENOENT' ? 'No .env file found' : e.message };
    }
  });

  // Shell profiles (Task 6.2)
  ipcMain.handle('profiles:get', (_, projectId) => getShellProfiles(projectId));
  ipcMain.handle('profiles:set', (_, { projectId, profiles }) => {
    setShellProfiles(projectId, profiles);
    return { success: true };
  });
  ipcMain.handle('profiles:get-default', (_, projectId) => getDefaultProfile(projectId));
  ipcMain.handle('profiles:set-default', (_, { projectId, profileName }) => {
    setDefaultProfile(projectId, profileName);
    return { success: true };
  });

  // Keyboard shortcuts (Task 9.2)
  ipcMain.handle('shortcuts:get', () => getKeyboardShortcuts());
  ipcMain.handle('shortcuts:set', (_, shortcuts) => {
    setKeyboardShortcuts(shortcuts);
    return { success: true };
  });

  // Theme
  ipcMain.handle('theme:get', () => getTheme());
  ipcMain.handle('theme:set', (_, theme) => {
    setTheme(theme);
    return { success: true };
  });

  // Custom terminal color schemes (Task 74)
  ipcMain.handle('color-schemes:list', () => getCustomColorSchemes());
  ipcMain.handle('color-schemes:save', (_, scheme) => saveCustomColorScheme(scheme));
  ipcMain.handle('color-schemes:delete', (_, name) => deleteCustomColorScheme(name));
  ipcMain.handle('color-schemes:import', (_, json) => importColorScheme(json));
  ipcMain.handle('color-schemes:export', (_, name) => exportColorScheme(name));

  // Docker integration (Task 8.1)
  ipcMain.handle('docker:containers', async () => {
    try {
      const output = execSync(
        'docker ps -a --format "{{.ID}}\\t{{.Names}}\\t{{.Image}}\\t{{.Status}}\\t{{.State}}\\t{{.Ports}}"',
        { encoding: 'utf-8', timeout: 5000 }
      );
      const containers = output.trim().split('\n').filter(Boolean).map((line) => {
        const [id, name, image, status, state, ports] = line.split('\t');
        return { id, name, image, status, state, ports };
      });
      return { success: true, containers };
    } catch (e) {
      return { success: false, containers: [], error: e.message.includes('not found') ? 'Docker not installed' : e.message };
    }
  });

  ipcMain.handle('docker:action', async (_, { containerId, action }) => {
    try {
      execSync(`docker ${action} ${containerId}`, { encoding: 'utf-8', timeout: 30000 });
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('docker:compose', async (_, { projectPath, action }) => {
    try {
      execSync(`docker-compose ${action}`, { encoding: 'utf-8', timeout: 60000, cwd: projectPath });
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // File system watching (Task 3.1, updated Task 54)
  ipcMain.handle('fs:watch', (_, { projectPath, projectId }) => {
    watchProject(projectPath, projectId);
    return { success: true };
  });

  ipcMain.handle('fs:unwatch', (_, projectPath) => {
    unwatchProject(projectPath);
    return { success: true };
  });

  // File operations (Task 3.2)
  ipcMain.handle('fs:create', async (_, { parentPath, name, isDirectory }) => {
    try {
      const newPath = path.join(parentPath, name);
      if (isDirectory) {
        await fs.promises.mkdir(newPath, { recursive: true });
      } else {
        await fs.promises.writeFile(newPath, '');
      }
      return { success: true, path: newPath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('fs:rename', async (_, { oldPath, newName }) => {
    try {
      const parentDir = path.dirname(oldPath);
      const newPath = path.join(parentDir, newName);
      await fs.promises.rename(oldPath, newPath);
      return { success: true, path: newPath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('fs:delete', async (_, { filePath, isDirectory }) => {
    try {
      if (isDirectory) {
        await fs.promises.rm(filePath, { recursive: true, force: true });
      } else {
        await fs.promises.unlink(filePath);
      }
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // AI assistant
  ipcMain.handle('ai:get-config', () => getAiConfig());
  ipcMain.handle('ai:set-config', (_, config) => {
    setAiConfig(config);
    return { success: true };
  });
  ipcMain.handle('ai:clear-config', () => {
    clearAiConfig();
    return { success: true };
  });
  ipcMain.handle('ai:chat', async (_, { messages, systemPrompt }) => {
    const config = getAiConfig();
    if (!config) return { success: false, error: 'No AI configuration found' };
    return await callAI(config, messages, systemPrompt);
  });
  ipcMain.handle('ai:chat-stream', async (event, { messages, systemPrompt, streamId }) => {
    const config = getAiConfig();
    if (!config) return { success: false, error: 'No AI configuration found' };
    const webContents = event.sender;
    const onChunk = (text) => {
      if (!webContents.isDestroyed()) {
        webContents.send(`ai:stream-chunk:${streamId}`, text);
      }
    };
    const result = await streamAI(config, messages, systemPrompt, onChunk);
    if (!webContents.isDestroyed()) {
      webContents.send(`ai:stream-end:${streamId}`, result);
    }
    return result;
  });
  ipcMain.handle('ai:validate-key', async (_, { provider, apiKey }) => {
    return await validateKey(provider, apiKey);
  });
  ipcMain.handle('ai:get-history', (_, projectId) => getAiHistory(projectId));
  ipcMain.handle('ai:set-history', (_, { projectId, messages }) => {
    setAiHistory(projectId, messages);
    return { success: true };
  });
  ipcMain.handle('ai:clear-history', (_, projectId) => {
    clearAiHistory(projectId);
    return { success: true };
  });

  // Error detection and explanation (Task 64)
  ipcMain.handle('errors:detect', (_, output) => {
    try {
      const errors = detectErrors(output);
      return { success: true, errors };
    } catch (e) {
      return { success: false, errors: [], error: e.message };
    }
  });

  ipcMain.handle('errors:explain', async (_, errorText) => {
    try {
      const config = getAiConfig();
      if (!config) {
        return { success: false, error: 'No AI configuration found. Please set up AI in Settings.' };
      }

      const systemPrompt = `You are a developer assistant that explains terminal errors concisely. Analyze the error and return a JSON object with these fields:
- "summary": A brief 1-2 sentence explanation of what the error means
- "cause": The most likely cause of this error (1-2 sentences)
- "fixes": An array of 1-3 suggested fix descriptions (short strings)
- "commands": An array of 0-3 shell commands that could help fix the issue (only include if applicable)

IMPORTANT: Return ONLY valid JSON, no markdown fences, no extra text. Just the raw JSON object.`;

      const messages = [
        { role: 'user', content: `Explain this terminal error and suggest fixes:\n\n${errorText.slice(0, 2000)}` }
      ];

      const result = await callAI(config, messages, systemPrompt);

      if (!result.success) {
        return { success: false, error: result.error || 'AI request failed' };
      }

      // Parse JSON response
      let explanation;
      try {
        let content = result.content.trim();
        // Strip markdown code fences if present
        if (content.startsWith('```')) {
          content = content.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
        }
        explanation = JSON.parse(content);

        // Validate and sanitize
        explanation = {
          summary: String(explanation.summary || '').slice(0, 500),
          cause: String(explanation.cause || '').slice(0, 500),
          fixes: Array.isArray(explanation.fixes) ? explanation.fixes.map((f) => String(f).slice(0, 300)).slice(0, 5) : [],
          commands: Array.isArray(explanation.commands) ? explanation.commands.map((c) => String(c).slice(0, 200)).slice(0, 5) : [],
        };
      } catch (parseErr) {
        // If parsing fails, use the raw text as the summary
        explanation = {
          summary: result.content.slice(0, 500),
          cause: '',
          fixes: [],
          commands: [],
        };
      }

      return { success: true, explanation };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Bookmarked commands (Task 38)
  ipcMain.handle('bookmarks:get', (_, projectId) => getBookmarkedCommands(projectId));
  ipcMain.handle('bookmarks:set', (_, { projectId, commands }) => {
    setBookmarkedCommands(projectId, commands);
    return { success: true };
  });
  ipcMain.handle('bookmarks:add', (_, { projectId, command }) => {
    const commands = addBookmarkedCommand(projectId, command);
    return { success: true, commands };
  });
  ipcMain.handle('bookmarks:remove', (_, { projectId, command }) => {
    const commands = removeBookmarkedCommand(projectId, command);
    return { success: true, commands };
  });

  // AI-powered code review in diff view (Task 62)
  ipcMain.handle('ai:review-diff', async (_, { diff, filePath }) => {
    try {
      const config = getAiConfig();
      if (!config) {
        return { success: false, error: 'No AI configuration found. Please set up AI in Settings.' };
      }

      if (!diff || diff.trim().length === 0) {
        return { success: false, error: 'No diff content to review' };
      }

      // Truncate diff if too long
      const maxDiffLength = 12000;
      const truncatedDiff = diff.length > maxDiffLength
        ? diff.substring(0, maxDiffLength) + '\n... (truncated)'
        : diff;

      const systemPrompt = `You are an expert code reviewer. Analyze the following git diff and identify potential issues.

Return your review as a JSON array. Each element should have:
- "line": the line number in the NEW file (from the + side of the diff) where the issue is located
- "severity": one of "info", "warning", or "error"
- "message": a brief, clear explanation of the issue (1-2 sentences max)

Focus on:
- Bugs and logic errors
- Security vulnerabilities (injection, XSS, secrets, etc.)
- Performance problems (N+1 queries, unnecessary re-renders, memory leaks)
- Missing error handling or edge cases
- Code style issues only if they affect readability significantly

If there are no issues, return an empty array: []

IMPORTANT: Return ONLY the JSON array, no markdown fences, no explanation text. Just the raw JSON array.`;

      const messages = [
        {
          role: 'user',
          content: `Review this diff for file "${filePath || 'unknown'}":\n\n${truncatedDiff}`
        }
      ];

      const result = await callAI(config, messages, systemPrompt);

      if (!result.success) {
        return { success: false, error: result.error || 'AI review failed' };
      }

      // Parse the JSON response
      let comments = [];
      try {
        let content = result.content.trim();
        // Strip markdown code fences if present
        if (content.startsWith('```')) {
          content = content.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
        }
        comments = JSON.parse(content);
        if (!Array.isArray(comments)) {
          comments = [];
        }
        // Validate and clean each comment
        comments = comments
          .filter(c => c && typeof c.line === 'number' && c.severity && c.message)
          .map(c => ({
            line: c.line,
            severity: ['info', 'warning', 'error'].includes(c.severity) ? c.severity : 'info',
            message: String(c.message).slice(0, 500),
          }));
      } catch (parseErr) {
        return { success: false, error: 'Failed to parse AI review response' };
      }

      return { success: true, comments };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // AI-powered commit message generation (Task 61)
  ipcMain.handle('ai:generate-commit-message', async (_, { projectPath }) => {
    try {
      const config = getAiConfig();
      if (!config) {
        return { success: false, error: 'No AI configuration found. Please set up AI in Settings.' };
      }

      // Get git diff
      const { execSync } = require('child_process');
      let diff;
      try {
        diff = execSync('git diff --cached', { cwd: projectPath, encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024 });
      } catch (e) {
        return { success: false, error: 'No staged changes to generate commit message for' };
      }

      if (!diff || diff.trim().length === 0) {
        return { success: false, error: 'No staged changes to generate commit message for' };
      }

      // Truncate diff if too long
      const maxDiffLength = 8000;
      const truncatedDiff = diff.length > maxDiffLength ? diff.substring(0, maxDiffLength) + '\n... (truncated)' : diff;

      const messages = [
        { role: 'user', content: `Generate a concise git commit message for the following changes:\n\n${truncatedDiff}` }
      ];
      
      const systemPrompt = 'You are a helpful assistant that generates concise, descriptive git commit messages. Analyze the code changes and provide a single line commit message that follows conventional commit format (e.g., "feat: add user authentication", "fix: resolve null pointer exception", "refactor: simplify data processing"). Keep it under 72 characters if possible. Only return the commit message, nothing else.';

      const result = await callAI(config, messages, systemPrompt);
      
      if (result.success && result.content) {
        // Clean up the message
        let message = result.content.trim();
        // Remove quotes if present
        if ((message.startsWith('"') && message.endsWith('"')) || 
            (message.startsWith("'") && message.endsWith("'"))) {
          message = message.slice(1, -1);
        }
        return { success: true, message: message.trim() };
      } else {
        return { success: false, error: result.error || 'Failed to generate commit message' };
      }
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Plan generation (prompt assembly)
  ipcMain.handle('plan:write-prompt', async (_, { projectPath, description }) => {
    const prompt = buildPlanPrompt(projectPath, description);
    const promptFile = path.join(os.tmpdir(), `multiconsole-plan-${Date.now()}.md`);
    await fs.promises.writeFile(promptFile, prompt, 'utf-8');
    return { promptFile };
  });

  // Task agent prompt (write task details to temp file)
  ipcMain.handle('plan:write-task-prompt', async (_, { projectPath, task }) => {
    const prompt = buildTaskPrompt(projectPath, task);
    const promptFile = path.join(os.tmpdir(), `multiconsole-task-${task.id}-${Date.now()}.md`);
    await fs.promises.writeFile(promptFile, prompt, 'utf-8');
    return { promptFile };
  });

  ipcMain.handle('fs:move', async (_, { sourcePath, targetPath }) => {
    try {
      const fileName = path.basename(sourcePath);
      const destPath = path.join(targetPath, fileName);
      await fs.promises.rename(sourcePath, destPath);
      return { success: true, path: destPath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Open file in external editor (Task 53)
  ipcMain.handle('fs:open-external', async (_, filePath) => {
    try {
      const { shell } = require('electron');
      await shell.openPath(filePath);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  // Compact/dense UI mode (Task 56)
  ipcMain.handle('ui:get-compact-mode', () => getCompactMode());
  ipcMain.handle('ui:set-compact-mode', (_, enabled) => {
    setCompactMode(enabled);
    return { success: true };
  });

  // Terminal scrollback buffer size (Task 34)
  ipcMain.handle('terminal:get-scrollback', () => getScrollbackSize());
  ipcMain.handle('terminal:set-scrollback', (_, size) => {
    setScrollbackSize(size);
    return { success: true };
  });

  // File watcher ignore patterns (Task 54)
  ipcMain.handle('ignore-patterns:get', (_, projectId) => getIgnorePatterns(projectId));
  ipcMain.handle('ignore-patterns:set', (_, { projectId, patterns }) => {
    setIgnorePatterns(projectId, patterns);
    // Reload watcher patterns for any active watchers for this project
    const projects = getProjects();
    const project = projects.find((p) => p.id === projectId);
    if (project) {
      reloadIgnorePatterns(project.path);
    }
    return { success: true };
  });
  ipcMain.handle('ignore-patterns:get-global', () => getGlobalIgnorePatterns());
  ipcMain.handle('ignore-patterns:set-global', (_, patterns) => {
    setGlobalIgnorePatterns(patterns);
    // Reload patterns for all active watchers
    const projects = getProjects();
    for (const project of projects) {
      reloadIgnorePatterns(project.path);
    }
    return { success: true };
  });
  ipcMain.handle('ignore-patterns:get-defaults', () => getDefaultIgnorePatterns());

  // Clipboard history (Task 42)
  ipcMain.handle('clipboard:get-history', () => getClipboardHistory());
  ipcMain.handle('clipboard:add', (_, text) => {
    addClipboardEntry(text);
    return { success: true };
  });
  ipcMain.handle('clipboard:clear', () => {
    clearClipboardHistory();
    return { success: true };
  });
  ipcMain.handle('clipboard:remove', (_, index) => {
    const history = removeClipboardEntry(index);
    return { success: true, history };
  });
  ipcMain.handle('clipboard:write', (_, text) => {
    clipboard.writeText(text);
    return { success: true };
  });

  // Workspace templates (Task 36)
  ipcMain.handle('templates:list', () => getWorkspaceTemplates());
  ipcMain.handle('templates:save', (_, template) => saveWorkspaceTemplate(template));
  ipcMain.handle('templates:delete', (_, name) => deleteWorkspaceTemplate(name));
  ipcMain.handle('templates:apply', (_, { projectId, templateName }) =>
    applyWorkspaceTemplate(projectId, templateName)
  );

  // Terminal autocomplete suggestions (Task 63)
  ipcMain.handle('terminal:get-suggestions', async (_, { projectId, partial, projectPath }) => {
    // Start with history-based suggestions from the store
    const suggestions = getCommandSuggestions(projectId, partial);

    // Also check package.json scripts if in a Node project
    if (projectPath) {
      try {
        const pkgPath = path.join(projectPath, 'package.json');
        const pkgContent = await fs.promises.readFile(pkgPath, 'utf-8');
        const pkg = JSON.parse(pkgContent);
        if (pkg.scripts) {
          const lower = partial.toLowerCase();
          const seen = new Set(suggestions.map((s) => s.text));
          for (const [name] of Object.entries(pkg.scripts)) {
            const npmCmd = `npm run ${name}`;
            if (npmCmd.toLowerCase().startsWith(lower) && !seen.has(npmCmd)) {
              seen.add(npmCmd);
              suggestions.push({ text: npmCmd, source: 'script' });
            }
            const yarnCmd = `yarn ${name}`;
            if (yarnCmd.toLowerCase().startsWith(lower) && !seen.has(yarnCmd)) {
              seen.add(yarnCmd);
              suggestions.push({ text: yarnCmd, source: 'script' });
            }
          }
        }
      } catch {
        // No package.json or parse error — that's fine
      }
    }

    return suggestions.slice(0, 15);
  });

  // Kubernetes integration (Task 66)
  const k8sStreams = new Map(); // streamId -> ChildProcess

  ipcMain.handle('k8s:get-contexts', async () => {
    try {
      const output = execSync('kubectl config get-contexts -o name', {
        encoding: 'utf-8',
        timeout: 10000,
      });
      const contexts = output.trim().split('\n').filter(Boolean);
      // Also get current context
      let current = '';
      try {
        current = execSync('kubectl config current-context', {
          encoding: 'utf-8',
          timeout: 5000,
        }).trim();
      } catch { /* no current context */ }
      return { success: true, contexts, current };
    } catch (e) {
      return {
        success: false,
        contexts: [],
        current: '',
        error: e.message.includes('not found') ? 'kubectl not installed' : e.message,
      };
    }
  });

  ipcMain.handle('k8s:set-context', async (_, context) => {
    try {
      execSync(`kubectl config use-context ${context}`, {
        encoding: 'utf-8',
        timeout: 10000,
      });
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('k8s:get-namespaces', async () => {
    try {
      const output = execSync(
        "kubectl get namespaces -o jsonpath='{.items[*].metadata.name}'",
        { encoding: 'utf-8', timeout: 10000 }
      );
      const namespaces = output.replace(/^'|'$/g, '').trim().split(/\s+/).filter(Boolean);
      return { success: true, namespaces };
    } catch (e) {
      return {
        success: false,
        namespaces: [],
        error: e.message.includes('not found') ? 'kubectl not installed' : e.message,
      };
    }
  });

  ipcMain.handle('k8s:get-pods', async (_, namespace) => {
    try {
      const output = execSync(`kubectl get pods -n ${namespace} -o json`, {
        encoding: 'utf-8',
        timeout: 15000,
      });
      const data = JSON.parse(output);
      const pods = (data.items || []).map((item) => {
        const containers = (item.spec.containers || []).map((c) => c.name);
        const containerStatuses = item.status.containerStatuses || [];
        const restartCount = containerStatuses.reduce(
          (sum, cs) => sum + (cs.restartCount || 0),
          0
        );
        const phase = item.status.phase || 'Unknown';
        // Determine more specific status from conditions
        let ready = containerStatuses.every((cs) => cs.ready);
        let statusText = phase;
        if (phase === 'Running' && !ready) {
          statusText = 'NotReady';
        }
        // Check for waiting states (CrashLoopBackOff, etc.)
        for (const cs of containerStatuses) {
          if (cs.state?.waiting?.reason) {
            statusText = cs.state.waiting.reason;
            break;
          }
          if (cs.state?.terminated?.reason) {
            statusText = cs.state.terminated.reason;
            break;
          }
        }
        return {
          name: item.metadata.name,
          namespace: item.metadata.namespace,
          status: statusText,
          phase,
          ready,
          restartCount,
          containers,
          createdAt: item.metadata.creationTimestamp,
        };
      });
      return { success: true, pods };
    } catch (e) {
      return { success: false, pods: [], error: e.message };
    }
  });

  ipcMain.handle('k8s:stream-logs', (event, { streamId, namespace, pod, container }) => {
    // Kill existing stream with same ID if any
    if (k8sStreams.has(streamId)) {
      try { k8sStreams.get(streamId).kill(); } catch {}
      k8sStreams.delete(streamId);
    }

    const args = ['logs', '-f', '--tail=100', '-n', namespace, pod];
    if (container) {
      args.push('-c', container);
    }

    const child = spawn('kubectl', args, {
      env: { ...process.env },
    });

    k8sStreams.set(streamId, child);

    const webContents = event.sender;

    child.stdout.on('data', (data) => {
      if (!webContents.isDestroyed()) {
        webContents.send(`k8s:log-data:${streamId}`, data.toString('utf-8'));
      }
    });

    child.stderr.on('data', (data) => {
      if (!webContents.isDestroyed()) {
        webContents.send(`k8s:log-error:${streamId}`, data.toString('utf-8'));
      }
    });

    child.on('close', (code) => {
      k8sStreams.delete(streamId);
      if (!webContents.isDestroyed()) {
        webContents.send(`k8s:log-end:${streamId}`, code);
      }
    });

    child.on('error', (err) => {
      k8sStreams.delete(streamId);
      if (!webContents.isDestroyed()) {
        webContents.send(`k8s:log-error:${streamId}`, err.message);
        webContents.send(`k8s:log-end:${streamId}`, -1);
      }
    });

    return { success: true, streamId };
  });

  ipcMain.handle('k8s:stop-stream', (_, streamId) => {
    const child = k8sStreams.get(streamId);
    if (child) {
      try { child.kill(); } catch {}
      k8sStreams.delete(streamId);
      return { success: true };
    }
    return { success: false, error: 'Stream not found' };
  });

  // SSH Connection Manager (Task 70)
  ipcMain.handle('ssh:list', () => getSshConnections());
  ipcMain.handle('ssh:save', (_, conn) => saveSshConnection(conn));
  ipcMain.handle('ssh:update', (_, { id, updates }) => updateSshConnection(id, updates));
  ipcMain.handle('ssh:delete', (_, id) => deleteSshConnection(id));

  ipcMain.handle('ssh:parse-config', async () => {
    try {
      const sshConfigPath = path.join(os.homedir(), '.ssh', 'config');
      const content = await fs.promises.readFile(sshConfigPath, 'utf-8');
      const hosts = [];
      let currentHost = null;

      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const hostMatch = trimmed.match(/^Host\s+(.+)$/i);
        if (hostMatch) {
          if (currentHost && currentHost.name !== '*') {
            hosts.push(currentHost);
          }
          const hostName = hostMatch[1].trim();
          currentHost = { name: hostName, host: hostName, port: 22, username: '', identityFile: null };
          continue;
        }

        if (!currentHost) continue;

        const kvMatch = trimmed.match(/^(\w+)\s+(.+)$/);
        if (!kvMatch) continue;
        const key = kvMatch[1].toLowerCase();
        const value = kvMatch[2].trim();

        if (key === 'hostname') currentHost.host = value;
        else if (key === 'port') currentHost.port = parseInt(value, 10) || 22;
        else if (key === 'user') currentHost.username = value;
        else if (key === 'identityfile') {
          // Expand ~ to home directory
          currentHost.identityFile = value.replace(/^~/, os.homedir());
        }
      }

      if (currentHost && currentHost.name !== '*') {
        hosts.push(currentHost);
      }

      return { success: true, hosts };
    } catch (e) {
      if (e.code === 'ENOENT') {
        return { success: false, hosts: [], error: 'No SSH config file found (~/.ssh/config)' };
      }
      return { success: false, hosts: [], error: e.message };
    }
  });

  // Command snippets library (Task 79)
  ipcMain.handle('snippets:get-builtins', () => ({
    snippets: getBuiltinSnippets(),
    categories: getSnippetCategories(),
  }));
  ipcMain.handle('snippets:get-custom', () => getCustomSnippets());
  ipcMain.handle('snippets:add', (_, snippet) => addCustomSnippet(snippet));
  ipcMain.handle('snippets:update', (_, { id, updates }) => updateCustomSnippet(id, updates));
  ipcMain.handle('snippets:delete', (_, id) => deleteCustomSnippet(id));

  // Activity timeline (Task 60)
  ipcMain.handle('activity:add', (_, event) => {
    return addActivityEvent(event);
  });
  ipcMain.handle('activity:get', (_, { limit, projectFilter } = {}) => {
    return getActivityTimeline(limit, projectFilter);
  });
  ipcMain.handle('activity:clear', () => {
    clearActivityTimeline();
    return { success: true };
  });

  // Test runner integration (Task 65)
  ipcMain.handle('test:detect', (_, projectPath) => {
    try {
      const result = detectTestFramework(projectPath);
      return { success: true, ...result };
    } catch (e) {
      return { success: false, framework: null, command: null, configFile: null, error: e.message };
    }
  });

  ipcMain.handle('test:run', (event, { projectPath, framework, testFile, failedOnly }) => {
    const webContents = event.sender;
    const streamId = `test-${Date.now()}`;

    runTests(projectPath, framework, {
      testFile,
      failedOnly,
      onOutput: (text) => {
        if (!webContents.isDestroyed()) {
          webContents.send(`test:output:${streamId}`, text);
        }
      },
      onComplete: (result) => {
        if (!webContents.isDestroyed()) {
          webContents.send(`test:complete:${streamId}`, result);
        }
      },
    });

    return { success: true, streamId };
  });

  ipcMain.handle('test:run-file', (event, { projectPath, framework, testFile }) => {
    const webContents = event.sender;
    const streamId = `test-file-${Date.now()}`;

    runTests(projectPath, framework, {
      testFile,
      onOutput: (text) => {
        if (!webContents.isDestroyed()) {
          webContents.send(`test:output:${streamId}`, text);
        }
      },
      onComplete: (result) => {
        if (!webContents.isDestroyed()) {
          webContents.send(`test:complete:${streamId}`, result);
        }
      },
    });

    return { success: true, streamId };
  });

  ipcMain.handle('test:stop', (_, projectPath) => {
    const stopped = stopTests(projectPath);
    return { success: stopped };
  });

  // CI/CD Pipeline Status (Task 69)
  ipcMain.handle('ci:get-runs', async (_, { projectPath, branch }) => {
    try {
      const args = [
        'run', 'list',
        '--json', 'databaseId,displayTitle,status,conclusion,headBranch,event,createdAt,updatedAt,url',
        '--limit', '20',
      ];
      if (branch) {
        args.push('--branch', branch);
      }
      const output = execSync(`gh ${args.join(' ')}`, {
        encoding: 'utf-8',
        timeout: 15000,
        cwd: projectPath,
      });
      const runs = JSON.parse(output || '[]');
      return { success: true, runs };
    } catch (e) {
      const msg = e.message || '';
      if (msg.includes('not found') || msg.includes('command not found') || msg.includes('ENOENT')) {
        return { success: false, runs: [], error: 'gh_not_installed' };
      }
      if (msg.includes('not a git repository') || msg.includes('no GitHub remotes')) {
        return { success: false, runs: [], error: 'not_github_repo' };
      }
      return { success: false, runs: [], error: msg.split('\n')[0] || 'Failed to fetch CI runs' };
    }
  });

  ipcMain.handle('ci:get-run-detail', async (_, { projectPath, runId }) => {
    try {
      const output = execSync(
        `gh run view ${runId} --json jobs,name,status,conclusion,url`,
        { encoding: 'utf-8', timeout: 15000, cwd: projectPath }
      );
      const detail = JSON.parse(output || '{}');
      return { success: true, detail };
    } catch (e) {
      return { success: false, detail: null, error: (e.message || '').split('\n')[0] };
    }
  });

  ipcMain.handle('ci:get-run-logs', async (_, { projectPath, runId }) => {
    try {
      const output = execSync(
        `gh run view ${runId} --log 2>&1 | tail -5000`,
        { encoding: 'utf-8', timeout: 30000, cwd: projectPath, maxBuffer: 10 * 1024 * 1024 }
      );
      return { success: true, logs: output };
    } catch (e) {
      return { success: false, logs: '', error: (e.message || '').split('\n')[0] };
    }
  });

  ipcMain.handle('ci:rerun', async (_, { projectPath, runId }) => {
    try {
      execSync(`gh run rerun ${runId}`, {
        encoding: 'utf-8',
        timeout: 15000,
        cwd: projectPath,
      });
      return { success: true };
    } catch (e) {
      return { success: false, error: (e.message || '').split('\n')[0] };
    }
  });

  ipcMain.handle('ci:cancel', async (_, { projectPath, runId }) => {
    try {
      execSync(`gh run cancel ${runId}`, {
        encoding: 'utf-8',
        timeout: 15000,
        cwd: projectPath,
      });
      return { success: true };
    } catch (e) {
      return { success: false, error: (e.message || '').split('\n')[0] };
    }
  });

  // Database Browser (Task 67)
  ipcMain.handle('db:list-connections', () => getSavedDatabaseConnections());
  ipcMain.handle('db:save-connection', (_, conn) => saveDatabaseConnection(conn));
  ipcMain.handle('db:update-connection', (_, { id, updates }) => updateDatabaseConnection(id, updates));
  ipcMain.handle('db:delete-connection', (_, id) => deleteDatabaseConnection(id));
  ipcMain.handle('db:test-connection', (_, config) => {
    try {
      return dbBrowser.testConnection(config);
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
  ipcMain.handle('db:list-databases', (_, config) => {
    try {
      return dbBrowser.listDatabases(config);
    } catch (e) {
      return { success: false, databases: [], error: e.message };
    }
  });
  ipcMain.handle('db:list-tables', (_, config) => {
    try {
      return dbBrowser.listTables(config);
    } catch (e) {
      return { success: false, tables: [], error: e.message };
    }
  });
  ipcMain.handle('db:describe-table', (_, { config, tableName }) => {
    try {
      return dbBrowser.describeTable(config, tableName);
    } catch (e) {
      return { success: false, columns: [], error: e.message };
    }
  });
  ipcMain.handle('db:execute-query', (_, { config, query, limit }) => {
    try {
      return dbBrowser.executeQuery(config, query, limit);
    } catch (e) {
      return { success: false, rows: [], columns: [], error: e.message };
    }
  });
  ipcMain.handle('db:table-preview', (_, { config, tableName, limit }) => {
    try {
      return dbBrowser.getTablePreview(config, tableName, limit);
    } catch (e) {
      return { success: false, rows: [], columns: [], error: e.message };
    }
  });
  ipcMain.handle('db:pick-sqlite-file', async () => {
    const win = BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [
        { name: 'SQLite Database', extensions: ['db', 'sqlite', 'sqlite3', 'db3'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (result.canceled) return null;
    return result.filePaths[0];
  });

  // API Client (Task 68)
  ipcMain.handle('http:send-request', async (_, { method, url, headers, body, timeout }) => {
    const startTime = Date.now();
    const requestTimeout = Math.min(timeout || 30000, 120000);

    return new Promise((resolve) => {
      try {
        const parsedUrl = new URL(url);
        const isHttps = parsedUrl.protocol === 'https:';
        const lib = isHttps ? https : http;

        const options = {
          hostname: parsedUrl.hostname,
          port: parsedUrl.port || (isHttps ? 443 : 80),
          path: parsedUrl.pathname + parsedUrl.search,
          method: (method || 'GET').toUpperCase(),
          headers: {},
          timeout: requestTimeout,
          rejectUnauthorized: false, // Allow self-signed certs for dev use
        };

        // Set headers
        if (headers && typeof headers === 'object') {
          if (Array.isArray(headers)) {
            for (const { key, value } of headers) {
              if (key && key.trim()) {
                options.headers[key.trim()] = value || '';
              }
            }
          } else {
            Object.assign(options.headers, headers);
          }
        }

        // Set content type and body
        const hasBody = body && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(options.method);
        if (hasBody && !options.headers['Content-Type'] && !options.headers['content-type']) {
          options.headers['Content-Type'] = 'application/json';
        }

        const req = lib.request(options, (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => {
            const duration = Date.now() - startTime;
            const responseBody = Buffer.concat(chunks).toString('utf-8');
            const responseHeaders = {};
            for (const [key, value] of Object.entries(res.headers)) {
              responseHeaders[key] = Array.isArray(value) ? value.join(', ') : value;
            }
            resolve({
              success: true,
              status: res.statusCode,
              statusText: res.statusMessage,
              headers: responseHeaders,
              body: responseBody,
              duration,
            });
          });
        });

        req.on('error', (err) => {
          const duration = Date.now() - startTime;
          resolve({
            success: false,
            error: err.message,
            duration,
          });
        });

        req.on('timeout', () => {
          req.destroy();
          const duration = Date.now() - startTime;
          resolve({
            success: false,
            error: `Request timed out after ${requestTimeout}ms`,
            duration,
          });
        });

        if (hasBody) {
          req.write(typeof body === 'string' ? body : JSON.stringify(body));
        }
        req.end();
      } catch (err) {
        const duration = Date.now() - startTime;
        resolve({
          success: false,
          error: err.message,
          duration,
        });
      }
    });
  });

  ipcMain.handle('api-client:get-saved', (_, projectId) => getApiSavedRequests(projectId));
  ipcMain.handle('api-client:save', (_, { projectId, request }) => saveApiRequest(projectId, request));
  ipcMain.handle('api-client:delete', (_, { projectId, requestId }) => deleteApiRequest(projectId, requestId));
  ipcMain.handle('api-client:get-history', (_, projectId) => getApiRequestHistory(projectId));
  ipcMain.handle('api-client:add-history', (_, { projectId, entry }) => addApiRequestHistory(projectId, entry));

  // Port forwarding manager (Task 71)
  const portForwards = new Map(); // id -> { process, config }

  ipcMain.handle('ports:list-listening', async () => {
    try {
      const output = execSync(
        'lsof -i -P -sTCP:LISTEN -n 2>/dev/null || true',
        { encoding: 'utf-8', timeout: 5000 }
      );
      const ports = [];
      const seen = new Set();
      const lines = output.trim().split('\n').slice(1); // skip header
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 9) continue;
        const command = parts[0];
        const pid = parseInt(parts[1], 10);
        const protocol = parts[7] || 'TCP';
        // Extract port from the NAME column (last column), e.g. *:3000 or 127.0.0.1:8080
        const nameCol = parts[parts.length - 1];
        const portMatch = nameCol.match(/:(\d+)$/);
        if (!portMatch) continue;
        const port = parseInt(portMatch[1], 10);
        const key = `${port}-${pid}`;
        if (seen.has(key)) continue;
        seen.add(key);
        ports.push({ port, pid, command, protocol });
      }
      // Sort by port number
      ports.sort((a, b) => a.port - b.port);
      return { success: true, ports };
    } catch (e) {
      return { success: false, ports: [], error: e.message };
    }
  });

  ipcMain.handle('ports:forward', (_, { localPort, remoteHost, remotePort, sshHost }) => {
    try {
      const id = `fwd-${Date.now()}-${localPort}`;
      const args = ['-L', `${localPort}:${remoteHost}:${remotePort}`, sshHost, '-N', '-o', 'StrictHostKeyChecking=no', '-o', 'ServerAliveInterval=30'];
      const child = spawn('ssh', args, {
        env: { ...process.env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const config = { id, localPort, remoteHost, remotePort, sshHost, active: true, pid: child.pid };
      portForwards.set(id, { process: child, config });

      child.on('close', () => {
        const entry = portForwards.get(id);
        if (entry) {
          entry.config.active = false;
        }
      });

      child.on('error', () => {
        const entry = portForwards.get(id);
        if (entry) {
          entry.config.active = false;
        }
      });

      return { success: true, id, pid: child.pid };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('ports:stop-forward', (_, id) => {
    const entry = portForwards.get(id);
    if (!entry) return { success: false, error: 'Forward not found' };
    try {
      entry.process.kill();
      entry.config.active = false;
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('ports:list-forwards', () => {
    const forwards = [];
    for (const [, entry] of portForwards) {
      forwards.push({ ...entry.config });
    }
    return { success: true, forwards };
  });

  ipcMain.handle('ports:check', (_, port) => {
    try {
      const output = execSync(
        `lsof -i :${port} -P -sTCP:LISTEN -n 2>/dev/null || true`,
        { encoding: 'utf-8', timeout: 3000 }
      );
      const lines = output.trim().split('\n').slice(1);
      if (lines.length > 0 && lines[0].trim()) {
        const parts = lines[0].trim().split(/\s+/);
        return { inUse: true, pid: parseInt(parts[1], 10) || 0, command: parts[0] || 'unknown' };
      }
      return { inUse: false };
    } catch {
      return { inUse: false };
    }
  });

  // Performance metrics (Task 72)
  ipcMain.handle('perf:system-stats', async () => {
    try {
      const output = execSync('top -l 1 -n 0 -s 0', { encoding: 'utf-8', timeout: 10000 });
      let cpuUsage = 0;
      let memoryTotal = 0;
      let memoryUsed = 0;
      let memoryFree = 0;

      for (const line of output.split('\n')) {
        // CPU usage line: "CPU usage: 5.55% user, 10.0% sys, 84.44% idle"
        const cpuMatch = line.match(/CPU usage:\s*([\d.]+)%\s*user,\s*([\d.]+)%\s*sys,\s*([\d.]+)%\s*idle/);
        if (cpuMatch) {
          const user = parseFloat(cpuMatch[1]) || 0;
          const sys = parseFloat(cpuMatch[2]) || 0;
          cpuUsage = user + sys;
        }
        // PhysMem line: "PhysMem: 16G used (2345M wired), 300M unused."
        const memMatch = line.match(/PhysMem:\s*([\d.]+)([MG])\s*used.*?,\s*([\d.]+)([MG])\s*unused/);
        if (memMatch) {
          const usedVal = parseFloat(memMatch[1]) || 0;
          const usedUnit = memMatch[2];
          const freeVal = parseFloat(memMatch[3]) || 0;
          const freeUnit = memMatch[4];

          memoryUsed = usedUnit === 'G' ? usedVal * 1024 * 1024 * 1024 : usedVal * 1024 * 1024;
          memoryFree = freeUnit === 'G' ? freeVal * 1024 * 1024 * 1024 : freeVal * 1024 * 1024;
          memoryTotal = memoryUsed + memoryFree;
        }
      }

      return { success: true, cpuUsage, memoryTotal, memoryUsed, memoryFree };
    } catch (e) {
      return { success: false, cpuUsage: 0, memoryTotal: 0, memoryUsed: 0, memoryFree: 0, error: e.message };
    }
  });

  ipcMain.handle('perf:process-stats', async () => {
    try {
      // macOS ps doesn't support --sort, use different syntax
      const output = execSync(
        'ps -eo pid,ppid,%cpu,rss,vsz,comm | sort -k3 -rn | head -20',
        { encoding: 'utf-8', timeout: 5000, shell: true }
      );
      const processes = [];
      const lines = output.trim().split('\n');
      for (const line of lines) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 6 && !isNaN(parseInt(parts[0]))) {
          processes.push({
            pid: parseInt(parts[0], 10),
            ppid: parseInt(parts[1], 10),
            cpu: parseFloat(parts[2]) || 0,
            rss: (parseInt(parts[3], 10) || 0) * 1024, // KB to bytes
            vsz: (parseInt(parts[4], 10) || 0) * 1024, // KB to bytes
            command: parts.slice(5).join(' '),
          });
        }
      }
      return { success: true, processes };
    } catch (e) {
      return { success: false, processes: [], error: e.message };
    }
  });

  // Plugin system (Task 76)
  ipcMain.handle('plugins:list', () => pluginManager.listPlugins());
  ipcMain.handle('plugins:enable', (_, pluginName) => pluginManager.enablePlugin(pluginName));
  ipcMain.handle('plugins:disable', (_, pluginName) => pluginManager.disablePlugin(pluginName));
  ipcMain.handle('plugins:get-dir', () => pluginManager.getPluginsDir());
  ipcMain.handle('plugins:get-enabled', () => getEnabledPlugins());
  ipcMain.handle('plugins:set-enabled', (_, plugins) => {
    setEnabledPlugins(plugins);
    return { success: true };
  });
  ipcMain.handle('plugins:get-commands', () => pluginManager.getPluginCommands());
  ipcMain.handle('plugins:get-menu-items', () => pluginManager.getPluginMenuItems());
  ipcMain.handle('plugins:get-toolbar-buttons', () => pluginManager.getPluginToolbarButtons());
  ipcMain.handle('plugins:open-dir', async () => {
    const { shell } = require('electron');
    const dir = pluginManager.getPluginsDir();
    await shell.openPath(dir);
    return { success: true };
  });

  // Backup & Sync settings (Task 77)
  ipcMain.handle('settings:export', async (_, options) => {
    const win = BrowserWindow.getFocusedWindow();
    const result = await dialog.showSaveDialog(win, {
      title: 'Export Settings',
      defaultPath: `multiconsole-settings-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { success: false, canceled: true };
    try {
      const data = exportAllSettings(options || {});
      await fs.promises.writeFile(result.filePath, JSON.stringify(data, null, 2), 'utf-8');
      setLastBackupTimestamp();
      return { success: true, path: result.filePath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('settings:import', async () => {
    const win = BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win, {
      title: 'Import Settings',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || !result.filePaths.length) return { success: false, canceled: true };
    try {
      const content = await fs.promises.readFile(result.filePaths[0], 'utf-8');
      const data = JSON.parse(content);
      return importAllSettings(data);
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('settings:export-json', (_, options) => {
    try {
      const data = exportAllSettings(options || {});
      return { success: true, json: JSON.stringify(data, null, 2) };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('settings:import-json', (_, jsonString) => {
    try {
      const data = JSON.parse(jsonString);
      return importAllSettings(data);
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('settings:get-last-backup', () => getLastBackupTimestamp());

  // Workspace export/import (Task 78)
  ipcMain.handle('workspace:export', async () => {
    const win = BrowserWindow.getFocusedWindow();
    const result = await dialog.showSaveDialog(win, {
      title: 'Export Workspace',
      defaultPath: `multiconsole-workspace-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { success: false, canceled: true };
    try {
      const data = exportWorkspace();
      await fs.promises.writeFile(result.filePath, JSON.stringify(data, null, 2), 'utf-8');
      return { success: true, path: result.filePath };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('workspace:import', async () => {
    const win = BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win, {
      title: 'Import Workspace',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (result.canceled || !result.filePaths.length) return { success: false, canceled: true };
    try {
      const content = await fs.promises.readFile(result.filePaths[0], 'utf-8');
      const data = JSON.parse(content);
      return { success: true, data };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('workspace:import-apply', (_, { data, mode }) => {
    try {
      return importWorkspace(data, mode || 'merge');
    } catch (e) {
      return { success: false, error: e.message };
    }
  });

  ipcMain.handle('workspace:info', () => getWorkspaceInfo());

  // Telegram Bot integration
  ipcMain.handle('telegram:get-config', () => getTelegramConfig());
  ipcMain.handle('telegram:set-config', (_, cfg) => {
    setTelegramConfig(cfg);
    return { success: true };
  });
  ipcMain.handle('telegram:get-prompts', () => getTelegramPrompts());
  ipcMain.handle('telegram:set-prompts', (_, prompts) => {
    setTelegramPrompts(prompts);
    return { success: true };
  });
  ipcMain.handle('telegram:get-default-prompts', () => getDefaultTelegramPrompts());
  ipcMain.handle('telegram:start', async () => {
    try {
      const config = getTelegramConfig();
      if (!config.botToken) {
        return { success: false, error: 'No bot token configured' };
      }
      await telegramBot.startBot(config.botToken);
      setTelegramConfig({ enabled: true });
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
  ipcMain.handle('telegram:stop', async () => {
    try {
      await telegramBot.stopBot();
      setTelegramConfig({ enabled: false });
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  });
  ipcMain.handle('telegram:status', () => {
    return {
      running: telegramBot.isRunning(),
      ...telegramBot.getStatus(),
    };
  });
  ipcMain.handle('telegram:test', async (_, token) => {
    return await telegramBot.testToken(token);
  });
  ipcMain.handle('telegram:agent-exited', (_, data) => {
    telegramBot.handleAgentExited(data);
    return { success: true };
  });

  // Clipboard polling — check every 2 seconds for new clipboard content
  let lastClipboardText = clipboard.readText() || '';
  setInterval(() => {
    try {
      const currentText = clipboard.readText();
      if (currentText && currentText !== lastClipboardText) {
        lastClipboardText = currentText;
        addClipboardEntry(currentText);
        // Notify all renderer windows
        const windows = BrowserWindow.getAllWindows();
        for (const win of windows) {
          if (!win.isDestroyed()) {
            win.webContents.send('clipboard:updated', { text: currentText, timestamp: Date.now() });
          }
        }
      }
    } catch {
      // Ignore clipboard read errors
    }
  }, 2000);
}

function pushKanbanUpdate(projectPath) {
  const tasks = taskStore.getTasks(projectPath);
  const windows = BrowserWindow.getAllWindows();
  for (const win of windows) {
    if (!win.isDestroyed()) {
      win.webContents.send('kanban:tasks-updated', { projectPath, tasks });
    }
  }
}

function buildPlanPrompt(projectPath, description) {
  const port = global.taskServerPort || 0;
  const sections = [];

  sections.push(`# Goal\n\n${description}`);

  sections.push(`# Instructions

You are a planning agent. Your job is to:

1. Explore the project codebase at \`${projectPath}\` to understand its structure
2. Design a plan to accomplish the goal described above
3. Break the plan into individual tasks and create them via the HTTP task API

## Creating Tasks

Create tasks by making HTTP POST requests:

\`\`\`bash
curl -s -X POST "http://localhost:${port}/tasks?project=${projectPath}" \\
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
- Keep tasks focused — each should be completable independently once dependencies are met`);

  // Include CLAUDE.md if present
  try {
    const claudeMd = fs.readFileSync(path.join(projectPath, 'CLAUDE.md'), 'utf-8');
    sections.push(`# Project Instructions (CLAUDE.md)\n\n${claudeMd}`);
  } catch {
    // No CLAUDE.md — that's fine
  }

  return sections.join('\n\n');
}

function buildTaskPrompt(projectPath, task) {
  const sections = [];

  sections.push(`# Task: ${task.id} — ${task.title}`);

  const details = [`- **Priority:** ${task.priority || 'Medium'}`];
  if (task.dependencies && task.dependencies.length > 0) {
    details.push(`- **Dependencies:** ${task.dependencies.join(', ')}`);
  } else {
    details.push('- **Dependencies:** None');
  }
  sections.push(`## Details\n${details.join('\n')}`);

  if (task.description) {
    sections.push(`## Description\n${task.description}`);
  }

  if (task.requirements && task.requirements.length > 0) {
    const reqs = task.requirements.map((r) => `- ${r}`).join('\n');
    sections.push(`## Requirements\n${reqs}`);
  }

  if (task.files && task.files.length > 0) {
    const files = task.files.map((f) => `- ${f}`).join('\n');
    sections.push(`## Files to modify\n${files}`);
  }

  sections.push(`# Instructions\n\nFollow the guidelines defined in the project's CLAUDE.md file. Start working on this task now.`);

  // Include CLAUDE.md if present
  try {
    const claudeMd = fs.readFileSync(path.join(projectPath, 'CLAUDE.md'), 'utf-8');
    sections.push(`# Project Instructions (CLAUDE.md)\n\n${claudeMd}`);
  } catch {
    // No CLAUDE.md — that's fine
  }

  return sections.join('\n\n');
}

module.exports = { registerIpcHandlers };
