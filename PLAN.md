# Multiconsole Enhancement Plan

This document outlines a comprehensive roadmap for improving the Multiconsole terminal workspace application.

## Overview

Multiconsole is a multi-project terminal workspace with AI tool integration built on Electron, React, and node-pty. This plan prioritizes features that provide the most immediate value to daily development workflows.

---

## Phase 1: Core Workflow Improvements (Priority: High)

### 1.1 Session Persistence & Restoration

**Problem**: Currently, all terminal state is lost when the app closes.

**Solution**:
- Save terminal session state to `electron-store` on app quit
- Persist: scrollback buffer (last N lines), current working directory, running process info, pane layouts per project
- Restore sessions on app launch with option to resume previous workspace
- Handle process restoration: attempt to respawn terminals in saved cwd with saved commands

**Technical Approach**:
- Extend `project-store.js` to save `terminalStates` key with project mapping
- Modify `useProjectTerminals.js` to serialize/deserialize state
- Add app lifecycle handlers in `index.js` for graceful state saving

**Files to Modify**:
- `src/main/project-store.js`
- `src/renderer/hooks/useProjectTerminals.js`
- `src/main/index.js`

**Estimated Effort**: 3-4 days

---

### 1.2 Terminal Search Functionality

**Problem**: Users cannot search through terminal output, making it hard to find information in long logs.

**Solution**:
- Implement find-in-terminal using xterm.js search addon (`@xterm/addon-search`)
- Add keyboard shortcut (Cmd/Ctrl+F) to open search box
- Support regex search and case sensitivity toggle
- Visual highlights of search results in terminal

**Technical Approach**:
- Install `@xterm/addon-search` package
- Modify `useTerminal.js` to load search addon
- Create `TerminalSearchBar` component overlay in `TerminalTab.jsx`
- Add search state management to terminal context

**Files to Modify**:
- `package.json` (add dependency)
- `src/renderer/hooks/useTerminal.js`
- `src/renderer/components/TerminalTab.jsx`
- `src/renderer/components/TerminalPanel.jsx`

**Estimated Effort**: 2-3 days

---

### 1.3 Command Palette

**Problem**: Discovering features and navigating between projects requires multiple clicks.

**Solution**:
- Global command palette (Cmd/Ctrl+Shift+P)
- Fuzzy search across: projects, terminal commands, recent commands, quick launch tools
- Recent commands history across all terminals
- Command suggestions based on context

**Technical Approach**:
- Create new `CommandPalette` component using `cmdk` library or custom implementation
- Add command registry system in renderer process
- Track command history in `electron-store`
- Keyboard shortcut registration in `App.jsx`

**Files to Create/Modify**:
- `src/renderer/components/CommandPalette.jsx` (new)
- `src/renderer/App.jsx`
- `src/main/project-store.js` (add command history)

**Estimated Effort**: 4-5 days

---

## Phase 2: Enhanced Git Integration (Priority: High)

### 2.1 Read/Write Git Operations

**Problem**: Git panel is currently read-only, requiring users to switch to terminal for common operations.

**Solution**:
- Stage/unstage individual files or all changes
- Commit with message input and validation
- Push/pull to remote with status feedback
- Discard changes with confirmation
- View staged vs unstaged changes separately

**Technical Approach**:
- Extend `git-manager.js` with write operations
- Add IPC handlers for `git:stage`, `git:unstage`, `git:commit`, `git:push`, `git:pull`
- Modify `GitPanel.jsx` to add action buttons per file
- Create commit message input modal
- Show progress indicators during operations

**Files to Modify**:
- `src/main/git-manager.js`
- `src/main/ipc-handlers.js`
- `src/renderer/components/GitPanel.jsx`
- `src/preload/preload.js`

**Estimated Effort**: 5-6 days

---

### 2.2 Branch Management

**Problem**: No way to view or switch branches in the UI.

**Solution**:
- Branch list with visual indicators (current, remote tracking)
- Create new branch from current or selected commit
- Switch branches with uncommitted change warnings
- Delete local branches
- Show branch ahead/behind counts

