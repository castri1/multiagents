import React, { useState, useEffect, useRef } from 'react';

const PROVIDER_LABELS = {
  claude: 'Claude',
  openai: 'OpenAI',
  gemini: 'Gemini',
  openrouter: 'OpenRouter',
};

export default function AIAssistant({ project, onOpenSettings }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [config, setConfig] = useState(null);
  const scrollRef = useRef(null);

  useEffect(() => {
    loadConfig();
    loadHistory();
  }, [project.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const loadConfig = async () => {
    const c = await window.api.getAiConfig();
    setConfig(c);
  };

  const loadHistory = async () => {
    const hist = await window.api.getAiHistory(project.id);
    setMessages(hist || []);
  };

  const saveHistory = async (msgs) => {
    await window.api.setAiHistory(project.id, msgs);
  };

  const hasCredentials = config?.providers?.[config.activeProvider]?.apiKey;

  const buildSystemPrompt = () => {
    return `You are a helpful AI assistant for a software project. The project is located at: ${project.path}\nProject name: ${project.name}\n\nProvide concise, helpful responses about this project. You can help with explaining code, suggesting commands, debugging errors, and general development tasks.`;
  };

  const sendMessage = async (content) => {
    if (!content.trim() || loading) return;

    const userMsg = { role: 'user', content: content.trim(), timestamp: Date.now() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput('');
    setLoading(true);

    const chatMessages = updated.map((m) => ({ role: m.role, content: m.content }));
    const result = await window.api.aiChat(chatMessages, buildSystemPrompt());

    const assistantMsg = {
      role: 'assistant',
      content: result.success ? result.content : `Error: ${result.error}`,
      timestamp: Date.now(),
    };
    const final = [...updated, assistantMsg];
    setMessages(final);
    await saveHistory(final);
    setLoading(false);
  };

  const handleClear = async () => {
    setMessages([]);
    await window.api.clearAiHistory(project.id);
  };

  const handleQuickAction = (prompt) => {
    sendMessage(prompt);
  };

  if (!hasCredentials) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="text-center space-y-3">
          <div className="text-gray-500 text-sm">No AI provider configured</div>
          <p className="text-xs text-gray-600 max-w-xs">
            Set up an API key for Claude, OpenAI, Gemini, or OpenRouter to use the AI assistant.
          </p>
          <button
            onClick={onOpenSettings}
            className="px-4 py-2 text-xs rounded bg-accent text-white hover:opacity-90 transition"
          >
            Configure AI Settings
          </button>
        </div>
      </div>
    );
  }

  const activeProvider = config.activeProvider;
  const activeModel = config.providers[activeProvider]?.model;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header bar */}
      <div className="px-4 py-2 border-b border-surface-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs px-2 py-0.5 rounded bg-accent/20 text-accent">
            {PROVIDER_LABELS[activeProvider] || activeProvider}
          </span>
          <span className="text-[10px] text-gray-500 truncate max-w-[200px]">{activeModel}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenSettings}
            className="text-xs text-gray-500 hover:text-gray-300 transition"
            title="AI Settings"
          >
            Settings
          </button>
          <button
            onClick={handleClear}
            className="text-xs text-gray-500 hover:text-gray-300 transition"
            title="Clear conversation"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 && !loading && (
          <div className="text-center py-8 space-y-4">
            <div className="text-gray-500 text-sm">Start a conversation</div>
            <div className="flex flex-wrap gap-2 justify-center">
              <QuickButton onClick={() => handleQuickAction('Explain this project based on its name and path. What might it contain?')}>
                Explain this project
              </QuickButton>
              <QuickButton onClick={() => handleQuickAction('Suggest useful terminal commands for working with this project.')}>
                Suggest commands
              </QuickButton>
              <QuickButton onClick={() => handleQuickAction('What are common errors and debugging strategies for a project like this?')}>
                Explain last error
              </QuickButton>
            </div>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[80%] px-3 py-2 rounded-lg text-xs leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-accent/20 text-white'
                  : 'bg-surface-2 text-gray-200'
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-surface-2 text-gray-400 px-3 py-2 rounded-lg text-xs">
              Thinking...
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="px-4 py-3 border-t border-surface-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder="Ask something..."
            disabled={loading}
            className="flex-1 bg-surface-0 border border-surface-3 rounded px-3 py-2 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent disabled:opacity-50"
          />
          <button
            onClick={() => sendMessage(input)}
            disabled={!input.trim() || loading}
            className="px-4 py-2 text-xs rounded bg-accent text-white hover:opacity-90 disabled:opacity-40 transition"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

function QuickButton({ children, onClick }) {
  return (
    <button
      onClick={onClick}
      className="px-3 py-1.5 text-xs rounded border border-surface-3 text-gray-400 hover:text-white hover:border-gray-500 transition"
    >
      {children}
    </button>
  );
}
