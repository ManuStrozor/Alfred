"""Rebuild launcher-only palettes from the existing Alfred adaptive logo (Pillow).
No symbol is redrawn: alpha, shape, highlight/shadow and safe-zone are preserved.
The original assets are never written to.
"""
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT.parent / "alfred-adaptive.png"
# (background, low hue, high hue) endpoints; luminance modulates the existing bevel.
PALETTES = {
    "mono": ("#24252a", (220,220,224), (250,250,252)),
    "dark": ("#080c14", (77,190,196), (128,140,228)),
    "light": ("#f0f3f8", (11,112,139), (84,61,163)),
    "ocean": ("#0b2440", (52,224,219), (87,146,255)),
    "violet": ("#301c46", (236,161,223), (169,128,255)),
    "forest": ("#132d26", (158,224,131), (70,190,158)),
}

source = Image.open(SOURCE).convert("RGBA").resize((432, 432), Image.Resampling.LANCZOS)
for name, (background, start, end) in PALETTES.items():
    img = Image.new("RGBA", source.size)
    def recolor(p):
        r,g,b,a = p
        if not a:
            return (0,0,0,0)
        # Match the cyan-to-purple progression of the authentic motif; preserve shading.
        t=max(0,min(1,(r-g+120)/190))
        luminosity=max(0.58,min(1.13, (0.2126*r+0.7152*g+0.0722*b)/160))
        return (*[max(0,min(255,round((x+(y-x)*t)*luminosity))) for x,y in zip(start,end)], a)
    img.putdata([recolor(p) for p in source.getdata()])
    # 108 dp foreground canvas; 72 dp visible central region, logo stays in safe circle.
    img.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).save(ROOT/f"{name}-foreground.png", optimize=True)
    visible = Image.new("RGBA", (432,432), background)
    visible.alpha_composite(img)
    visible = visible.crop((72,72,360,360)).resize((192,192), Image.Resampling.LANCZOS)
    visible.convert("RGB").quantize(colors=256, method=Image.Quantize.MEDIANCUT).save(ROOT/f"{name}.png", optimize=True)