**Technical Approach**:
- Add branch operations to `git-manager.js`
- Create `BranchSelector` component in Git panel
- Add branch context menu with operations
- Handle git checkout conflicts gracefully

**Files to Create/Modify**:
- `src/main/git-manager.js` (add branch functions)
- `src/renderer/components/BranchSelector.jsx` (new)
- `src/renderer/components/GitPanel.jsx`

**Estimated Effort**: 3-4 days

---

### 2.3 Interactive Git Diff & Merge Tools

**Problem**: Basic diff viewer with no interaction capabilities.

**Solution**:
- Side-by-side diff view option
- Line-by-line staging (git add -p equivalent)
- Click to stage/unstage specific hunks
- Syntax highlighting in diffs
- Handle image diffs

**Technical Approach**:
- Extend diff rendering with syntax highlighting library
- Create hunk-based staging interface
- Add IPC handlers for patch operations
- Use `git apply` with patches for granular staging

**Files to Modify**:
- `src/renderer/components/GitPanel.jsx` (diff viewer enhancement)
- `src/main/git-manager.js`

**Estimated Effort**: 4-5 days

---

## Phase 3: File Explorer Panel (Priority: Medium)

### 3.1 Project File Tree

**Problem**: No visual file browser for projects outside of git-tracked files.

**Solution**:
- Collapsible file tree sidebar per project
- Show file icons based on extension
- Indicate git status on files (modified, untracked, ignored)
- Breadcrumb navigation
- Quick file preview on click

**Technical Approach**:
- Create `FileExplorer` component using `react-arborist` or custom tree
- Add IPC handlers for filesystem operations
- Watch filesystem for changes using `fs.watch` or `chokidar`
- Integrate with existing git status for file badges

**Files to Create/Modify**:
- `src/renderer/components/FileExplorer.jsx` (new)
- `src/main/file-manager.js` (new)
- `src/main/ipc-handlers.js`
- `src/renderer/components/Sidebar.jsx` (integrate tree)

**Estimated Effort**: 5-6 days

---

### 3.2 File Operations

**Problem**: Users must use terminal for basic file operations.

**Solution**:
- Create new file/folder
- Rename files/folders with inline editing
- Delete with confirmation dialog
- Drag and drop to move files
- Copy/paste files between locations

**Technical Approach**:
- Add context menus to file tree items
- Implement drag-and-drop using HTML5 API
- Add IPC handlers for fs operations
- Validate operations before execution

**Files to Modify**:
- `src/main/file-manager.js`
- `src/renderer/components/FileExplorer.jsx`

**Estimated Effort**: 3-4 days

---

## Phase 4: AI Integration Enhancements (Priority: Medium)

### 4.1 Context-Aware AI Assistant

**Problem**: Quick launch buttons exist but no contextual AI help.

**Solution**:
- Floating AI assistant panel
- Explain selected terminal output
- Suggest fixes for common errors
- Natural language to shell command conversion
- Ask questions about project structure

**Technical Approach**:
- Create `AIAssistant` panel component
- Add "Explain" context menu to terminal selection
- Integrate with Claude API or Gemini API
- Maintain conversation history per project
- Add settings for API keys and model selection

**Files to Create/Modify**:
- `src/renderer/components/AIAssistant.jsx` (new)
- `src/main/ai-service.js` (new)
- `src/renderer/components/TerminalPanel.jsx` (add context menu)
- `src/renderer/components/ProjectView.jsx` (add panel toggle)

**Estimated Effort**: 6-7 days

---

### 4.2 AI Command Suggestions

**Problem**: No intelligent suggestions based on project context.

**Solution**:
- Analyze current project (detect framework, package manager)
- Suggest common commands based on project type
- Learn from user's command history
- Proactive suggestions for detected issues

**Technical Approach**:
- Create project analyzer to detect tech stack
- Build suggestion engine using command patterns
- Add suggestion dropdown in terminal input area
- Cache suggestions per project type

**Files to Create/Modify**:
- `src/main/project-analyzer.js` (new)
- `src/renderer/components/TerminalPanel.jsx`

