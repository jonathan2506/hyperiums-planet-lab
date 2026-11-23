"""Build the shipping grayscale masks directly from the original artwork."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

root = Path(__file__).resolve().parents[1]
width, height = 1024, 512
sources = [
    "agro/surface-alderaan-subtle-master.png",
    "minero/surface-mars-master.png",
    "techno/surface-districts-master.png",
    "agro/surface-verdant-master.png",
    "agro/surface-alderaan-subtle-master.png",
    "minero/surface-bands-master.png",
    "techno/surface-viaducts-master.png",
    "techno/surface-prism-yards-master.png",
]
atlas = Image.new("L", (width, height * len(sources)))
for row, name in enumerate(sources):
    image = Image.open(root / "docs" / name).convert("RGB")
    r, g, b = np.asarray(image, dtype=np.float32).transpose(2, 0, 1)
    luma = 0.2126*r + 0.7152*g + 0.0722*b
    if row == 0:
        field = 0.8*(g-r) - 0.22*luma
    elif row == 2:
        field = luma + 1.2*(b-r)
    elif row == 3:
        field = luma + 0.5*(g-b)  # Separate open water from vegetated land.
    else:
        field = luma
    low, high = np.percentile(field, [1, 99])
    gray = Image.fromarray(np.uint8(np.clip((field-low)/(high-low), 0, 1)*255))
    mask = gray.resize((width, height), Image.Resampling.LANCZOS)
    # Preserve small relief edges through the spherical bilinear lookup.
    mask = mask.filter(ImageFilter.UnsharpMask(radius=1.1, percent=55, threshold=3))
    pixels = np.array(mask)
    for x in range(16):
        mix = 0.5*(1-x/16)**2
        left, right = pixels[:, x].copy(), pixels[:, -1-x].copy()
        pixels[:, x] = np.rint(left*(1-mix) + right*mix)
        pixels[:, -1-x] = np.rint(right*(1-mix) + left*mix)
    atlas.paste(Image.fromarray(pixels), (0, row*height))
atlas.save(root / "src/surface/terrain-masks.webp", quality=88, method=6)
