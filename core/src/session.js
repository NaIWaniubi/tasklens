// TaskLens v3 会话层：把「自主规划 Agent 的实时计划」投影成旧 UI/服务使用的 step 形状会话。
// 核心哲学变化: 旧版 state-machine.js 是「按写死的步骤推进」；
// 新版每一步都重新 Perceive → Plan（searchPlan），步骤列表是计划的影子，不是流程的剧本。
import { randomUUID } from 'node:crypto';
import { getTask, describeAction } from './tasks.js';
import { World } from './world.js';
import { buildPool } from './skills.js';
import { searchPlan } from './planner.js';

function nowIso() {
  return new Date().toISOString();
}

export function appendEvent(session, type, payload = {}) {
  const event = { id: randomUUID(), type, payload, at: nowIso() };
  session.events.push(event);
  session.updatedAt = event.at;
  return event;
}

function buildWorld(task) {
  return new World(task.build());
}

function restoreWorld(task, session) {
  return World.fromState(task.build(), session.state);
}

/** 当前世界状态下的剩余计划（Action[]）—— 每次规划都是现场重新求解 */
export function computePlan(task, world) {
  const belief = new Set(world.perceive());
  const pool = buildPool(world, task.goals, new Set());
  return searchPlan(task.goals, belief, pool) ?? [];
}

/** 只读预览: 给 /api/tasks 用的「初始计划」描述符列表（无副作用） */
export function previewPlan(templateId) {
  const task = typeof templateId === 'string' ? getTask(templateId) : templateId;
  if (!task) return [];
  const world = buildWorld(task);
  return computePlan(task, world).map((a) => describeAction(a, world.def, world));
}

function stepStateFromDescriptor(desc, index) {
  return { ...desc, status: index === 0 ? 'active' : 'pending', attempts: 0, evidence: [], errorCount: 0 };
}

/** 重新感知 → 重新规划 → 重建 session.steps（已完成历史 + 当前计划） */
function refresh(session, task) {
  const world = restoreWorld(task, session);
  const belief = new Set(world.perceive());
  const goalsDone = task.goals.every((g) => belief.has(g));

  if (goalsDone) {
    if (session.status !== 'completed') {
      session.status = 'completed';
      session.completedAt = nowIso();
      appendEvent(session, 'task.completed', { templateId: session.templateId });
    }
    session.steps = session.completedSteps.slice();
    session.currentStepIndex = session.steps.length;
    return { completed: true, plan: [] };
  }

  const plan = computePlan(task, world);
  const descs = plan.map((a, i) => stepStateFromDescriptor(describeAction(a, world.def, world), i));
  session.steps = [...session.completedSteps.slice(), ...descs];
  session.currentStepIndex = session.completedSteps.length;
  return { completed: false, plan };
}

/** 创建会话（不写事件） */
export function createSession(templateId, options = {}) {
  const task = getTask(templateId);
  if (!task) throw new Error(`Unknown task template: ${templateId}`);
  const world = buildWorld(task);
  const createdAt = options.createdAt || nowIso();
  const session = {
    id: options.id || randomUUID(),
    templateId,
    status: 'active',
    currentStepIndex: 0,
    context: options.context || {},
    corrections: [],
    state: world.toState(),
    completedSteps: [],
    steps: [],
    metrics: { prompts: 0, errors: 0, confirmedSteps: 0, skippedSteps: 0 },
    events: [],
    createdAt,
    updatedAt: createdAt,
    completedAt: null,
  };
  refresh(session, task);
  return session;
}

export function startTask(templateId, options = {}) {
  const session = createSession(templateId, options);
  session.metrics.prompts += 1;
  appendEvent(session, 'task.started', { templateId });
  const step = session.steps[0];
  if (step) appendEvent(session, 'step.prompted', { stepId: step.stepId });
  return session;
}

export function getCurrentStep(session) {
  if (!session || session.status === 'completed') return null;
  return session.steps[session.currentStepIndex] || null;
}

export function getCurrentStepState(session) {
  return session.steps[session.currentStepIndex] || null;
}

function normalizeMarkers(observation) {
  const markers = observation.markers ?? observation.payload?.markers ?? [];
  return Array.isArray(markers) ? markers.map(String) : [];
}