**Estimated Effort**: 4-5 days

---

## Phase 5: Notifications & Process Management (Priority: Medium)

### 5.1 Desktop Notifications

**Problem**: Users don't know when long-running commands complete unless they watch the terminal.

**Solution**:
- Desktop notification when command finishes (configurable duration threshold)
- Error notifications for failed commands
- Git status change notifications
- Silent hours/do not disturb mode

**Technical Approach**:
- Use Electron's `Notification` API
- Track command execution time in `pty-manager.js`
- Add user preferences for notification settings
- Filter notifications based on app focus state

**Files to Modify**:
- `src/main/pty-manager.js` (track process timing)
- `src/main/index.js` (notification setup)
- `src/main/ipc-handlers.js` (notification triggers)
- `src/renderer/` (settings UI)

**Estimated Effort**: 2-3 days

---

### 5.2 Process Monitoring Panel

**Problem**: No visibility into background processes.

**Solution**:
- Process tree view per project
- CPU/memory usage per terminal
- Ability to kill specific processes
- Auto-restart failed processes option
- Process logs aggregation

**Technical Approach**:
- Use Node.js `process` and `pidusage` packages for monitoring
- Create `ProcessManager` component
- Add polling mechanism for resource stats
- Implement process tree visualization

**Files to Create/Modify**:
- `src/main/process-manager.js` (new)
- `src/renderer/components/ProcessManager.jsx` (new)
- `src/main/pty-manager.js` (integration)

**Estimated Effort**: 4-5 days

---

## Phase 6: Environment & Configuration (Priority: Medium)

### 6.1 Per-Project Environment Variables

**Problem**: Environment variables must be set in terminal each time.

**Solution**:
- Environment variable editor per project
- `.env` file detection and loading
- Variable inheritance from system
- Secret masking for sensitive values

**Technical Approach**:
- Extend project store schema to include env vars
- Create env editor UI component
- Modify `pty-manager.js` to inject env vars on spawn
- Parse `.env` files automatically

**Files to Modify**:
- `src/main/project-store.js` (schema update)
- `src/main/pty-manager.js` (env injection)
- `src/renderer/components/ProjectView.jsx` (add env editor)

**Estimated Effort**: 3-4 days

---

### 6.2 Shell Profiles

**Problem**: All terminals use the same shell configuration.

**Solution**:
- Multiple shell profiles per project
- Custom startup commands per profile
- Different shells per profile (bash, zsh, fish)
- Quick profile switcher in terminal panel

**Technical Approach**:
- Add profiles to project schema
- Profile selector in UI
- Pass profile configuration to `createPty`

**Files to Modify**:
- `src/main/project-store.js`
- `src/renderer/components/TerminalPanel.jsx`
- `src/main/pty-manager.js`

**Estimated Effort**: 2-3 days

---

## Phase 7: Export & Sharing (Priority: Low)

### 7.1 Terminal Output Export

**Problem**: Cannot easily save or share terminal output.

**Solution**:
- Copy terminal output to clipboard
- Save session as text/markdown
- Export merged view as structured log
- Terminal recording (asciinema format)

**Technical Approach**:
- Add export button to terminal toolbar
- Use xterm.js buffer access to get content
- Implement recording using asciinema protocol

**Files to Modify**:
- `src/renderer/components/TerminalPanel.jsx`
- `src/renderer/components/MergedTerminalView.jsx`

**Estimated Effort**: 3-4 days

---

## Phase 8: Docker/DevOps Integration (Priority: Low)

### 8.1 Docker Integration

**Problem**: No visibility into Docker containers related to projects.

**Solution**:
- Detect docker-compose.yml and Dockerfile
- Container list with status
- Start/stop containers from UI
- Container logs viewer
- Docker compose up/down shortcuts

**Technical Approach**:
- Add Docker API client (`dockerode`)
- Create `DockerPanel` component
- Auto-detect docker files in project root
- Add quick actions to project header

**Files to Create/Modify**:
- `src/main/docker-manager.js` (new)
- `src/renderer/components/DockerPanel.jsx` (new)
- `src/renderer/components/ProjectView.jsx`

