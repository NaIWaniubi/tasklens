# TaskLens v3 测试报告

测试日期：2026-12-17

## 一、全链路检查（`npm run check`）— PASSED

| 模块 | 结果 |
|---|---|
| Core（v3 自主规划内核） | **14/14 通过** |
| Vision（OpenCV 标记验证） | **5/5 通过** |
| Server（REST + SSE + SQLite） | **8/8 通过**（v2 契约未变，原样通过） |
| Web | `node --check` 通过、`scripts/build.mjs` 构建通过 |
| AIUI | `app.json` 与页面 `<script setup>` 语法检查通过 |

## 二、core 关键断言（14 项）

1. v3 任务目录无静态 steps：只有 `goals` 原子 + 世界定义（`build`）
2. 初始计划由 Planner 现场搜出：书架/烹饪/晨间各 6 步且顺序满足前提约束
3. 书架六步闭环：观察→验证→执行→重规划（5 次视觉验证 + 1 次 manual 确认）
4. 低置信度 → needs_confirmation；确认后推进
5. 缺失标记不推进（missing_markers）
6. 错误纠正被记录且任务保持 active
7. skip 推进并重规划；reset 回到初始计划
8. morning 可全程确认完成（6 次 confirm）
9. 世界层真值门控拒绝盲目动作（未清点零件时不能装左板；右板未装不能放层板）
10. held-out 20 任务：v3 自主规划 **20/20**，v1 场景枚举 **0/20**
11. 扰动任务（bench_3/bench_4/tea_4/shop_4/chore_2）全部触发重规划并完成
12. 约束与前提：鸡蛋过敏自动走豆腐路径；今晚开车只吃非致困药；不确定时先追问
13. notepad 搜索与待办提取（回归）
14. metrics 汇总（回归）

## 三、held-out 泛化实验（`node core/src/benchmark.js`）

- 20 个从未出现在需求文档/任务目录中的任务：装配 / 厨房 / 用药 / 跑腿 / 清洁园艺 各 4 个
- v3 自主规划：**20/20** 完成
- v1 枚举基线（场景字典 + 写死流程）：**0/20**（全部字典未命中）
- 自主信息增益动作（observe/search/ask/compare）合计 **60** 次
- 扰动任务：全部触发 1 次重规划并恢复完成；动作被世界真值拒绝 0 次（前置感知做足）
- 代表轨迹：
  - `bench_2`：observe(partX) → act(flip,partX) → observe(screwPack) → act(open) → observe(shelfFrame) → act(base) → act(attach,partX)
  - `med_4`：ask(driving) → observe(medB) → search(drivingSafety) → compare(medB,drivingSafety) → act(take,medB)
  - `shop_4`：obs×3 + move → 扰动(到货) → move(shop2) → search → compare(shop2,best) → buy(shop2)
  - `chore_1`：observe(unit) → act(toggle,unit) → act(openCover,unit)

## 四、复现

```bash
npm run check     # 全链路（core/vision/server/web/AIUI）
npm run bench      # held-out 对照表
node core/src/benchmark.js
```
