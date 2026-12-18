import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TASKS,
  getTask,
  previewPlan,
  startTask,
  getCurrentStep,
  submitObservation,
  confirmStep,
  reportError,
  skipStep,
  resetTask,
  runTask,
  runBenchmark,
  createNotepad,
  addNote,
  searchNotes,
  extractTodos,
  summarizeSessions,
  World
} from '../src/index.js';

function observeCurrentStep(session, confidence = 0.95) {
  const step = getCurrentStep(session);
  return submitObservation(session, {
    kind: 'vision',
    markers: step.requiredMarkers,
    confidence,
    payload: { source: 'test-camera' }
  });
}

/* ---------------- v3 架构断言: 没有场景枚举 ---------------- */

test('v3 任务目录没有静态 steps：只有目标原子 + 世界定义', () => {
  assert.deepEqual(TASKS.map((task) => task.id), ['bookshelf', 'cooking', 'morning']);
  for (const task of TASKS) {
    assert.equal(Array.isArray(task.steps), false, `${task.id} 不应含静态 steps 枚举`);
    assert.ok(task.goals.length > 0);
    assert.equal(typeof task.build, 'function');
  }
});

test('计划由 Planner 现场搜出：三个任务的初始计划各 6 步且顺序满足前提约束', () => {
  assert.deepEqual(previewPlan('bookshelf').map((s) => s.title), [
    '清点零件', '固定左侧板', '固定右侧板', '安装层板', '对齐背板', '最终检查'
  ]);
  assert.deepEqual(previewPlan('cooking').map((s) => s.title), [
    '准备砧板', '检查刀具', '准备锅具', '加热', '准备餐盘', '完成出品'
  ]);
  const morning = previewPlan('morning');
  assert.equal(morning.length, 6);
  assert.equal(morning[morning.length - 1].title, '完成出门检查');
});

/* ---------------- 会话闭环（保持 v2 对外契约） ---------------- */

test('bookshelf 六步闭环：观察 → 验证 → 执行 → 重新规划', () => {
  let session = startTask('bookshelf');
  assert.equal(session.status, 'active');
  assert.equal(session.steps.length, 6);
  assert.equal(getCurrentStep(session).requiredMarkers.join(','), 'LEFT_PANEL,RIGHT_PANEL');

  for (let index = 0; index < 5; index += 1) {
    const result = observeCurrentStep(session);
    assert.equal(result.result.verdict, 'verified');
  }

  assert.equal(session.currentStepIndex, 5);
  assert.equal(getCurrentStep(session).title, '最终检查');

  // 最后一步 manual：视觉观察不通过，需显式确认
  const manual = submitObservation(session, { kind: 'vision', markers: ['SHELF', 'SCREWS'], confidence: 0.99 });
  assert.equal(manual.result.verdict, 'needs_confirmation');
  assert.equal(manual.result.reason, 'manual_confirmation_required');

  const confirmed = confirmStep(session);
  assert.equal(confirmed.result.verdict, 'verified');
  assert.equal(session.status, 'completed');
  assert.equal(session.metrics.confirmedSteps, 6);
  assert.equal(session.events.at(-1).type, 'task.completed');
});

test('低置信度需要用户确认', () => {
  let session = startTask('bookshelf');
  const low = observeCurrentStep(session, 0.2);
  assert.equal(low.result.verdict, 'needs_confirmation');
  assert.equal(low.result.reason, 'low_confidence');
  assert.equal(session.status, 'needs_confirmation');
  assert.equal(session.currentStepIndex, 0);

  const confirmed = confirmStep(session);
  assert.equal(confirmed.result.verdict, 'verified');
  assert.equal(confirmed.session.currentStepIndex, 1);
  assert.equal(confirmed.session.steps[0].status, 'completed');
});

test('缺失标记不推进任务', () => {
  const session = startTask('bookshelf');
  const result = submitObservation(session, {
    kind: 'vision',
    markers: ['LEFT_PANEL'],
    confidence: 0.99
  });
  assert.equal(result.result.verdict, 'needs_confirmation');
  assert.deepEqual(result.result.missingMarkers, ['RIGHT_PANEL']);
  assert.equal(session.currentStepIndex, 0);
});