**Estimated Effort**: 5-6 days

---

### 8.2 Kubernetes Integration

**Problem**: No visibility into k8s resources.

**Solution**:
- Context switching
- Pod/deployment list
- Log viewing from pods
- Port forwarding UI

**Technical Approach**:
- Integrate with `kubectl` or kubernetes client
- Add k8s panel to project view
- Context and namespace selectors

**Files to Create**:
- `src/main/k8s-manager.js`
- `src/renderer/components/KubernetesPanel.jsx`

**Estimated Effort**: 5-6 days

---

## Phase 9: Customization & Theming (Priority: Low)

### 9.1 Theme System

**Problem**: Only one theme available.

**Solution**:
- Multiple built-in themes (light, dark variants)
- Custom theme editor
- Import/export themes
- Sync theme with system preference

**Technical Approach**:
- Extend Tailwind config with CSS variables
- Create theme configuration system
- Theme switcher in settings
- Persist theme preference

**Files to Modify**:
- `tailwind.config.js`
- `src/renderer/index.css`
- `src/renderer/App.jsx`

**Estimated Effort**: 3-4 days

---

### 9.2 Customizable Keyboard Shortcuts

**Problem**: Shortcuts are hardcoded.

**Solution**:
- Keyboard shortcuts editor
- Conflicts detection
- Import/export keymap
- Vim/Emacs preset keymaps

**Technical Approach**:
- Create shortcuts configuration system
- Build shortcuts editor UI
- Dynamic shortcut registration
- Override detection

**Files to Create/Modify**:
- `src/main/shortcuts-store.js` (new)
- `src/renderer/components/ShortcutsEditor.jsx` (new)

**Estimated Effort**: 4-5 days

---

## Implementation Timeline

### Month 1: Foundation
- Week 1-2: Session Persistence, Terminal Search
- Week 3-4: Command Palette

### Month 2: Git & Files
- Week 1-2: Git Operations (Stage, Commit, Push)
- Week 3-4: File Explorer Panel

### Month 3: AI & Process Management
- Week 1-2: AI Assistant Panel
- Week 3-4: Notifications, Process Monitoring

### Month 4: Environment & DevOps
- Week 1-2: Environment Variables, Shell Profiles
- Week 3-4: Docker Integration

### Month 5: Polish & Export
- Week 1-2: Export Features, Kubernetes
- Week 3-4: Theming, Custom Shortcuts

**Total Estimated Timeline**: 5 months (1 developer, full-time)

---

## Technical Dependencies to Add

```json
{
  "@xterm/addon-search": "^0.15.0",
  "react-arborist": "^3.4.0",
  "chokidar": "^3.6.0",
  "pidusage": "^3.0.2",
  "dockerode": "^4.0.2",
  "@kubernetes/client-node": "^0.21.0",
  "dotenv": "^16.4.0",
  "cmdk": "^1.0.0"
}
```

---

## Success Metrics

1. **User Retention**: Daily active users increase by 40%
2. **Feature Adoption**: 60% of users use git operations within panel
3. **Efficiency**: Average time to switch projects reduced by 50%
4. **Session Persistence**: 90% of users restore previous session
5. **AI Integration**: 30% of users engage with AI features weekly

---

## Risk Mitigation

1. **Performance**: Implement virtualization for large file trees and terminal history
2. **Security**: Sanitize all user inputs, use IPC properly, validate file paths
3. **Git Safety**: Add undo capabilities, confirmations for destructive operations
4. **AI Reliability**: Implement fallbacks, rate limiting, offline mode
5. **Cross-Platform**: Test thoroughly on Windows, macOS, and Linux

---

## Next Steps

1. **Review and prioritize** phases based on user feedback
2. **Create detailed designs** for Phase 1 features
3. **Set up testing infrastructure** (unit tests, e2e tests)
4. **Establish CI/CD pipeline** for automated builds
5. **Begin implementation** of Phase 1.1 (Session Persistence)

---

*Last Updated: 2026-02-15*
*Plan Version: 1.0*
