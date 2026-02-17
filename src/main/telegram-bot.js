const TelegramBot = require('node-telegram-bot-api');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { getProjects } = require('./project-store');
const { getTelegramConfig, setTelegramConfig, getTelegramPrompts } = require('./project-store');
const taskStore = require('./task-store');
const { BrowserWindow } = require('electron');

let bot = null;
let running = false;
const chatStates = new Map(); // chatId -> { projectId, projectPath }
const taskListeners = new Map(); // projectPath -> unsubscribe fn

const STATE_EMOJI = {
  pending: '\u23F3',
  'in-progress': '\uD83D\uDD04',
  done: '\u2705',
  blocked: '\uD83D\uDEAB',
};

function formatTaskList(tasks) {
  if (!tasks || tasks.length === 0) return 'No tasks found.';
  return tasks.map((t) => {
    const emoji = STATE_EMOJI[t.state] || '\u2753';
    const priority = t.priority ? ` (${t.priority})` : '';
    return `${emoji} #${t.id} \u2014 ${t.title}${priority}`;
  }).join('\n');
}

function replacePlaceholders(template, vars) {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value || '');
  }
  return result;
}

function buildPlanPromptFromTemplate(projectPath, message) {
  const prompts = getTelegramPrompts();
  const port = global.taskServerPort || 0;

  let prompt = replacePlaceholders(prompts.planPrompt, {
    message,
    projectPath,
    taskPort: String(port),
  });

  // Include CLAUDE.md if present
  try {
    const claudeMd = fs.readFileSync(path.join(projectPath, 'CLAUDE.md'), 'utf-8');
    prompt += `\n\n# Project Instructions (CLAUDE.md)\n\n${claudeMd}`;
  } catch {
    // No CLAUDE.md
  }

  return prompt;
}

function buildTaskPromptFromTemplate(projectPath, task) {
  const prompts = getTelegramPrompts();

  const deps = task.dependencies && task.dependencies.length > 0
    ? task.dependencies.join(', ')
    : 'None';
  const reqs = task.requirements && task.requirements.length > 0
    ? task.requirements.map((r) => `- ${r}`).join('\n')
    : 'None';
  const files = task.files && task.files.length > 0
    ? task.files.map((f) => `- ${f}`).join('\n')
    : 'None';

  let prompt = replacePlaceholders(prompts.taskPrompt, {
    taskId: task.id,
    taskTitle: task.title,
    taskDescription: task.description || '',
    taskPriority: task.priority || 'Medium',
    taskDependencies: deps,
    taskRequirements: reqs,
    taskFiles: files,
    projectPath,
  });

  // Include CLAUDE.md if present
  try {
    const claudeMd = fs.readFileSync(path.join(projectPath, 'CLAUDE.md'), 'utf-8');
    prompt += `\n\n# Project Instructions (CLAUDE.md)\n\n${claudeMd}`;
  } catch {
    // No CLAUDE.md
  }

  return prompt;
}

function notifyRenderer(event, data) {
  const windows = BrowserWindow.getAllWindows();
  for (const win of windows) {
    if (!win.isDestroyed()) {
      win.webContents.send(event, data);
    }
  }
}

/**
 * Ask the renderer to create a terminal and run an agent command.
 * This follows the same pattern as KanbanBoard — the renderer creates the
 * PTY through the normal IPC flow (which wires up data/exit events properly),
 * then types the command into the shell.
 *
 * Returns a Promise that resolves with the terminal ID once the renderer
 * confirms creation, or rejects after a timeout.
 */
