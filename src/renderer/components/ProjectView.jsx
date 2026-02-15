import React, { useState, useEffect } from 'react';
import TerminalPanel from './TerminalPanel';
import GitPanel from './GitPanel';
import FilesPanel from './FilesPanel';
import KanbanBoard from './KanbanBoard';
import ProcessMonitor from './ProcessMonitor';
import SmartSuggestions from './SmartSuggestions';
import DockerPanel from './DockerPanel';
import QuickLaunch from './QuickLaunch';
import AIAssistant from './AIAssistant';
import AISettingsModal from './AISettingsModal';
import SettingsModal from './SettingsModal';
import { useTerminalState } from '../contexts/TerminalStateContext';

// SVG Icon components
const Icon = {
  Terminal: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="4 17 10 11 4 5"></polyline>
      <line x1="12" y1="19" x2="20" y2="19"></line>
    </svg>
  ),
  Files: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
      <polyline points="14 2 14 8 20 8"></polyline>
    </svg>
  ),
  Git: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="6" r="3"></circle>
      <circle cx="6" cy="18" r="3"></circle>
      <line x1="6" y1="9" x2="6" y2="15"></line>
      <line x1="9" y1="6" x2="17" y2="6"></line>
      <line x1="9" y1="18" x2="17" y2="18"></line>
    </svg>
  ),
  Board: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="9"></rect>
      <rect x="14" y="3" width="7" height="5"></rect>
      <rect x="14" y="12" width="7" height="9"></rect>
      <rect x="3" y="16" width="7" height="5"></rect>
    </svg>
  ),
  Docker: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="9" width="3" height="3"></rect>
      <rect x="6" y="9" width="3" height="3"></rect>
      <rect x="10" y="9" width="3" height="3"></rect>
      <rect x="6" y="5" width="3" height="3"></rect>
      <path d="M14 12h3a3 3 0 0 0 3-3V6h-3v3h-3V6h-3v3H9V6H6v3a3 3 0 0 0 3 3h5z"></path>
    </svg>
  ),
  Processes: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <circle cx="12" cy="12" r="4"></circle>
      <line x1="4.93" y1="4.93" x2="9.17" y2="9.17"></line>
      <line x1="14.83" y1="14.83" x2="19.07" y2="19.07"></line>
      <line x1="14.83" y1="9.17" x2="19.07" y2="4.93"></line>
      <line x1="4.93" y1="19.07" x2="9.17" y2="14.83"></line>
    </svg>
  ),
  Suggest: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"></path>
    </svg>
  ),
  Env: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"></path>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
    </svg>
  ),
  Profiles: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect>
      <line x1="4" y1="9" x2="20" y2="9"></line>
      <line x1="9" y1="4" x2="9" y2="20"></line>
    </svg>
  ),
  Shortcuts: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="4" width="20" height="16" rx="2"></rect>
      <path d="M6 8h.01"></path>
      <path d="M10 8h.01"></path>
      <path d="M14 8h.01"></path>
      <path d="M18 8h.01"></path>
      <path d="M6 12h.01"></path>
      <path d="M10 12h.01"></path>
      <path d="M14 12h.01"></path>
      <path d="M18 12h.01"></path>
      <path d="M6 16h.01"></path>
      <path d="M10 16h.01"></path>
      <path d="M14 16h.01"></path>
      <path d="M18 16h.01"></path>
    </svg>
  ),
  AI: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"></circle>
      <circle cx="12" cy="4" r="2"></circle>
      <circle cx="20" cy="12" r="2"></circle>
      <circle cx="12" cy="20" r="2"></circle>
      <circle cx="4" cy="12" r="2"></circle>
      <line x1="12" y1="6" x2="12" y2="9"></line>
      <line x1="18" y1="12" x2="15" y2="12"></line>
      <line x1="12" y1="15" x2="12" y2="18"></line>
      <line x1="9" y1="12" x2="6" y2="12"></line>
    </svg>
  ),
  Tools: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"></circle>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
    </svg>
  ),
  Settings: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3"></circle>
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
    </svg>
  ),
};

// Tooltip component
function Tooltip({ text, children }) {
  const [show, setShow] = useState(false);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const handleMouseEnter = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setPosition({
      x: rect.left + rect.width / 2,
      y: rect.bottom + 8,
    });
    setShow(true);
  };

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      {show && (
        <div
          className="fixed z-50 px-2 py-1 text-xs text-white bg-surface-2 border border-surface-3 rounded shadow-lg whitespace-nowrap pointer-events-none"
          style={{
            left: `${position.x}px`,
            top: `${position.y}px`,
            transform: 'translateX(-50%)',
          }}
        >
          {text}
          <div
            className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-surface-2 border-l border-t border-surface-3 rotate-45"
          />
        </div>
      )}
    </div>
  );
}

// Primary tabs - core workflow (≤5 items)
const PRIMARY_TABS = [
  { id: 'terminal', label: 'Terminal', Icon: Icon.Terminal, description: 'Terminal workspace' },
  { id: 'files', label: 'Files', Icon: Icon.Files, description: 'File browser & editor' },
  { id: 'git', label: 'Git', Icon: Icon.Git, description: 'Version control' },
  { id: 'board', label: 'Tasks', Icon: Icon.Board, description: 'Kanban task board' },
];

