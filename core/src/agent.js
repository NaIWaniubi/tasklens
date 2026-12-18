// PMPAR 闭环执行器 (Perceive → Model → Plan → Act → Reflect) —— 自主任务评测用
// 滚动视野(receding horizon): 每步只执行计划的第一个动作, 然后重新感知、重新规划。
// 反思通道: 世界扰动 → 重规划; 动作被世界拒绝 → 反思并补感知; 同一动作连败 3 次 → 升级求助。
import { World } from './world.js';
import { buildPool } from './skills.js';
import { searchPlan } from './planner.js';

export function runTask(t, maxSteps = 60) {
  const w = new World(t.build());
  const steps = [];
  const metrics = { steps: 0, infoActions: 0, actFailures: 0, replans: 0, escalations: 0 };
  let pending = t.perturb;
  const failKey = new Map();

  const fire = () => {
    if (!pending || steps.length < pending.afterStep) return false;
    const p = pending;
    pending = undefined;
    for (const r of p.removeAtoms ?? []) w.removeAtom(r);
    for (const [o, k, v] of p.setProps ?? []) w.setProp(o, k, v);
    if (p.hideObj) w.unobserve(p.hideObj);
    metrics.replans++;
    return true;
  };

  while (steps.length < maxSteps) {
    const firedNow = fire();
    const belief = new Set(w.perceive());
    if (t.goals.every((g) => belief.has(g))) break;
    const pool = buildPool(w, t.goals, new Set());
    const plan = searchPlan(t.goals, belief, pool);
    if (!plan) {
      metrics.escalations++;
      break;
    }
    const a = plan[0];
    const expected = a.simAdd.filter((x) => !belief.has(x));
    const ok = a.apply(w);
    const nb = new Set(w.perceive());
    const notes = [];
    if (firedNow) notes.push('⚡世界状态发生扰动');
    if (a.kind === 'act' && !ok) {
      metrics.actFailures++;
      metrics.replans++;
      const n = (failKey.get(a.label) ?? 0) + 1;
      failKey.set(a.label, n);
      notes.push('动作被世界拒绝(前提不满足) → 反思: 先补感知再重规划');
      if (n >= 3) {
        notes.push('同一动作连续失败 → 升级求助');
        steps.push({ step: steps.length + 1, action: a.label, kind: a.kind, ok, note: notes.join('；') });
        metrics.escalations++;
        break;
      }
    } else if (a.kind === 'act' && expected.length > 0 && !expected.every((x) => nb.has(x))) {
      metrics.replans++;
      notes.push('执行效果未如期出现 → 重规划');
    }
    if (['observe', 'search', 'ask', 'compare'].includes(a.kind)) metrics.infoActions++;
    steps.push({ step: steps.length + 1, action: a.label, kind: a.kind, ok, note: notes.join('；') || undefined });
  }

  const final = new Set(w.perceive());
  const done = t.goals.every((g) => final.has(g));
  metrics.steps = steps.length;
  return { done, escalated: !done, steps, metrics };
}
