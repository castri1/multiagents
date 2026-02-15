const pty = require('node-pty');
const os = require('os');

const ptys = new Map();
const ptyMeta = new Map(); // Track start time and command per pty

function getDefaultShell() {
  return process.env.SHELL || (os.platform() === 'win32' ? 'powershell.exe' : '/bin/zsh');
}

function createPty(id, cwd, command, extraEnv = {}) {
  const shell = command || getDefaultShell();
  const args = command ? [] : [];

  const ptyProcess = pty.spawn(shell, args, {
    name: 'xterm-256color',
    cols: 80,
    rows: 24,
    cwd: cwd || os.homedir(),
    env: {
      ...process.env,
      TERM: 'xterm-256color',
      ...(global.taskServerPort ? { MULTICONSOLE_TASK_PORT: String(global.taskServerPort) } : {}),
      ...extraEnv,
    },
  });

  ptys.set(id, ptyProcess);
  ptyMeta.set(id, { startTime: Date.now(), command: command || shell });
  return ptyProcess;
}

function writeToPty(id, data) {
  const p = ptys.get(id);
  if (p) p.write(data);
}

function resizePty(id, cols, rows) {
  const p = ptys.get(id);
  if (p) {
    try {
      p.resize(cols, rows);
    } catch (e) {
      // pty may have already exited
    }
  }
}

function getPtyMeta(id) {
  return ptyMeta.get(id) || null;
}

function killPty(id) {
  const p = ptys.get(id);
  if (p) {
    p.kill();
    ptys.delete(id);
    ptyMeta.delete(id);
  }
}

function killAllPtys() {
  for (const [id, p] of ptys) {
    try {
      p.kill();
    } catch (e) {
      // ignore
    }
  }
  ptys.clear();
}

function getPtyPid(id) {
  const p = ptys.get(id);
  return p ? p.pid : null;
}

function getAllPtyInfo() {
  const result = [];
  for (const [id, p] of ptys) {
    const meta = ptyMeta.get(id);
    result.push({
      id,
      pid: p.pid,
      command: meta?.command || 'unknown',
      startTime: meta?.startTime || 0,
    });
  }
  return result;
}

module.exports = { createPty, writeToPty, resizePty, killPty, killAllPtys, getPtyMeta, getPtyPid, getAllPtyInfo };