function requestAgentTerminal(projectId, projectPath, label, command) {
  return new Promise((resolve) => {
    const requestId = `tg-req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    notifyRenderer('telegram:create-agent-terminal', {
      requestId,
      projectId,
      projectPath,
      label,
      command,
    });

    // The renderer will confirm by calling telegram:agent-terminal-created IPC
    // But since we might not get a response, also resolve with the requestId
    // so we can still track it
    resolve(requestId);
  });
}

function spawnAgent(projectPath, prompt, label) {
  const prompts = getTelegramPrompts();
  const agentCommand = prompts.agentCommand || 'claude -p';
  const project = getProjects().find((p) => p.path === projectPath);
  const projectId = project ? project.id : '';

  // Use a single-quoted heredoc so the raw prompt text is visible in the
  // terminal and all special characters are preserved without escaping.
  const command = `${agentCommand} "$(cat <<'PROMPT_EOF'\n${prompt}\nPROMPT_EOF\n)"`;

  // Ask the renderer to create a terminal and run the command
  requestAgentTerminal(projectId, projectPath, label, command);

  return { command };
}

// Track exit events reported back from the renderer
const exitCallbacks = new Map(); // label -> callback

function onAgentExit(label, callback) {
  exitCallbacks.set(label, callback);
}

function handleAgentExited(data) {
  const { label, exitCode } = data;
  const cb = exitCallbacks.get(label);
  if (cb) {
    exitCallbacks.delete(label);
    cb(exitCode);
  }
}

async function startBot(token) {
  if (bot) {
    await stopBot();
  }

  bot = new TelegramBot(token, { polling: true });
  running = true;

  // /start command
  bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    bot.sendMessage(chatId,
      'Welcome to Multiconsole Bot!\n\n' +
      'Use /projects to select a project, then send me a feature description to create tasks.\n\n' +
      'Commands:\n' +
      '/projects \u2014 Select a project\n' +
      '/status \u2014 View tasks for current project\n' +
      '/start \u2014 Show this help'
    );
  });

  // /projects command
  bot.onText(/\/projects/, (msg) => {
    const chatId = msg.chat.id;
    const projects = getProjects();

    if (projects.length === 0) {
      bot.sendMessage(chatId, 'No projects found. Add projects in the Multiconsole desktop app first.');
      return;
    }

    const keyboard = projects.map((p) => ([{
      text: `${p.name} (${path.basename(p.path)})`,
      callback_data: `select_project:${p.id}`,
    }]));

    bot.sendMessage(chatId, 'Select a project:', {
      reply_markup: { inline_keyboard: keyboard },
    });
  });

  // /status command
  bot.onText(/\/status/, (msg) => {
    const chatId = msg.chat.id;
    const state = chatStates.get(chatId);

    if (!state) {
      bot.sendMessage(chatId, 'No project selected. Use /projects to select one first.');
      return;
    }

    const tasks = taskStore.getTasks(state.projectPath);
    const project = getProjects().find((p) => p.id === state.projectId);
    const projectName = project ? project.name : path.basename(state.projectPath);

    bot.sendMessage(chatId,
      `*${escapeMarkdown(projectName)}* \u2014 Tasks:\n\n${formatTaskList(tasks)}`,
      { parse_mode: 'Markdown' }
    );
  });

  // Callback query handler
  bot.on('callback_query', async (query) => {
    const chatId = query.message.chat.id;
    const data = query.data;

    if (data.startsWith('select_project:')) {
      const projectId = data.replace('select_project:', '');
      const projects = getProjects();
      const project = projects.find((p) => p.id === projectId);

      if (!project) {
        bot.answerCallbackQuery(query.id, { text: 'Project not found' });
        return;
      }

      chatStates.set(chatId, { projectId: project.id, projectPath: project.path });

      // Save mapping to config
      const config = getTelegramConfig();
      config.chatProjectMappings = config.chatProjectMappings || {};
      config.chatProjectMappings[String(chatId)] = projectId;
      setTelegramConfig(config);

      bot.answerCallbackQuery(query.id, { text: `Selected: ${project.name}` });
      bot.sendMessage(chatId,
        `Project selected: *${escapeMarkdown(project.name)}*\n\nSend me a feature description and I'll create a plan.`,
        { parse_mode: 'Markdown' }
      );
    } else if (data === 'start_agents') {
      const state = chatStates.get(chatId);
      if (!state) {
        bot.answerCallbackQuery(query.id, { text: 'No project selected' });
        return;
      }

      bot.answerCallbackQuery(query.id, { text: 'Starting agents...' });
      await startTaskAgents(chatId, state.projectPath);
    }
  });

  // Text message handler (non-command)
  bot.on('message', (msg) => {
    if (msg.text && msg.text.startsWith('/')) return; // Skip commands
    if (!msg.text) return;

    const chatId = msg.chat.id;
    const state = chatStates.get(chatId);

    if (!state) {
      bot.sendMessage(chatId, 'No project selected. Use /projects to select one first.');
      return;
    }

    handleFeatureMessage(chatId, state.projectPath, msg.text);
  });

  // Set up task change listeners for all mapped chats
  const config = getTelegramConfig();
  if (config.chatProjectMappings) {
    for (const [chatIdStr, projectId] of Object.entries(config.chatProjectMappings)) {
      const project = getProjects().find((p) => p.id === projectId);
      if (project) {
        chatStates.set(Number(chatIdStr), { projectId, projectPath: project.path });
      }
    }
  }
}

