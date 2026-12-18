# TaskLens 提交清单

## 代码与工程

- [x] AIUI Studio 工程 `aiui/`
- [x] 核心状态机与任务 DSL `core/`
- [x] OpenCV 视觉验证 `vision/`
- [x] SQLite API 服务 `server/`
- [x] 浏览器演示台 `web/`
- [x] 一键启动 `npm run dev`
- [x] 全量验收 `npm run check`

## 功能

- [x] 3 个六步任务
- [x] 语音唤醒与 ASR
- [x] TTS 播报
- [x] 拍照二维码验证
- [x] A2UI 步骤卡
- [x] 用户确认
- [x] 错误纠正
- [x] 跳过与重置
- [x] 记事本与待办提取
- [x] 指标看板
- [x] SSE 实时事件流
- [x] 一键演示

## 可信度

- [x] 低置信度不自动推进
- [x] 每次识别有证据
- [x] 每次状态变更有事件
- [x] Mock 模式明确标注
- [x] 现场扰动测试
- [x] 真实二维码 HTTP 冒烟

## 比赛材料

- [x] 3 分钟演示脚本
- [x] 架构说明
- [x] 测试报告
- [x] 初始与完成截图
- [ ] 真机录屏（需 Rokid AI Glasses）
- [ ] AIUI Studio 打包 AIX
- [ ] 智能体商店提审
- [ ] 最终用户测试数据

## 真机验收前必须完成

1. 在 AIUI Studio 导入 `aiui/` 并确认无编译错误。
2. 修改 `apiBase` 为电脑局域网 IP 或 HTTPS 服务。
3. 真机验证语音唤醒、ASR、TTS、拍照。
4. 验证 A2UI 卡片在眼镜上的可读性。
5. 打包 AIX 并上传提审。
6. 录制 3 分钟真机演示作为备用。
