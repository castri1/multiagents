# Multiconsole Release Notes

## New Features

### Terminal Enhancements

**Auto-complete for Terminal Commands (#63)**
Intelligent command auto-complete that appears as you type in the terminal. Suggestions are sourced from project command history, package.json scripts, and common shell commands. Navigate with arrow keys, accept with Tab. Each suggestion shows a color-coded badge indicating its source (history, script, or common).

**Smart Error Detection & Help (#64)**
Automatic detection of common error patterns in terminal output across Node.js, Python, Git, Shell, Docker, Rust, and build tools. When errors are detected, a notification bar appears at the bottom of the terminal with an "Explain" button that uses AI to provide explanations and suggested fixes.

**Synchronized Scrolling in Split Terminals (#73)**
A "Sync" toggle button in the split terminal toolbar enables synchronized scrolling across all visible terminal panes. When active, scrolling in one pane propagates to all sibling panes.

**Terminal Color Scheme Import/Export (#74)**
Custom terminal color schemes can now be created, imported, and exported. The ThemeSelector includes a full color editor with 20 color pickers (background, foreground, cursor, and all 16 ANSI colors) plus a live preview. Schemes can be shared as JSON files.

### Git & Version Control

**AI Code Review in Diff View (#62)**
An "AI Review" button in the git diff header sends the current file's diff to the configured AI provider for code review. Results appear as color-coded inline annotations (info=blue, warning=yellow, error=red) with a summary panel showing issue counts by severity.

**PR/Pull Request Integration (#48)**
Full GitHub pull request integration using the `gh` CLI. List, view, and checkout PRs directly from the app. Each PR shows state badges, file changes with addition/deletion stats, reviews, comments, and an inline diff viewer. Includes "Open in Browser" and "Checkout" actions.

**CI/CD Pipeline Status (#69)**
GitHub Actions workflow status panel showing recent runs with color-coded status icons, branch and status filters, job detail with individual steps, log viewer, re-run and cancel actions. Auto-refreshes every 30 seconds when active runs are detected.

### Project Management

**Workspace/Project Templates (#36)**
Save and load project templates with predefined terminal layouts and environment variables. The "Save Current as Template" button captures the active project's configuration. Templates are managed in Settings > Templates.

**Activity Timeline/History Panel (#60)**
A chronological timeline of recent actions across all projects including git commits, pushes, pulls, checkouts, and terminal commands. Events are grouped by day with type and project filters. Git operations are automatically logged.

**Command Snippets Library (#79)**
A curated library of 60+ command snippets organized by category (Git, Docker, npm, System, Network, Files, Python). Supports custom snippets, variable substitution with fill-in forms, and direct insertion or execution in the terminal. Accessible via Cmd/Ctrl+Shift+S.

**Quick Command Bookmarks (#38)**
Previously implemented bookmark/favorite system for commands with per-project storage.

### Development Tools

**Automated Test Runner (#65)**
Auto-detects test frameworks (Jest, Mocha, Vitest, pytest, Go, Cargo, AVA, Playwright) and runs tests with streaming output. Results tree with suite grouping, pass/fail/skip filters, expandable error details with stack traces, watch mode, and re-run failed tests.

**API Client/HTTP Request Tool (#68)**
Built-in REST API client with method selector, headers and body editors, JSON pretty-printing with syntax highlighting, and response viewer with status coloring. Supports saved requests organized by collections and request history with replay.

**Database Connection Browser (#67)**
Connect to and browse SQLite, PostgreSQL, and MySQL databases. Features a table browser, SQL query editor with Cmd+Enter execution, results table with pagination, and CSV export. Uses CLI tools (sqlite3, psql, mysql) to avoid external dependencies.

**Kubernetes Logs Streaming (#66)**
Real-time Kubernetes log streaming panel with context and namespace selectors, pod list with status indicators, container selector for multi-container pods, log level highlighting (ERROR/WARN/INFO/DEBUG), regex filtering, and auto-scroll with manual pause.

**SSH Connection Manager (#70)**
Save and manage SSH connections with quick connect support. Import hosts from `~/.ssh/config`. Each connection stores name, host, port, username, and identity file path. Connect action spawns a new terminal with the SSH command. No passwords stored.

**Port Forwarding Manager (#71)**
View all listening TCP ports on the system, create SSH port forwards, check if specific ports are in use, and kill processes occupying ports. Auto-refreshes every 5 seconds.

**Performance Metrics Dashboard (#72)**
System performance overview with CPU and memory usage bars, sparkline charts tracking the last 60 data points, top processes table sorted by CPU, and per-terminal resource usage. Configurable auto-refresh interval (2s/5s/10s/30s).

### File Management

**File Watcher Ignore Patterns (#54)**
Configurable file watcher ignore patterns with both global and per-project settings. Includes preset collections for Node.js, Python, Rust, Go, and Java. Supports glob patterns via minimatch. Managed in Settings > Ignore Patterns.

**File Minimap/Navigation Overview (#58)**
A canvas-based minimap panel on the right side of the file editor for files with 50+ lines. Features syntax-aware coloring (keywords, strings, comments, numbers), a viewport indicator showing the visible area, click and drag navigation, and cursor line highlighting.

### UI & Usability

**Clipboard History Manager (#42)**
Tracks clipboard history with automatic 2-second polling. Accessible via Cmd/Ctrl+Shift+V as a searchable modal overlay. Click any entry to copy it back to the clipboard. Supports keyboard navigation, individual entry deletion, and real-time updates.

**Better Accessibility Support (#75)**
Comprehensive accessibility improvements across 14 components including ARIA roles and labels, keyboard navigation with visible focus indicators, screen reader announcements via live regions, `prefers-reduced-motion` support, and high contrast mode via `prefers-contrast: more`.

### Settings & Configuration

**Plugin/Extension System (#76)**
A plugin API supporting third-party extensions loaded from `~/.multiconsole/plugins/`. Plugins declare capabilities via a `manifest.json` and can register hooks, menu items, commands, and toolbar buttons. Managed in Settings > Plugins.

**Backup & Sync Settings (#77)**
Export and import all application settings (theme, shortcuts, env vars, shell profiles, AI config, bookmarks, snippets, SSH connections, ignore patterns, templates) as a single JSON file. Supports clipboard copy/paste for easy transfer between machines. Selectable categories via checkboxes.

**Import/Export Workspace Configuration (#78)**
Export the complete workspace (projects, terminal layouts, environment variables, and all settings) as a JSON file. Import with merge or replace mode and a preview panel showing what will be imported before applying.
