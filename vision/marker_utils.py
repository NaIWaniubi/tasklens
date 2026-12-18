from __future__ import annotations

import cv2
import numpy as np

MARKERS = [
    "LEFT_PANEL",
    "RIGHT_PANEL",
    "SHELF",
    "SCREWS",
    "KNIFE",
    "BOARD",
    "POT",
    "PLATE",
    "KEYS",
    "PHONE",
    "MEDS",
    "SHOES",
]


def make_qr(text: str, size: int = 420) -> np.ndarray:
    encoder = cv2.QRCodeEncoder_create()
    image = encoder.encode(text)
    if image is None or image.size == 0:
        raise RuntimeError(f"无法生成二维码: {text}")
    image = cv2.resize(image, (size, size), interpolation=cv2.INTER_NEAREST)
    border = 40
    return cv2.copyMakeBorder(image, border, border, border, border, cv2.BORDER_CONSTANT, value=255)
