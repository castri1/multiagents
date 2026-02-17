import React, { useState, useEffect, useCallback } from 'react';
import TerminalPanel from './TerminalPanel';
import GitPanel from './GitPanel';
import FilesPanel from './FilesPanel';
import KanbanBoard from './KanbanBoard';
import ProcessMonitor from './ProcessMonitor';
import SmartSuggestions from './SmartSuggestions';
import DockerPanel from './DockerPanel';
import QuickLaunch from './QuickLaunch';
import CommandHistory from './CommandHistory';
import ProjectNotes from './ProjectNotes';
import AIAssistant from './AIAssistant';
import AISettingsModal from './AISettingsModal';
import SettingsModal from './SettingsModal';
import KubernetesPanel from './KubernetesPanel';
import SshManager from './SshManager';
import SnippetsLibrary from './SnippetsLibrary';
import PullRequestPanel from './PullRequestPanel';
import ActivityTimeline from './ActivityTimeline';
import TestRunner from './TestRunner';
import CiCdPanel from './CiCdPanel';
import ApiClient from './ApiClient';
import PortManager from './PortManager';
import PerformancePanel from './PerformancePanel';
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
  Kubernetes: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <circle cx="12" cy="12" r="4"></circle>
      <line x1="12" y1="2" x2="12" y2="8"></line>
      <line x1="12" y1="16" x2="12" y2="22"></line>
      <line x1="2" y1="12" x2="8" y2="12"></line>
      <line x1="16" y1="12" x2="22" y2="12"></line>
      <line x1="4.93" y1="4.93" x2="8.46" y2="8.46"></line>
      <line x1="15.54" y1="15.54" x2="19.07" y2="19.07"></line>
    </svg>
  ),
  Ssh: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="6" width="20" height="12" rx="2"></rect>
      <path d="M6 10l2 2-2 2"></path>
      <line x1="10" y1="14" x2="14" y2="14"></line>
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
  Snippets: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="16 18 22 12 16 6"></polyline>
      <polyline points="8 6 2 12 8 18"></polyline>
    </svg>
  ),
  PullRequest: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="18" cy="18" r="3"></circle>
      <circle cx="6" cy="6" r="3"></circle>
      <path d="M13 6h3a2 2 0 0 1 2 2v7"></path>
      <line x1="6" y1="9" x2="6" y2="21"></line>
    </svg>
  ),
  Activity: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10"></circle>
      <polyline points="12 6 12 12 16 14"></polyline>
    </svg>
  ),
  TestRunner: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
    </svg>
  ),
  CiCd: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="16 3 21 3 21 8"></polyline>
      <line x1="4" y1="20" x2="21" y2="3"></line>
      <polyline points="21 16 21 21 16 21"></polyline>
      <line x1="15" y1="15" x2="21" y2="21"></line>
      <line x1="4" y1="4" x2="9" y2="9"></line>
    </svg>
  ),
  Api: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
    </svg>
  ),
  Ports: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83"></path>
      <circle cx="12" cy="12" r="3"></circle>
    </svg>
  ),
  Performance: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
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
  { id: 'pullrequests', label: 'Pull Requests', Icon: Icon.PullRequest, description: 'GitHub/GitLab pull requests' },
  { id: 'cicd', label: 'CI/CD', Icon: Icon.CiCd, description: 'CI/CD pipeline status' },
  { id: 'ssh', label: 'SSH', Icon: Icon.Ssh, description: 'SSH connection manager' },
  { id: 'docker', label: 'Docker', Icon: Icon.Docker, description: 'Container management' },
  { id: 'kubernetes', label: 'Kubernetes', Icon: Icon.Kubernetes, description: 'K8s logs & pod management' },
  { id: 'tests', label: 'Tests', Icon: Icon.TestRunner, description: 'Test runner & results' },
  { id: 'ports', label: 'Ports', Icon: Icon.Ports, description: 'Port forwarding manager' },
  { id: 'performance', label: 'Performance', Icon: Icon.Performance, description: 'CPU, memory & network metrics' },
  { id: 'processes', label: 'Processes', Icon: Icon.Processes, description: 'Process monitor' },
  { id: 'suggest', label: 'Suggestions', Icon: Icon.Suggest, description: 'Smart command suggestions' },
  { id: 'ai', label: 'AI Assistant', Icon: Icon.AI, description: 'AI assistant & chat' },
  { id: 'snippets', label: 'Snippets', Icon: Icon.Snippets, description: 'Command snippets library' },
  { id: 'apiclient', label: 'API Client', Icon: Icon.Api, description: 'REST API client & request tester' },
  { id: 'activity', label: 'Activity', Icon: Icon.Activity, description: 'Activity timeline & history' },
  { id: 'notes', label: 'Notes', Icon: Icon.Files, description: 'Project notes & documentation' },
];

