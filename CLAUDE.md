# Multiconsole — Agent Instructions

## Task System

This project uses a Kanban task board with an HTTP API for agent coordination. Tasks are stored in `tasks.db` (SQLite, per project) and managed by a local server.

### Discovery

The task server port is available via environment variable:
```bash
echo $MULTICONSOLE_TASK_PORT
```

All API calls use `localhost:$MULTICONSOLE_TASK_PORT` with the project path as a query parameter.

### Workflow

When you start working, follow this protocol:

1. **List available tasks** to find work:
   ```bash
   curl -s "localhost:$MULTICONSOLE_TASK_PORT/tasks?project=$(pwd)" | jq '.tasks[] | select(.state == "pending") | {id, title, priority, lockedBy}'
   ```

2. **Claim a task** before starting work (prevents other agents from taking it):
   ```bash
   curl -s -X POST "localhost:$MULTICONSOLE_TASK_PORT/tasks/TASK_ID/lock?project=$(pwd)" \
     -H 'Content-Type: application/json' \
     -d '{"agent":"YOUR_NAME"}'
   ```
   - Use a unique agent name (e.g., `claude-1`, `claude-terminal-2`)
   - If the task is already locked, you'll get a 409 error — pick a different task
   - Locks expire after 5 minutes of inactivity

3. **Move task to in-progress**:
   ```bash
   curl -s -X POST "localhost:$MULTICONSOLE_TASK_PORT/tasks/TASK_ID/state?project=$(pwd)" \
     -H 'Content-Type: application/json' \
     -d '{"state":"in-progress","agent":"YOUR_NAME"}'
   ```

4. **Do the work** — implement the task according to its requirements

5. **Mark task as done** (automatically releases the lock):
   ```bash
   curl -s -X POST "localhost:$MULTICONSOLE_TASK_PORT/tasks/TASK_ID/state?project=$(pwd)" \
     -H 'Content-Type: application/json' \
     -d '{"state":"done","agent":"YOUR_NAME"}'
   ```

6. **If blocked**, set the state to `blocked`:
   ```bash
   curl -s -X POST "localhost:$MULTICONSOLE_TASK_PORT/tasks/TASK_ID/state?project=$(pwd)" \
     -H 'Content-Type: application/json' \
     -d '{"state":"blocked","agent":"YOUR_NAME"}'
   ```

### Quick Reference

| Action | Command |
|--------|---------|
| List all tasks | `curl -s "localhost:$MULTICONSOLE_TASK_PORT/tasks?project=$(pwd)"` |
| Get one task | `curl -s "localhost:$MULTICONSOLE_TASK_PORT/tasks/1.1?project=$(pwd)"` |
| Lock task | `curl -s -X POST "localhost:$MULTICONSOLE_TASK_PORT/tasks/1.1/lock?project=$(pwd)" -H 'Content-Type: application/json' -d '{"agent":"NAME"}'` |
| Unlock task | `curl -s -X POST "localhost:$MULTICONSOLE_TASK_PORT/tasks/1.1/unlock?project=$(pwd)" -H 'Content-Type: application/json' -d '{"agent":"NAME"}'` |
| Change state | `curl -s -X POST "localhost:$MULTICONSOLE_TASK_PORT/tasks/1.1/state?project=$(pwd)" -H 'Content-Type: application/json' -d '{"state":"done","agent":"NAME"}'` |
| Create task | `curl -s -X POST "localhost:$MULTICONSOLE_TASK_PORT/tasks?project=$(pwd)" -H 'Content-Type: application/json' -d '{"title":"My task"}'` |
| Delete task | `curl -s -X DELETE "localhost:$MULTICONSOLE_TASK_PORT/tasks/1.1?project=$(pwd)"` |

### Rules

- **Always lock before working.** This prevents conflicts with other agents.
- **Use your unique agent name** consistently across all API calls in a session.
- **Check dependencies** before starting — a task's `dependencies` field lists prerequisite tasks.
- **One task at a time.** Finish or release your current task before claiming another.
- **Release locks** if you can't finish — unlock the task so others can pick it up.
- States: `pending` → `in-progress` → `done` (or `blocked` if stuck)
- The Kanban board in the app updates in real-time as you make API calls.

### Helper Script

For convenience, source the helper script:
```bash
source .multiconsole/task-helpers.sh
```

Then use shorthand commands:
```bash
task-list                    # List pending tasks
task-get 1.1                 # Get task details
task-claim 1.1 my-agent      # Lock + set in-progress
task-done 1.1 my-agent       # Mark done (auto-unlocks)
task-blocked 1.1 my-agent    # Mark blocked
task-release 1.1 my-agent    # Unlock without finishing
```

## Project Structure

- `src/main/` — Electron main process (Node.js)
- `src/renderer/` — React UI components
- `src/preload/` — Context bridge (IPC)
- `tasks.db` — SQLite task database (per project, auto-created)

## Build & Run

```bash
npx webpack           # Build renderer
npx electron . --dev  # Run app with DevTools
```
