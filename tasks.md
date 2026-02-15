# Multiconsole Tasks

> Auto-generated from PLAN.md. Each task is self-contained for agent consumption.
> States: `pending` | `in-progress` | `done` | `blocked`

---

## Phase 1: Core Workflow Improvements

### Task 1.1: Session Persistence & Restoration
- **State:** `done`
- **Priority:** High
- **Description:** Save and restore terminal session state across app restarts so users don't lose their workspace.
- **Requirements:**
  - Save terminal session state to `electron-store` on app quit (scrollback buffer last N lines, current working directory, running process info, pane layouts per project)
  - Restore sessions on app launch with option to resume previous workspace
  - Attempt to respawn terminals in saved cwd with saved commands on restore
  - Handle edge cases: processes that can't be restarted, stale cwd paths
- **Files to modify:**
  - `src/main/project-store.js` — extend schema with `terminalStates` key
  - `src/renderer/hooks/useProjectTerminals.js` — serialize/deserialize state
  - `src/main/index.js` — add app lifecycle handlers (`before-quit`) for graceful state saving
- **Dependencies:** None

---

### Task 1.2: Terminal Search Functionality
- **State:** `done`
- **Priority:** High
- **Description:** Allow users to search through terminal output using xterm.js search addon.
- **Requirements:**
  - Install `@xterm/addon-search` package
  - Open search bar with Cmd/Ctrl+F keyboard shortcut
  - Support regex search and case sensitivity toggle
  - Visual highlights of matching results in terminal buffer
  - Next/previous match navigation (Enter / Shift+Enter)
  - Close search with Escape
- **Files to modify:**
  - `package.json` — add `@xterm/addon-search` dependency
  - `src/renderer/hooks/useTerminal.js` — load search addon, expose search/next/prev/clear methods
  - `src/renderer/components/TerminalTab.jsx` — add search bar overlay UI
  - `src/renderer/components/TerminalPanel.jsx` — wire Cmd+F shortcut
- **Dependencies:** None

---

### Task 1.3: Command Palette
- **State:** `done`
- **Priority:** High
- **Description:** Add a global command palette (Cmd/Ctrl+Shift+P) for quick navigation and action discovery.
- **Requirements:**
  - Fuzzy search across: projects, terminals, recent commands, quick launch tools, app actions
  - Track command history across all terminals and persist in `electron-store`
  - Command suggestions based on context (current project, active tab)
  - Keyboard-only navigation (arrow keys, Enter to execute, Escape to close)
  - Categorized results (Projects, Terminals, Commands, Actions)
- **Files to modify:**
  - `src/renderer/components/CommandPalette.jsx` — new component
  - `src/renderer/App.jsx` — register Cmd+Shift+P shortcut, render palette
  - `src/main/project-store.js` — add command history storage
  - `src/preload/preload.js` — expose command history IPC
- **Dependencies:** None

---

## Phase 2: Enhanced Git Integration

### Task 2.1: Read/Write Git Operations
- **State:** `done`
- **Priority:** High
- **Description:** Make the Git panel interactive — allow staging, committing, pushing, and pulling directly from the UI.
- **Requirements:**
  - Stage/unstage individual files (click) or all changes (button)
  - Commit with message input — validate non-empty message, show char count
  - Push/pull to remote with progress feedback and error handling
  - Discard changes with confirmation dialog
  - View staged vs unstaged changes separately in diff viewer
  - Show success/error toast notifications for operations
- **Files to modify:**
  - `src/main/git-manager.js` — add `gitStage`, `gitUnstage`, `gitCommit`, `gitPush`, `gitPull`, `gitDiscard` functions
  - `src/main/ipc-handlers.js` — register `git:stage`, `git:unstage`, `git:commit`, `git:push`, `git:pull`, `git:discard` handlers
  - `src/preload/preload.js` — expose new git IPC methods
  - `src/renderer/components/GitPanel.jsx` — add action buttons per file, commit message input, push/pull buttons
