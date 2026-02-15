const http = require('http');
const { getTasks, getTask, createTask, deleteTask, lockTask, unlockTask, updateTaskState } = require('./task-store');

let server = null;

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function startTaskServer() {
  server = http.createServer(async (req, res) => {
    // CORS for local use
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = url.pathname;
    const project = url.searchParams.get('project');

    try {
      // GET /tasks — list all tasks
      if (req.method === 'GET' && pathname === '/tasks') {
        if (!project) return sendJson(res, 400, { error: 'Missing ?project= parameter' });
        const tasks = getTasks(project);
        return sendJson(res, 200, { tasks });
      }

      // POST /tasks — create task
      if (req.method === 'POST' && pathname === '/tasks') {
        if (!project) return sendJson(res, 400, { error: 'Missing ?project= parameter' });
        const body = await parseBody(req);
        if (!body.title) return sendJson(res, 400, { error: 'Missing "title" in body' });
        const result = createTask(project, body);
        return sendJson(res, result.success ? 201 : 400, result);
      }

      // Match /tasks/:id routes
      const taskMatch = pathname.match(/^\/tasks\/([^/]+)$/);
      const taskActionMatch = pathname.match(/^\/tasks\/([^/]+)\/(lock|unlock|state)$/);

      // DELETE /tasks/:id — delete task
      if (req.method === 'DELETE' && taskMatch) {
        if (!project) return sendJson(res, 400, { error: 'Missing ?project= parameter' });
        const result = deleteTask(project, taskMatch[1]);
        return sendJson(res, result.success ? 200 : 404, result);
      }

      // GET /tasks/:id — single task
      if (req.method === 'GET' && taskMatch) {
        if (!project) return sendJson(res, 400, { error: 'Missing ?project= parameter' });
        const task = getTask(project, taskMatch[1]);
        if (!task) return sendJson(res, 404, { error: 'Task not found' });
        return sendJson(res, 200, { task });
      }

      // POST /tasks/:id/lock
      if (req.method === 'POST' && taskActionMatch && taskActionMatch[2] === 'lock') {
        if (!project) return sendJson(res, 400, { error: 'Missing ?project= parameter' });
        const body = await parseBody(req);
        if (!body.agent) return sendJson(res, 400, { error: 'Missing "agent" in body' });
        const result = lockTask(project, taskActionMatch[1], body.agent);
        return sendJson(res, result.success ? 200 : 409, result);
      }

      // POST /tasks/:id/unlock
      if (req.method === 'POST' && taskActionMatch && taskActionMatch[2] === 'unlock') {
        if (!project) return sendJson(res, 400, { error: 'Missing ?project= parameter' });
        const body = await parseBody(req);
        if (!body.agent) return sendJson(res, 400, { error: 'Missing "agent" in body' });
        const result = unlockTask(project, taskActionMatch[1], body.agent);
        return sendJson(res, result.success ? 200 : 403, result);
      }

      // POST /tasks/:id/state
      if (req.method === 'POST' && taskActionMatch && taskActionMatch[2] === 'state') {
        if (!project) return sendJson(res, 400, { error: 'Missing ?project= parameter' });
        const body = await parseBody(req);
        if (!body.state) return sendJson(res, 400, { error: 'Missing "state" in body' });
        const result = updateTaskState(project, taskActionMatch[1], body.state, body.agent);
        return sendJson(res, result.success ? 200 : 403, result);
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (e) {
      sendJson(res, 500, { error: e.message });
    }
  });

  server.listen(0, '127.0.0.1', () => {
    const port = server.address().port;
    global.taskServerPort = port;
    console.log(`Task server listening on http://127.0.0.1:${port}`);
  });

  return server;
}

function stopTaskServer() {
  if (server) {
    server.close();
    server = null;
  }
}

module.exports = { startTaskServer, stopTaskServer };
