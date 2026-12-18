import { randomUUID } from 'node:crypto';
import {
  TASKS,
  getTask,
  startTask,
  getCurrentStep,
  getCurrentStepState,
  submitObservation,
  confirmStep,
  reportError,
  skipStep,
  resetTask,
  previewPlan,
  summarizeSessions
} from '../../core/src/index.js';
import { getRun, listRuns, saveRun, insertNote } from './db.mjs';

export function taskCatalog() {
  return TASKS.map((task) => ({
    id: task.id,
    title: task.title,
    category: task.category,
    description: task.description,
    estimatedSeconds: task.estimatedSeconds,
    stepCount: previewPlan(task.id).length
  }));
}

export function runView(db, session) {
  const task = getTask(session.templateId);
  const currentStep = getCurrentStep(session);
  const currentStepState = getCurrentStepState(session);
  const completed = session.steps.filter((step) => step.status === 'completed').length;
  return {
    ...session,
    task: task ? {
      id: task.id,
      title: task.title,
      description: task.description,
      category: task.category,
      estimatedSeconds: task.estimatedSeconds,
      goals: task.goals,
      steps: session.steps
    } : null,
    currentStep,
    currentStepState,
    progress: {
      completed,
      total: session.steps.length,
      percent: session.steps.length ? Math.round((completed / session.steps.length) * 100) : 0
    }
  };
}

export function loadRunView(db, id) {
  const session = getRun(db, id);
  return session ? runView(db, session) : null;
}

export function createRun(db, templateId) {
  const session = startTask(templateId);
  saveRun(db, session);
  return runView(db, session);
}

export function mutateRun(db, id, mutator) {
  const session = getRun(db, id);
  if (!session) return null;
  const result = mutator(session);
  saveRun(db, result.session || session);
  return { view: runView(db, result.session || session), result: result.result || null };
}

export function observeRun(db, id, observation) {
  return mutateRun(db, id, (session) => submitObservation(session, observation));
}

export function confirmRun(db, id, payload = {}) {
  return mutateRun(db, id, (session) => confirmStep(session, payload));
}

export function errorRun(db, id, message = '') {
  return mutateRun(db, id, (session) => ({ session: reportError(session, message) }));
}

export function skipRun(db, id) {
  return mutateRun(db, id, (session) => ({ session: skipStep(session) }));
}

export function resetRun(db, id) {
  return mutateRun(db, id, (session) => ({ session: resetTask(session) }));
}

export function metrics(db) {
  return summarizeSessions(listRuns(db));
}

export function createNote(db, input) {
  const note = {
    id: randomUUID(),
    runId: input.runId || input.taskId || null,
    content: String(input.content || '').trim(),
    source: input.source || 'manual',
    createdAt: new Date().toISOString()
  };
  if (!note.content) throw new Error('Note content is required');
  insertNote(db, note);
  return note;
}
