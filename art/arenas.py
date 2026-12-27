"""Cuts the painted arena models in art/src out of their flat background. Run: python3 art/arenas.py"""
from PIL import Image
import numpy as np, os
from scipy import ndimage as nd
PAIRS = {1: ('grass', 'desert'), 2: ('frozen', 'volcanic'), 3: ('royal', 'ruins'), 4: ('forest', 'celestial')}
KEY = {3: (248, 3, 251), 4: (254, 252, 12)}
W, H = 720, 780
os.makedirs('src/assets/arenas', exist_ok=True)
for n, names in PAIRS.items():
    im = Image.open(f'art/src/arenas_{n}.webp').convert('RGBA'); a = np.asarray(im).astype(float)
    if n in KEY:
        k = np.array(KEY[n], float); rgb = a[..., :3]; d = np.linalg.norm(rgb - k, axis=2)
        lab, _ = nd.label(d < 90); edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}; big = np.isin(lab, list(edge)) | (nd.uniform_filter((d < 40).astype(float), 5) > .95)
        near = nd.binary_dilation(big, iterations=3); al = np.where(big, 0, np.where(near, np.clip((d - 60) / 190, 0, 1), 1))
        # What shines through at the edge is taken out of the colour again.
        q = np.maximum(al, .15)[..., None]; rgb = np.where(near[..., None], np.clip((rgb - (1 - q) * k) / q, 0, 255), rgb)
        if n == 3: spill = near & (np.minimum(rgb[..., 0], rgb[..., 2]) > rgb[..., 1] + 25); m = rgb[..., 1:2] + 12; rgb = np.where(spill[..., None], np.minimum(rgb, m), rgb)
        else: spill = near & (np.minimum(rgb[..., 0], rgb[..., 1]) > rgb[..., 2] + 60); m = rgb[..., 2:3] + 40; rgb = np.where(spill[..., None], np.minimum(rgb, m), rgb)
        # Gaps between leaves: the background shows through in spots too small to be found above.
        hue = (np.minimum(a[..., 0], a[..., 2]) - a[..., 1]) if n == 3 else (np.minimum(a[..., 0], a[..., 1]) - a[..., 2]); gap = (hue > 150) & (d < 130) if n == 3 else (hue > 165) & (np.abs(a[..., 0] - a[..., 1]) < 45) & (d < 105)
        half = np.arange(a.shape[1])[None, :] >= a.shape[1] // 2
        if n == 3: gap |= half & (hue > 45)
        else: gap |= half & (a[..., 1] >= a[..., 0] - 8) & (a[..., 1] - a[..., 2] > 60)
        dark = nd.minimum_filter(np.where(gap[..., None], 255, rgb), size=(9, 9, 1)); soft = nd.binary_dilation(gap, iterations=1); rgb = np.where(soft[..., None], np.minimum(rgb, dark), rgb)
        a = np.dstack([rgb, al * 255])
    im = Image.fromarray(a.astype('uint8'), 'RGBA')
    for i, name in enumerate(names):
        c = im.crop((i * im.width // 2, 0, (i + 1) * im.width // 2, im.height)); m = np.asarray(c.getchannel('A')) > 60; lab, _ = nd.label(m); sizes = np.bincount(lab.ravel()); sizes[0] = 0; keep = nd.binary_dilation(sizes[lab] > 120, iterations=2)
        p = np.asarray(c).copy(); p[..., 3] = np.where(keep, p[..., 3], 0); c = Image.fromarray(p, 'RGBA'); c = c.crop(c.getchannel('A').point(lambda v: 255 if v > 60 else 0).getbbox())
        s = min(W / c.width, H / c.height); c = c.resize((round(c.width * s), round(c.height * s)), Image.LANCZOS); o = Image.new('RGBA', (W, H)); o.paste(c, ((W - c.width) // 2, H - c.height)); o.save(f'src/assets/arenas/{name}.webp', quality=84, method=6)