- **Dependencies:** None

---

### Task 2.2: Branch Management
- **State:** `done`
- **Priority:** High
- **Description:** Add branch viewing, switching, creation, and deletion to the Git panel.
- **Requirements:**
  - Branch list dropdown showing local and remote branches with current branch highlighted
  - Create new branch from current HEAD or selected commit
  - Switch branches — warn if uncommitted changes exist, offer stash option
  - Delete local branches with confirmation
  - Show ahead/behind counts per branch relative to remote tracking
- **Files to modify:**
  - `src/main/git-manager.js` — add `gitBranches`, `gitCheckout`, `gitCreateBranch`, `gitDeleteBranch` functions
  - `src/main/ipc-handlers.js` — register branch IPC handlers
  - `src/preload/preload.js` — expose branch IPC methods
  - `src/renderer/components/BranchSelector.jsx` — new component
  - `src/renderer/components/GitPanel.jsx` — integrate BranchSelector
- **Dependencies:** None

---

### Task 2.3: Interactive Git Diff & Merge Tools
- **State:** `done`
- **Priority:** High
- **Description:** Upgrade the diff viewer to support side-by-side view, hunk staging, and syntax highlighting.
- **Requirements:**
  - Toggle between inline and side-by-side diff view
  - Click to stage/unstage specific hunks (git add -p equivalent)
  - Syntax highlighting in diff content using highlight.js (already installed)
  - Line-level selection for partial hunk staging
  - Handle image diffs (show before/after side by side)
- **Files to modify:**
  - `src/renderer/components/GitPanel.jsx` — enhance diff rendering, add hunk actions
  - `src/main/git-manager.js` — add `gitApplyPatch`, `gitDiffStaged` functions
  - `src/main/ipc-handlers.js` — register patch IPC handlers
  - `src/preload/preload.js` — expose patch IPC methods
- **Dependencies:** Task 2.1 (staging infrastructure)

---

## Phase 3: File Explorer Enhancements

### Task 3.1: File System Watching
- **State:** `done`
- **Priority:** Medium
- **Description:** Auto-refresh the file tree when files change on disk.
- **Requirements:**
  - Watch project directory for file changes using `chokidar` or `fs.watch`
  - Send IPC events to renderer when files are created, deleted, renamed, or modified
  - Debounce rapid changes (e.g., during builds) — 500ms debounce window
  - Ignore `node_modules`, `.git`, and other common build directories
  - Auto-refresh file tree and re-read open preview if the previewed file changes
- **Files to modify:**
  - `package.json` — add `chokidar` dependency (optional, can use `fs.watch`)
  - `src/main/ipc-handlers.js` — add file watcher setup and IPC events
  - `src/preload/preload.js` — expose `onFileChange` listener
  - `src/renderer/components/FilesPanel.jsx` — subscribe to file change events, refresh tree
- **Dependencies:** None

---

### Task 3.2: File Operations (Create, Rename, Delete, Move)
- **State:** `done`
- **Priority:** Medium
- **Description:** Allow users to perform basic file operations from the file tree via context menu.
- **Requirements:**
  - Right-click context menu on files/folders with: New File, New Folder, Rename, Delete, Copy Path
  - Create new file/folder with inline name input
  - Rename files/folders with inline editing
  - Delete with confirmation dialog
  - Drag and drop files/folders to move them
  - Copy absolute path to clipboard
- **Files to modify:**
  - `src/main/ipc-handlers.js` — add `fs:create`, `fs:rename`, `fs:delete`, `fs:move` handlers
  - `src/preload/preload.js` — expose file operation IPC methods
  - `src/renderer/components/FilesPanel.jsx` — add context menu, inline editing, drag-and-drop
- **Dependencies:** None

---

