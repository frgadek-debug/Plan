#!/usr/bin/env python3
"""Generuje ikony aplikacji (PNG) z prostego rysunku: trzy bloki na osi czasu.
Użycie: python3 tools/make-icons.py   (wymaga Pillow)"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
BG = (47, 95, 179, 255)        # #2f5fb3 – kolor motywu
WHITE = (255, 255, 255, 255)
PALE = (188, 208, 240, 255)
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

    bars = [(0.24, 0.27, 0.76, WHITE), (0.24, 0.445, 0.60, PALE), (0.24, 0.62, 0.68, PALE)]
    h = 0.115
    for x0, y0, x1, color in bars:
        d.rounded_rectangle([px(x0), px(y0), px(x1), px(y0 + h)], radius=s * 0.03 * safe, fill=color)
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
