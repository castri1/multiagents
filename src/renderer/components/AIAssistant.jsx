import React, { useState, useEffect, useRef, useCallback } from 'react';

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
  const [streamingContent, setStreamingContent] = useState('');
  const [config, setConfig] = useState(null);
  const [contextAttachments, setContextAttachments] = useState([]);
  const [showAtMenu, setShowAtMenu] = useState(false);
  const [atQuery, setAtQuery] = useState('');
  const [atResults, setAtResults] = useState([]);
  const [atSelectedIdx, setAtSelectedIdx] = useState(0);
  const [fileIndex, setFileIndex] = useState([]);
  const scrollRef = useRef(null);
  const streamCleanupRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    loadConfig();
    loadHistory();
    loadFileIndex();
  }, [project.id]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, streamingContent]);

  // Cleanup stream listeners on unmount
  useEffect(() => {
    return () => {
      if (streamCleanupRef.current) {
        streamCleanupRef.current();
        streamCleanupRef.current = null;
      }
    };
  }, []);

  const loadConfig = async () => {
    const c = await window.api.getAiConfig();
    setConfig(c);
  };

  const loadHistory = async () => {
    const hist = await window.api.getAiHistory(project.id);
    setMessages(hist || []);
  };

  const loadFileIndex = async () => {
    try {
      const files = await window.api.readDirRecursive(project.path, project.id);
      setFileIndex(files || []);
    } catch {
      setFileIndex([]);
    }
  };

  const saveHistory = async (msgs) => {
    await window.api.setAiHistory(project.id, msgs);
  };

  const hasCredentials = config?.providers?.[config.activeProvider]?.apiKey;

  const buildSystemPrompt = () => {
    return `You are a helpful AI assistant for a software project. The project is located at: ${project.path}\nProject name: ${project.name}\n\nProvide concise, helpful responses about this project. You can help with explaining code, suggesting commands, debugging errors, and general development tasks.`;
  };

  const autoResizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxHeight = 150;
    el.style.height = Math.min(el.scrollHeight, maxHeight) + 'px';
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, []);

  /* ─── Context attachment helpers ─── */

  const attachGitStatus = async () => {
    try {
      const status = await window.api.gitStatus(project.path);
      if (!status || !status.files || status.files.length === 0) {
        setContextAttachments((prev) => [...prev, { type: 'git-status', label: 'Git Status', content: 'Working tree clean — no changes.' }]);
        return;
      }
      const lines = status.files.map((f) => `${f.status}  ${f.path}`);
      const branchInfo = status.branch ? `Branch: ${status.branch}\n` : '';
      setContextAttachments((prev) => [
        ...prev,
        { type: 'git-status', label: 'Git Status', content: branchInfo + lines.join('\n') },
      ]);
    } catch (err) {
      setContextAttachments((prev) => [
        ...prev,
        { type: 'git-status', label: 'Git Status', content: `Error: ${err.message || err}` },
      ]);
    }
  };

  const attachGitDiff = async () => {
    try {
      const diff = await window.api.gitDiff(project.path);
      const content = diff && diff.trim() ? diff : 'No unstaged changes.';
      setContextAttachments((prev) => [
        ...prev,
        { type: 'git-diff', label: 'Git Diff', content },
      ]);
    } catch (err) {
      setContextAttachments((prev) => [
        ...prev,
        { type: 'git-diff', label: 'Git Diff', content: `Error: ${err.message || err}` },
      ]);
    }
  };

  const attachFile = async (relPath) => {
    try {
      const fullPath = project.path + '/' + relPath;
      const result = await window.api.readFile(fullPath);
      if (result.error) {
        setContextAttachments((prev) => [...prev, { type: 'file', label: relPath, content: `Error: ${result.error}` }]);
        return;
      }
      const truncNote = result.truncated ? '\n\n[File truncated — showing first 2MB]' : '';
      setContextAttachments((prev) => [
        ...prev,
        { type: 'file', label: relPath, content: result.content + truncNote },
      ]);
    } catch (err) {
      setContextAttachments((prev) => [
        ...prev,
        { type: 'file', label: relPath, content: `Error: ${err.message || err}` },
      ]);
    }
  };

  const attachTerminalOutput = async () => {
    try {
      // Get terminal buffer content from pty processes
      const processes = await window.api.getProcesses();
      if (!processes || processes.length === 0) {
        setContextAttachments((prev) => [
          ...prev,
          { type: 'terminal', label: 'Terminal Output', content: 'No active terminals.' },
        ]);
        return;
      }
      const summary = processes.map((p) => {
        const procs = p.processes.map((pr) => `  PID ${pr.pid}: ${pr.command} (CPU: ${pr.cpu}%)`).join('\n');
        return `Terminal ${p.terminalId} (shell PID ${p.shellPid}):\n  Command: ${p.command}\n${procs || '  No child processes'}`;
      }).join('\n\n');
      setContextAttachments((prev) => [
        ...prev,
        { type: 'terminal', label: 'Terminal Processes', content: summary },
      ]);
    } catch (err) {
      setContextAttachments((prev) => [
        ...prev,
        { type: 'terminal', label: 'Terminal Output', content: `Error: ${err.message || err}` },
      ]);
    }
  };

  const removeAttachment = (index) => {
    setContextAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  /* ─── @-mention handling ─── */

  const handleInputChange = (e) => {
    const value = e.target.value;
    setInput(value);
    autoResizeTextarea();

    // Check for @-mention
    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = value.slice(0, cursorPos);
    const atMatch = textBeforeCursor.match(/@([\w./\-]*)$/);

    if (atMatch) {
      const query = atMatch[1].toLowerCase();
      setAtQuery(query);
      setShowAtMenu(true);
      setAtSelectedIdx(0);
      // Filter file index
      const filtered = fileIndex
        .filter((f) => f.toLowerCase().includes(query))
        .slice(0, 8);
      setAtResults(filtered);
    } else {
      setShowAtMenu(false);
      setAtQuery('');
      setAtResults([]);
    }
  };

  const completeAtMention = (filePath) => {
    const cursorPos = textareaRef.current?.selectionStart || input.length;
    const textBeforeCursor = input.slice(0, cursorPos);
    const atIdx = textBeforeCursor.lastIndexOf('@');
    if (atIdx === -1) return;

    const newInput = input.slice(0, atIdx) + '@' + filePath + ' ' + input.slice(cursorPos);
    setInput(newInput);
    setShowAtMenu(false);
    setAtQuery('');
    setAtResults([]);

    // Also attach the file
    attachFile(filePath);

    // Focus back on textarea
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  /* ─── Build message content with context ─── */

  const buildMessageContent = (text) => {
    let content = text.trim();

    // Check for @mentions and resolve them to file attachments
    const mentionRegex = /@([\w./\-]+)/g;
    let match;
    const mentionedFiles = [];
    while ((match = mentionRegex.exec(content)) !== null) {
      const mentioned = match[1];
      // Check if this file exists in our index and is not already attached
      if (fileIndex.includes(mentioned)) {
        const alreadyAttached = contextAttachments.some((a) => a.type === 'file' && a.label === mentioned);
        if (!alreadyAttached) {
          mentionedFiles.push(mentioned);
        }
      }
    }

    // We'll attach the mentioned files async after sending
    return { content, mentionedFiles };
  };

  const sendMessage = async (rawContent) => {
    if (!rawContent.trim() || loading) return;

    const { content: userText, mentionedFiles } = buildMessageContent(rawContent);

    // Build the full content with context blocks
    let fullContent = '';
    const allAttachments = [...contextAttachments];

    // Resolve @-mentioned files that weren't already attached
    for (const filePath of mentionedFiles) {
      try {
        const fullPath = project.path + '/' + filePath;
        const result = await window.api.readFile(fullPath);
        if (!result.error) {
          allAttachments.push({ type: 'file', label: filePath, content: result.content });
        }
      } catch {
        // skip failed file reads
      }
    }

    if (allAttachments.length > 0) {
      const contextBlocks = allAttachments.map((a) => {
        return `<context type="${a.type}" label="${a.label}">\n${a.content}\n</context>`;
      }).join('\n\n');
      fullContent = contextBlocks + '\n\n' + userText;
    } else {
      fullContent = userText;
    }

    const userMsg = {
      role: 'user',
      content: fullContent,
      displayContent: userText,
      attachments: allAttachments.length > 0 ? allAttachments.map((a) => ({ type: a.type, label: a.label })) : undefined,
      timestamp: Date.now(),
    };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput('');
    setContextAttachments([]);
    setLoading(true);
    setStreamingContent('');

    const chatMessages = updated.map((m) => ({ role: m.role, content: m.content }));
    const streamId = `stream-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // Set up stream listeners
    let accumulated = '';
    const removeChunkListener = window.api.onAiStreamChunk(streamId, (text) => {
      accumulated += text;
      setStreamingContent(accumulated);
    });

    const removeEndListener = window.api.onAiStreamEnd(streamId, () => {
      // Cleanup handled below
    });

    streamCleanupRef.current = () => {
      removeChunkListener();
      removeEndListener();
    };

    try {
      const result = await window.api.aiChatStream(chatMessages, buildSystemPrompt(), streamId);

      const assistantMsg = {
        role: 'assistant',
        content: result.success ? result.content : `Error: ${result.error}`,
        timestamp: Date.now(),
      };
      const final = [...updated, assistantMsg];
      setMessages(final);
      await saveHistory(final);
    } catch (err) {
      const assistantMsg = {
        role: 'assistant',
        content: `Error: ${err.message || String(err)}`,
        timestamp: Date.now(),
      };
      const final = [...updated, assistantMsg];
      setMessages(final);
      await saveHistory(final);
    } finally {
      if (streamCleanupRef.current) {
        streamCleanupRef.current();
        streamCleanupRef.current = null;
      }
      setLoading(false);
      setStreamingContent('');
    }
  };

  const handleClear = async () => {
    setMessages([]);
    setContextAttachments([]);
    await window.api.clearAiHistory(project.id);
  };

  const handleQuickAction = (prompt) => {
    sendMessage(prompt);
  };

  const resetTextareaHeight = () => {
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
        textareaRef.current.style.overflowY = 'hidden';
      }
    }, 0);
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
            aria-label="Clear conversation"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3" role="log" aria-live="polite" aria-label="Conversation messages">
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
              className={`max-w-[80%] px-3 py-2 rounded-lg text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-accent/20 text-white'
                  : 'bg-surface-2 text-gray-200 ai-markdown'
              }`}
            >
              {msg.role === 'assistant' ? (
                <MarkdownContent content={msg.content} />
              ) : (
                <UserMessage msg={msg} />
              )}
            </div>
          </div>
        ))}

        {/* Streaming response */}
        {loading && streamingContent && (
          <div className="flex justify-start">
            <div className="max-w-[80%] px-3 py-2 rounded-lg text-xs leading-relaxed bg-surface-2 text-gray-200 ai-markdown">
              <MarkdownContent content={streamingContent} />
              <span className="inline-block w-1.5 h-3.5 bg-accent/70 ml-0.5 animate-pulse" />
            </div>
          </div>
        )}

        {/* Loading indicator when no content yet */}
        {loading && !streamingContent && (
          <div className="flex justify-start">
            <div className="bg-surface-2 text-gray-400 px-3 py-2 rounded-lg text-xs flex items-center gap-2">
              <span className="flex gap-1">
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
              </span>
              Thinking...
            </div>
          </div>
        )}
      </div>

      {/* Context attachments bar */}
      {contextAttachments.length > 0 && (
        <div className="px-4 py-1.5 border-t border-surface-3 flex flex-wrap gap-1.5">
          {contextAttachments.map((att, i) => (
            <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-2 border border-surface-3 text-[10px] text-gray-300">
              <ContextIcon type={att.type} />
              <span className="truncate max-w-[120px]">{att.label}</span>
              <button
                onClick={() => removeAttachment(i)}
                className="ml-0.5 text-gray-500 hover:text-red-400 transition"
                title="Remove"
                aria-label={`Remove ${att.label} attachment`}
              >
                x
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Context buttons + Input */}
      <div className="px-4 py-3 border-t border-surface-3 space-y-2">
        {/* Context action buttons */}
        <div className="flex gap-1.5 flex-wrap">
          <ContextButton onClick={attachGitStatus} disabled={loading} title="Attach git status">
            Git Status
          </ContextButton>
          <ContextButton onClick={attachGitDiff} disabled={loading} title="Attach git diff">
            Git Diff
          </ContextButton>
          <ContextButton onClick={attachTerminalOutput} disabled={loading} title="Attach terminal info">
            Terminal
          </ContextButton>
          <span className="text-[10px] text-gray-600 self-center ml-1">
            Type @filename to attach a file
          </span>
        </div>

        {/* Input row */}
        <div className="flex gap-2 items-end relative">
          {/* @-mention autocomplete */}
          {showAtMenu && atResults.length > 0 && (
            <div className="absolute bottom-full left-0 mb-1 w-72 bg-surface-1 border border-surface-3 rounded-lg shadow-lg overflow-hidden z-50">
              {atResults.map((filePath, idx) => (
                <button
                  key={filePath}
                  onClick={() => completeAtMention(filePath)}
                  className={`block w-full text-left px-3 py-1.5 text-[11px] truncate transition ${
                    idx === atSelectedIdx
                      ? 'bg-accent/20 text-white'
                      : 'text-gray-400 hover:bg-surface-2 hover:text-gray-200'
                  }`}
                >
                  {filePath}
                </button>
              ))}
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            aria-label="Message input"
            onKeyDown={(e) => {
              // Handle @-menu navigation
              if (showAtMenu && atResults.length > 0) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setAtSelectedIdx((prev) => Math.min(prev + 1, atResults.length - 1));
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setAtSelectedIdx((prev) => Math.max(prev - 1, 0));
                  return;
                }
                if (e.key === 'Tab' || (e.key === 'Enter' && showAtMenu)) {
                  e.preventDefault();
                  completeAtMention(atResults[atSelectedIdx]);
                  return;
                }
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setShowAtMenu(false);
                  return;
                }
              }

              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendMessage(input);
                resetTextareaHeight();
              }
            }}
            rows={1}
            placeholder="Ask something... (Shift+Enter for newline, @file to attach)"
            disabled={loading}
            className="flex-1 bg-surface-0 border border-surface-3 rounded px-3 py-2 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent disabled:opacity-50 resize-none leading-relaxed"
            style={{ maxHeight: '150px', overflowY: 'hidden' }}
          />
          <button
            onClick={() => {
              sendMessage(input);
              resetTextareaHeight();
            }}
            disabled={!input.trim() || loading}
            className="px-4 py-2 text-xs rounded bg-accent text-white hover:opacity-90 disabled:opacity-40 transition shrink-0"
            aria-label="Send message"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── User message with collapsible context ─── */

function UserMessage({ msg }) {
  const [expanded, setExpanded] = useState(false);
  const displayText = msg.displayContent || msg.content;
  const hasAttachments = msg.attachments && msg.attachments.length > 0;

  return (
    <div>
      {hasAttachments && (
        <div className="mb-1.5">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-[10px] text-accent/70 hover:text-accent transition flex items-center gap-1"
          >
            <span className="inline-block transition-transform" style={{ transform: expanded ? 'rotate(90deg)' : 'rotate(0)' }}>
              &#9654;
            </span>
            {msg.attachments.length} context attachment{msg.attachments.length > 1 ? 's' : ''}
          </button>
          {expanded && (
            <div className="mt-1 space-y-1">
              {msg.attachments.map((att, i) => (
                <span key={i} className="inline-flex items-center gap-1 mr-1.5 px-1.5 py-0.5 rounded bg-white/5 text-[10px] text-gray-400">
                  <ContextIcon type={att.type} />
                  {att.label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="whitespace-pre-wrap">{displayText}</div>
    </div>
  );
}

/* ─── Context helpers ─── */

function ContextIcon({ type }) {
  switch (type) {
    case 'git-status':
    case 'git-diff':
      return <span className="text-orange-400">&#9679;</span>;
    case 'file':
      return <span className="text-blue-400">&#9679;</span>;
    case 'terminal':
      return <span className="text-green-400">&#9679;</span>;
    default:
      return <span className="text-gray-400">&#9679;</span>;
  }
}

function ContextButton({ children, onClick, disabled, title }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="px-2 py-0.5 text-[10px] rounded border border-surface-3 text-gray-500 hover:text-gray-300 hover:border-gray-500 disabled:opacity-40 transition"
    >
      {children}
    </button>
  );
}

/* ─── Markdown rendering ─── */

function MarkdownContent({ content }) {
  const html = markdownToHtml(content);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function markdownToHtml(md) {
  if (!md) return '';

  // Normalize line endings
  let text = md.replace(/\r\n/g, '\n');

  // Process fenced code blocks first
  const codeBlocks = [];
  text = text.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    const langClass = lang ? ` class="language-${escapeHtml(lang)}"` : '';
    const langLabel = lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : '';
    codeBlocks.push(
      `<div class="code-block-wrapper">${langLabel}<button class="code-copy-btn" onclick="(function(btn){var code=btn.parentElement.querySelector('code');navigator.clipboard.writeText(code.textContent);btn.textContent='Copied!';setTimeout(function(){btn.textContent='Copy'},1500)})(this)">Copy</button><pre><code${langClass}>${escapeHtml(code.trimEnd())}</code></pre></div>`
    );
    return `\x00CODEBLOCK${idx}\x00`;
  });

  // Process inline code (protect from further processing)
  const inlineCodes = [];
  text = text.replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = inlineCodes.length;
    inlineCodes.push(`<code class="inline-code">${escapeHtml(code)}</code>`);
    return `\x00INLINE${idx}\x00`;
  });

  // Split into paragraphs by double newlines
  const blocks = text.split(/\n\n+/);
  const htmlBlocks = blocks.map((block) => {
    block = block.trim();
    if (!block) return '';

    // Check for code block placeholder
    if (/^\x00CODEBLOCK\d+\x00$/.test(block)) {
      const idx = parseInt(block.match(/\d+/)[0]);
      return codeBlocks[idx];
    }

    // Headers
    if (/^#{1,6}\s/.test(block)) {
      const match = block.match(/^(#{1,6})\s+(.*)/);
      if (match) {
        const level = match[1].length;
        return `<h${level}>${inlineFormat(match[2])}</h${level}>`;
      }
    }

    // Unordered list
    if (/^[\s]*[-*+]\s/m.test(block)) {
      const items = block.split(/\n/).filter(Boolean);
      const listItems = items.map((item) => {
        const content = item.replace(/^[\s]*[-*+]\s+/, '');
        return `<li>${inlineFormat(content)}</li>`;
      }).join('');
      return `<ul>${listItems}</ul>`;
    }

    // Ordered list
    if (/^[\s]*\d+\.\s/m.test(block)) {
      const items = block.split(/\n/).filter(Boolean);
      const listItems = items.map((item) => {
        const content = item.replace(/^[\s]*\d+\.\s+/, '');
        return `<li>${inlineFormat(content)}</li>`;
      }).join('');
      return `<ol>${listItems}</ol>`;
    }

    // Blockquote
    if (/^>\s/.test(block)) {
      const content = block.replace(/^>\s?/gm, '');
      return `<blockquote>${inlineFormat(content)}</blockquote>`;
    }

    // Horizontal rule
    if (/^[-*_]{3,}$/.test(block)) {
      return '<hr />';
    }

    // Regular paragraph - handle line breaks within
    const lines = block.split('\n').map((l) => inlineFormat(l)).join('<br/>');
    return `<p>${lines}</p>`;
  });

  let result = htmlBlocks.filter(Boolean).join('');

  // Restore code block placeholders that might be inline
  result = result.replace(/\x00CODEBLOCK(\d+)\x00/g, (_, idx) => codeBlocks[parseInt(idx)]);

  // Restore inline code placeholders
  result = result.replace(/\x00INLINE(\d+)\x00/g, (_, idx) => inlineCodes[parseInt(idx)]);

  return result;
}

function inlineFormat(text) {
  // Bold+italic
  text = text.replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold
  text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__(.*?)__/g, '<strong>$1</strong>');
  // Italic
  text = text.replace(/\*(.*?)\*/g, '<em>$1</em>');
  text = text.replace(/_(.*?)_/g, '<em>$1</em>');
  // Strikethrough
  text = text.replace(/~~(.*?)~~/g, '<del>$1</del>');
  // Links
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

  return text;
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
