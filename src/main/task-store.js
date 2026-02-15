const path = require('path');
const Database = require('better-sqlite3');

const LOCK_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

// Cache: projectPath -> Database instance
const databases = new Map();
const listeners = new Map(); // projectPath -> Set<callback>

function openDb(projectPath) {
  if (databases.has(projectPath)) return databases.get(projectPath);

  const dbPath = path.join(projectPath, 'tasks.db');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      phase TEXT DEFAULT '',
      state TEXT DEFAULT 'pending',
      priority TEXT DEFAULT 'Medium',
      description TEXT DEFAULT '',
      requirements TEXT DEFAULT '[]',
      files TEXT DEFAULT '[]',
      dependencies TEXT DEFAULT '[]',
      locked_by TEXT,
      locked_at INTEGER
    )
  `);

  databases.set(projectPath, db);
  return db;
}

function closeDb(projectPath) {
  const db = databases.get(projectPath);
  if (db) {
    db.close();
    databases.delete(projectPath);
  }
}

function closeAllDbs() {
  for (const [projectPath, db] of databases) {
    try { db.close(); } catch (_) {}
  }
  databases.clear();
}

function rowToTask(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    phase: row.phase || '',
    state: row.state || 'pending',
    priority: row.priority || 'Medium',
    description: row.description || '',
    requirements: JSON.parse(row.requirements || '[]'),
    files: JSON.parse(row.files || '[]'),
    dependencies: JSON.parse(row.dependencies || '[]'),
    lockedBy: row.locked_by || null,
    lockedAt: row.locked_at || null,
  };
}

function getTasks(projectPath) {
  const db = openDb(projectPath);
  const rows = db.prepare('SELECT * FROM tasks ORDER BY id').all();
  return rows.map(rowToTask);
}

function getTask(projectPath, taskId) {
  const db = openDb(projectPath);
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId);
  return rowToTask(row);
}

function createTask(projectPath, task) {
  const db = openDb(projectPath);
  const id = task.id || generateId(db);
  const stmt = db.prepare(`
    INSERT INTO tasks (id, title, phase, state, priority, description, requirements, files, dependencies)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  try {
    stmt.run(
      id,
      task.title || 'Untitled',
      task.phase || '',
      task.state || 'pending',
      task.priority || 'Medium',
      task.description || '',
      JSON.stringify(task.requirements || []),
      JSON.stringify(task.files || []),
      JSON.stringify(task.dependencies || []),
    );
  } catch (e) {
    return { success: false, error: e.message };
  }
  const created = getTask(projectPath, id);
  notifyListeners(projectPath);
  return { success: true, task: created };
}

function generateId(db) {
  const row = db.prepare('SELECT id FROM tasks ORDER BY CAST(id AS REAL) DESC LIMIT 1').get();
  if (!row) return '1';
  const num = parseFloat(row.id);
  return String(Math.floor(num) + 1);
}

function deleteTask(projectPath, taskId) {
  const db = openDb(projectPath);
  const result = db.prepare('DELETE FROM tasks WHERE id = ?').run(taskId);
  if (result.changes === 0) return { success: false, error: 'Task not found' };
  notifyListeners(projectPath);
  return { success: true };
}

function lockTask(projectPath, taskId, agent) {
  const task = getTask(projectPath, taskId);
  if (!task) return { success: false, error: 'Task not found' };

  if (task.lockedBy) {
    const elapsed = Date.now() - task.lockedAt;
    if (elapsed < LOCK_TIMEOUT_MS) {
      return {
        success: false,
        error: `Task already locked by "${task.lockedBy}"`,
        lockedBy: task.lockedBy,
        lockedAt: task.lockedAt,
      };
    }
  }

  const db = openDb(projectPath);
  db.prepare('UPDATE tasks SET locked_by = ?, locked_at = ? WHERE id = ?')
    .run(agent, Date.now(), taskId);

  notifyListeners(projectPath);
  return { success: true, task: getTask(projectPath, taskId) };
}

function unlockTask(projectPath, taskId, agent) {
  const task = getTask(projectPath, taskId);
  if (!task) return { success: false, error: 'Task not found' };

  if (task.lockedBy !== agent) {
    return { success: false, error: `Task is locked by "${task.lockedBy}", not "${agent}"` };
  }

  const db = openDb(projectPath);
  db.prepare('UPDATE tasks SET locked_by = NULL, locked_at = NULL WHERE id = ?')
    .run(taskId);

  notifyListeners(projectPath);
  return { success: true };
}

function updateTaskState(projectPath, taskId, newState, agent) {
  const task = getTask(projectPath, taskId);
  if (!task) return { success: false, error: 'Task not found' };

  if (task.lockedBy && task.lockedBy !== agent && agent) {
    return { success: false, error: `Task is locked by "${task.lockedBy}"` };
  }

  const db = openDb(projectPath);
  if (newState === 'done') {
    db.prepare('UPDATE tasks SET state = ?, locked_by = NULL, locked_at = NULL WHERE id = ?')
      .run(newState, taskId);
  } else {
    db.prepare('UPDATE tasks SET state = ? WHERE id = ?')
      .run(newState, taskId);
  }

  notifyListeners(projectPath);
  return { success: true, task: getTask(projectPath, taskId) };
}

function updateTask(projectPath, taskId, updates) {
  const task = getTask(projectPath, taskId);
  if (!task) return { success: false, error: 'Task not found' };

  const db = openDb(projectPath);
  const allowed = ['title', 'description', 'priority', 'state', 'requirements', 'files', 'dependencies', 'phase'];
  const sets = [];
  const values = [];

  for (const key of allowed) {
    if (updates[key] !== undefined) {
      const col = key === 'lockedBy' ? 'locked_by' : key === 'lockedAt' ? 'locked_at' : key;
      if (Array.isArray(updates[key])) {
        sets.push(`${col} = ?`);
        values.push(JSON.stringify(updates[key]));
      } else {
        sets.push(`${col} = ?`);
        values.push(updates[key]);
      }
    }
  }

  if (sets.length === 0) return { success: true, task };

  // Auto-unlock on done
  if (updates.state === 'done') {
    sets.push('locked_by = NULL', 'locked_at = NULL');
  }

  values.push(taskId);
  db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`).run(...values);

  notifyListeners(projectPath);
  return { success: true, task: getTask(projectPath, taskId) };
}

function onChange(projectPath, callback) {
  if (!listeners.has(projectPath)) {
    listeners.set(projectPath, new Set());
  }
  listeners.get(projectPath).add(callback);
  return () => {
    const set = listeners.get(projectPath);
    if (set) set.delete(callback);
  };
}

function notifyListeners(projectPath) {
  const set = listeners.get(projectPath);
  if (!set) return;
  const tasks = getTasks(projectPath);
  for (const cb of set) {
    try { cb(tasks); } catch (_) {}
  }
}

module.exports = {
  getTasks,
  getTask,
  createTask,
  deleteTask,
  lockTask,
  unlockTask,
  updateTaskState,
  updateTask,
  onChange,
  closeDb,
  closeAllDbs,
};
