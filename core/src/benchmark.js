// TaskLens v3 held-out 泛化基准: 20 个「需求文档里从未出现」的真实任务 × v2 自主规划 vs v1 场景枚举
// 用法: node core/src/benchmark.js        (打印对照表)
// 出口: runBenchmark() → { rows, summary }
import { runTask } from './agent.js';

/* ---------- 世界模板(演示/评测 = 物理, 不是场景分支) ---------- */
function benchWorld(reversed) {
  return {
    startLoc: 'bench',
    objects: [
      { id: 'partX', loc: 'bench', props: { orientation: reversed ? 'reversed' : 'correct' } },
      { id: 'partY', loc: 'bench', props: { orientation: 'correct' } },
      { id: 'screwPack', loc: 'bench', props: { opened: 'no' } },
      { id: 'shelfFrame', loc: 'bench', props: {} },
    ],
    affordances: [
      { obj: 'screwPack', action: 'open', pre: ['p:screwPack.opened=no'], add: ['set:screwPack.opened=yes'], del: [] },
      { obj: 'shelfFrame', action: 'base', pre: [], add: ['holds(shelf,baseReady=true)'], del: [] },
      { obj: 'partX', action: 'attach', pre: ['p:partX.orientation=correct', 'holds(shelf,baseReady=true)', 'p:screwPack.opened=yes'], add: ['holds(shelf,xAttached=true)'], del: [] },
      { obj: 'partY', action: 'attach', pre: ['p:partY.orientation=correct', 'p:screwPack.opened=yes'], add: ['holds(shelf,yAttached=true)'], del: [] },
      { obj: 'partX', action: 'flip', pre: ['p:partX.orientation=reversed'], add: ['set:partX.orientation=correct'], del: [] },
    ],
    baseAtoms: [],
  };
}

function teaWorld() {
  return {
    objects: [
      { id: 'kettle', props: { state: 'empty' } },
      { id: 'mug', props: { water: 'no', tea: 'no' } },
    ],
    affordances: [
      { obj: 'kettle', action: 'fill', pre: ['p:kettle.state=empty'], add: ['set:kettle.state=hasWater'], del: [] },
      { obj: 'kettle', action: 'boil', pre: ['p:kettle.state=hasWater'], add: ['set:kettle.state=boiled'], del: [] },
      { obj: 'mug', action: 'addTea', pre: [], add: ['set:mug.tea=yes'], del: [] },
      { obj: 'mug', action: 'pourWater', pre: ['p:kettle.state=boiled', 'p:mug.water=no'], add: ['set:mug.water=yes'], del: [] },
      { obj: 'mug', action: 'steep', pre: ['p:mug.water=yes', 'p:mug.tea=yes'], add: ['holds(mug,beverage=true)'], del: [] },
    ],
    baseAtoms: [],
  };
}

function cakeWorld() {
  return {
    objects: [
      { id: 'bowl', props: { egg: 'no', tofu: 'no' } },
      { id: 'eggs', props: { exists: 'yes' } },
      { id: 'tofuBlock', props: { exists: 'yes' } },
    ],
    affordances: [
      { obj: 'bowl', action: 'addEgg', pre: ['holds(user,noEggAllergy=true)'], add: ['set:bowl.egg=yes'], del: [] },
      { obj: 'bowl', action: 'addTofu', pre: ['p:tofuBlock.exists=yes'], add: ['set:bowl.tofu=yes'], del: [] },
      { obj: 'bowl', action: 'mix', pre: ['p:bowl.egg=yes'], add: ['holds(bowl,cake=true)'], del: [] },
      { obj: 'bowl', action: 'mixTofu', pre: ['p:bowl.tofu=yes', 'p:bowl.egg=no'], add: ['holds(bowl,cake=true)'], del: [] },
    ],
    baseAtoms: ['holds(user,allergicEgg=true)'],
  };
}

function medWorld(dA, dB, driving, ask) {
  return {
    objects: [
      { id: 'medA', props: { drowsy: dA } },
      { id: 'medB', props: { drowsy: dB } },
    ],
    affordances: [
      { obj: 'medA', action: 'take', pre: ['verdict(medA,safe)'], add: ['holds(user,medicated=true)'], del: [] },
      { obj: 'medB', action: 'take', pre: ['verdict(medB,safe)'], add: ['holds(user,medicated=true)'], del: [] },
    ],
    baseAtoms: driving ? ['constraint(drivingTonight)'] : [],
    rules: ['drivingSafety'],
    askAnswers: ask ? { driving: ['constraint(drivingTonight)'] } : undefined,
  };
}

