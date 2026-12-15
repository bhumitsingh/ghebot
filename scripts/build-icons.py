"""Draw the ghebot logo (build/logo/ghebot-logo.svg) as PNG and ICO app icons.

The mark: a hive-cell hexagon as the bot's head, two eye bars and a cursor
underscore for a mouth, in console green on near-black green.
Run: python3 scripts/build-icons.py
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
BG_EDGE = (7, 17, 12)
BG_CENTER = (13, 36, 22)
BORDER = (31, 74, 46)
ACCENT = (92, 255, 138)
SS = 4  # supersampling


def draw(size: int) -> Image.Image:
    s = size * SS
    k = s / 512

    def sc(*v):
        return [round(x * k) for x in v]

    # Background: radial gradient clipped to a rounded square.
    grad = Image.new('RGB', (s, s))
    gp = grad.load()
    cx, cy, r = s * 0.5, s * 0.38, s * 0.7
    for y in range(s):
        for x in range(s):
            t = min(1.0, math.hypot(x - cx, y - cy) / r)
            gp[x, y] = tuple(round(BG_CENTER[i] + (BG_EDGE[i] - BG_CENTER[i]) * t) for i in range(3))
    mask = Image.new('L', (s, s), 0)
    ImageDraw.Draw(mask).rounded_rectangle(sc(8, 8, 504, 504), radius=round(112 * k), fill=255)
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)
    ImageDraw.Draw(img).rounded_rectangle(sc(9.5, 9.5, 502.5, 502.5), radius=round(110.5 * k), outline=BORDER, width=max(1, round(3 * k)))

    # The mark, drawn on its own layer so it can glow.
    mark = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(mark)
    hexagon = [(256, 92), (398, 174), (398, 338), (256, 420), (114, 338), (114, 174)]
    pts = [(x * k, y * k) for x, y in hexagon]
    w = round(30 * k)
    d.line(pts + [pts[0], pts[1]], fill=ACCENT, width=w, joint='curve')
    for x, y in pts:  # round the corners
        d.ellipse((x - w / 2, y - w / 2, x + w / 2, y + w / 2), fill=ACCENT)
    d.rounded_rectangle(sc(194, 196, 226, 268), radius=round(16 * k), fill=ACCENT)
    d.rounded_rectangle(sc(286, 196, 318, 268), radius=round(16 * k), fill=ACCENT)
    d.rounded_rectangle(sc(198, 312, 314, 340), radius=round(14 * k), fill=ACCENT)

    glow = mark.filter(ImageFilter.GaussianBlur(10 * k))
    alpha = glow.getchannel('A').point(lambda a: a * 0.75)
    glow.putalpha(alpha)
    img.alpha_composite(glow)
    img.alpha_composite(mark)
    # Keep the glow inside the rounded square.
    img.putalpha(Image.composite(img.getchannel('A'), Image.new('L', (s, s), 0), mask))
    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    big = draw(1024)
    big.save(ROOT / 'build/logo/ghebot-logo-1024.png')
    icon = big.resize((512, 512), Image.LANCZOS)
    icon.save(ROOT / 'build/icon.png')
    icon.save(ROOT / 'resources/icon.png')
    icon.resize((256, 256), Image.LANCZOS).save(ROOT / 'build/logo/ghebot-logo-256.png')
    big.save(ROOT / 'build/icon.ico', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print('icons written')


if __name__ == '__main__':
    main()
