import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { openDatabase } from '../src/db.mjs';
import { createApp, seedDatabase } from '../src/index.mjs';

async function withServer(t) {
  const db = openDatabase(':memory:');
  seedDatabase(db);
  const { server } = createApp({ db, visionUrl: 'http://127.0.0.1:1/api/vision/verify' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const base = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });
  return { base, db };
}

async function json(response) {
  return response.json();
}

test('health and task catalog are public', async (t) => {
  const { base } = await withServer(t);
  const health = await json(await fetch(`${base}/api/health`));
  assert.equal(health.status, 'ok');
  const tasks = await json(await fetch(`${base}/api/tasks`));
  assert.deepEqual(tasks.tasks.map((task) => task.id), ['bookshelf', 'cooking', 'morning']);
});

test('create run, verify observation and confirm step', async (t) => {
  const { base } = await withServer(t);
  const created = await json(await fetch(`${base}/api/runs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ templateId: 'bookshelf' })
  }));
  assert.equal(created.run.status, 'active');
  assert.equal(created.run.currentStep.requiredMarkers.join(','), 'LEFT_PANEL,RIGHT_PANEL');

  const observed = await json(await fetch(`${base}/api/runs/${created.run.id}/observations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'vision', markers: ['LEFT_PANEL', 'RIGHT_PANEL'], confidence: 0.95 })
  }));
  assert.equal(observed.result.verdict, 'verified');
  assert.equal(observed.run.currentStepIndex, 1);

  const confirmed = await json(await fetch(`${base}/api/runs/${created.run.id}/confirm`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ source: 'test' })
  }));
  assert.equal(confirmed.result.verdict, 'verified');
  assert.equal(confirmed.run.currentStepIndex, 2);
});

test('low confidence observation enters needs_confirmation', async (t) => {
  const { base } = await withServer(t);
  const created = await json(await fetch(`${base}/api/runs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ templateId: 'morning' })
  }));
  const observed = await json(await fetch(`${base}/api/runs/${created.run.id}/observations`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'vision', markers: [], confidence: 0.1 })
  }));
  assert.equal(observed.result.verdict, 'needs_confirmation');
  assert.equal(observed.run.status, 'needs_confirmation');
});

test('error correction is persisted in the event stream', async (t) => {
  const { base } = await withServer(t);
  const created = await json(await fetch(`${base}/api/runs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ templateId: 'bookshelf' })
  }));
  await fetch(`${base}/api/runs/${created.run.id}/error`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ message: '左侧板装反' })
  });
  const events = await json(await fetch(`${base}/api/runs/${created.run.id}/events`));
  assert.ok(events.events.some((event) => event.type === 'step.corrected'));

  const skipped = await json(await fetch(`${base}/api/runs/${created.run.id}/skip`, { method: 'POST' }));
  assert.equal(skipped.run.currentStepIndex, 1);
  const reset = await json(await fetch(`${base}/api/runs/${created.run.id}/reset`, { method: 'POST' }));
  assert.equal(reset.run.currentStepIndex, 0);
});

test('notes can be created, searched and listed', async (t) => {
  const { base } = await withServer(t);
  const created = await json(await fetch(`${base}/api/notes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content: '待办：准备 Rokid 真机演示', source: 'test' })
  }));
  assert.equal(created.note.content, '待办：准备 Rokid 真机演示');
  const found = await json(await fetch(`${base}/api/notes?query=Rokid`));
  assert.equal(found.notes.length, 1);
});

test('metrics endpoint returns seeded run summary', async (t) => {
  const { base } = await withServer(t);
  const response = await json(await fetch(`${base}/api/metrics`));
  assert.equal(response.metrics.totalRuns, 3);
  assert.equal(response.metrics.completedRuns, 1);
});

test('SSE endpoint emits a connected event', async (t) => {
  const { base } = await withServer(t);
  const controller = new AbortController();
  const response = await fetch(`${base}/api/events`, { signal: controller.signal });
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  const first = await reader.read();
  const text = Buffer.from(first.value).toString('utf-8');
  assert.match(text, /connected/);
  await reader.cancel();
  controller.abort();
});

test('vision proxy forwards multipart image to vision service', async (t) => {
  const vision = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        detected_markers: ['LEFT_PANEL'],
        matched_markers: ['LEFT_PANEL'],
        missing_markers: ['RIGHT_PANEL'],
        confidence: 0.78,
        needs_confirmation: true,
        evidence: { mock: true }
      }));
    });
  });
  await new Promise((resolve) => vision.listen(0, '127.0.0.1', resolve));
  const visionAddress = vision.address();
  const db = openDatabase(':memory:');
  const { server } = createApp({ db, visionUrl: `http://127.0.0.1:${visionAddress.port}/api/vision/verify` });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => vision.close(resolve));
    db.close();
  });

  const created = await json(await fetch(`http://127.0.0.1:${address.port}/api/runs`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ templateId: 'bookshelf' })
  }));
  const form = new FormData();
  form.append('image', new Blob([Buffer.from('fake-image')], { type: 'image/png' }), 'capture.png');
  form.append('expected_markers', 'LEFT_PANEL,RIGHT_PANEL');
  const response = await json(await fetch(`http://127.0.0.1:${address.port}/api/runs/${created.run.id}/vision`, {
    method: 'POST',
    body: form
  }));
  assert.equal(response.vision.confidence, 0.78);
  assert.equal(response.result.verdict, 'needs_confirmation');
});