### Task 3.3: Git Status Badges on File Tree
- **State:** `done`
- **Priority:** Medium
- **Description:** Show git status indicators (modified, untracked, staged) on files in the file tree.
- **Requirements:**
  - Fetch git status and map file paths to status codes
  - Show colored indicators: green dot (staged), orange dot (modified), gray dot (untracked)
  - Update badges when git status changes (poll or watch)
  - Propagate status up to parent folders (folder shows modified if any child is modified)
- **Files to modify:**
  - `src/renderer/components/FilesPanel.jsx` — pass git status data to FileTree, render badges
  - `src/renderer/hooks/useGit.js` — expose file-level status mapping
- **Dependencies:** None

---

## Phase 4: AI Integration Enhancements

### Task 4.1: Context-Aware AI Assistant Panel
- **State:** `pending`
- **Priority:** Medium
- **Description:** Add a floating AI assistant panel that can explain terminal output, suggest fixes, and answer project questions.
- **Requirements:**
  - Floating panel toggled via button or Cmd+Shift+A
  - "Explain" context menu on selected terminal text
  - Suggest fixes for common error patterns
  - Natural language to shell command conversion
  - Conversation history per project, persisted in `electron-store`
  - Settings for API key and model selection (Claude, Gemini)
- **Files to modify:**
  - `src/renderer/components/AIAssistant.jsx` — new component
  - `src/main/ai-service.js` — new module for API calls
  - `src/main/ipc-handlers.js` — register AI IPC handlers
  - `src/preload/preload.js` — expose AI IPC methods
  - `src/renderer/components/TerminalPanel.jsx` — add "Explain" to context menu
  - `src/renderer/components/ProjectView.jsx` — add panel toggle
- **Dependencies:** None

---

### Task 4.2: AI Command Suggestions
- **State:** `done`
- **Priority:** Medium
- **Description:** Provide intelligent command suggestions based on project type and user history.
- **Requirements:**
  - Analyze project root to detect framework (package.json scripts, Makefile, Cargo.toml, etc.)
  - Suggest common commands for detected stack (npm/yarn/pnpm scripts, pytest, cargo commands)
  - Learn from user's command history — surface frequently used commands
  - Show suggestions in QuickLaunch area or as autocomplete
- **Files to modify:**
  - `src/main/project-analyzer.js` — new module to detect tech stack
  - `src/main/ipc-handlers.js` — register analyzer IPC
  - `src/preload/preload.js` — expose analyzer IPC
  - `src/renderer/components/QuickLaunch.jsx` — render dynamic suggestions
- **Dependencies:** None

---

## Phase 5: Notifications & Process Management

### Task 5.1: Desktop Notifications
- **State:** `done`
- **Priority:** Medium
- **Description:** Notify users when long-running commands complete or fail.
- **Requirements:**
  - Desktop notification when a command runs longer than configurable threshold (default 30s) and app is not focused
  - Error notifications for non-zero exit codes
  - Notification click brings app to front and focuses the relevant terminal
  - Settings: enable/disable, duration threshold, silent hours
- **Files to modify:**
  - `src/main/pty-manager.js` — track process start time and exit code
  - `src/main/index.js` — notification setup, track app focus state
  - `src/main/ipc-handlers.js` — notification triggers on pty exit
  - `src/renderer/components/ProjectView.jsx` — add notification settings UI
- **Dependencies:** None

---

### Task 5.2: Process Monitoring Panel
- **State:** `done`
- **Priority:** Medium
- **Description:** Show a process tree view with resource usage per terminal.
- **Requirements:**
  - Process tree view per project showing PID, command, CPU%, memory
  - Ability to kill specific processes from the UI
  - Auto-restart failed processes option (toggle per terminal)
  - Refresh interval: 2-5 seconds
  - Aggregated view of all processes across terminals
- **Files to modify:**
  - `package.json` — add `pidusage` dependency
  - `src/main/process-manager.js` — new module for process stats
  - `src/main/ipc-handlers.js` — register process monitoring IPC
  - `src/preload/preload.js` — expose process IPC
  - `src/renderer/components/ProcessManager.jsx` — new component
  - `src/renderer/components/ProjectView.jsx` — add Process tab
