import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const python = process.env.PYTHON || 'python';
let failed = false;

function run(label, command, args, cwd = root) {
  console.log(`\n=== ${label} ===`);
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32' && command === npm
  });
  if (result.status !== 0) failed = true;
  return result.status;
}

run('core tests', npm, ['test'], path.join(root, 'core'));
run('core typecheck', npm, ['run', 'typecheck'], path.join(root, 'core'));
run('core build', npm, ['run', 'build'], path.join(root, 'core'));
run('vision tests', python, ['-I', '-m', 'unittest', 'discover', '-s', 'tests', '-v'], path.join(root, 'vision'));
run('server tests', npm, ['test'], path.join(root, 'server'));
run('server typecheck', npm, ['run', 'typecheck'], path.join(root, 'server'));
run('web syntax', process.execPath, ['--check', 'app.js'], path.join(root, 'web'));
run('web demo syntax', process.execPath, ['--check', 'demo.js'], path.join(root, 'web'));
run('web build', npm, ['run', 'build'], path.join(root, 'web'));

console.log('\n=== AIUI manifest and page syntax ===');
try {
  const manifest = JSON.parse(readFileSync(path.join(root, 'aiui/app.json'), 'utf-8'));
  if (!manifest.pages.includes('pages/index/index')) throw new Error('app.json missing index page');
  const ink = readFileSync(path.join(root, 'aiui/pages/index/index.ink'), 'utf-8');
  const match = ink.match(/<script setup>([\s\S]*?)<\/script>/);
  if (!match) throw new Error('index.ink missing script setup');
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'tasklens-aiui-check-'));
  const tempFile = path.join(tempDir, 'index.mjs');
  writeFileSync(tempFile, match[1], 'utf-8');
  const result = spawnSync(process.execPath, ['--check', tempFile], { stdio: 'inherit' });
  rmSync(tempDir, { recursive: true, force: true });
  if (result.status !== 0) failed = true;
  console.log('AIUI app.json and script setup syntax OK');
} catch (error) {
  failed = true;
  console.error('AIUI check failed:', error.message);
}

if (failed) {
  console.error('\nTaskLens checks FAILED');
  process.exit(1);
}
console.log('\nTaskLens checks PASSED');
