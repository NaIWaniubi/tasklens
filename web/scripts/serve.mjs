import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const useDist = process.argv.includes('--dist');
const base = useDist ? path.join(root, 'dist') : root;
const port = Number(process.env.PORT || 5500);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    let filename = path.resolve(base, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!filename.startsWith(base)) {
      res.writeHead(403); res.end('Forbidden'); return;
    }
    try {
      const info = await stat(filename);
      if (info.isDirectory()) filename = path.join(filename, 'index.html');
    } catch {
      filename = path.join(base, 'index.html');
    }
    const data = await readFile(filename);
    res.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream', 'Content-Length': data.length });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
});

server.listen(port, '127.0.0.1', () => console.log(`TaskLens web demo: http://127.0.0.1:${port}`));