- **Dependencies:** None

---

## Phase 6: Environment & Configuration

### Task 6.1: Per-Project Environment Variables
- **State:** `done`
- **Priority:** Medium
- **Description:** Allow users to define and manage environment variables per project, injected into all terminals.
- **Requirements:**
  - Environment variable editor UI (key-value table with add/remove/edit)
  - Auto-detect and load `.env` file from project root
  - Variable inheritance from system environment
  - Secret masking — toggle visibility for sensitive values
  - Inject configured env vars when spawning PTY processes
- **Files to modify:**
  - `src/main/project-store.js` — extend project schema with `envVars` field
  - `src/main/pty-manager.js` — accept and inject env vars on `createPty`
  - `src/main/ipc-handlers.js` — pass env vars through pty creation
  - `src/renderer/components/ProjectView.jsx` — add env editor section or tab
- **Dependencies:** None

---

### Task 6.2: Shell Profiles
- **State:** `done`
- **Priority:** Medium
- **Description:** Support multiple shell profiles per project (different shells, startup commands).
- **Requirements:**
  - Define named profiles: shell binary path, startup command, env overrides
  - Profile selector dropdown when creating a new terminal
  - Default profile per project
  - Built-in presets: bash, zsh, fish, PowerShell
  - Pass profile config to `createPty` for shell and args
- **Files to modify:**
  - `src/main/project-store.js` — add profiles to project schema
  - `src/main/pty-manager.js` — accept shell/args from profile
  - `src/main/ipc-handlers.js` — pass profile config
  - `src/renderer/components/TerminalPanel.jsx` — add profile selector to new terminal button
- **Dependencies:** None

---

## Phase 7: Export & Sharing

### Task 7.1: Terminal Output Export
- **State:** `done`
- **Priority:** Low
- **Description:** Allow exporting terminal output as text, markdown, or recording.
- **Requirements:**
  - "Copy All Output" button — copies terminal buffer to clipboard
  - "Save Session" — export as `.txt` or `.md` file with save dialog
  - Export merged view as structured log (timestamped, labeled by terminal)
  - Terminal recording in asciinema format (`.cast` file)
- **Files to modify:**
  - `src/renderer/hooks/useTerminal.js` — expose buffer access methods
  - `src/renderer/components/TerminalPanel.jsx` — add export button/menu
  - `src/renderer/components/MergedTerminalView.jsx` — add export for merged log
  - `src/main/ipc-handlers.js` — save file dialog handler
  - `src/preload/preload.js` — expose save dialog IPC
- **Dependencies:** None

---

## Phase 8: Docker/DevOps Integration

### Task 8.1: Docker Integration
- **State:** `done`
- **Priority:** Low
- **Description:** Detect and manage Docker containers related to projects.
- **Requirements:**
  - Auto-detect `docker-compose.yml` and `Dockerfile` in project root
  - Container list with status (running, stopped, exited)
  - Start/stop/restart containers from UI
  - View container logs in embedded terminal
  - Docker compose up/down shortcuts in QuickLaunch
- **Files to modify:**
  - `package.json` — add `dockerode` dependency
  - `src/main/docker-manager.js` — new module for Docker API
  - `src/main/ipc-handlers.js` — register Docker IPC handlers
  - `src/preload/preload.js` — expose Docker IPC methods
  - `src/renderer/components/DockerPanel.jsx` — new component
  - `src/renderer/components/ProjectView.jsx` — add Docker tab
  - `src/renderer/components/QuickLaunch.jsx` — add docker compose shortcuts
- **Dependencies:** None

---

### Task 8.2: Kubernetes Integration
- **State:** `pending`
- **Priority:** Low
- **Description:** View and manage Kubernetes resources from the app.
- **Requirements:**
  - Context switcher (read from kubeconfig)
  - Pod/deployment list with status
  - View pod logs in embedded terminal
  - Port forwarding UI (local port → pod port)
  - Namespace selector
