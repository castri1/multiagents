import React, { useState } from 'react';
import BookmarksManager from './BookmarksManager';

const TOOLS = [
  { name: 'Claude Code', command: 'claude', color: 'bg-orange-600' },
  { name: 'Gemini CLI', command: 'gemini', color: 'bg-blue-600' },
  { name: 'VS Code', command: 'code .', color: 'bg-indigo-600', noTab: true },
];

export default function QuickLaunch({ onLaunch, project }) {
  const [showCustom, setShowCustom] = useState(false);
  const [customCmd, setCustomCmd] = useState('');

  const handleCustomSubmit = (e) => {
    e.preventDefault();
    if (customCmd.trim()) {
      onLaunch(customCmd.trim(), customCmd.trim());
      setCustomCmd('');
      setShowCustom(false);
    }
  };

  return (
    <div className="flex items-center gap-1.5 no-drag">
      {TOOLS.map((tool) => (
        <button
          key={tool.name}
          onClick={() => {
            if (tool.noTab) {
              // Run command without creating a tab (e.g., VS Code)
              window.api.createPty({
                id: `quick-${Date.now()}`,
                cwd: null, // will use project cwd from parent
                command: tool.command,
              });
            } else {
              onLaunch(tool.command, tool.name);
            }
          }}
          className={`${tool.color} px-2.5 py-1 rounded text-xs font-medium text-white hover:opacity-80 transition`}
        >
          {tool.name}
        </button>
      ))}

      {showCustom ? (
        <form onSubmit={handleCustomSubmit} className="flex items-center gap-1">
          <input
            type="text"
            value={customCmd}
            onChange={(e) => setCustomCmd(e.target.value)}
            placeholder="command..."
            className="w-32 px-2 py-1 bg-surface-0 border border-surface-3 rounded text-xs text-white placeholder-gray-600 focus:outline-none focus:border-accent"
            autoFocus
            onBlur={() => {
              if (!customCmd) setShowCustom(false);
            }}
          />
          <button type="submit" className="text-xs text-accent hover:text-accent-hover">
            Run
          </button>
        </form>
      ) : (
        <button
          onClick={() => setShowCustom(true)}
          className="px-2.5 py-1 rounded text-xs font-medium text-gray-400 border border-surface-3 hover:text-white hover:border-gray-500 transition"
        >
          Custom...
        </button>
      )}

      <div className="w-px h-4 bg-surface-3 mx-1" />

      <BookmarksManager project={project} onRunCommand={(cmd) => onLaunch(cmd, cmd.split(' ')[0])} />
    </div>
  );
}
