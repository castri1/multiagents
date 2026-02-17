import React, { useState, useEffect, useCallback, useRef } from 'react';

const AGENTS = [
  { id: 'claude', label: 'Claude Code', command: 'claude -p' },
  { id: 'gemini', label: 'Gemini CLI', command: 'gemini' },
  { id: 'opencode', label: 'OpenCode', command: 'opencode' },
  { id: 'custom', label: 'Custom', command: '' },
];

export default function TelegramSettings() {
  const [config, setConfig] = useState({ botToken: '', enabled: false, chatProjectMappings: {} });
  const [prompts, setPrompts] = useState({ planPrompt: '', taskPrompt: '', agentCommand: 'claude -p' });
  const [defaultPrompts, setDefaultPrompts] = useState(null);
  const [status, setStatus] = useState({ running: false, connectedChats: 0 });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [starting, setStarting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('connection');
  const [tokenVisible, setTokenVisible] = useState(false);
  const [projects, setProjects] = useState([]);
  const pollRef = useRef(null);

  // Load config, prompts, status on mount
  useEffect(() => {
    window.api.getTelegramConfig?.().then((cfg) => {
      if (cfg) setConfig(cfg);
    });
    window.api.getTelegramPrompts?.().then((p) => {
      if (p) setPrompts(p);
    });
    window.api.getDefaultTelegramPrompts?.().then((d) => {
      if (d) setDefaultPrompts(d);
    });
    window.api.getTelegramStatus?.().then((s) => {
      if (s) setStatus(s);
    });
    window.api.listProjects?.().then((p) => {
      if (p) setProjects(p);
    });
  }, []);

  // Poll status every 5s when bot is running
  useEffect(() => {
    if (status.running) {
      pollRef.current = setInterval(() => {
        window.api.getTelegramStatus?.().then((s) => {
          if (s) setStatus(s);
        });
      }, 5000);
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [status.running]);

  const handleTestToken = useCallback(async () => {
    setTesting(true);
    setTestResult(null);
    const token = config.botToken.trim();
    if (!token) {
      setTestResult({ success: false, error: 'Please enter a bot token' });
      setTesting(false);
      return;
    }
    const result = await window.api.testTelegramToken?.(token);
    setTestResult(result);
    setTesting(false);
  }, [config.botToken]);

  const handleToggleBot = useCallback(async () => {
    setStarting(true);
    if (status.running) {
      await window.api.stopTelegram?.();
      setStatus((s) => ({ ...s, running: false }));
    } else {
      // Save token first
      await window.api.setTelegramConfig?.(config);
      const result = await window.api.startTelegram?.();
      if (result?.success) {
        setStatus((s) => ({ ...s, running: true }));
      } else {
        setTestResult({ success: false, error: result?.error || 'Failed to start bot' });
      }
    }
    setStarting(false);
  }, [status.running, config]);

  const handleSaveConfig = useCallback(async () => {
    setSaving(true);
    await window.api.setTelegramConfig?.(config);
    setSaving(false);
  }, [config]);

  const handleSavePrompts = useCallback(async () => {
    setSaving(true);
    await window.api.setTelegramPrompts?.(prompts);
    setSaving(false);
  }, [prompts]);

  const handleResetPlanPrompt = useCallback(() => {
    if (defaultPrompts) {
      setPrompts((p) => ({ ...p, planPrompt: defaultPrompts.planPrompt }));
    }
  }, [defaultPrompts]);

  const handleResetTaskPrompt = useCallback(() => {
    if (defaultPrompts) {
      setPrompts((p) => ({ ...p, taskPrompt: defaultPrompts.taskPrompt }));
    }
  }, [defaultPrompts]);

  const selectedAgent = AGENTS.find((a) => a.command === prompts.agentCommand) || AGENTS[3];

  return (
    <div className="p-4">
      <h3 className="text-sm font-medium text-white mb-2">Telegram Bot</h3>
      <p className="text-xs text-gray-500 mb-4">
        Control Multiconsole remotely via Telegram. Send messages to your bot to create and run tasks.
      </p>

      {/* Tabs */}
      <div className="flex gap-1 mb-4 border-b border-surface-3">
        {[
          { id: 'connection', label: 'Connection' },
          { id: 'mappings', label: 'Project Mappings' },
          { id: 'prompts', label: 'Prompt Templates' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-2 text-xs font-medium transition-colors border-b-2 ${
              activeTab === tab.id
                ? 'text-white border-accent'
                : 'text-gray-500 border-transparent hover:text-gray-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Connection tab */}
      {activeTab === 'connection' && (
        <div>
          {/* Status indicator */}
          <div className="flex items-center gap-2 mb-4 p-3 bg-surface-0 border border-surface-3 rounded">
            <span className={`w-2.5 h-2.5 rounded-full ${status.running ? 'bg-green-400' : 'bg-gray-600'}`} />
            <span className="text-xs text-gray-300">
              {status.running ? `Bot running (${status.connectedChats} chat${status.connectedChats !== 1 ? 's' : ''} connected)` : 'Bot stopped'}
            </span>
          </div>

          {/* Bot token */}
          <div className="mb-4">
            <label className="block text-xs text-gray-400 mb-1">Bot Token</label>
            <div className="flex gap-2">
              <div className="flex-1 relative">
                <input
                  type={tokenVisible ? 'text' : 'password'}
                  value={config.botToken}
                  onChange={(e) => setConfig((c) => ({ ...c, botToken: e.target.value }))}
                  placeholder="123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11"
                  className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent font-mono pr-8"
                />
                <button
                  type="button"
                  onClick={() => setTokenVisible(!tokenVisible)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300 text-xs"
                  title={tokenVisible ? 'Hide token' : 'Show token'}
                >
                  {tokenVisible ? 'Hide' : 'Show'}
                </button>
              </div>
              <button
                type="button"
                onClick={handleTestToken}
                disabled={testing || !config.botToken.trim()}
                className="px-3 py-1.5 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
              >
                {testing ? 'Testing...' : 'Test'}
              </button>
            </div>
            <p className="mt-1.5 text-[10px] text-gray-600">
              Get a token from @BotFather on Telegram. Send /newbot and follow the instructions.
            </p>
          </div>

          {/* Test result */}
          {testResult && (
            <div className={`mb-4 px-3 py-2 rounded text-xs ${
              testResult.success
                ? 'bg-green-500/10 border border-green-500/30 text-green-400'
                : 'bg-red-500/10 border border-red-500/30 text-red-400'
            }`}>
              {testResult.success
                ? `Connected to @${testResult.botName}`
                : `Error: ${testResult.error}`}
            </div>
          )}

          {/* Start/Stop button */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleToggleBot}
              disabled={starting || (!config.botToken.trim() && !status.running)}
              className={`px-4 py-2 text-xs font-medium rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                status.running
                  ? 'bg-red-500/20 text-red-400 border border-red-500/30 hover:bg-red-500/30'
                  : 'bg-accent text-white hover:bg-accent/80'
              }`}
            >
              {starting ? 'Please wait...' : status.running ? 'Stop Bot' : 'Start Bot'}
            </button>
            <button
              type="button"
              onClick={handleSaveConfig}
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-gray-300 bg-surface-2 rounded hover:bg-surface-3 transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Config'}
            </button>
          </div>
        </div>
      )}

      {/* Project Mappings tab */}
      {activeTab === 'mappings' && (
        <div>
          <p className="text-xs text-gray-500 mb-3">
            Chat-to-project mappings are set automatically when a Telegram user selects a project via the /projects command.
            You can also map them manually here.
          </p>

          <div className="border border-surface-3 rounded bg-surface-0">
            {Object.keys(config.chatProjectMappings || {}).length === 0 ? (
              <div className="p-4 text-center text-xs text-gray-600">
                No chat mappings yet. Start the bot and use /projects in Telegram to create one.
              </div>
            ) : (
              Object.entries(config.chatProjectMappings).map(([chatId, projectId]) => {
                const project = projects.find((p) => p.id === projectId);
                return (
                  <div key={chatId} className="flex items-center justify-between px-3 py-2.5 border-b border-surface-3 last:border-b-0">
                    <div className="min-w-0">
                      <div className="text-xs text-gray-400 font-mono">Chat {chatId}</div>
                      <div className="text-xs text-gray-300 truncate">{project ? project.name : projectId}</div>
                    </div>
                    <select
                      value={projectId}
                      onChange={(e) => {
                        const updated = { ...config.chatProjectMappings, [chatId]: e.target.value };
                        const newConfig = { ...config, chatProjectMappings: updated };
                        setConfig(newConfig);
                        window.api.setTelegramConfig?.(newConfig);
                      }}
                      className="px-2 py-1 bg-surface-2 border border-surface-3 rounded text-xs text-gray-300 focus:outline-none focus:border-accent"
                    >
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Prompt Templates tab */}
      {activeTab === 'prompts' && (
        <div>
          {/* Agent command */}
          <div className="mb-4">
            <label className="block text-xs text-gray-400 mb-1">Agent Command</label>
            <div className="flex gap-2">
              <select
                value={selectedAgent.id}
                onChange={(e) => {
                  const agent = AGENTS.find((a) => a.id === e.target.value);
                  if (agent && agent.id !== 'custom') {
                    setPrompts((p) => ({ ...p, agentCommand: agent.command }));
                  }
                }}
                className="px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-gray-300 focus:outline-none focus:border-accent"
              >
                {AGENTS.map((a) => (
                  <option key={a.id} value={a.id}>{a.label}</option>
                ))}
              </select>
              {(selectedAgent.id === 'custom' || !AGENTS.find((a) => a.command === prompts.agentCommand && a.id !== 'custom')) && (
                <input
                  type="text"
                  value={prompts.agentCommand}
                  onChange={(e) => setPrompts((p) => ({ ...p, agentCommand: e.target.value }))}
                  placeholder="e.g., claude -p"
                  className="flex-1 px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 font-mono focus:outline-none focus:border-accent"
                />
              )}
            </div>
          </div>

          {/* Plan prompt */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-gray-400">Plan Prompt Template</label>
              <button
                type="button"
                onClick={handleResetPlanPrompt}
                className="text-[10px] text-gray-500 hover:text-gray-300 transition-colors"
              >
                Reset to Default
              </button>
            </div>
            <textarea
              value={prompts.planPrompt}
              onChange={(e) => setPrompts((p) => ({ ...p, planPrompt: e.target.value }))}
              rows={10}
              className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white font-mono focus:outline-none focus:border-accent resize-y leading-relaxed"
              spellCheck={false}
            />
            <p className="mt-1 text-[10px] text-gray-600">
              Placeholders: {'{{message}}'}, {'{{projectPath}}'}, {'{{taskPort}}'}
            </p>
          </div>

          {/* Task prompt */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-gray-400">Task Prompt Template</label>
              <button
                type="button"
                onClick={handleResetTaskPrompt}
                className="text-[10px] text-gray-500 hover:text-gray-300 transition-colors"
              >
                Reset to Default
              </button>
            </div>
            <textarea
              value={prompts.taskPrompt}
              onChange={(e) => setPrompts((p) => ({ ...p, taskPrompt: e.target.value }))}
              rows={10}
              className="w-full px-2 py-1.5 bg-surface-0 border border-surface-3 rounded text-xs text-white font-mono focus:outline-none focus:border-accent resize-y leading-relaxed"
              spellCheck={false}
            />
            <p className="mt-1 text-[10px] text-gray-600">
              Placeholders: {'{{taskId}}'}, {'{{taskTitle}}'}, {'{{taskDescription}}'}, {'{{taskPriority}}'}, {'{{taskRequirements}}'}, {'{{taskFiles}}'}, {'{{taskDependencies}}'}, {'{{projectPath}}'}
            </p>
          </div>

          {/* Save button */}
          <button
            type="button"
            onClick={handleSavePrompts}
            disabled={saving}
            className="px-4 py-2 text-xs font-medium bg-accent text-white rounded hover:bg-accent/80 transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Prompts'}
          </button>
        </div>
      )}
    </div>
  );
}
