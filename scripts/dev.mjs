import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const python = process.env.PYTHON || 'python';

function runBuild() {
  const result = spawnSync(npm, ['--prefix', 'web', 'run', 'build'], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status || 1);
}

function startService(name, command, args, cwd, env = {}) {
  const child = spawn(command, args, {
    cwd: path.join(root, cwd),
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false
  });
  child.stdout.on('data', (data) => process.stdout.write(`[${name}] ${data}`));
  child.stderr.on('data', (data) => process.stderr.write(`[${name}] ${data}`));
  child.on('exit', (code) => {
    if (code && code !== 0) console.error(`[${name}] exited with code ${code}`);
  });
  return child;
}

runBuild();
console.log('Starting TaskLens: vision=18765 api=28787 web=5500');

const children = [
  startService('vision', python, ['-I', 'app.py'], 'vision', { PORT: '18765' }),
  startService('api', process.execPath, ['src/cli.mjs'], 'server', {
    PORT: '28787',
    DB_PATH: path.join(root, 'server/data/tasklens.db'),
    VISION_URL: 'http://127.0.0.1:18765/api/vision/verify'
  }),
  startService('web', process.execPath, ['scripts/serve.mjs', '--dist'], 'web', { PORT: '5500' })
];

function shutdown() {
  for (const child of children) {
    try { child.kill(); } catch { /* noop */ }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