export function submitObservation(session, observation = {}) {
  if (!['active', 'needs_confirmation'].includes(session.status)) {
    appendEvent(session, 'observation.ignored', { reason: 'task_not_active' });
    return { session, result: { verdict: 'ignored', reason: 'task_not_active' } };
  }

  const task = getTask(session.templateId);
  const world = restoreWorld(task, session);
  const belief = new Set(world.perceive());
  const pool = buildPool(world, task.goals, new Set());
  const plan = searchPlan(task.goals, belief, pool) ?? [];
  const current = plan[0] || null;
  const stepState = session.steps[session.currentStepIndex] || null;

  if (!current || !stepState) {
    appendEvent(session, 'observation.ignored', { reason: 'no_active_step' });
    return { session, result: { verdict: 'ignored', reason: 'no_active_step' } };
  }

  const desc = describeAction(current, world.def, world);
  const markers = normalizeMarkers(observation);
  const confidence = Number(observation.confidence ?? observation.payload?.confidence ?? 0);
  const userConfirm = observation.userConfirm === true;
  const matchedMarkers = desc.requiredMarkers.filter((m) => markers.includes(m));
  const missingMarkers = desc.requiredMarkers.filter((m) => !markers.includes(m));
  const minConfidence = desc.verification?.minConfidence ?? 0;

  let verdict;
  let reason;
  if (desc.verification?.mode === 'manual' && !userConfirm) {
    verdict = 'needs_confirmation';
    reason = 'manual_confirmation_required';
  } else if (missingMarkers.length > 0 && !userConfirm) {
    verdict = 'needs_confirmation';
    reason = 'missing_markers';
  } else if (confidence < minConfidence && !userConfirm) {
    verdict = 'needs_confirmation';
    reason = 'low_confidence';
  } else {
    verdict = 'verified';
    reason = userConfirm ? 'user_confirmed' : 'markers_matched';
  }

  const result = {
    verdict,
    reason,
    confidence: userConfirm ? Math.max(confidence, minConfidence) : confidence,
    matchedMarkers,
    missingMarkers,
  };
  const evidence = {
    id: randomUUID(),
    kind: observation.kind || 'manual',
    payload: observation.payload || {},
    markers,
    verdict: result.verdict,
    confidence: result.confidence,
    reason: result.reason,
    at: nowIso(),
  };

  stepState.attempts += 1;
  stepState.evidence.push(evidence);

  if (result.verdict === 'verified') {
    // 反思层: 感知说完成, 但世界真值门控拒绝 → 不推进
    const ok = Boolean(current.apply(world));
    if (!ok) {
      result.verdict = 'needs_confirmation';
      result.reason = 'precondition_failed';
      evidence.verdict = result.verdict;
      evidence.reason = result.reason;
      session.status = 'needs_confirmation';
      appendEvent(session, 'step.needs_confirmation', {
        stepId: stepState.stepId,
        evidenceId: evidence.id,
        reason: result.reason,
      });
      return { session, result, evidence };
    }

    session.state = world.toState();
    stepState.status = 'completed';
    session.metrics.confirmedSteps += 1;
    appendEvent(session, 'step.completed', {
      stepId: stepState.stepId,
      evidenceId: evidence.id,
      verdict: evidence.verdict,
      confidence: evidence.confidence,
    });
    session.completedSteps.push(stepState);

    const { completed } = refresh(session, task);
    if (!completed) {
      session.status = 'active';
      const next = session.steps[session.currentStepIndex];
      if (next) {
        session.metrics.prompts += 1;
        appendEvent(session, 'step.prompted', { stepId: next.stepId });
      }
    } else {
      session.status = 'completed';
    }
  } else {
    session.status = 'needs_confirmation';
    appendEvent(session, 'step.needs_confirmation', {
      stepId: stepState.stepId,
      evidenceId: evidence.id,
      reason: result.reason,
      missingMarkers: result.missingMarkers,
      confidence: result.confidence,
    });
  }

  return { session, result, evidence };
}

export function confirmStep(session, payload = {}) {
  if (!['active', 'needs_confirmation'].includes(session.status)) {
    return { session, result: { verdict: 'ignored', reason: 'task_not_active' } };
  }
  return submitObservation(session, {
    kind: 'user_confirmation',
    userConfirm: true,
    confidence: 1,
    payload,
  });
}

export function reportError(session, message = '') {
  if (!['active', 'needs_confirmation'].includes(session.status)) {
    return session;
  }
  const stepState = session.steps[session.currentStepIndex] || null;
  if (stepState) stepState.errorCount += 1;
  session.metrics.errors += 1;
  session.corrections.push({
    id: randomUUID(),
    stepId: stepState?.stepId ?? null,
    message,
    at: nowIso(),
  });
  session.status = 'active';
  appendEvent(session, 'step.corrected', { stepId: stepState?.stepId ?? null, message });
  return session;
}

export function skipStep(session) {
  if (!['active', 'needs_confirmation'].includes(session.status)) {
    return session;
  }
  const task = getTask(session.templateId);
  const world = restoreWorld(task, session);
  const belief = new Set(world.perceive());
  const pool = buildPool(world, task.goals, new Set());
  const plan = searchPlan(task.goals, belief, pool) ?? [];
  const current = plan[0] || null;
  const stepState = session.steps[session.currentStepIndex] || null;
  if (!current || !stepState) return session;

  // 跳过 = 用户声明这一步按已完成处理并继续
  if (current.apply(world)) session.state = world.toState();
  stepState.status = 'skipped';
  session.metrics.skippedSteps += 1;
  appendEvent(session, 'step.skipped', { stepId: stepState.stepId });
  session.completedSteps.push(stepState);

  const { completed } = refresh(session, task);
  if (!completed) {
    session.status = 'active';
    const next = session.steps[session.currentStepIndex];
    if (next) {
      session.metrics.prompts += 1;
      appendEvent(session, 'step.prompted', { stepId: next.stepId });
    }
  } else {
    session.status = 'completed';
  }
  return session;
}

export function resetTask(session) {
  const fresh = createSession(session.templateId, { id: session.id, createdAt: session.createdAt });
  fresh.metrics.prompts = 1;
  appendEvent(fresh, 'task.reset', { templateId: fresh.templateId });
  const step = fresh.steps[0];
  if (step) appendEvent(fresh, 'step.prompted', { stepId: step.stepId });
  return fresh;
}

export function completeTask(session) {
  if (session.status === 'completed') return session;
  const task = getTask(session.templateId);
  const world = restoreWorld(task, session);
  const belief = new Set(world.perceive());
  const pool = buildPool(world, task.goals, new Set());
  const plan = searchPlan(task.goals, belief, pool) ?? [];
  const stepState = session.steps[session.currentStepIndex] || null;

  if (plan[0]) {
    plan[0].apply(world);
    session.state = world.toState();
  }
  if (stepState && stepState.status !== 'completed' && stepState.status !== 'skipped') {
    stepState.status = 'completed';
    session.metrics.confirmedSteps += 1;
    session.completedSteps.push(stepState);
  }
  session.status = 'completed';
  session.completedAt = nowIso();
  appendEvent(session, 'task.completed', { templateId: session.templateId, manual: true });
  session.steps = session.completedSteps.slice();
  session.currentStepIndex = session.steps.length;
  return session;
}
