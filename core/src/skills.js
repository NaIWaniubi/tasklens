// TaskLens v3 原子技能库 —— 唯一允许「枚举」的层是技能契约，而不是场景。
// 技能共 10 类: act(物理动作,来自世界 affordance) / move / observe / compare / search / ask / memory / annotate / notify / calc。
// 任何任务 = 目标原子; 计划由 searchPlan 在这些技能的 pre/simAdd 上逆向搜索得出。

const PROP_RE = /^p:([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)=(.+)$/;

const toPlanPre = (p) => {
  const m = PROP_RE.exec(p);
  return m ? `holds(${m[1]},${m[2]}=${m[3]})` : p;
};

const toPlanAdd = (x) => {
  if (!x.startsWith('set:')) return x;
  const body = x.slice(4);
  const eq = body.indexOf('=');
  const path = body.slice(0, eq);
  const val = body.slice(eq + 1);
  const [o, k] = path.split('.');
  return `holds(${o},${k}=${val})`;
};

export function buildPool(w, goals, blacklist = new Set()) {
  const belief = new Set(w.perceive());
  const pool = [];

  // act —— 物理动作。前置 = 已被看见(afford token) + 物理前提映射到信念层
  for (const a of w.def.affordances ?? []) {
    const label = `act(${a.action},${a.obj})`;
    if (blacklist.has(label)) continue;
    pool.push({
      label,
      kind: 'act',
      obj: a.obj,
      action: a.action,
      pre: [`afford(${a.obj},${a.action})`, ...(a.pre ?? []).map(toPlanPre)],
      simAdd: (a.add ?? []).map(toPlanAdd),
      simDel: (a.del ?? []).filter(d => !d.startsWith('unset:')),
      apply: (ww) => ww.act(a.obj, a.action).ok,
    });
  }

  // move
  const curAt = [...belief].find(t => t.startsWith('at(user,'));
  const locs = new Set([w.def.startLoc ?? 'home', ...w.def.objects.filter(o => o.loc).map(o => o.loc)]);
  for (const l of locs) {
    if (curAt === `at(user,${l})`) continue;
    pool.push({
      label: `move(${l})`,
      kind: 'move',
      pre: [],
      simAdd: [`at(user,${l})`],
      simDel: curAt ? [curAt] : [],
      apply: (ww) => {
        ww.move(l);
        return true;
      },
    });
  }

  // compare —— 规划层用真值预测裁决进池; 执行层 compare() 仍需「先观察、先查KB」的信息闸
  for (const rule of w.def.rules ?? []) {
    for (const id of w.props.keys()) {
      const v = w.predictCompare(id, rule);
      if (!v) continue;
      const pre = [`obs(${id})`, `rule(${rule})`];
      if (rule === 'priceCompare') {
        for (const s of w.props.keys()) {
          if (w.props.get(s).has('price')) pre.push(`obs(${s})`);
        }
      }
      pool.push({
        label: `compare(${id},${rule})`,
        kind: 'compare',
        pre,
        simAdd: [v],
        simDel: [],
        apply: (ww) => ww.compare(id, rule) !== null,
      });
    }
  }

  // search —— 外部知识条目
  for (const rule of w.def.rules ?? []) {
    pool.push({
      label: `search(${rule})`,
      kind: 'search',
      pre: [],
      simAdd: [`rule(${rule})`],
      simDel: [],
      apply: (ww) => ww.search(rule),
    });
  }

  // ask —— 澄清缺口(仅当目标里显式存在 resolved 原子时暴露)
  for (const [q, add] of Object.entries(w.def.askAnswers ?? {})) {
    if (!goals.includes(`resolved(${q})`)) continue;
    pool.push({
      label: `ask(${q})`,
      kind: 'ask',
      pre: [],
      simAdd: [`resolved(${q})`, ...add],
      simDel: [],
      apply: (ww) => ww.ask(q),
    });
  }

  // memory / annotate / notify —— 通用记录类技能
  for (const g of goals) {
    let m;
    if ((m = /^mem\(([a-zA-Z0-9_]+),(.+)\)$/.exec(g)) && !belief.has(g)) {
      const key = m[1];
      const val = m[2];
      pool.push({
        label: `memory(${key},${val})`,
        kind: 'memory',
        pre: key === 'user' ? [] : [`obs(${key})`],
        simAdd: [g],
        simDel: [],
        apply: (ww) => {
          ww.memory(key, val);
          return true;
        },
      });
    }
    if ((m = /^annot\(([a-zA-Z0-9_]+)\)$/.exec(g)) && !belief.has(g)) {
      const o = m[1];
      pool.push({
        label: `annotate(${o})`,
        kind: 'annotate',
        pre: [`obs(${o})`],
        simAdd: [g],
        simDel: [],
        apply: (ww) => {
          ww.annotate(o);
          return true;
        },
      });
    }
    if ((m = /^notify\(([a-zA-Z0-9_]+)\)$/.exec(g)) && !belief.has(g)) {
      const k = m[1];
      pool.push({
        label: `notify(${k})`,
        kind: 'notify',
        pre: [],
        simAdd: [g],
        simDel: [],
        apply: (ww) => {
          ww.notify(k);
          return true;
        },
      });
    }
  }

  // observe —— 信息增益兜底: 揭示属性 + 解锁该物体动作
  for (const id of w.props.keys()) {
    if (w.observed.has(id)) continue;
    const p = w.props.get(id);
    const simAdd = [`obs(${id})`];
    for (const [k, v] of p) simAdd.push(`holds(${id},${k}=${v})`);
    for (const a of w.def.affordances ?? []) {
      if (a.obj === id) simAdd.push(`afford(${id},${a.action})`);
    }
    pool.push({
      label: `observe(${id})`,
      kind: 'observe',
      obj: id,
      pre: [],
      simAdd,
      simDel: [],
      apply: (ww) => ww.observe(id),
    });
  }

  return pool;
}
