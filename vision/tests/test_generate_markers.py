from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import cv2


VISION_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = VISION_ROOT / "scripts" / "generate_markers.py"
MARKERS = (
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
)


class GenerateMarkersTests(unittest.TestCase):
    def test_generates_every_required_decodable_marker(self) -> None:
        with tempfile.TemporaryDirectory() as output_dir:
            completed = subprocess.run(
                [
                    sys.executable,
                    str(SCRIPT),
                    "--output-dir",
                    output_dir,
                ],
                check=False,
                capture_output=True,
                text=True,
            )

            self.assertEqual(
                completed.returncode,
                0,
                msg=f"marker generator failed:\n{completed.stdout}\n{completed.stderr}",
            )

            for marker in MARKERS:
                with self.subTest(marker=marker):
                    image_path = Path(output_dir) / f"{marker}.png"
                    self.assertTrue(image_path.is_file(), f"missing {image_path.name}")
                    image = cv2.imread(str(image_path))
                    self.assertIsNotNone(image, f"unreadable {image_path.name}")
                    decoded, _, _ = cv2.QRCodeDetector().detectAndDecode(image)
                    self.assertEqual(decoded, marker)


if __name__ == "__main__":
    unittest.main()
