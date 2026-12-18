# TaskLens AIUI Studio Agent

基于 AIUI Studio 的 TaskLens 眼镜端智能体。

## 已完成能力

- 任务模板加载与启动
- A2UI 动态步骤卡
- 语音唤醒与 TTS 播报
- 语音指令：确认、跳过、纠错、记事
- 拍照二维码验证
- 模拟观察（无真机时演示）
- 确认、纠错、跳过、重置
- 记事本保存
- 运行日志

## 导入 AIUI Studio

1. 打开 https://aiui.rokid.com/
2. 导入本目录 `tasklens/aiui`。
3. 修改 `app.js` 中的 `globalData.apiBase`：
   - 浏览器模拟：`http://127.0.0.1:28787`
   - 真机：改成电脑局域网 IP，例如 `http://192.168.1.20:8787`，或部署后的 HTTPS 地址。
4. 先启动 `tasklens/server` 和 `tasklens/vision`。
5. 在 AIUI Studio 中调试、打包 AIX、上传提审。

## 权限

上传提审时按实际使用声明：
- 麦克风/语音识别
- 相机
- 网络访问
- 扬声器/TTS

## 注意

- 当前页面使用服务端任务状态机，眼镜端不重复实现逻辑。
- 真机拍照依赖 `wx.media.createCameraContext()` 和 `wx.arrayBufferToBase64()`。
- 如果真机环境不支持 `fetch`，可按 AIUI 官方文档改为 `wx.request`。
