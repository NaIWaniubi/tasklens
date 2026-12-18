# @tasklens/server

TaskLens 原生 Node 24 HTTP + SQLite 服务端，零第三方运行时依赖。

## 运行

```bash
node src/cli.mjs
```

默认：`http://127.0.0.1:28787`

环境变量：

- `HOST`
- `PORT`
- `DB_PATH`
- `VISION_URL`

## API

- `GET /api/health`
- `GET /api/tasks`
- `POST /api/runs` `{templateId}`
- `GET /api/runs/:id`
- `POST /api/runs/:id/observations`
- `POST /api/runs/:id/vision`（multipart 图片代理）
- `POST /api/runs/:id/confirm`
- `POST /api/runs/:id/error`
- `POST /api/runs/:id/skip`
- `POST /api/runs/:id/reset`
- `GET /api/runs/:id/events`
- `GET /api/runs/:id/evidence`
- `GET /api/notes?query=`
- `POST /api/notes`
- `GET /api/metrics`
- `GET /api/events`（SSE）

## 测试

```bash
npm test
npm run typecheck
```

测试使用内存 SQLite，覆盖任务创建、观察验证、低置信度确认、纠错、记事本、指标、SSE 和视觉代理。