export default function ProjectView({ project, activeTab: activeTabProp, onSetActiveTab: onSetActiveTabProp }) {
  const [localActiveTab, setLocalActiveTab] = useState('terminal');
  const [showAISettings, setShowAISettings] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSecondaryTools, setShowSecondaryTools] = useState(false);
  const activeTab = activeTabProp || localActiveTab;
  const setActiveTab = onSetActiveTabProp || setLocalActiveTab;
  const { createTerminal, getProjectState, revision } = useTerminalState();

  // Task 19: Badge counts
  const [gitChangeCount, setGitChangeCount] = useState(0);
  const [pendingTaskCount, setPendingTaskCount] = useState(0);
  const [terminalActivity, setTerminalActivity] = useState(false);

  // Task 19: Fetch git change count periodically
  useEffect(() => {
    if (!project?.path) return;
    const fetchGitCount = async () => {
      try {
        const result = await window.api.gitStatus(project.path);
        if (result.isRepo && result.files) {
          setGitChangeCount(result.files.length);
        } else {
          setGitChangeCount(0);
        }
      } catch { setGitChangeCount(0); }
    };
    fetchGitCount();
    const interval = setInterval(fetchGitCount, 5000);
    return () => clearInterval(interval);
  }, [project?.path]);

  // Task 19: Fetch pending task count periodically
  useEffect(() => {
    if (!project?.path) return;
    const fetchTaskCount = async () => {
      try {
        const tasks = await window.api.kanbanGetTasks(project.path);
        if (Array.isArray(tasks)) {
          setPendingTaskCount(tasks.filter((t) => t.state === 'pending' || t.state === 'in-progress').length);
        } else {
          setPendingTaskCount(0);
        }
      } catch { setPendingTaskCount(0); }
    };
    fetchTaskCount();
    const interval = setInterval(fetchTaskCount, 5000);
    // Also listen for kanban updates
    const cleanup = window.api.onKanbanUpdate?.(({ tasks }) => {
      if (Array.isArray(tasks)) {
        setPendingTaskCount(tasks.filter((t) => t.state === 'pending' || t.state === 'in-progress').length);
      }
    });
    return () => {
      clearInterval(interval);
      cleanup?.();
    };
  }, [project?.path]);

  // Task 19: Terminal activity detection — set activity when terminal output arrives while not on terminal tab
  useEffect(() => {
    if (activeTab === 'terminal') {
      setTerminalActivity(false);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!project?.id) return;
    const state = getProjectState(project.id);
    if (!state?.terminals?.length) return;
    const cleanups = state.terminals.map((t) => {
      return window.api.onPtyData(t.id, () => {
        if (activeTab !== 'terminal') {
          setTerminalActivity(true);
        }
      });
    });
    return () => cleanups.forEach((c) => c?.());
  }, [project?.id, revision, activeTab]);

  // Build badge map for tabs
  const tabBadges = {
    terminal: terminalActivity ? -1 : 0, // -1 = dot indicator
    git: gitChangeCount,
    board: pendingTaskCount,
  };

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
      // Cmd/Ctrl+Shift+S to open/toggle snippets library (Task 79)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'S') {
        e.preventDefault();
        setActiveTab((prev) => prev === 'snippets' ? 'terminal' : 'snippets');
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

  const handleSshConnect = (command, name) => {
    setActiveTab('terminal');
    createTerminal(project.id, project.path, name || 'SSH', command);
  };

  // Snippets: insert command text into the active terminal's pty
  const handleSnippetInsert = useCallback((command) => {
    const state = getProjectState(project.id);
    const focusedTermId = state.grid.panes[state.grid.focusedPaneIndex];
    if (focusedTermId) {
      window.api.writePty(focusedTermId, command);
      setActiveTab('terminal');
    }
  }, [project.id, getProjectState]);

  // Snippets: run command in a new terminal
  const handleSnippetRun = useCallback((command, name) => {
    setActiveTab('terminal');
    createTerminal(project.id, project.path, name || command.split(' ')[0], command);
  }, [project.id, project.path, createTerminal]);

  const isSecondaryActive = SECONDARY_TABS.some(t => t.id === activeTab);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Project header + quick launch + settings */}
      <div className="flex items-center px-4 py-2 bg-surface-1 border-b border-surface-3 gap-4">
        <div className="flex-1 min-w-0">
          <h2 className="text-sm font-semibold truncate">{project.name}</h2>
          <p className="text-xs text-gray-500 truncate">{project.path}</p>
        </div>
        <QuickLaunch onLaunch={handleQuickLaunch} project={project} />
        <div className="w-px h-4 bg-surface-3 mx-1" />
        <CommandHistory project={project} onRunCommand={handleRunSuggestion} />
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

      {/* Primary Tab Bar - Core Workflow */}
      <div className="flex items-center bg-surface-1 border-b border-surface-3 px-2">
        <div className="flex flex-1" role="tablist" aria-label="Project tabs">
          {PRIMARY_TABS.map((tab) => {
            const IconComponent = tab.Icon;
            const badge = tabBadges[tab.id] || 0;
            return (
              <Tooltip key={tab.id} text={tab.description}>
                <button
                  type="button"
                  role="tab"
                  id={`tab-${tab.id}`}
                  aria-selected={activeTab === tab.id}
                  aria-controls={`tabpanel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative px-4 py-2.5 text-xs font-medium whitespace-nowrap transition border-b-2 flex items-center gap-2 ${
                    activeTab === tab.id
                      ? 'border-accent text-white'
                      : 'border-transparent text-gray-400 hover:text-gray-200'
                  }`}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  onKeyDown={(e) => {
                    const tabs = PRIMARY_TABS;
                    const idx = tabs.findIndex((t) => t.id === tab.id);
                    if (e.key === 'ArrowRight') {
                      e.preventDefault();
                      const next = tabs[(idx + 1) % tabs.length];
                      setActiveTab(next.id);
                      document.getElementById(`tab-${next.id}`)?.focus();
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
                      setActiveTab(prev.id);
                      document.getElementById(`tab-${prev.id}`)?.focus();
                    }
                  }}
                >
                  <IconComponent />
                  {tab.label}
                  {badge > 0 && (
                    <span className="absolute -top-0.5 left-[calc(100%-18px)] min-w-[16px] h-[16px] flex items-center justify-center rounded-full bg-accent text-white text-[9px] font-bold leading-none px-1">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                  {badge === -1 && (
                    <span className="absolute top-1 left-[calc(100%-10px)] w-2 h-2 rounded-full bg-green-400" title="New activity" />
                  )}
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
              <div className="absolute right-0 top-full mt-1 w-52 bg-surface-1 border border-surface-3 rounded shadow-lg z-50 py-1" role="menu" aria-label="Tools and settings">
                <div className="px-3 py-1.5 text-[10px] font-semibold text-gray-500 uppercase tracking-wider border-b border-surface-3" aria-hidden="true">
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
      <div
        className={`flex-1 min-h-0 ${activeTab === 'terminal' ? 'overflow-hidden' : 'overflow-auto'}`}
        role="tabpanel"
        id={`tabpanel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
        tabIndex={0}
      >
        {activeTab === 'terminal' && <TerminalPanel project={project} />}
        {activeTab === 'files' && <FilesPanel project={project} />}
        {activeTab === 'git' && <GitPanel project={project} />}
        {activeTab === 'board' && <KanbanBoard project={project} onSwitchToTerminal={() => setActiveTab('terminal')} />}
        {activeTab === 'ssh' && <SshManager project={project} onConnect={handleSshConnect} />}
        {activeTab === 'docker' && <DockerPanel project={project} />}
        {activeTab === 'kubernetes' && <KubernetesPanel />}
        {activeTab === 'processes' && <ProcessMonitor terminals={getProjectState(project.id).terminals} />}
        {activeTab === 'suggest' && <SmartSuggestions project={project} onRunCommand={handleRunSuggestion} />}
        {activeTab === 'ai' && <AIAssistant project={project} onOpenSettings={() => setShowAISettings(true)} />}
        {activeTab === 'snippets' && (
          <SnippetsLibrary
            project={project}
            onInsertCommand={handleSnippetInsert}
            onRunCommand={handleSnippetRun}
          />
        )}
        {activeTab === 'notes' && <ProjectNotes project={project} />}
        {activeTab === 'pullrequests' && <PullRequestPanel project={project} />}
        {activeTab === 'cicd' && <CiCdPanel project={project} />}
        {activeTab === 'activity' && <ActivityTimeline project={project} />}
        {activeTab === 'tests' && <TestRunner project={project} />}
        {activeTab === 'apiclient' && <ApiClient project={project} />}
        {activeTab === 'ports' && <PortManager project={project} />}
        {activeTab === 'performance' && <PerformancePanel />}
      </div>

      {showAISettings && <AISettingsModal onClose={() => setShowAISettings(false)} />}
      {showSettings && <SettingsModal project={project} onClose={() => setShowSettings(false)} />}
    </div>
  );
}