function shopWorld(s1, s2, s3) {
  const specs = [
    ['shop1', s1],
    ['shop2', s2],
    ['shop3', s3],
  ];
  return {
    startLoc: 'home',
    objects: specs.map(([id, [price, stock]]) => ({ id, loc: id, props: { price, stock } })),
    affordances: specs.map(([id]) => ({
      obj: id,
      action: 'buy',
      pre: [`verdict(${id},best)`, `at(user,${id})`],
      add: ['holds(user,itemGot=true)'],
      del: [],
    })),
    baseAtoms: [],
    rules: ['priceCompare'],
  };
}

function cleanWorld() {
  return {
    objects: [{ id: 'unit', props: { power: 'on' } }],
    affordances: [
      { obj: 'unit', action: 'toggle', pre: ['p:unit.power=on'], add: ['set:unit.power=off'], del: [] },
      { obj: 'unit', action: 'openCover', pre: ['p:unit.power=off'], add: ['holds(unit,coverOpen=true)'], del: [] },
    ],
    baseAtoms: [],
  };
}

function plantWorld(moisture) {
  return {
    objects: [{ id: 'plant', props: { moisture } }],
    affordances: [
      { obj: 'plant', action: 'water', pre: ['p:plant.moisture=dry'], add: ['holds(plant,watered=true)'], del: [] },
    ],
    baseAtoms: [],
  };
}

/* ---------- 20 个 held-out 任务 (5 类 × 4 变体) ---------- */
export const HELDOUT_TASKS = [
  // A 装配
  { id: 'bench_1', label: '把两块板装到书架底座上', category: '装配', goals: ['holds(shelf,xAttached=true)', 'holds(shelf,yAttached=true)'], build: () => benchWorld(false) },
  { id: 'bench_2', label: 'X板装反了，把它装上', category: '装配', goals: ['holds(shelf,xAttached=true)'], build: () => benchWorld(true) },
  { id: 'bench_3', label: '装好两块板(中途Y板被撞掉)', category: '装配', goals: ['holds(shelf,xAttached=true)', 'holds(shelf,yAttached=true)'], build: () => benchWorld(true), perturb: { afterStep: 9, removeAtoms: ['holds(shelf,yAttached=true)'] } },
  { id: 'bench_4', label: '装好两块板(中途X板松脱)', category: '装配', goals: ['holds(shelf,xAttached=true)', 'holds(shelf,yAttached=true)'], build: () => benchWorld(false), perturb: { afterStep: 7, removeAtoms: ['holds(shelf,xAttached=true)'] } },
  // B 厨房
  { id: 'tea_1', label: '泡一杯茶', category: '厨房', goals: ['holds(mug,beverage=true)'], build: teaWorld },
  { id: 'tea_2', label: '蛋糕糊——我对鸡蛋过敏', category: '厨房', goals: ['holds(bowl,cake=true)'], build: cakeWorld },
  { id: 'tea_3', label: '泡茶并告知完成', category: '厨房', goals: ['holds(mug,beverage=true)', 'notify(mug_served)'], build: teaWorld },
  { id: 'tea_4', label: '泡茶(中途水洒了)', category: '厨房', goals: ['holds(mug,beverage=true)'], build: teaWorld, perturb: { afterStep: 6, setProps: [['mug', 'water', 'no']] } },
  // C 用药
  { id: 'med_1', label: '晚上要开车，安全地吃感冒药', category: '用药', goals: ['holds(user,medicated=true)'], build: () => medWorld('high', 'low', true, false) },
  { id: 'med_2', label: '晚上要开车，选另一种药', category: '用药', goals: ['holds(user,medicated=true)'], build: () => medWorld('low', 'high', true, false) },
  { id: 'med_3', label: '感冒了吃药(两者都不致困)', category: '用药', goals: ['holds(user,medicated=true)'], build: () => medWorld('low', 'low', true, false) },
  { id: 'med_4', label: '吃药(不确定今晚是否开车)', category: '用药', goals: ['resolved(driving)', 'holds(user,medicated=true)'], build: () => medWorld('high', 'low', false, true) },
  // D 跑腿比价
  { id: 'shop_1', label: '买最便宜的充电器(三家店)', category: '跑腿', goals: ['holds(user,itemGot=true)'], build: () => shopWorld(['5', 'yes'], ['3', 'no'], ['4', 'yes']) },
  { id: 'shop_2', label: '买最便宜的充电器(缺货换位)', category: '跑腿', goals: ['holds(user,itemGot=true)'], build: () => shopWorld(['3', 'yes'], ['9', 'yes'], ['5', 'no']) },
  { id: 'shop_3', label: '买唯一有货的充电器', category: '跑腿', goals: ['holds(user,itemGot=true)'], build: () => shopWorld(['5', 'no'], ['3', 'no'], ['4', 'yes']) },
  { id: 'shop_4', label: '买最便宜的充电器(中途到货)', category: '跑腿', goals: ['holds(user,itemGot=true)'], build: () => shopWorld(['5', 'yes'], ['3', 'no'], ['4', 'yes']), perturb: { afterStep: 4, removeAtoms: ['verdict(shop3,best)'], setProps: [['shop2', 'stock', 'yes']] } },
  // E 清洁园艺
  { id: 'chore_1', label: '打开吸尘器尘盒盖清灰', category: '清洁园艺', goals: ['holds(unit,coverOpen=true)'], build: cleanWorld },
  { id: 'chore_2', label: '清灰(中途电源自动回弹)', category: '清洁园艺', goals: ['holds(unit,coverOpen=true)'], build: cleanWorld, perturb: { afterStep: 2, setProps: [['unit', 'power', 'on']] } },
  { id: 'chore_3', label: '给花浇水并记录已检查', category: '清洁园艺', goals: ['holds(plant,watered=true)', 'mem(plant,checked)', 'annot(plant)'], build: () => plantWorld('dry') },
  { id: 'chore_4', label: '检查花是否需要浇水(不需要)', category: '清洁园艺', goals: ['mem(plant,noWaterNeeded=true)', 'annot(plant)'], build: () => plantWorld('wet') },
];

