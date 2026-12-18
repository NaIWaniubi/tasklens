import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  openDatabase,
  saveRun,
  listRuns,
  listEvents,
  listEvidence,
  listNotes
} from './db.mjs';
import {
  taskCatalog,
  createRun,
  loadRunView,
  observeRun,
  confirmRun,
  errorRun,
  skipRun,
  resetRun,
  metrics,
  createNote
} from './core-adapter.mjs';
import {
  startTask,
  getCurrentStep,
  submitObservation,
  confirmStep
} from '../../core/src/index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STATIC_DIR = path.resolve(HERE, '../../web/dist');
const JSON_LIMIT = 1024 * 1024;

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
  });
  res.end(body);
}

function sendError(res, status, code, message, details = undefined) {
  sendJson(res, status, { error: { code, message, ...(details ? { details } : {}) } });
}

async function readBuffer(req, limit = JSON_LIMIT) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error(`请求体超过 ${Math.floor(limit / 1024 / 1024)}MB 限制`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req, limit = JSON_LIMIT) {
  const body = await readBuffer(req, limit);
  if (!body.length) return {};
  try {
    return JSON.parse(body.toString('utf-8'));
  } catch {
    throw new Error('请求体不是合法 JSON');
  }
}

function contentTypeFor(filename) {
  const ext = path.extname(filename).toLowerCase();
  return {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.wav': 'audio/wav',
    '.ico': 'image/x-icon'
  }[ext] || 'application/octet-stream';
}

async function serveStatic(res, staticDir, pathname) {
  let relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let filename = path.resolve(staticDir, relative);
  if (!filename.startsWith(path.resolve(staticDir))) {
    sendError(res, 403, 'forbidden', '禁止访问');
    return;
  }
  try {
    const info = await stat(filename);
    if (info.isDirectory()) {
      filename = path.join(filename, 'index.html');
    }
  } catch {
    filename = path.join(staticDir, 'index.html');
  }
  try {
    const data = await readFile(filename);
    res.writeHead(200, {
      'Content-Type': contentTypeFor(filename),
      'Content-Length': data.length,
      'Access-Control-Allow-Origin': '*'
    });
    res.end(data);
  } catch {
    sendError(res, 404, 'not_found', '页面不存在');
  }
}

export function seedDatabase(db) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM task_runs').get();
  if (row.count > 0) return;

  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();

  const completed = startTask('bookshelf', { createdAt: new Date(now - day).toISOString() });
  for (let index = 0; index < 5; index += 1) {
    const step = getCurrentStep(completed);
    submitObservation(completed, {
      kind: 'vision',
      markers: step.requiredMarkers,
      confidence: 0.96,
      payload: { source: 'seed' }
    });
  }
  confirmStep(completed, { source: 'seed' });
  completed.completedAt = new Date(now - day + 8 * 60 * 1000).toISOString();
  completed.updatedAt = completed.completedAt;
  saveRun(db, completed);

  const cooking = startTask('cooking', { createdAt: new Date(now - 30 * 60 * 1000).toISOString() });
  const cookingStep = getCurrentStep(cooking);
  submitObservation(cooking, {
    kind: 'vision',
    markers: cookingStep.requiredMarkers,
    confidence: 0.92,
    payload: { source: 'seed' }
  });
  saveRun(db, cooking);

  const morning = startTask('morning', { createdAt: new Date(now - 10 * 60 * 1000).toISOString() });
  submitObservation(morning, {
    kind: 'vision',
    markers: [],
    confidence: 0.18,
    payload: { source: 'seed', note: '镜头遮挡，等待用户确认' }
  });
  saveRun(db, morning);

  createNote(db, { runId: completed.id, content: '书架组装完成。层板装反一次，已纠正。\n待办：把二维码标记贴回收纳盒', source: 'seed' });
  createNote(db, { runId: cooking.id, content: '烹饪任务进行中。\n待办：加热完成后确认火源', source: 'seed' });
}

