# TaskLens v3 — 现实任务自主 Agent（现实任务副驾驶）

> Rokid Spatial Joy 2026 参赛工程：AIUI Studio 智能体 + 本地服务 + 视觉验证 + 浏览器演示台。
> **本版针对评审意见「如果所有场景都靠枚举，那 AI agent 自主规划的能力基本未发挥」做内核级重构**：
> 任务不再有任何预设步骤流程 —— 每一步都是 `目标原子 × 世界状态 × 原子技能前后置条件` 现场求解出来的计划。

## 这次改了什么（v2 枚举 → v3 自主规划）

| 维度 | v2（被评审版本） | v3（本版） |
|---|---|---|
| 任务定义 | `TASKS[].steps` 写死 6 步流程 | `goals: ['holds(...)']` + 世界模板（物体/属性/可执行动作） |
| 下一步怎么来 | `currentStepIndex += 1` | 每步重新 Perceive → Plan（STRIPS 逆向手段-目的搜索） |
| 新增场景 | 写一条 6 步流程 + 每步 markers 规则 | 声明目标原子，Planner 0 行改动 |
| 失败/漂移 | 无重规划概念 | 反思层：真值门控拒绝 → 补感知重规划；世界扰动 → 重规划；连败 3 次升级求助 |
| 信息不足 | 无 | `observe / compare / search / ask` 进入计划（主动信息增益） |
| 泛化证据 | 仅 3 个写死场景 | held-out 20 任务基准：v3 自主规划 **20/20**，v1 枚举基线 **0/20** |

对外接口（REST API / 会话字段 / AIUI 页面 / 演示台）保持 v2 形状不变：旧 UI 与 8 项 server 测试原样通过。

## 30 秒验证

```bash
npm run check                          # core 14/14 · server 8/8 · vision · web 构建 · AIUI 语法
npm run bench                           # held-out 20 任务：20/20 vs 0/20
node core/src/benchmark.js              # 同上，含每任务步数/信息动作/重规划明细
npm run dev                             # 一键起 vision + server + web 演示台
```

## 架构（PMPAR 闭环）

```
用户目标(一句话)
   ▼
Perceive  感知：第一视角世界 → 公开事实流(原子命题 holds/obs/afford/verdict/…)
   ▼
Model     建模：信念集 = 已完成事实 ∪ 已观察属性 ∪ 不确定项(隐藏属性/未查KB)
   ▼
Plan      开放规划：STRIPS 逆向搜索(core/src/planner.js) —— 零场景分支
   ▼
Act       执行：10 类原子技能 —— act/move/observe/compare/search/ask/memory/annotate/notify/calc
   ▼
Reflect   反思：世界真值门控拒绝 + 效果漂移检测 + 重规划 + 连败升级
   └──────────── 每步执行后回到 Perceive（receding horizon 滚动规划）
```

- **技能库是唯一「枚举」的层**（10 类原子技能，与场景无关）；**场景 = 技能前后置条件的组合涌现**。
- **安全门控在世界层**：`verdict(med,safe)` 只能由世界真值产生，agent 骗不出「安全」；前提不满足的物理动作被世界直接拒绝。
- **LLM/ASR 是翻译层**（口语 → 目标原子），「下一步做什么」是可审计、可回放的约束搜索结论。

## 文件地图

| 文件 | 职责 |
|---|---|
| `core/src/world.js` | 世界状态模型：原子命题 truth、隐藏属性、物理动作真值门控、扰动注入 |
| `core/src/skills.js` | 原子技能库（10 类）：前后置条件契约 |
| `core/src/planner.js` | 开放规划器：逆向手段-目的搜索（MAX_DEPTH 14 / 6000 节点护栏） |
| `core/src/session.js` | 会话层：把 Planner 的实时计划投影成 step 形状（旧 UI 契约），观察→验证→执行→重规划 |
| `core/src/agent.js` | PMPAR 自执行闭环（评测用）：滚动视野、反思三通道、指标 |
| `core/src/tasks.js` | 三个产品任务：只有 `goals` + 世界模板 + 每动作 guidance 台词，**无 steps** |
| `core/src/benchmark.js` | held-out 20 任务 + v1 枚举基线 + 对照表 |
| `server/src/core-adapter.mjs` | REST 适配层（`/api/tasks` stepCount 由 previewPlan 现算） |
| `server/` · `vision/` · `web/` · `aiui/` | 持久化/SSE、OpenCV 标记验证、演示台、AIUI Studio 眼镜端 |

## 评审追问 Q&A

**Q：自主规划体现在哪？会不会只是把枚举换了个名字？**
A：三个硬证据。① `core/src/tasks.js` 没有 `steps` 字段（测试断言）；② `planner.js` 全文不出现任何任务名，计划由技能前后置条件组合搜索产生；③ held-out 基准 20 个任务（装配/厨房/用药/跑腿/清洁园艺）从未写进任何流程，v3 20/20 通过、v1 场景字典 0/20。

**Q：让 AI 自由规划，出幻觉/危险动作怎么办？**
A：三层防线在代码里：世界真值门控（物理上不合法的动作直接拒绝，见 core 测试「世界层拒绝盲目动作」）；裁决类信息（药物安全/价格最优）必须由 compare 在世界真值上产生，agent 无法凭空规划出 `verdict(...,safe)`；反思层失败计数 + 3 连败升级人工。

**Q：换设备/换任务还能用吗？**
A：任务的差异只在「目标原子 + 世界模板」；Planner 与技能库零改动即可规划新任务（基准 5 类任务走同一规划器）。真机部署即把世界模板换成 Rokid 眼镜传感器流。

**Q：旧版的功能还在吗？**
A：在。六步观测/确认/纠错/跳过/重置、记事本、指标、SSE、视觉代理、演示台、AIUI 眼镜端全部保留；v2 的 8 项 server 测试原样通过。

## 目录

```
tasklens/
├── core/       # v3 自主规划内核 (world/skills/planner/session/agent/tasks/benchmark) + 14 项测试
├── vision/     # OpenCV 二维码标记识别服务 (Python)
├── server/     # Node 原生 HTTP + SQLite + SSE + REST 适配
├── web/        # 浏览器演示台(真实 API 模式 + 离线 Mock 模式)
├── aiui/       # AIUI Studio 眼镜端工程(语音/拍照/A2UI)
├── scripts/    # 一键启动 dev.mjs / 全量验收 check.mjs
└── docs/       # ARCHITECTURE.md · REVIEW-RESPONSE.md · TEST_REPORT.md · …
```