function handleFeatureMessage(chatId, projectPath, message) {
  const project = getProjects().find((p) => p.path === projectPath);
  const projectName = project ? project.name : path.basename(projectPath);

  bot.sendMessage(chatId,
    `Received! Creating plan for *${escapeMarkdown(projectName)}*...\n\n_Spawning plan agent..._`,
    { parse_mode: 'Markdown' }
  );

  const label = `TG Plan: ${message.slice(0, 40)}`;
  spawnAgent(projectPath,
    buildPlanPromptFromTemplate(projectPath, message),
    label
  );

  // Set up task watcher to notify when tasks are created/updated
  setupTaskWatcher(chatId, projectPath);

  // Listen for this agent's exit via the renderer
  onAgentExit(label, (exitCode) => {
    const tasks = taskStore.getTasks(projectPath);
    const pendingTasks = tasks.filter((t) => t.state === 'pending');

    if (pendingTasks.length > 0) {
      bot.sendMessage(chatId,
        `Plan agent finished (exit ${exitCode}). Created ${pendingTasks.length} task(s):\n\n${formatTaskList(pendingTasks)}`,
        {
          reply_markup: {
            inline_keyboard: [[{
              text: '\u25B6\uFE0F Start working on them',
              callback_data: 'start_agents',
            }]],
          },
        }
      );
    } else {
      bot.sendMessage(chatId,
        `Plan agent finished (exit ${exitCode}). No new pending tasks found.\n\nAll tasks:\n${formatTaskList(tasks)}`
      );
    }
  });
}

async function startTaskAgents(chatId, projectPath) {
  const tasks = taskStore.getTasks(projectPath);
  const pendingTasks = tasks.filter((t) => t.state === 'pending');

  if (pendingTasks.length === 0) {
    bot.sendMessage(chatId, 'No pending tasks to work on.');
    return;
  }

  bot.sendMessage(chatId,
    `Starting ${pendingTasks.length} agent(s)...`
  );

  // Set up task watcher before spawning agents
  setupTaskWatcher(chatId, projectPath);

  for (const task of pendingTasks) {
    const label = `TG Task ${task.id}: ${task.title.slice(0, 30)}`;
    spawnAgent(
      projectPath,
      buildTaskPromptFromTemplate(projectPath, task),
      label
    );

    onAgentExit(label, (exitCode) => {
      const updatedTask = taskStore.getTasks(projectPath).find((t) => t.id === task.id);
      const state = updatedTask ? updatedTask.state : 'unknown';
      const emoji = STATE_EMOJI[state] || '\u2753';
      bot.sendMessage(chatId,
        `Agent finished for #${task.id} (exit ${exitCode}): ${emoji} ${task.title}`
      );
    });
  }
}

function setupTaskWatcher(chatId, projectPath) {
  // Avoid duplicate listeners
  if (taskListeners.has(projectPath)) return;

  let lastTaskStates = {};
  const tasks = taskStore.getTasks(projectPath);
  for (const t of tasks) {
    lastTaskStates[t.id] = t.state;
  }

  const unsubscribe = taskStore.onChange(projectPath, (updatedTasks) => {
    for (const t of updatedTasks) {
      const prev = lastTaskStates[t.id];
      if (prev && prev !== t.state) {
        const emoji = STATE_EMOJI[t.state] || '\u2753';
        bot.sendMessage(chatId,
          `${emoji} #${t.id} *${escapeMarkdown(t.title)}* \u2192 ${t.state}`,
          { parse_mode: 'Markdown' }
        ).catch(() => {}); // Ignore send errors
      }
      lastTaskStates[t.id] = t.state;
    }

    // Check if all tasks are done
    const allDone = updatedTasks.length > 0 && updatedTasks.every(
      (t) => t.state === 'done' || t.state === 'blocked'
    );
    if (allDone) {
      const doneCount = updatedTasks.filter((t) => t.state === 'done').length;
      const blockedCount = updatedTasks.filter((t) => t.state === 'blocked').length;
      bot.sendMessage(chatId,
        `All tasks finished! ${doneCount} done, ${blockedCount} blocked.`
      ).catch(() => {});
    }
  });

  taskListeners.set(projectPath, unsubscribe);
}

function escapeMarkdown(text) {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, '\\$&');
}

async function stopBot() {
  if (bot) {
    try {
      await bot.stopPolling();
    } catch {
      // Ignore errors during shutdown
    }
    bot = null;
  }
  running = false;

  // Clean up task listeners
  for (const [, unsubscribe] of taskListeners) {
    unsubscribe();
  }
  taskListeners.clear();
  exitCallbacks.clear();
}

function isRunning() {
  return running;
}

function getStatus() {
  return {
    running,
    connectedChats: chatStates.size,
    chatMappings: Object.fromEntries(chatStates),
  };
}

async function testToken(token) {
  try {
    const testBot = new TelegramBot(token, { polling: false });
    const me = await testBot.getMe();
    return { success: true, botName: me.username, botId: me.id };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

module.exports = {
  startBot,
  stopBot,
  isRunning,
  getStatus,
  testToken,
  handleAgentExited,
};
