# TaskLens v3 交付清单

## 交付物

- [x] **v3 自主规划内核**：`core/src/world.js`（世界状态原子模型）、`skills.js`（10 类原子技能）、`planner.js`（STRIPS 逆向规划）、`session.js`（会话层，接口兼容 v2）、`agent.js`（PMPAR 闭环）、`tasks.js`（3 任务=目标原子+世界模板，无静态 steps）
- [x] **held-out 泛化基准**：`core/src/benchmark.js`（20 任务 + v1 枚举基线；20/20 vs 0/20）
- [x] **测试**：core 14/14 · server 8/8 · vision 5/5 · web 语法/构建 · AIUI 语法（`npm run check` 全绿）
- [x] **评审回复稿**：`docs/REVIEW-RESPONSE.md`
- [x] **架构说明（v3）**：`docs/ARCHITECTURE.md`
- [x] **测试报告（v3）**：`docs/TEST_REPORT.md`
- [x] **AIUI Studio 眼镜端**：`aiui/`（语音/拍照/A2UI，沿用 v2）
- [x] **视觉验证服务**：`vision/`（OpenCV 二维码标记，5 测试通过）
- [x] **服务端**：`server/`（REST + SQLite + SSE）
- [x] **演示台**：`web/`（真实 API 模式 + 离线 Mock 模式）
- [x] **一键启动/验收**：`scripts/dev.mjs`、`scripts/check.mjs`

## 一键验证

```bash
npm run check    # 全链路检查
npm run bench     # 20 任务 held-out 对照
npm run dev       # 起 vision + server + web 演示台
```

## 已验证（2026-12-17）

- `npm run check` → TaskLens checks PASSED（core 14/14、vision 5/5、server 8/8、web、AIUI）
- `node core/src/benchmark.js` → v3 自主规划 20/20；v1 场景枚举 0/20
- 扰动任务 5 个 → 全部重规划恢复；信息动作 60 次

## 待真机完成

- Rokid 相机 / ASR / TTS / A2UI 实际渲染与打包上架（AIUI Studio）
- 真机视角下的标记可读性与性能压测
