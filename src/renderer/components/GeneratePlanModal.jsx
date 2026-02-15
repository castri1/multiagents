import React, { useState, useEffect, useRef } from 'react';

const AGENTS = [
  { id: 'claude', label: 'Claude Code', command: 'claude -p' },
  { id: 'gemini', label: 'Gemini CLI', command: 'gemini' },
  { id: 'opencode', label: 'OpenCode', command: 'opencode' },
  { id: 'custom', label: 'Custom', command: '' },
];

export default function GeneratePlanModal({ onGenerate, onClose }) {
  const [agentId, setAgentId] = useState('claude');
  const [customCommand, setCustomCommand] = useState('');
  const [description, setDescription] = useState('');
  const backdropRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    textareaRef.current?.focus();
    const handler = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const handleBackdropClick = (e) => {
    if (e.target === backdropRef.current) onClose();
  };

  const selectedAgent = AGENTS.find((a) => a.id === agentId);
  const command = agentId === 'custom' ? customCommand.trim() : selectedAgent.command;
  const canGenerate = description.trim() && command;

  const handleSubmit = () => {
    if (!canGenerate) return;
    onGenerate({ agentId, command, description: description.trim() });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && canGenerate) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const inputClass =
    'w-full bg-surface-2 border border-surface-3 rounded px-3 py-1.5 text-sm text-white focus:outline-none focus:border-accent';
  const labelClass = 'block text-xs font-medium text-gray-400 mb-1';

  return (
    <div
      ref={backdropRef}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
    >
      <div className="bg-surface-1 border border-surface-3 rounded-lg shadow-2xl w-full max-w-lg flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-surface-3">
          <h2 className="text-sm font-semibold text-white">Generate Plan</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-300 transition text-lg leading-none"
          >
            &times;
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {/* Agent selector */}
          <div>
            <label className={labelClass}>Agent</label>
            <select
              className={inputClass}
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
            >
              {AGENTS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>

          {/* Custom command input */}
          {agentId === 'custom' && (
            <div>
              <label className={labelClass}>Command (prompt piped to stdin)</label>
              <input
                className={inputClass}
                value={customCommand}
                onChange={(e) => setCustomCommand(e.target.value)}
                placeholder="e.g. my-agent --stdin"
              />
            </div>
          )}

          {/* Description */}
          <div>
            <label className={labelClass}>What do you want to build?</label>
            <textarea
              ref={textareaRef}
              className={inputClass + ' resize-none'}
              rows={6}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe the feature, refactor, or goal. The agent will explore the codebase and create tasks on the board."
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-4 py-3 border-t border-surface-3">
          <button
            onClick={onClose}
            className="px-3 py-1.5 text-sm text-gray-400 hover:text-gray-200 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!canGenerate}
            className="px-4 py-1.5 text-sm bg-accent text-white rounded hover:opacity-90 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Generate
          </button>
        </div>
      </div>
    </div>
  );
}
