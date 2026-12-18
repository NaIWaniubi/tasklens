// TaskLens v3 世界状态模型 —— 原子命题世界（零场景分支）
// Atom 语法: rel(arg,...)   例: holds(kettle,state=boiled) / obs(medA) / afford(partX,flip) / verdict(medB,safe) / rule(drivingSafety)
// 设计要点:
//   - truth 是「公开事实流」; props 是物体真值属性; observed 决定属性是否已进入公开事实。
//   - 物理动作由真值门控(pre 不满足 → 拒绝), agent 只能通过反思与重规划纠偏。
//   - 任何 skill / 任务定义都不出现「场景」这个词 —— 场景 = 技能前后置条件的组合涌现。

export const holdsAtom = (o, k, v) => `holds(${o},${k}=${v})`;
const PROP_RE = /^p:([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)=(.+)$/;

export class World {
  constructor(def) {
    this.def = def;
    this.truth = new Set();
    this.props = new Map();
    this.observed = new Set();
    this.userLoc = def.startLoc ?? 'home';
    this.truth.add(`at(user,${this.userLoc})`);
    for (const a of def.baseAtoms ?? []) this.truth.add(a);
    for (const o of def.objects) {
      this.props.set(o.id, new Map(Object.entries(o.props ?? {})));
      if (o.loc) this.truth.add(`located(${o.id},${o.loc})`);
    }
    // 产品任务默认全观察(头戴视角可见全部零件标记); 信息不全的具身任务才需要 observe 进计划
    if (def.initialObserved) {
      for (const o of def.objects) this.observe(o.id);
    }
  }

  /** 会话持久化: 仅存 JSON 可序列化的世界快照 */
  toState() {
    return {
      truth: [...this.truth],
      props: Object.fromEntries([...this.props].map(([id, p]) => [id, Object.fromEntries(p)])),
      observed: [...this.observed],
      userLoc: this.userLoc,
    };
  }

  static fromState(def, state) {
    const w = new World(def);
    if (!state) return w;
    w.truth = new Set(state.truth ?? []);
    w.props = new Map(Object.entries(state.props ?? {}).map(([id, p]) => [id, new Map(Object.entries(p))]));
    w.observed = new Set(state.observed ?? []);
    w.userLoc = state.userLoc ?? def.startLoc ?? 'home';
    return w;
  }

  perceive() {
    return [...this.truth];
  }

  isObserved(o) {
    return this.observed.has(o);
  }

  propVal(o, k) {
    return this.props.get(o)?.get(k);
  }

  /** 主动信息增益: 揭示属性 + 解锁该物体的可用操作 */
  observe(obj) {
    const p = this.props.get(obj);
    if (!p) return false;
    if (this.observed.has(obj)) return true;
    this.observed.add(obj);
    this.truth.add(`obs(${obj})`);
    for (const [k, v] of p) this.truth.add(holdsAtom(obj, k, v));
    for (const a of this.def.affordances) {
      if (a.obj === obj) this.truth.add(`afford(${obj},${a.action})`);
    }
    return true;
  }

  /** 评测扰动: 视野丢失 / 被遮挡 */
  unobserve(obj) {
    if (!this.observed.delete(obj)) return;
    this.truth.delete(`obs(${obj})`);
    const p = this.props.get(obj);
    if (!p) return;
    for (const [k, v] of p) this.truth.delete(holdsAtom(obj, k, v));
    for (const a of this.def.affordances) {
      if (a.obj === obj) this.truth.delete(`afford(${obj},${a.action})`);
    }
  }

  /** 修改真值属性并同步公开视图 */
  setProp(obj, key, val) {
    const p = this.props.get(obj);
    if (!p) return;
    const old = p.get(key);
    if (old !== undefined) this.truth.delete(holdsAtom(obj, key, old));
    p.set(key, val);
    if (this.observed.has(obj)) this.truth.add(holdsAtom(obj, key, val));
  }

  removeAtom(a) {
    this.truth.delete(a);
  }

  preOK(atom) {
    const m = PROP_RE.exec(atom);
    if (m) return this.props.get(m[1])?.get(m[2]) === m[3];
    return this.truth.has(atom);
  }

  /** 物理动作: 世界按真值执行门控 */
  act(obj, action) {
    const a = this.def.affordances.find(f => f.obj === obj && f.action === action);
    if (!a) return { ok: false, reason: 'no-affordance' };
    if (!this.observed.has(obj)) return { ok: false, reason: 'not-observed' };
    for (const p of a.pre ?? []) {
      if (!this.preOK(p)) return { ok: false, reason: 'pre-fail: ' + p };
    }
    for (const d of a.del ?? []) this.truth.delete(d);
    for (const x of a.add ?? []) {
      if (x.startsWith('set:')) {
        const body = x.slice(4);
        const eq = body.indexOf('=');
        const path = body.slice(0, eq);
        const val = body.slice(eq + 1);
        const [o, k] = path.split('.');
        this.setProp(o, k, val);
      } else {
        this.truth.add(x);
      }
    }
    return { ok: true };
  }

  move(loc) {
    const cur = [...this.truth].find(t => t.startsWith('at(user,'));
    if (cur) this.truth.delete(cur);
    this.userLoc = loc;
    this.truth.add(`at(user,${loc})`);
  }

  search(rule) {
    if (!(this.def.rules ?? []).includes(rule)) return false;
    this.truth.add(`rule(${rule})`);
    return true;
  }

  ask(q) {
    const add = this.def.askAnswers?.[q];
    if (!add) return false;
    this.truth.add(`resolved(${q})`);
    for (const a of add) this.truth.add(a);
    return true;
  }

  annotate(obj) {
    this.truth.add(`annot(${obj})`);
  }
  notify(key) {
    this.truth.add(`notify(${key})`);
  }
  memory(key, val) {
    this.truth.add(`mem(${key},${val})`);
  }

  /** compare 真值门控: 此刻世界会产生的裁决原子; null = 信息不足 */
  peekCompare(obj, rule) {
    const p = this.props.get(obj);
    if (!p) return null;
    if (rule === 'drivingSafety') {
      if (!this.truth.has('rule(drivingSafety)')) return null;
      const d = p.get('drowsy');
      if (d === undefined) return null;
      if (!this.observed.has(obj)) return null;
      const driving = this.truth.has('constraint(drivingTonight)') || this.truth.has('userConstraint(drivingTonight)');
      const safe = driving ? d !== 'high' : true;
      return `verdict(${obj},${safe ? 'safe' : 'unsafe'})`;
    }
    if (rule === 'priceCompare') {
      if (!this.truth.has('rule(priceCompare)')) return null;
      const shops = [...this.props.keys()].filter(o => this.props.get(o).has('price'));
      if (shops.length === 0 || !shops.every(o => this.observed.has(o))) return null;
      if (!shops.includes(obj)) return null;
      let best = null;
      let bp = Infinity;
      for (const o of shops) {
        const pp = this.props.get(o);
        if (pp.get('stock') !== 'yes') continue;
        const pr = Number(pp.get('price'));
        if (pr < bp) {
          bp = pr;
          best = o;
        }
      }
      if (best === null) return null;
      return `verdict(${obj},${obj === best ? 'best' : 'notbest'})`;
    }
    return null;
  }

  /** 规划层预测(不受 已观察/已查KB 信息闸限制): 仅供 Planner 知道「比对能产出什么」 */
  predictCompare(obj, rule) {
    const p = this.props.get(obj);
    if (!p) return null;
    if (rule === 'drivingSafety') {
      const d = p.get('drowsy');
      if (d === undefined) return null;
      const driving = this.truth.has('constraint(drivingTonight)') || this.truth.has('userConstraint(drivingTonight)');
      const safe = driving ? d !== 'high' : true;
      return `verdict(${obj},${safe ? 'safe' : 'unsafe'})`;
    }
    if (rule === 'priceCompare') {
      const shops = [...this.props.keys()].filter(o => this.props.get(o).has('price'));
      if (!shops.includes(obj)) return null;
      let best = null;
      let bp = Infinity;
      for (const o of shops) {
        const pp = this.props.get(o);
        if (pp.get('stock') !== 'yes') continue;
        const pr = Number(pp.get('price'));
        if (pr < bp) {
          bp = pr;
          best = o;
        }
      }
      if (best === null) return null;
      return `verdict(${obj},${obj === best ? 'best' : 'notbest'})`;
    }
    return null;
  }

  compare(obj, rule) {
    const v = this.peekCompare(obj, rule);
    if (v) this.truth.add(v);
    return v;
  }
}

export function calc(a, b) {
  return a * b;
}
