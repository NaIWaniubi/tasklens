// TaskLens v3 开放规划器 —— STRIPS 式逆向手段-目的分析 (Means-Ends Analysis)
// 关键: 这里没有任何一行提到任务/场景名。计划由技能前后置条件的组合搜索产生，
// 因此对从未见过的任务同样成立 —— 这是对「场景枚举」质疑的代码级回答。
// 只做深度受限搜索(MAX_DEPTH)与节点预算(MAX_NODES)护栏。

const MAX_NODES = 6000;
const MAX_DEPTH = 14;

export function searchPlan(goals, belief, pool) {
  const ctx = { nodes: 0 };

  const solve = (gs, b, stack, depth) => {
    if (ctx.nodes++ > MAX_NODES) return null;
    if (depth > MAX_DEPTH) return null;
    const open = gs.filter(g => !b.has(g));
    if (open.length === 0) return [];
    const candsFor = (g) => pool.filter(a => a.simAdd.includes(g) && !a.pre.includes(g));
    open.sort((x, y) => candsFor(x).length - candsFor(y).length || x.localeCompare(y));
    const g = open[0];
    if (stack.has(g)) return null;
    const rest = open.filter(x => x !== g);
    for (const c of candsFor(g).sort((x, y) => x.label.localeCompare(y.label))) {
      const nb = new Set(b);
      const sub1 = solve(c.pre.filter(p => !nb.has(p)), nb, new Set([...stack, g]), depth + 1);
      if (!sub1) continue;
      for (const a of sub1) {
        for (const d of a.simDel) nb.delete(d);
        for (const x of a.simAdd) nb.add(x);
      }
      for (const d of c.simDel) nb.delete(d);
      for (const x of c.simAdd) nb.add(x);
      const sub2 = solve(rest, nb, new Set([...stack, g]), depth + 1);
      if (sub2) return [...sub1, c, ...sub2];
    }
    return null;
  };

  return solve(goals, belief, new Set(), 0);
}
