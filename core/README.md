# @tasklens/core

TaskLens v3 的纯 JavaScript 自主规划内核，零第三方运行时依赖。AIUI 端、服务端和浏览器演示共用同一套**原子命题世界 + 技能契约 + 开放规划器**；对外会话 API 与 v2 保持同形。

## 设计原则

- **去场景枚举**：`tasks.js` 中没有任何 `steps` 流程；任务只声明 `goals`（目标原子）与 `build()`（世界模板）。步骤是 Planner 现场求解的计划投影。
- **原子技能库**：10 类技能（act/move/observe/compare/search/ask/memory/annotate/notify/calc），只有这一层是「枚举」的（前后置条件契约）。
- **真值门控**：物理动作在世界真值上校验前提，不满足直接拒绝；裁决类事实（`verdict(med,safe)`）只能由世界真值上的 `compare` 产生。
- **滚动重规划（receding horizon）**：每次观察/确认/跳过/纠错后重新感知、重新规划。
- **证据链**：每次观察、确认、纠错、跳过都会追加不可变事件；会话可完整重放。

## 模块

| 文件 | 职责 |
|---|---|
| `src/world.js` | World：truth 原子集合、props 真值属性、observed 可见性、affordance、compare 真值门控、序列化 |
| `src/skills.js` | `buildPool(world, goals)`：由世界 affordance + 原子技能生成候选动作（含 simAdd/simDel） |
| `src/planner.js` | `searchPlan(goals, belief, pool)`：STRIPS 逆向手段-目的搜索（MAX_DEPTH 14 / 6000 节点） |
| `src/session.js` | 会话层（v2 兼容 API）：startTask / getCurrentStep / submitObservation / confirmStep / reportError / skipStep / resetTask / completeTask / previewPlan |
| `src/agent.js` | `runTask(task)`：PMPAR 自执行闭环 + 反思（扰动重规划 / 失败升级）+ 指标 |
| `src/tasks.js` | 三个产品任务：goals + 世界模板 + 每动作 guidance（标题/引导语/requiredMarkers/verification） |
| `src/benchmark.js` | held-out 20 任务 + v1 场景枚举基线 + `runBenchmark()` / CLI |
| `src/notepad.js` `src/metrics.js` | 记事本与指标（沿用 v2） |

## API

```js
import {
  TASKS, previewPlan, startTask, getCurrentStep, submitObservation, confirmStep,
  reportError, skipStep, resetTask, runBenchmark, summarizeSessions
} from '@tasklens/core';

let session = startTask('bookshelf');          // 会话创建即规划出 6 步计划
const step = getCurrentStep(session);          // 当前计划的第一步（Planner 现场求解）
const result = submitObservation(session, { kind: 'vision', markers: step.requiredMarkers, confidence: 0.93 });
if (result.result.verdict === 'needs_confirmation') session = confirmStep(session).session;
```

- `previewPlan(taskId)` → 初始计划描述符数组（`/api/tasks` 的 `stepCount` 由此现算）。
- 任务无静态 steps：`TASKS` 项只有 `{ id, title, category, description, estimatedSeconds, goals, build }`。

## 命令

```bash
npm test            # 14 项（架构断言 / 会话闭环 / 真值门控 / held-out 20 任务 / 回归）
npm run typecheck   # 全文件 node --check
npm run bench       # held-out 对照表：v3 20/20 vs v1 枚举 0/20
npm run build       # src/ → dist/
```
