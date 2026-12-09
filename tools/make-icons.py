#!/usr/bin/env python3
"""Generuje ikony aplikacji (PNG): biała kartka kalendarza z haczykiem na czarnym tle.
Użycie: python3 tools/make-icons.py   (wymaga Pillow)"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
BG = (0, 0, 0, 255)            # czarne tło
WHITE = (255, 255, 255, 255)
SS = 4                          # supersampling dla gładkich krawędzi


def draw_icon(size, *, rounded, safe=1.0):
    """rounded: zaokrąglone tło z przezroczystymi rogami (ikony „any”);
    False: tło na całą ikonę (maskable, apple-touch).
    safe: skala treści (maskable potrzebuje treści w środkowych ~80%)."""
    s = size * SS
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=BG)
    else:
        d.rectangle([0, 0, s, s], fill=BG)

    def px(v):  # współrzędna znormalizowana (0–1) -> piksele z uwzględnieniem strefy bezpiecznej
        return s * (0.5 + (v - 0.5) * safe)

    # kartka kalendarza (biała, zaokrąglona) z czarnym paskiem u góry, uszkami i haczykiem
    x0, y0, x1, y1 = 0.26, 0.25, 0.74, 0.76
    d.rounded_rectangle([px(x0), px(y0), px(x1), px(y1)], radius=s * 0.06 * safe, fill=WHITE)
    # czarny pasek nagłówka (wycięty z białej kartki)
    d.rectangle([px(x0), px(0.385), px(x1), px(0.405)], fill=BG)
    # uszka
    for cx in (0.38, 0.62):
        d.rounded_rectangle([px(cx - 0.022), px(0.20), px(cx + 0.022), px(0.30)], radius=s * 0.02 * safe, fill=WHITE, outline=BG, width=max(1, int(s * 0.012 * safe)))
    # haczyk
    pts = [(px(0.385), px(0.575)), (px(0.465), px(0.65)), (px(0.62), px(0.49))]
    d.line(pts, fill=BG, width=max(2, int(s * 0.05 * safe)), joint="curve")
    r = s * 0.025 * safe
    for (cx, cy) in (pts[0], pts[2]):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=BG)
    return img.resize((size, size), Image.LANCZOS)


def save(img, name, flatten=False):
    if flatten:
        bg = Image.new("RGB", img.size, BG[:3])
        bg.paste(img, mask=img.split()[3])
        img = bg
    img.save(OUT / name, optimize=True)
    print("zapisano", name, img.size)


OUT.mkdir(exist_ok=True)
save(draw_icon(192, rounded=True), "icon-192.png")
save(draw_icon(512, rounded=True), "icon-512.png")
save(draw_icon(512, rounded=False, safe=0.78), "icon-maskable-512.png", flatten=True)
save(draw_icon(180, rounded=False, safe=0.9), "apple-touch-icon.png", flatten=True)
save(draw_icon(32, rounded=True), "favicon-32.png")