export function createApp({ db, visionUrl = 'http://127.0.0.1:18765/api/vision/verify', staticDir = DEFAULT_STATIC_DIR } = {}) {
  const database = db || openDatabase(':memory:');
  const clients = new Set();

  const broadcast = (payload) => {
    const frame = `data: ${JSON.stringify(payload)}\n\n`;
    for (const client of clients) {
      try {
        client.write(frame);
      } catch {
        clients.delete(client);
      }
    }
  };

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'
      });
      res.end();
      return;
    }

    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    try {
      if (pathname === '/api/health') {
        sendJson(res, 200, { status: 'ok', service: 'tasklens-server', time: new Date().toISOString() });
        return;
      }

      if (pathname === '/api/tasks' && req.method === 'GET') {
        sendJson(res, 200, { tasks: taskCatalog() });
        return;
      }

      if (pathname === '/api/runs' && req.method === 'GET') {
        sendJson(res, 200, { runs: listRuns(database).map((run) => ({
          id: run.id,
          templateId: run.templateId,
          status: run.status,
          currentStepIndex: run.currentStepIndex,
          progress: {
            completed: run.steps.filter((step) => step.status === 'completed').length,
            total: run.steps.length
          },
          createdAt: run.createdAt,
          updatedAt: run.updatedAt
        })) });
        return;
      }

      if (pathname === '/api/runs' && req.method === 'POST') {
        const body = await readJson(req);
        const run = createRun(database, body.templateId);
        broadcast({ type: 'run.created', runId: run.id, run });
        sendJson(res, 201, { run });
        return;
      }

      const runMatch = pathname.match(/^\/api\/runs\/([^/]+)(?:\/(.+))?$/);
      if (runMatch) {
        const runId = decodeURIComponent(runMatch[1]);
        const action = runMatch[2] || '';

        if (!action && req.method === 'GET') {
          const run = loadRunView(database, runId);
          if (!run) sendError(res, 404, 'run_not_found', '任务不存在');
          else sendJson(res, 200, { run });
          return;
        }

        if (action === 'observations' && req.method === 'POST') {
          const body = await readJson(req);
          const result = observeRun(database, runId, body);
          if (!result) sendError(res, 404, 'run_not_found', '任务不存在');
          else {
            broadcast({ type: 'run.updated', runId, run: result.view, result: result.result });
            sendJson(res, 200, { run: result.view, result: result.result });
          }
          return;
        }

        if (action === 'vision' && req.method === 'POST') {
          const raw = await readBuffer(req, 12 * 1024 * 1024);
          const request = new Request('http://localhost/api/vision/verify', {
            method: 'POST',
            headers: { 'content-type': req.headers['content-type'] || '' },
            body: raw
          });
          const form = await request.formData();
          const image = form.get('image');
          if (!image || typeof image === 'string') {
            sendError(res, 400, 'image_required', '缺少图片文件 image');
            return;
          }
          const expected = String(form.get('expected_markers') || '');
          const forwardForm = new FormData();
          forwardForm.append('image', image, image.name || 'capture.jpg');
          forwardForm.append('expected_markers', expected);
          const visionResponse = await fetch(visionUrl, { method: 'POST', body: forwardForm });
          const visionResult = await visionResponse.json();
          if (!visionResponse.ok) {
            sendError(res, visionResponse.status, 'vision_error', visionResult?.error?.message || '视觉服务处理失败');
            return;
          }
          const result = observeRun(database, runId, {
            kind: 'vision',
            markers: visionResult.matched_markers || [],
            confidence: visionResult.confidence || 0,
            payload: visionResult
          });
          if (!result) sendError(res, 404, 'run_not_found', '任务不存在');
          else {
            broadcast({ type: 'run.updated', runId, run: result.view, result: result.result, vision: visionResult });
            sendJson(res, 200, { vision: visionResult, run: result.view, result: result.result });
          }
          return;
        }

        if (action === 'vision/base64' && req.method === 'POST') {
          const body = await readJson(req, 16 * 1024 * 1024);
          if (!body.imageBase64) {
            sendError(res, 400, 'image_required', '缺少 imageBase64');
            return;
          }
          const imageBuffer = Buffer.from(String(body.imageBase64).replace(/^data:[^;]+;base64,/, ''), 'base64');
          const forwardForm = new FormData();
          forwardForm.append('image', new Blob([imageBuffer], { type: body.mimeType || 'image/jpeg' }), 'capture.jpg');
          forwardForm.append('expected_markers', String(body.expected_markers || ''));
          const visionResponse = await fetch(visionUrl, { method: 'POST', body: forwardForm });
          const visionResult = await visionResponse.json();
          if (!visionResponse.ok) {
            sendError(res, visionResponse.status, 'vision_error', visionResult?.error?.message || '视觉服务处理失败');
            return;
          }
          const result = observeRun(database, runId, {
            kind: 'vision',
            markers: visionResult.matched_markers || [],
            confidence: visionResult.confidence || 0,
            payload: visionResult
          });
          if (!result) sendError(res, 404, 'run_not_found', '任务不存在');
          else {
            broadcast({ type: 'run.updated', runId, run: result.view, result: result.result, vision: visionResult });
            sendJson(res, 200, { vision: visionResult, run: result.view, result: result.result });
          }
          return;
        }

        if (action === 'confirm' && req.method === 'POST') {
          const body = await readJson(req);
          const result = confirmRun(database, runId, body);
          if (!result) sendError(res, 404, 'run_not_found', '任务不存在');
          else {
            broadcast({ type: 'run.updated', runId, run: result.view, result: result.result });
            sendJson(res, 200, { run: result.view, result: result.result });
          }
          return;
        }

        if (action === 'error' && req.method === 'POST') {
          const body = await readJson(req);
          const result = errorRun(database, runId, body.message || '');
          if (!result) sendError(res, 404, 'run_not_found', '任务不存在');
          else {
            broadcast({ type: 'run.updated', runId, run: result.view });
            sendJson(res, 200, { run: result.view });
          }
          return;
        }

        if (action === 'skip' && req.method === 'POST') {
          const result = skipRun(database, runId);
          if (!result) sendError(res, 404, 'run_not_found', '任务不存在');
          else {
            broadcast({ type: 'run.updated', runId, run: result.view });
            sendJson(res, 200, { run: result.view });
          }
          return;
        }

        if (action === 'reset' && req.method === 'POST') {
          const result = resetRun(database, runId);
          if (!result) sendError(res, 404, 'run_not_found', '任务不存在');
          else {
            broadcast({ type: 'run.updated', runId, run: result.view });
            sendJson(res, 200, { run: result.view });
          }
          return;
        }

        if (action === 'events' && req.method === 'GET') {
          sendJson(res, 200, { events: listEvents(database, runId) });
          return;
        }

        if (action === 'evidence' && req.method === 'GET') {
          sendJson(res, 200, { evidence: listEvidence(database, runId) });
          return;
        }
      }

      if (pathname === '/api/notes' && req.method === 'GET') {
        sendJson(res, 200, { notes: listNotes(database, url.searchParams.get('query') || '') });
        return;
      }

      if (pathname === '/api/notes' && req.method === 'POST') {
        const body = await readJson(req);
        const note = createNote(database, body);
        broadcast({ type: 'note.created', note });
        sendJson(res, 201, { note });
        return;
      }

      if (pathname === '/api/metrics' && req.method === 'GET') {
        sendJson(res, 200, { metrics: metrics(database) });
        return;
      }

      if (pathname === '/api/events' && req.method === 'GET') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
          'Access-Control-Allow-Origin': '*'
        });
        res.write('retry: 2000\n\n');
        res.write(`data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`);
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendError(res, 404, 'not_found', '接口不存在');
        return;
      }

      if (req.method === 'GET') {
        await serveStatic(res, staticDir, pathname);
        return;
      }

      sendError(res, 404, 'not_found', '接口不存在');
    } catch (error) {
      sendError(res, 400, 'bad_request', error.message || '请求处理失败');
    }
  });

  server.on('close', () => {
    for (const client of clients) {
      try { client.end(); } catch { /* noop */ }
    }
    clients.clear();
  });

  return { server, db: database, broadcast };
}

export async function main() {
  const dbPath = process.env.DB_PATH || path.resolve(HERE, '../data/tasklens.db');
  const db = openDatabase(dbPath);
  seedDatabase(db);
  const { server } = createApp({
    db,
    visionUrl: process.env.VISION_URL || 'http://127.0.0.1:18765/api/vision/verify',
    staticDir: DEFAULT_STATIC_DIR
  });
  const port = Number(process.env.PORT || 28787);
  const host = process.env.HOST || '127.0.0.1';
  server.listen(port, host, () => {
    console.log(`TaskLens server listening on http://${host}:${port}`);
  });
}
