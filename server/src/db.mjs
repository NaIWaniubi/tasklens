import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS task_runs (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  status TEXT NOT NULL,
  session_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS evidence (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  step_id TEXT,
  kind TEXT,
  payload_json TEXT,
  verdict TEXT,
  confidence REAL,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS memory_entries (
  id TEXT PRIMARY KEY,
  run_id TEXT,
  kind TEXT,
  content TEXT,
  source_evidence_ids TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS metric_events (
  id TEXT PRIMARY KEY,
  run_id TEXT,
  step_id TEXT,
  type TEXT,
  value REAL,
  metadata_json TEXT,
  occurred_at TEXT
);
CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  run_id TEXT,
  content TEXT NOT NULL,
  source TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_run ON events(run_id, created_at);
CREATE INDEX IF NOT EXISTS idx_evidence_run ON evidence(run_id, created_at);
CREATE INDEX IF NOT EXISTS idx_notes_run ON notes(run_id, created_at);
`;

export function openDatabase(filename = ':memory:') {
  if (filename !== ':memory:') {
    mkdirSync(path.dirname(path.resolve(filename)), { recursive: true });
  }
  const db = new DatabaseSync(filename);
  db.exec(SCHEMA);
  return db;
}

export function saveRun(db, session) {
  db.prepare(`
    INSERT INTO task_runs (id, template_id, status, session_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      template_id=excluded.template_id,
      status=excluded.status,
      session_json=excluded.session_json,
      created_at=excluded.created_at,
      updated_at=excluded.updated_at
  `).run(
    session.id,
    session.templateId,
    session.status,
    JSON.stringify(session),
    session.createdAt,
    session.updatedAt
  );

  const insertEvent = db.prepare(`
    INSERT OR IGNORE INTO events (id, run_id, type, payload_json, created_at)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const event of session.events) {
    insertEvent.run(event.id, session.id, event.type, JSON.stringify(event.payload || {}), event.at);
    db.prepare(`
      INSERT OR IGNORE INTO metric_events (id, run_id, step_id, type, value, metadata_json, occurred_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      event.id,
      session.id,
      event.payload?.stepId || null,
      event.type,
      event.type === 'step.corrected' ? 1 : 0,
      JSON.stringify(event.payload || {}),
      event.at
    );
  }

  const insertEvidence = db.prepare(`
    INSERT OR IGNORE INTO evidence (id, run_id, step_id, kind, payload_json, verdict, confidence, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const step of session.steps) {
    for (const item of step.evidence) {
      insertEvidence.run(
        item.id,
        session.id,
        step.stepId,
        item.kind,
        JSON.stringify(item.payload || {}),
        item.verdict,
        item.confidence,
        item.at
      );
    }
  }
}

export function getRun(db, id) {
  const row = db.prepare('SELECT session_json FROM task_runs WHERE id = ?').get(id);
  return row ? JSON.parse(row.session_json) : null;
}

export function listRuns(db) {
  return db.prepare('SELECT session_json FROM task_runs ORDER BY updated_at DESC').all()
    .map((row) => JSON.parse(row.session_json));
}

export function listEvents(db, runId) {
  return db.prepare(`
    SELECT id, run_id AS runId, type, payload_json AS payloadJson, created_at AS createdAt
    FROM events WHERE run_id = ? ORDER BY created_at ASC, rowid ASC
  `).all(runId).map((row) => ({
    id: row.id,
    runId: row.runId,
    type: row.type,
    payload: JSON.parse(row.payloadJson),
    createdAt: row.createdAt
  }));
}

export function listEvidence(db, runId) {
  return db.prepare(`
    SELECT id, run_id AS runId, step_id AS stepId, kind, payload_json AS payloadJson,
           verdict, confidence, created_at AS createdAt
    FROM evidence WHERE run_id = ? ORDER BY created_at ASC, rowid ASC
  `).all(runId).map((row) => ({
    id: row.id,
    runId: row.runId,
    stepId: row.stepId,
    kind: row.kind,
    payload: JSON.parse(row.payloadJson),
    verdict: row.verdict,
    confidence: row.confidence,
    createdAt: row.createdAt
  }));
}

export function insertNote(db, note) {
  db.prepare(`
    INSERT INTO notes (id, run_id, content, source, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(note.id, note.runId || null, note.content, note.source || 'manual', note.createdAt);
}

export function listNotes(db, query = '') {
  const normalized = `%${query.trim().toLowerCase()}%`;
  return db.prepare(`
    SELECT id, run_id AS runId, content, source, created_at AS createdAt
    FROM notes WHERE lower(content) LIKE ? ORDER BY created_at DESC
  `).all(normalized);
}
