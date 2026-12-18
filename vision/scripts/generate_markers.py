from __future__ import annotations

import argparse
import sys
from pathlib import Path

import cv2

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from marker_utils import MARKERS, make_qr  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate TaskLens QR marker assets")
    parser.add_argument("--output-dir", type=Path, default=ROOT / "assets" / "markers")
    args = parser.parse_args()
    output = args.output_dir.resolve()
    output.mkdir(parents=True, exist_ok=True)
    for marker in MARKERS:
        path = output / f"{marker}.png"
        image = make_qr(marker)
        if not cv2.imwrite(str(path), image):
            raise RuntimeError(f"写入失败: {path}")
        print(path)


if __name__ == "__main__":
    main()
