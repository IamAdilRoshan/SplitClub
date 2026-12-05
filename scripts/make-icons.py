"""Builds the Android launcher icons and website icons from design/seal-hd/seal-hi.png.

Run from anywhere: python scripts/make-icons.py  (needs Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android/app/src/main/res"

# Adaptive icons are 108dp, of which launchers show the middle 72dp. All numbers below
# are in a 768px master of the 108dp canvas, so the visible area is the middle 512px.
SIZE, EDGE, VIEW = 768, 128, 512


def background():
    bg = Image.new("RGBA", (SIZE, SIZE), "#0A0E0D")
    glow = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow)
    draw.ellipse((-92, 168, 278, 598), fill=(150, 190, 172, 90))
    draw.ellipse((528, 248, 818, 558), fill=(150, 190, 172, 50))
    bg.alpha_composite(glow.filter(ImageFilter.GaussianBlur(70)))
    return bg


def foreground():
    face = Image.open(ROOT / "design/seal-hd/seal-hi.png").convert("RGBA")
    face = face.crop((134, 96, 640, 611)).resize((490, 499), Image.LANCZOS)
    x, y = EDGE + 23, EDGE + 80
    fg = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    fg.paste(face, (x, y))
    # Stretch the cut right and bottom edges outward so launcher parallax never shows a seam.
    right, bottom = x + face.width, y + face.height
    fg.paste(fg.crop((right - 1, 0, right, bottom)).resize((SIZE - right, bottom)), (right, 0))
    fg.paste(fg.crop((0, bottom - 1, SIZE, bottom)).resize((SIZE, SIZE - bottom)), (0, bottom))
    return fg


def masked(icon, radius):
    big = Image.new("L", (VIEW * 4, VIEW * 4), 0)
    ImageDraw.Draw(big).rounded_rectangle((0, 0, VIEW * 4 - 1, VIEW * 4 - 1), radius * 4, fill=255)
    out = Image.new("RGBA", icon.size, (0, 0, 0, 0))
    out.paste(icon, (0, 0), big.resize(icon.size, Image.LANCZOS))
    return out


bg, fg = background(), foreground()
full = Image.alpha_composite(bg, fg).crop((EDGE, EDGE, EDGE + VIEW, EDGE + VIEW))
square, circle = masked(full, 115), masked(full, VIEW // 2)

for density, scale in {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}.items():
    folder = RES / f"mipmap-{density}"
    for name, image, dp in (
        ("ic_launcher_background", bg, 108),
        ("ic_launcher_foreground", fg, 108),
        ("ic_launcher", square, 48),
        ("ic_launcher_round", circle, 48),
    ):
        px = round(dp * scale)
        image.resize((px, px), Image.LANCZOS).save(folder / f"{name}.png")
        assert Image.open(folder / f"{name}.png").size == (px, px)

full.resize((1024, 1024), Image.LANCZOS).save(ROOT / "design/app-icon-1024.png")

# Browser tab: the whole mascot on nothing, minus the sparkle, which is only a speck this small.
seal = Image.open(ROOT / "design/seal-hd/seal-hi.png").convert("RGBA")
seal.paste((0, 0, 0, 0), (600, 0, 760, 156))
seal = seal.crop(seal.getbbox())
side = max(seal.size)
tab = Image.new("RGBA", (side, side), (0, 0, 0, 0))
tab.paste(seal, ((side - seal.width) // 2, (side - seal.height) // 2))
PUBLIC = ROOT / "public"
tab.resize((192, 192), Image.LANCZOS).save(PUBLIC / "favicon.png")
tab.resize((256, 256), Image.LANCZOS).save(PUBLIC / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (256, 256)])
assert Image.open(PUBLIC / "favicon.png").getpixel((0, 0))[3] == 0
# iPhone Home Screen paints clear pixels black, so it gets the app icon with its background.
full.convert("RGB").resize((180, 180), Image.LANCZOS).save(PUBLIC / "apple-touch-icon.png")
print("icons written")