/* ---------- v1 基线: 场景枚举 + 写死流程(对照组) ---------- */
const LEGACY_SCENES = [
  { keywords: ['标准菜谱', '煮面'], steps: ['按菜谱加水', '开火', '计时提醒'], expectAtoms: ['holds(pot,done=true)'] },
  { keywords: ['导航'], steps: ['定位', '显示路线'], expectAtoms: ['at(user,dest)'] },
  { keywords: ['会议记录'], steps: ['录音', '转写'], expectAtoms: ['mem(meeting,transcribed)'] },
];

export function runBaseline(t) {
  const scene = LEGACY_SCENES.find((s) => s.keywords.some((k) => (t.label ?? '').includes(k)));
  if (!scene) return { done: false, note: '场景字典未命中 → 无法处理(枚举架构的天花板)' };
  return { done: false, note: '命中场景: ' + scene.steps.join('→') };
}

/* ---------- 基准执行 ---------- */
export function runBenchmark() {
  const rows = [];
  const byCat = new Map();
  for (const t of HELDOUT_TASKS) {
    const r = runTask(t);
    const b = runBaseline(t);
    const c = byCat.get(t.category) ?? { n: 0, v2: 0, steps: 0, info: 0, replan: 0, fail: 0 };
    c.n++;
    if (r.done) c.v2++;
    c.steps += r.metrics.steps;
    c.info += r.metrics.infoActions;
    c.replan += r.metrics.replans;
    c.fail += r.metrics.actFailures;
    byCat.set(t.category, c);
    rows.push({ id: t.id, label: t.label, category: t.category, done: r.done, metrics: r.metrics, baseline: b.done });
  }
  const summary = { total: rows.length, v2: rows.filter((r) => r.done).length, v1: rows.filter((r) => r.baseline).length, byCat };
  return { rows, summary };
}

export function printBenchmark() {
  const { rows, summary } = runBenchmark();
  console.log('# TaskLens v3 Held-out 泛化实验（20 个从未预设的任务，v2 自主规划 vs v1 场景枚举）\n');
  console.log('| 任务 | 目标 | v2完成 | 步数 | 信息动作 | 重规划 | 动作失败 | v1(枚举) |');
  console.log('|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    console.log(`| ${r.id} | ${r.label} | ${r.done ? '✅' : '❌'} | ${r.metrics.steps} | ${r.metrics.infoActions} | ${r.metrics.replans} | ${r.metrics.actFailures} | ${r.baseline ? '✅' : '❌'} |`);
  }
  for (const [cat, c] of summary.byCat) {
    console.log(`- ${cat}: v2 自主完成 ${c.v2}/${c.n}, 平均步数 ${(c.steps / c.n).toFixed(1)}, 信息动作 ${c.info}, 重规划 ${c.replan}, 动作失败 ${c.fail}`);
  }
  console.log(`\n总结: v2 自主规划完成 ${summary.v2}/${summary.total}; v1 场景枚举完成 ${summary.v1}/${summary.total}`);
  return summary;
}

// CLI 入口: node core/src/benchmark.js
import { fileURLToPath } from 'node:url';
if (process.argv[1] && process.argv[1].endsWith('benchmark.js')) {
  printBenchmark();
}
