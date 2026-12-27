"""Cuts the painted sheets in art/src into card pictures and currency icons. Run: python3 art/cut.py"""
from PIL import Image
import os
S = 'art/src/'; OUT = 'src/assets/'
SHEETS = {
    3: ['', 'varnish', '', 'frostCan'], 4: ['', '', 'skyhook', 'shade'], 5: ['', '', 'gravel', ''], 6: ['', 'slagheart', 'inkwyrm', 'inkMortar'],
    7: ['popper', 'paperPlane', 'sponge', 'frostling'], 8: ['droplets', 'fountain', 'paintBomb', 'wispKeeper'], 9: ['bubblePit', 'chillTotem', 'thornwall', 'sinker'],
    10: ['rumble', 'whirlpool', 'sparkJar', 'warPaint'], 11: ['quills', 'grumblers', 'fizz', 'shellback'], 12: ['moonWell', 'angler', 'inkCloud', 'wildtusk'],
    13: ['puffwhale', 'stormcaller', 'queenBlot', 'fallingStar'], 14: ['trojanDuck', 'ballistaBeetle', 'stickyJam', 'tinkerToad'], 15: ['rustMoth', 'strawMan', 'snapJar', 'boomerangLynx'],
    16: ['stoneCoat', 'signalBell', 'bellowsBear', 'shieldBadger'], 17: ['bristle', 'bigBucket', 'needle', 'roller'], 18: ['cinders', 'digger', 'ramhorn', 'thumper'],
    19: ['cloverHare', 'turnipTitan', 'foxBard', 'scarabs'], 20: ['tombGuard', 'duneDjinn', 'frostWolves', 'icicleTower'], 21: ['deepFreeze', 'coalImps', 'obsidianForge', 'phoenix'],
    22: ['pixieDust', 'webSpinner', 'elderTreant', 'crownDuelist'], 23: ['treasury', 'royalGriffin', 'mirrorIdol', 'relicRaider'], 24: ['graveOracle', 'moonDancer', 'twinMoon', 'starWeaver'],
}
# How far down the picture is moved, 0 = keep the top, 1 = keep the bottom.
SHIFT = {}
os.makedirs(OUT + 'cards', exist_ok=True)
for n, names in SHEETS.items():
    im = Image.open(f'{S}v3_{n}.webp').convert('RGB'); w, h = im.width // 2, im.height // 2
    for i, name in enumerate(names):
        if not name: continue
        x, y = (i % 2) * w + 7, (i // 2) * h + 7; cw = w - 14; ch = round(cw * 253 / 200); top = round((h - 14 - ch) * SHIFT.get(name, 0.3))
        im.crop((x, y + top, x + cw, y + top + ch)).resize((400, 506), Image.LANCZOS).save(f'{OUT}cards/{name}.webp', quality=80, method=6)
ic = Image.open(S + 'icons.webp').convert('RGBA'); W, H = ic.size
for i, name in enumerate(['coin', 'gem', 'cup']):
    c = ic.crop((i * W // 3, 0, (i + 1) * W // 3, H)); c = c.crop(c.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()); s = max(c.size); o = Image.new('RGBA', (s + 12, s + 12)); o.paste(c, ((s + 12 - c.width) // 2, (s + 12 - c.height) // 2)); o.resize((192, 192), Image.LANCZOS).save(f'{OUT}kit/{name}.webp', quality=92, method=6)
