from __future__ import annotations

import re
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs" / "TaskLens_参赛策划案.md"
OUTPUT = ROOT / "docs" / "TaskLens_参赛策划案.pdf"

pdfmetrics.registerFont(UnicodeCIDFont("STSong-Light"))

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(
    name="TaskLensTitle",
    parent=styles["Title"],
    fontName="STSong-Light",
    fontSize=20,
    leading=28,
    alignment=TA_CENTER,
    textColor="#0b5d2a",
    spaceAfter=14,
))
styles.add(ParagraphStyle(
    name="TaskLensH1",
    parent=styles["Heading1"],
    fontName="STSong-Light",
    fontSize=14,
    leading=20,
    textColor="#0b5d2a",
    spaceBefore=10,
    spaceAfter=6,
))
styles.add(ParagraphStyle(
    name="TaskLensH2",
    parent=styles["Heading2"],
    fontName="STSong-Light",
    fontSize=12,
    leading=17,
    textColor="#1d3525",
    spaceBefore=7,
    spaceAfter=4,
))
styles.add(ParagraphStyle(
    name="TaskLensBody",
    parent=styles["BodyText"],
    fontName="STSong-Light",
    fontSize=10.5,
    leading=16,
    spaceAfter=4,
))
styles.add(ParagraphStyle(
    name="TaskLensBullet",
    parent=styles["BodyText"],
    fontName="STSong-Light",
    fontSize=10.5,
    leading=16,
    leftIndent=12,
    bulletIndent=2,
    spaceAfter=2,
))


def inline(text: str) -> str:
    text = re.sub(r"`([^`]+)`", r"\1", text)
    text = re.sub(r"\*\*([^*]+)\*\*", r"\1", text)
    return escape(text)


def build() -> None:
    doc = SimpleDocTemplate(
        str(OUTPUT),
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title="TaskLens 现实任务副驾驶｜参赛策划案",
        author="陈勇润",
    )
    story = []
    for raw in SOURCE.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line:
            continue
        if line.startswith("# "):
            story.append(Paragraph(inline(line[2:]), styles["TaskLensTitle"]))
        elif line.startswith("## "):
            story.append(Paragraph(inline(line[3:]), styles["TaskLensH1"]))
        elif line.startswith("### "):
            story.append(Paragraph(inline(line[4:]), styles["TaskLensH2"]))
        elif line.startswith("- "):
            story.append(Paragraph("• " + inline(line[2:]), styles["TaskLensBullet"]))
        elif line.startswith("> "):
            story.append(Paragraph(inline(line[2:]), styles["TaskLensBody"]))
        else:
            story.append(Paragraph(inline(line), styles["TaskLensBody"]))
    story.append(Spacer(1, 8 * mm))
    doc.build(story)
    print(OUTPUT)


if __name__ == "__main__":
    build()
