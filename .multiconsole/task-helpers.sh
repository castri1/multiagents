#!/usr/bin/env bash
# Multiconsole Task Helpers
# Source this file: source .multiconsole/task-helpers.sh

_task_url() {
  if [ -z "$MULTICONSOLE_TASK_PORT" ]; then
    echo "Error: MULTICONSOLE_TASK_PORT not set. Are you running inside Multiconsole?" >&2
    return 1
  fi
  echo "localhost:$MULTICONSOLE_TASK_PORT"
}

# List pending tasks
task-list() {
  local url=$(_task_url) || return 1
  local filter="${1:-pending}"
  curl -s "$url/tasks?project=$(pwd)" | jq --arg s "$filter" \
    '.tasks[] | select(.state == $s) | {id, title, priority, state, lockedBy}'
}

# List all tasks (all states)
task-list-all() {
  local url=$(_task_url) || return 1
  curl -s "$url/tasks?project=$(pwd)" | jq \
    '.tasks[] | {id, title, state, priority, lockedBy}'
}

# Get full task details
task-get() {
  local url=$(_task_url) || return 1
  local id="$1"
  if [ -z "$id" ]; then
    echo "Usage: task-get <task-id>" >&2
    return 1
  fi
  curl -s "$url/tasks/$id?project=$(pwd)" | jq '.task'
}

# Claim a task: lock it and set state to in-progress
task-claim() {
  local url=$(_task_url) || return 1
  local id="$1"
  local agent="${2:-$(whoami)-$$}"
  if [ -z "$id" ]; then
    echo "Usage: task-claim <task-id> [agent-name]" >&2
    return 1
  fi

  echo "Locking task $id as $agent..."
  local lock_result
  lock_result=$(curl -s -X POST "$url/tasks/$id/lock?project=$(pwd)" \
    -H 'Content-Type: application/json' \
    -d "{\"agent\":\"$agent\"}")

  if echo "$lock_result" | jq -e '.success' > /dev/null 2>&1; then
    echo "Moving task $id to in-progress..."
    curl -s -X POST "$url/tasks/$id/state?project=$(pwd)" \
      -H 'Content-Type: application/json' \
      -d "{\"state\":\"in-progress\",\"agent\":\"$agent\"}" | jq '{success, task: .task | {id, title, state}}'
  else
    echo "Failed to lock:" >&2
    echo "$lock_result" | jq '.' >&2
    return 1
  fi
}

# Mark task as done (auto-releases lock)
task-done() {
  local url=$(_task_url) || return 1
  local id="$1"
  local agent="${2:-$(whoami)-$$}"
  if [ -z "$id" ]; then
    echo "Usage: task-done <task-id> [agent-name]" >&2
    return 1
  fi
  curl -s -X POST "$url/tasks/$id/state?project=$(pwd)" \
    -H 'Content-Type: application/json' \
    -d "{\"state\":\"done\",\"agent\":\"$agent\"}" | jq '{success, task: .task | {id, title, state, lockedBy}}'
}

# Mark task as blocked
task-blocked() {
  local url=$(_task_url) || return 1
  local id="$1"
  local agent="${2:-$(whoami)-$$}"
  if [ -z "$id" ]; then
    echo "Usage: task-blocked <task-id> [agent-name]" >&2
    return 1
  fi
  curl -s -X POST "$url/tasks/$id/state?project=$(pwd)" \
    -H 'Content-Type: application/json' \
    -d "{\"state\":\"blocked\",\"agent\":\"$agent\"}" | jq '{success, task: .task | {id, title, state}}'
}

# Release a task lock without changing state
task-release() {
  local url=$(_task_url) || return 1
  local id="$1"
  local agent="${2:-$(whoami)-$$}"
  if [ -z "$id" ]; then
    echo "Usage: task-release <task-id> [agent-name]" >&2
    return 1
  fi
  curl -s -X POST "$url/tasks/$id/unlock?project=$(pwd)" \
    -H 'Content-Type: application/json' \
    -d "{\"agent\":\"$agent\"}" | jq '.'
}

# Show next available task (highest priority unlocked pending task)
task-next() {
  local url=$(_task_url) || return 1
  curl -s "$url/tasks?project=$(pwd)" | jq '
    [.tasks[] | select(.state == "pending" and .lockedBy == null)]
    | sort_by(if .priority == "High" then 0 elif .priority == "Medium" then 1 else 2 end)
    | first
    | {id, title, priority, description}'
}

echo "Task helpers loaded. Commands: task-list, task-list-all, task-get, task-claim, task-done, task-blocked, task-release, task-next"
