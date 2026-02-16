const { ipcMain, dialog, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { getProjects, addProject, removeProject, saveAllTerminalStates, loadAllTerminalStates, clearTerminalStates, isValidPath, getCommandHistory, addCommandHistory, getProjectEnvVars, setProjectEnvVars, getShellProfiles, setShellProfiles, getDefaultProfile, setDefaultProfile, getKeyboardShortcuts, setKeyboardShortcuts, getTheme, setTheme, getAiConfig, setAiConfig, clearAiConfig, getAiHistory, setAiHistory, clearAiHistory } = require('./project-store');
const { callAI, validateKey } = require('./ai-service');
const { createPty, writeToPty, resizePty, killPty, getPtyMeta, getAllPtyInfo } = require('./pty-manager');
const { execSync } = require('child_process');
const { Notification } = require('electron');
const { getGitStatus, getGitDiff, getGitStagedDiff, getGitLog, gitStage, gitStageAll, gitUnstage, gitUnstageAll, gitCommit, gitPush, gitPull, gitDiscard, gitDiscardAll, gitBranches, gitCheckout, gitCreateBranch, gitDeleteBranch, gitStash, gitStashPop, gitApplyPatch, gitStagePatch } = require('./git-manager');
const taskStore = require('./task-store');
const { watchProject, unwatchProject, unwatchAll } = require('./fs-watcher');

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

  ipcMain.handle('fs:readdir-recursive', async (_, projectPath) => {
    const IGNORE = new Set([
      'node_modules', '.git', '.next', '.nuxt', 'dist', 'build', 'out',
      '.cache', '.turbo', 'coverage', '__pycache__', '.pytest_cache',
      '.venv', 'venv', '.tox',
    ]);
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
        if (IGNORE.has(entry.name)) continue;
        const relPath = rel ? rel + '/' + entry.name : entry.name;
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
  ipcMain.handle('git:commit', (_, { projectPath, message }) =>
    gitCommit(projectPath, message)
  );
  ipcMain.handle('git:push', (_, projectPath) =>
    gitPush(projectPath)
  );
  ipcMain.handle('git:pull', (_, projectPath) =>
    gitPull(projectPath)
  );
  ipcMain.handle('git:discard', (_, { projectPath, filePath }) =>
    gitDiscard(projectPath, filePath)
  );
  ipcMain.handle('git:discard-all', (_, projectPath) =>
    gitDiscardAll(projectPath)
  );

  // Git branch operations
  ipcMain.handle('git:branches', (_, projectPath) => gitBranches(projectPath));
  ipcMain.handle('git:checkout', (_, { projectPath, branchName, force }) =>
    gitCheckout(projectPath, branchName, force)
  );
  ipcMain.handle('git:create-branch', (_, { projectPath, branchName, startPoint }) =>
    gitCreateBranch(projectPath, branchName, startPoint)
  );
  ipcMain.handle('git:delete-branch', (_, { projectPath, branchName, force }) =>
    gitDeleteBranch(projectPath, branchName, force)
  );
  ipcMain.handle('git:stash', (_, projectPath) => gitStash(projectPath));
  ipcMain.handle('git:stash-pop', (_, projectPath) => gitStashPop(projectPath));

  // Git patch operations (Task 2.3)
  ipcMain.handle('git:apply-patch', (_, { projectPath, patch, reverse }) =>
    gitApplyPatch(projectPath, patch, reverse)
  );
  ipcMain.handle('git:stage-patch', (_, { projectPath, filePath, selectedLines }) =>
    gitStagePatch(projectPath, filePath, selectedLines)
  );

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

  // File system watching (Task 3.1)
  ipcMain.handle('fs:watch', (_, projectPath) => {
    watchProject(projectPath);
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

  // Plan generation (prompt assembly)
  ipcMain.handle('plan:write-prompt', async (_, { projectPath, description }) => {
    const prompt = buildPlanPrompt(projectPath, description);
    const promptFile = path.join(os.tmpdir(), `multiconsole-plan-${Date.now()}.md`);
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

module.exports = { registerIpcHandlers };