- **Files to modify:**
  - `package.json` — add `@kubernetes/client-node` dependency
  - `src/main/k8s-manager.js` — new module
  - `src/main/ipc-handlers.js` — register k8s IPC handlers
  - `src/preload/preload.js` — expose k8s IPC methods
  - `src/renderer/components/KubernetesPanel.jsx` — new component
  - `src/renderer/components/ProjectView.jsx` — add K8s tab
- **Dependencies:** None

---

## Phase 9: Customization & Theming

### Task 9.1: Theme System
- **State:** `done`
- **Priority:** Low
- **Description:** Support multiple color themes with a theme switcher.
- **Requirements:**
  - Built-in themes: GitHub Dark (current), GitHub Light, Monokai, Dracula, Solarized Dark
  - Theme switcher in a settings panel or menu
  - Sync with system dark/light mode preference (auto option)
  - Persist theme choice in `electron-store`
  - Apply theme to terminal (xterm.js theme), UI (Tailwind CSS variables), and syntax highlighting
- **Files to modify:**
  - `tailwind.config.js` — convert hardcoded colors to CSS custom properties
  - `src/renderer/index.css` — add theme CSS variable definitions
  - `src/renderer/hooks/useTerminal.js` — read theme from context/config
  - `src/renderer/App.jsx` — add theme provider and settings trigger
  - `src/main/project-store.js` — persist theme preference
- **Dependencies:** None

---

### Task 9.2: Customizable Keyboard Shortcuts
- **State:** `done`
- **Priority:** Low
- **Description:** Allow users to remap keyboard shortcuts.
- **Requirements:**
  - Keyboard shortcuts editor showing all registered shortcuts
  - Click-to-rebind: press new key combination to reassign
  - Conflict detection — warn when a shortcut is already in use
  - Reset to defaults button
  - Import/export keymap as JSON
  - Built-in presets: Default, Vim-like, Emacs-like
- **Files to modify:**
  - `src/main/shortcuts-store.js` — new module for shortcut persistence
  - `src/main/ipc-handlers.js` — register shortcuts IPC
  - `src/preload/preload.js` — expose shortcuts IPC
  - `src/renderer/components/ShortcutsEditor.jsx` — new component
  - `src/renderer/App.jsx` — dynamic shortcut registration from config
- **Dependencies:** None

---

## Summary

| Phase | Task | Priority | State |
|-------|------|----------|-------|
| 1.1 | Session Persistence & Restoration | High | `done` |
| 1.2 | Terminal Search Functionality | High | `done` |
| 1.3 | Command Palette | High | `done` |
| 2.1 | Read/Write Git Operations | High | `done` |
| 2.2 | Branch Management | High | `done` |
| 2.3 | Interactive Git Diff & Merge Tools | High | `done` |
| 3.1 | File System Watching | Medium | `done` |
| 3.2 | File Operations (Create, Rename, Delete, Move) | Medium | `done` |
| 3.3 | Git Status Badges on File Tree | Medium | `pending` |
| 4.1 | Context-Aware AI Assistant Panel | Medium | `pending` |
| 4.2 | AI Command Suggestions | Medium | `pending` |
| 5.1 | Desktop Notifications | Medium | `pending` |
| 5.2 | Process Monitoring Panel | Medium | `pending` |
| 6.1 | Per-Project Environment Variables | Medium | `pending` |
| 6.2 | Shell Profiles | Medium | `pending` |
| 7.1 | Terminal Output Export | Low | `pending` |
| 8.1 | Docker Integration | Low | `pending` |
| 8.2 | Kubernetes Integration | Low | `pending` |
| 9.1 | Theme System | Low | `pending` |
| 9.2 | Customizable Keyboard Shortcuts | Low | `pending` |

