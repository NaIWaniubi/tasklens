from __future__ import annotations

import json
import os
import time
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Iterable

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent
ASSET_DIR = ROOT / "assets" / "markers"
MAX_UPLOAD_MB = int(os.getenv("UPLOAD_MAX_MB", "8"))


def decode_image(data: bytes) -> np.ndarray:
    array = np.frombuffer(data, dtype=np.uint8)
    image = cv2.imdecode(array, cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("无法解码图片，请上传 PNG/JPG/WebP 图像")
    return image


def detect_qr_markers(image: np.ndarray) -> list[str]:
    detector = cv2.QRCodeDetector()
    markers: list[str] = []
    try:
        ok, decoded_info, points, _ = detector.detectAndDecodeMulti(image)
        if ok and decoded_info:
            markers.extend(value.strip() for value in decoded_info if value and value.strip())
    except (cv2.error, AttributeError):
        pass

    if not markers:
        try:
            value, points, _ = detector.detectAndDecode(image)
            if value and value.strip():
                markers.append(value.strip())
        except cv2.error:
            pass

    return sorted(set(markers))


def verify_image(data: bytes, expected_markers: Iterable[str]) -> dict:
    started = time.perf_counter()
    expected = sorted({str(item).strip() for item in expected_markers if str(item).strip()})
    image = decode_image(data)
    detected = detect_qr_markers(image)
    matched = sorted(set(detected) & set(expected))
    unexpected = sorted(set(detected) - set(expected))
    missing = sorted(set(expected) - set(detected))

    if matched and not unexpected and not missing:
        verdict = "high"
        confidence = 0.98
        needs_confirmation = False
    elif matched and not unexpected:
        verdict = "medium"
        confidence = 0.78
        needs_confirmation = True
    elif matched and unexpected:
        verdict = "medium"
        confidence = 0.62
        needs_confirmation = True
    else:
        verdict = "low"
        confidence = 0.2 if detected else 0.0
        needs_confirmation = True

    height, width = image.shape[:2]
    return {
        "detected_markers": detected,
        "expected_markers": expected,
        "matched_markers": matched,
        "unexpected_markers": unexpected,
        "missing_markers": missing,
        "verdict": verdict,
        "confidence": confidence,
        "needs_confirmation": needs_confirmation,
        "evidence": {
            "width": width,
            "height": height,
            "detected_count": len(detected),
            "duration_ms": round((time.perf_counter() - started) * 1000, 2),
            "opencv_version": cv2.__version__,
            "detector": "OpenCV QRCodeDetector"
        }
    }


def parse_multipart(body: bytes, content_type: str) -> tuple[bytes, str]:
    message = BytesParser(policy=policy.default).parsebytes(
        b"Content-Type: " + content_type.encode("utf-8") + b"\r\nMIME-Version: 1.0\r\n\r\n" + body
    )
    if not message.is_multipart():
        raise ValueError("请求必须是 multipart/form-data")

    image_data = b""
    expected = ""
    for part in message.iter_parts():
        name = part.get_param("name", header="content-disposition")
        filename = part.get_filename()
        payload = part.get_payload(decode=True) or b""
        if filename or name in {"image", "file"}:
            image_data = payload
        elif name in {"expected_markers", "markers"}:
            expected = payload.decode("utf-8", errors="replace")
    if not image_data:
        raise ValueError("缺少图片文件字段 image")
    return image_data, expected


class VisionHandler(BaseHTTPRequestHandler):
    server_version = "TaskLensVision/1.0"

    def send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        if self.path.rstrip("/") == "/api/vision/health":
            self.send_json(200, {
                "status": "ok",
                "service": "tasklens-vision",
                "opencv_version": cv2.__version__,
                "max_upload_mb": MAX_UPLOAD_MB
            })
            return
        self.send_json(404, {"error": {"code": "not_found", "message": "接口不存在"}})

    def do_POST(self) -> None:
        if self.path.rstrip("/") != "/api/vision/verify":
            self.send_json(404, {"error": {"code": "not_found", "message": "接口不存在"}})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0:
                raise ValueError("请求体为空")
            if length > MAX_UPLOAD_MB * 1024 * 1024:
                raise ValueError(f"图片超过 {MAX_UPLOAD_MB}MB 限制")
            body = self.rfile.read(length)
            image_data, expected = parse_multipart(body, self.headers.get("Content-Type", ""))
            markers = [item.strip() for item in expected.replace("，", ",").split(",") if item.strip()]
            result = verify_image(image_data, markers)
            self.send_json(200, result)
        except ValueError as exc:
            self.send_json(400, {"error": {"code": "invalid_request", "message": str(exc)}})
        except Exception as exc:  # noqa: BLE001 - HTTP boundary must return structured errors
            self.send_json(500, {"error": {"code": "vision_error", "message": str(exc)}})

    def log_message(self, format: str, *args: object) -> None:
        print(f"[vision] {self.address_string()} - {format % args}")


def create_server(host: str | None = None, port: int | None = None) -> ThreadingHTTPServer:
    host = host or os.getenv("HOST", "127.0.0.1")
    port = port or int(os.getenv("PORT", "18765"))
    return ThreadingHTTPServer((host, port), VisionHandler)


if __name__ == "__main__":
    server = create_server()
    print(f"TaskLens vision listening on http://{server.server_address[0]}:{server.server_address[1]}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
