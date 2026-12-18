# TaskLens Vision

OpenCV 二维码标记识别服务，为 TaskLens 提供可复核的视觉验证证据。

## 运行

```bash
python -m pip install -r requirements.txt
python scripts/generate_markers.py
python app.py
```

默认地址：`http://127.0.0.1:18765`

## API

### `GET /api/vision/health`

返回服务状态、OpenCV 版本和上传限制。

### `POST /api/vision/verify`

`multipart/form-data`：

- `image`：待识别图片
- `expected_markers`：期望标记，逗号分隔，例如 `LEFT_PANEL,RIGHT_PANEL`

返回：

- `detected_markers`
- `matched_markers`
- `missing_markers`
- `unexpected_markers`
- `verdict`：`high` / `medium` / `low`
- `confidence`
- `needs_confirmation`
- `evidence`：图像尺寸、检测耗时、OpenCV 版本等

## 测试

```bash
python -m unittest discover -s tests -v
```

## 设计边界

该服务只识别明确的二维码标记，不声称具备通用物体理解能力。TaskLens 的状态机仍会结合置信度和用户确认，低置信度结果不会自动推进任务。