test('错误纠正被记录且任务保持 active', () => {
  let session = startTask('bookshelf');
  session = reportError(session, '左侧板装反了');
  assert.equal(session.metrics.errors, 1);
  assert.equal(session.corrections.length, 1);
  assert.equal(session.status, 'active');
  assert.equal(session.events.at(-1).type, 'step.corrected');
});

test('skip 推进并重规划，reset 回到初始计划', () => {
  let session = startTask('morning');
  session = skipStep(session);
  assert.equal(session.currentStepIndex, 1);
  assert.equal(session.steps[0].status, 'skipped');

  const reset = resetTask(session);
  assert.equal(reset.id, session.id);
  assert.equal(reset.currentStepIndex, 0);
  assert.equal(reset.status, 'active');
  assert.equal(reset.metrics.skippedSteps, 0);
});

test('morning 可全程确认完成（manual/hybrid 均可用户确认）', () => {
  const session = startTask('morning');
  let guard = 0;
  while (session.status !== 'completed' && guard < 10) {
    const result = confirmStep(session);
    assert.equal(result.result.verdict, 'verified');
    guard += 1;
  }
  assert.equal(session.status, 'completed');
  assert.equal(guard, 6);
});

/* ---------------- 世界层真值门控 ---------------- */

test('世界层拒绝盲目动作：前提不满足时物理动作失败', () => {
  const w = new World(getTask('bookshelf').build());
  assert.equal(w.act('LEFT_PANEL', 'mount').ok, false); // 未清点零件
  assert.equal(w.act('parts', 'layout').ok, true);
  assert.equal(w.act('LEFT_PANEL', 'mount').ok, true);
  assert.equal(w.act('SHELF', 'place').ok, false); // 右侧板还没装
  assert.equal(w.act('RIGHT_PANEL', 'mount').ok, true);
  assert.equal(w.act('SHELF', 'place').ok, true);
});

/* ---------------- held-out 泛化基准 ---------------- */

test('held-out 20 任务：v2 自主规划 20/20，v1 场景枚举 0/20', () => {
  const { rows, summary } = runBenchmark();
  assert.equal(summary.total, 20);
  assert.equal(summary.v2, 20);
  assert.equal(summary.v1, 0);
  assert.equal(rows.length, 20);
});

test('held-out 扰动任务全部触发重规划并完成', () => {
  const { rows } = runBenchmark();
  for (const id of ['bench_3', 'bench_4', 'tea_4', 'shop_4', 'chore_2']) {
    const row = rows.find((r) => r.id === id);
    assert.ok(row.done, `${id} 应完成`);
    assert.ok(row.metrics.replans > 0, `${id} 应触发重规划`);
  }
});

test('held-out 约束与前提：过敏绕开鸡蛋、开车不吃致困药', () => {
  const { rows } = runBenchmark();
  assert.ok(rows.every((r) => r.done));
});

/* ---------------- 原有记事本 / 指标回归 ---------------- */

test('notepad supports search and todo extraction', () => {
  const store = createNotepad();
  addNote(store, { content: '会议记录：周五交实验报告\n待办：整理 Rokid Demo' });
  addNote(store, { content: '买菜：鸡蛋、牛奶' });
  assert.equal(searchNotes(store, 'Rokid').length, 1);
  assert.equal(searchNotes(store, '鸡蛋').length, 1);
  const todos = extractTodos(store);
  assert.equal(todos.length, 1);
  assert.equal(todos[0].content, '整理 Rokid Demo');
});

test('metrics summarize completion, errors and duration', () => {
  const completed = startTask('bookshelf', { createdAt: '2026-01-01T00:00:00.000Z' });
  for (let index = 0; index < 4; index += 1) {
    observeCurrentStep(completed);
  }
  reportError(completed, '层板装反');
  observeCurrentStep(completed);
  confirmStep(completed);
  completed.completedAt = '2026-01-01T00:08:00.000Z';

  const active = startTask('cooking');
  const metrics = summarizeSessions([completed, active]);
  assert.equal(metrics.totalRuns, 2);
  assert.equal(metrics.completedRuns, 1);
  assert.equal(metrics.completionRate, 50);
  assert.equal(metrics.averageDurationSeconds, 480);
  assert.equal(metrics.totalErrors, 1);
});
