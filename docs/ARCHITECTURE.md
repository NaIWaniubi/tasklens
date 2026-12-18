# TaskLens v3 架构说明

## 核心闭环（PMPAR）

```text
眼镜相机 / 语音 / 用户操作
          ↓   observe(markers) / submitObservation
Node API 服务  (server/src/index.mjs)
          ↓
core/src/session.js  ── 每次状态变化: 恢复 World → 观察/验证 → 执行动作 → 重新规划
          ↓
core/src/planner.js  ── STRIPS 逆向手段-目的搜索（零任务名、零场景分支）
          ↓
core/src/skills.js   ── 10 类原子技能的前后置契约
          ↓
core/src/world.js    ── 原子命题世界: truth / props / observed / affordance 真值门控
          ↓
SQLite 会话快照 + 事件 / 证据    →    A2UI 步骤卡 + TTS 语音 + 演示台
```

## 数据模型（原子命题世界）

| 概念 | 表示 | 例子 |
|---|---|---|
| 公开事实 | Atom 字符串 | `holds(shelf,assembled=true)`、`obs(LEFT_PANEL)`、`afford(LEFT_PANEL,mount)`、`verdict(medB,safe)`、`rule(drivingSafety)`、`at(user,shop2)`、`mem(plant,checked)`、`annot(plant)`、`notify(mug_served)`、`resolved(driving)` |
| 物体真值属性 | `props[obj][key]=val` | `LEFT_PANEL.mounted='no'` → `'yes'` |
| 隐藏属性 | 未 observed 前不进 belief | 病因：`observe(obj)` 才揭示属性 + 解锁 affordance token |
| 物理前提 | affordance `pre`（原子或 `p:obj.k=v`） | `p:partX.orientation=correct` |
| 物理效果 | `add`: `set:obj.k=v` 写属性 / 普通原子; `del` | `set:LEFT_PANEL.mounted=yes` |

**真值门控**：`world.act(obj,action)` 在**世界真值**上校验 pre，不满足直接拒绝 —— agent 无法靠「信念」绕过物理现实，只能通过反思与重规划纠偏。

## 技能库（10 类，只有这里允许枚举）

| 技能 | 通道 | 说明 |
|---|---|---|
| `act(obj,action)` | 物理 | 来自世界 affordance；前置 = `afford(obj,action)` + 物理前提（映射为信念原子） |
| `move(loc)` | 物理 | 切换用户位置，用于跑腿类任务 |
| `observe(obj)` | 信息 | 揭示属性 + 解锁 affordance（主动信息增益） |
| `compare(obj,rule)` | 信息+推理 | 世界真值产生 `verdict(obj,safe/best/…)`；未观察/未查 KB 时执行闸拒绝 |
| `search(rule)` | 信息 | 取外部知识条目 `rule(...)` |
| `ask(q)` | 信息 | 向用户澄清 → `resolved(q)` + 约束原子 |
| `memory(k,v)` | 记录 | 满足 `mem(k,v)` 目标原子 |
| `annotate(obj)` | 记录 | AR 锚点标注目标原子 `annot(obj)` |
| `notify(k)` | 记录 | 提醒/告知目标原子 `notify(k)` |
| `calc(a,b)` | 计算 | 换算/配比（纯函数，可单测） |

## 规划器（planner.js）

- **搜索形式**：逆向手段-目的分析（MEA）。`solve(goalList, belief, stack, depth)`：
  1. `open = goals − belief`；空 → 返回空计划；
  2. 在可满足的候选中按「候选数最少优先 + 字典序」选目标原子（确定性剪枝）；候选 = `simAdd` 含该原子且 `pre` 不含该原子的技能；
  3. 递归求解候选的 `pre`（未满足部分），模拟应用后再递归剩余目标；
  4. 节点预算 6000、深度 14、goal 栈防环。
- **零场景分支**：全文不含任何任务/场景名；计划 = 技能契约的组合涌现。
- **滚动规划**：session 每次验证/确认/跳过/纠错后都重算剩余计划（receding horizon）。

## 会话层（session.js）—— 与 v2 的接口兼容

- 对外函数与 v2 同名同形：`startTask / getCurrentStep / getCurrentStepState / submitObservation / confirmStep / reportError / skipStep / resetTask / completeTask / appendEvent`。
- `session.steps` = **已完成历史 + 当前计划**（每步含 title/instruction/prompt/hint/successMessage/requiredMarkers/verification + status/attempts/evidence/errorCount）。
- `currentStepIndex` = 已完成步数；`session.state` = World JSON 快照（持久化到 SQLite）。
- `submitObservation` 流程：恢复 World → 重新规划取当前动作 → 用该动作的 guidance（requiredMarkers + verification）判定 `verified/needs_confirmation` → verified 则**调用世界层的 act** 执行动作（真值门控）→ 更新 state → 重新规划 → 新的一步。
- `skip`：用户声明按已完成处理并继续（同样走世界层 act，保证计划仍可继续）。
- `reportError`：记 corrections + 事件 `step.corrected`。
- `resetTask`：从初始世界重建（同 id）。

### 产品任务如何变成「目标 + 世界」

- `core/src/tasks.js` 三个任务各只有：`goals: ['holds(...)']` + `build()` 世界模板（物体与属性、affordance 前后置、每个动作的 guidance 台词）。
- `initialObserved: true`：头戴视角下零件标记默认可见（全观察）；信息不全的具身任务（评测集中）才需要 `observe` 进计划。
- Planner 从目标反推得到 6 步计划（清点→左板→右板→层板→背板→最终检查 / 砧板→刀具→锅→加热→餐盘→出品），顺序是前提约束推出来的，不是数组顺序。
- `describeAction()` 把 Action 映射成旧 UI 的 step 描述符 —— 展示层与决策层解耦。

## 反思层（agent.js 自执行 / session 交互）

| 信号 | 处理 |
|---|---|
| 世界扰动（评测注入：掉件/洒水/电源回弹/到货） | 感知刷新 → 计划失效 → 重规划（指标 replans++） |
| 物理动作被世界真值拒绝 | 记录 actFailures → 重规划（先补感知） |
| 同一动作连续失败 3 次 | 升级求助（escalations++） |
| 观察与前提矛盾（precondition_failed） | 不推进，回 `needs_confirmation` |

## held-out 泛化基准（benchmark.js）

- 20 个任务：装配(4) 厨房(4) 用药(4) 跑腿(4) 清洁园艺(4)，5 类 × 4 变体，均含扰动版。
- 对照组 `runBaseline` = v1 的「场景字典 + 预设步骤流」结构（仅认识 3 个写死场景，字典未命中即无能为力）。
- 结果：v3 20/20；v1 0/20；扰动任务全部触发重规划并恢复；信息动作合计 60 次。

## 真机部署对应

| 基准/演示中的模拟 | Rokid 真机 |
|---|---|
| `submitObservation({markers,confidence})` | 相机拍到的 marker（OpenCV 视觉服务 `vision/`）|
| `guidance.requiredMarkers / verification` | A2UI 卡片引导 + 视觉验证阈值 |
| `guidance.prompt / successMessage / hint` | TTS 播报 |
| `world.act` 真值门控 | 眼镜端服务端同一份 core（server 部署） |
