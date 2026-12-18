from __future__ import annotations

import sys
import unittest
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app import verify_image  # noqa: E402
from marker_utils import make_qr  # noqa: E402


def encode_png(image: np.ndarray) -> bytes:
    ok, data = cv2.imencode(".png", image)
    if not ok:
        raise RuntimeError("PNG encode failed")
    return data.tobytes()


class VisionVerificationTests(unittest.TestCase):
    def test_expected_marker_is_high_confidence(self) -> None:
        result = verify_image(encode_png(make_qr("LEFT_PANEL")), ["LEFT_PANEL"])
        self.assertEqual(result["verdict"], "high")
        self.assertEqual(result["matched_markers"], ["LEFT_PANEL"])
        self.assertFalse(result["needs_confirmation"])

    def test_wrong_marker_requires_confirmation(self) -> None:
        result = verify_image(encode_png(make_qr("RIGHT_PANEL")), ["LEFT_PANEL"])
        self.assertEqual(result["verdict"], "low")
        self.assertTrue(result["needs_confirmation"])
        self.assertEqual(result["unexpected_markers"], ["RIGHT_PANEL"])

    def test_blank_image_has_no_marker(self) -> None:
        blank = np.full((480, 640, 3), 255, dtype=np.uint8)
        result = verify_image(encode_png(blank), ["LEFT_PANEL"])
        self.assertEqual(result["detected_markers"], [])
        self.assertEqual(result["confidence"], 0.0)
        self.assertTrue(result["needs_confirmation"])

    def test_partial_match_requires_confirmation(self) -> None:
        result = verify_image(encode_png(make_qr("LEFT_PANEL")), ["LEFT_PANEL", "RIGHT_PANEL"])
        self.assertEqual(result["verdict"], "medium")
        self.assertEqual(result["missing_markers"], ["RIGHT_PANEL"])
        self.assertTrue(result["needs_confirmation"])


if __name__ == "__main__":
    unittest.main()