// Secondary tools - accessed via icon toolbar (workflow tools only)
const SECONDARY_TABS = [
  { id: 'docker', label: 'Docker', Icon: Icon.Docker, description: 'Container management' },
  { id: 'processes', label: 'Processes', Icon: Icon.Processes, description: 'Process monitor' },
  { id: 'suggest', label: 'Suggestions', Icon: Icon.Suggest, description: 'Smart command suggestions' },
  { id: 'ai', label: 'AI Assistant', Icon: Icon.AI, description: 'AI assistant & chat' },
];

export default function ProjectView({ project, activeTab: activeTabProp, onSetActiveTab: onSetActiveTabProp }) {
  const [localActiveTab, setLocalActiveTab] = useState('terminal');
  const [showAISettings, setShowAISettings] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSecondaryTools, setShowSecondaryTools] = useState(false);
  const activeTab = activeTabProp || localActiveTab;
  const setActiveTab = onSetActiveTabProp || setLocalActiveTab;
  const { createTerminal, getProjectState, revision } = useTerminalState();

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '`') {
        e.preventDefault();
        setActiveTab((prev) => {
          const idx = PRIMARY_TABS.findIndex((t) => t.id === prev);
          return PRIMARY_TABS[(idx + 1) % PRIMARY_TABS.length].id;
        });
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleQuickLaunch = (command, name) => {
    setActiveTab('terminal');
    createTerminal(project.id, project.path, name, command);
  };

  const handleRunSuggestion = (command, name) => {
    setActiveTab('terminal');
    createTerminal(project.id, project.path, name || command.split(' ')[0], command);
  };

  const isSecondaryActive = SECONDARY_TABS.some(t => t.id === activeTab);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Project header + quick launch + settings */}
      <div className="flex items-center px-4 py-2 bg-surface-1 border-b border-surface-3 gap-4">
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-semibold truncate">{project.name}</h2>
          <p className="text-xs text-gray-500 truncate">{project.path}</p>
        </div>
        <QuickLaunch onLaunch={handleQuickLaunch} />
        <Tooltip text="Settings">
          <button
            type="button"
            onClick={() => setShowSettings(true)}
            className="p-2 text-gray-400 hover:text-white transition rounded hover:bg-surface-2"
          >
            <Icon.Settings />
          </button>
        </Tooltip>
      </div>

      {/* Primary Tab Bar - Core Workflow (≤5 items) */}
      <div className="flex items-center bg-surface-1 border-b border-surface-3 px-2">
        <div className="flex flex-1">
          {PRIMARY_TABS.map((tab) => {
            const IconComponent = tab.Icon;
            return (
              <Tooltip key={tab.id} text={tab.description}>
                <button
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap transition border-b-2 flex items-center gap-2 ${
                    activeTab === tab.id
                      ? 'border-accent text-white'
                      : 'border-transparent text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <IconComponent />
                  {tab.label}
                </button>
              </Tooltip>
            );
          })}
        </div>

        {/* Secondary Tools Toggle */}
        <div className="relative">
          <Tooltip text="Tools & Settings">
            <button
              type="button"
              onClick={() => setShowSecondaryTools(!showSecondaryTools)}
              className={`px-3 py-2.5 text-xs flex items-center gap-1 transition border-b-2 ${
                isSecondaryActive || showSecondaryTools
                  ? 'border-accent/50 text-gray-200'
                  : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}
            >
              <Icon.Tools />
              <span className="text-[10px]">▼</span>
            </button>
          </Tooltip>

          {/* Secondary Tools Dropdown */}
          {showSecondaryTools && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setShowSecondaryTools(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setShowSecondaryTools(false);
                }}
                role="button"
                tabIndex={-1}
                aria-label="Close tools menu"
              />
              <div className="absolute right-0 top-full mt-1 w-52 bg-surface-1 border border-surface-3 rounded shadow-lg z-50 py-1">
                <div className="px-3 py-1.5 text-[10px] font-semibold text-gray-500 uppercase tracking-wider border-b border-surface-3">
                  Tools & Settings
                </div>
                {SECONDARY_TABS.map((tab) => {
                  const IconComponent = tab.Icon;
                  return (
                    <Tooltip key={tab.id} text={tab.description}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab(tab.id);
                          setShowSecondaryTools(false);
                        }}
                        className={`w-full px-3 py-2 text-xs text-left flex items-center gap-3 transition ${
                          activeTab === tab.id
                            ? 'bg-accent/20 text-white'
                            : 'text-gray-400 hover:bg-surface-2 hover:text-gray-200'
                        }`}
                      >
                        <span className="w-4 flex justify-center">
                          <IconComponent />
                        </span>
                        {tab.label}
                      </button>
                    </Tooltip>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-auto">
        {activeTab === 'terminal' && <TerminalPanel project={project} />}
        {activeTab === 'files' && <FilesPanel project={project} />}
        {activeTab === 'git' && <GitPanel project={project} />}
        {activeTab === 'board' && <KanbanBoard project={project} onSwitchToTerminal={() => setActiveTab('terminal')} />}
        {activeTab === 'docker' && <DockerPanel project={project} />}
        {activeTab === 'processes' && <ProcessMonitor terminals={getProjectState(project.id).terminals} />}
        {activeTab === 'suggest' && <SmartSuggestions project={project} onRunCommand={handleRunSuggestion} />}
        {activeTab === 'ai' && <AIAssistant project={project} onOpenSettings={() => setShowAISettings(true)} />}
      </div>

      {showAISettings && <AISettingsModal onClose={() => setShowAISettings(false)} />}
      {showSettings && <SettingsModal project={project} onClose={() => setShowSettings(false)} />}
    </div>
  );
}
