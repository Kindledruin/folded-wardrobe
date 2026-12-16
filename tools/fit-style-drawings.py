#!/usr/bin/env python3
"""(v48) The style drawings are made by an image model now, not drawn in code (the code-drawn
shapes fell apart past the simple ones). This takes its pictures, cream line on Folded's green (#2B4A3B), one per style,
named by key and filed by group (<src>/<group>/<key>.png, as in the brief), and writes app/cuts/<key>.png: the green
taken out to transparent, cropped, and fitted into 220 x 220. Each group keeps one scale, set by its biggest piece, so a
mini skirt stays shorter than a maxi and a shoe smaller than a knee-high boot.

  python3 tools/fit-style-drawings.py <folder>
"""
import glob, os, sys, collections
import numpy as np
from PIL import Image

BG = np.array([43, 74, 59], float)
FG = np.array([236, 231, 222], float)
SIZE, ROOM = 220, 204


def alpha(path):
    a = np.asarray(Image.open(path).convert('RGB')).astype(float)
    t = np.clip(((a - BG).sum(2)) / (FG - BG).sum() * 1.15, 0, 1)
    t[t < 0.06] = 0
    return t


def main(src):
    out = os.path.join(os.path.dirname(__file__), '..', 'app', 'cuts')
    groups = collections.defaultdict(list)
    for f in glob.glob(os.path.join(src, '*', '*.png')):
        groups[os.path.basename(os.path.dirname(f))].append(f)
    done = 0
    for files in groups.values():
        al = {f: alpha(f) for f in files}
        boxes = {}
        for f, t in al.items():
            ys, xs = np.nonzero(t > 0.1)
            boxes[f] = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        scale = ROOM / max(max(b[2] - b[0], b[3] - b[1]) for b in boxes.values())
        for f, t in al.items():
            x0, y0, x1, y1 = boxes[f]
            w, h = max(1, round((x1 - x0) * scale)), max(1, round((y1 - y0) * scale))
            rgba = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
            rgba[..., :3] = FG
            rgba[..., 3] = (t[y0:y1, x0:x1] * 255).astype(np.uint8)
            piece = Image.fromarray(rgba, 'RGBA').resize((w, h), Image.LANCZOS)
            canvas = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
            canvas.paste(piece, ((SIZE - w) // 2, (SIZE - h) // 2))
            canvas.save(os.path.join(out, os.path.basename(f)))
            done += 1
    print('fitted', done)


if __name__ == '__main__':
    main(sys.argv[1])
