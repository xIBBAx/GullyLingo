"""Draw Gully Lingo's own marks. One pen makes all of them.
python scripts/draw-pen.py   (needs numpy and shapely)

A mark is a few strokes. A stroke is a centre line with a pressure curve, inked
by a slightly flat nib held at an angle. Writes the filled outlines and the centre
lines to src/pen-marks.json. The centre lines let the page draw a mark on.
"""
import json
import math
from pathlib import Path

import numpy as np

def bez(p, n=90):
    p = np.array(p, float); t = np.linspace(0, 1, n)[:, None]
    return (1-t)**3*p[0] + 3*(1-t)**2*t*p[1] + 3*(1-t)*t**2*p[2] + t**3*p[3]

def line(start, *curves):
    """start point, then curves as (c1, c2, end)."""
    out = [np.array([start], float)]; at = start
    for c1, c2, end in curves:
        out.append(bez([at, c1, c2, end])[1:]); at = end
    return np.vstack(out)

def even(points, step):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(points, axis=0).T))]
    n = max(8, int(round(d[-1]/step)))
    s = np.linspace(0, d[-1], n+1)
    return np.c_[np.interp(s, d, points[:, 0]), np.interp(s, d, points[:, 1])], s/d[-1]

def smooth(v, k):
    if k < 2: return v
    pad = np.r_[np.repeat(v[0], k), v, np.repeat(v[-1], k)]
    w = np.hanning(2*k+1); w /= w.sum()
    return np.convolve(pad, w, 'same')[k:-k]

def ink(points, pressure, width, nib=38, flat=.34, step=1.2):
    c, s = even(points, step)
    d = np.gradient(c, axis=0); a = np.arctan2(d[:, 1], d[:, 0])
    n = np.c_[-np.sin(a), np.cos(a)]
    x, y = zip(*pressure)
    p = smooth(np.interp(s, x, y), max(2, len(s)//14))
    # A flat nib is widest across its angle and narrowest along it.
    w = width*p*(1 - flat + flat*np.abs(np.sin(a - math.radians(-nib))))
    w = smooth(w, max(2, len(s)//18))/2
    return c, c + n*w[:, None], c - n*w[:, None], w

def fmt(v): 
    s = f'{v:.1f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s

def curve(points, closed=False, tension=.5):
    """Catmull-Rom through the points, written as cubic curves."""
    P = [tuple(q) for q in points]; n = len(P); d = 'M' + fmt(P[0][0]) + ' ' + fmt(P[0][1])
    get = (lambda i: P[i % n]) if closed else (lambda i: P[min(max(i, 0), n-1)])
    for i in range(n if closed else n-1):
        a, b, c, e = get(i-1), get(i), get(i+1), get(i+2); k = tension/3
        d += 'C' + ' '.join(fmt(v) for v in (b[0]+(c[0]-a[0])*k, b[1]+(c[1]-a[1])*k, c[0]-(e[0]-b[0])*k, c[1]-(e[1]-b[1])*k, c[0], c[1]))
    return d + ('Z' if closed else '')

# Philip Schneider's curve fitting, from Graphics Gems. Turns a dense outline
# into a few cubic curves, breaking only at real corners.
def _bez(c, t):
    t = np.asarray(t, float)[..., None]
    return (1-t)**3*c[0] + 3*(1-t)**2*t*c[1] + 3*(1-t)*t**2*c[2] + t**3*c[3]
def _unit(v): return v/(np.hypot(*v) or 1)
def _fit(p, t1, t2, err, depth=0):
    if len(p) == 2:
        d = np.hypot(*(p[1]-p[0]))/3
        return [[p[0], p[0]+t1*d, p[1]+t2*d, p[1]]]
    u = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; u /= u[-1]
    for _ in range(12):
        b0, b1, b2, b3 = (1-u)**3, 3*u*(1-u)**2, 3*u**2*(1-u), u**3
        A1, A2 = t1*b1[:, None], t2*b2[:, None]
        C = np.array([[np.sum(A1*A1), np.sum(A1*A2)], [np.sum(A1*A2), np.sum(A2*A2)]])
        r = p - (p[0]*(b0+b1)[:, None] + p[-1]*(b2+b3)[:, None])
        X = np.array([np.sum(A1*r), np.sum(A2*r)]); seg = np.hypot(*(p[-1]-p[0]))
        det = np.linalg.det(C)
        al = np.linalg.solve(C, X) if abs(det) > 1e-9 else np.array([seg/3, seg/3])
        if min(al) < 1e-3*seg or max(al) > 3*seg: al = np.array([seg/3, seg/3])
        c = np.array([p[0], p[0]+t1*al[0], p[-1]+t2*al[1], p[-1]])
        q = _bez(c, u); e = np.sum((q-p)**2, 1); k = int(np.argmax(e))
        if e[k] < err**2: return [c]
        d1 = 3*np.diff(c, axis=0); d2 = 2*np.diff(d1, axis=0)
        t = u[:, None]
        v1 = (1-t)**2*d1[0] + 2*(1-t)*t*d1[1] + t**2*d1[2]; v2 = (1-t)*d2[0] + t*d2[1]
        num = np.sum((q-p)*v1, 1); den = np.sum(v1*v1, 1) + np.sum((q-p)*v2, 1)
        u = np.clip(u - np.divide(num, den, out=np.zeros_like(num), where=np.abs(den) > 1e-9), 0, 1)
        if np.any(np.diff(u) <= 0): break
    k = min(max(k, 1), len(p)-2)
    m = _unit(p[k-1]-p[k+1])
    return _fit(p[:k+1], t1, m, err, depth+1) + _fit(p[k:], -m, t2, err, depth+1)

def fitted(ring, err=.16, corner=48):
    p = np.array(ring.coords)[:-1]; n = len(p)
    # Direction before and after each point, measured over a short run.
    run = 4
    a = p - np.roll(p, run, 0); b = np.roll(p, -run, 0) - p
    turn = np.degrees(np.abs((np.arctan2(b[:, 1], b[:, 0]) - np.arctan2(a[:, 1], a[:, 0]) + np.pi) % (2*np.pi) - np.pi))
    corners = [i for i in range(n) if turn[i] > corner and turn[i] == max(turn[(i+j) % n] for j in range(-run, run+1))]
    if not corners: corners = [0]
    out = ''
    for i, s in enumerate(corners):
        e = corners[(i+1) % len(corners)]
        idx = np.arange(s, e+1 if e > s else e+n+1) % n
        q = p[idx]; sharp = len(corners) > 1 or turn[corners[0]] > corner
        if sharp: t1, t2 = _unit(q[min(3, len(q)-1)]-q[0]), _unit(q[-min(4, len(q))]-q[-1])
        else: t1 = _unit(p[1]-p[-1]); t2 = -t1
        for c in _fit(q, t1, t2, err):
            if not out: out = 'M' + fmt(c[0][0]) + ' ' + fmt(c[0][1])
            out += 'C' + ' '.join(fmt(v) for v in np.ravel(c[1:]))
    return out + 'Z'

def mark(strokes):
    from shapely.geometry import Point, MultiPoint, Polygon
    from shapely.ops import unary_union
    shapes, guides, widest = [], [], 0
    for st in strokes:
        c, l, r, w = ink(**st, step=.9)
        discs = [Point(*q).buffer(float(v), quad_segs=16) for q, v in zip(c, w)]
        # The ink between two neighbouring prints of the nib.
        body = unary_union([d1.union(d2).convex_hull for d1, d2 in zip(discs, discs[1:])])
        # Soften the crotch of a sharp turn, as ink does.
        body = body.buffer(1.1, quad_segs=16).buffer(-2.0, quad_segs=16).buffer(.9, quad_segs=16)
        body = body if body.geom_type == 'Polygon' else max(body.geoms, key=lambda g: g.area)
        def dense(ring):
            L = ring.length; k = max(24, int(L/.8)); return Polygon([ring.interpolate(i*L/k).coords[0] for i in range(k)]).exterior
        shapes.append(''.join(fitted(dense(q)) for q in [body.exterior, *[h for h in body.interiors if Polygon(h).area > 3]]))
        widest = max(widest, 2*float(w.max())); guides.append(curve(np.vstack([c[:-1:12], c[-1:]])))
    return {'ink': shapes, 'way': guides, 'width': round(widest, 1)}

W = 9.2
MARKS = {
  # A quick tick: down with weight, then a long light flick.
  'tick': mark([dict(points=line((13, 56), ((20, 60), (29, 72), (35, 83)), ((44, 60), (62, 32), (90, 13))),
                     pressure=[(0, .55), (.12, .8), (.28, 1.12), (.36, 1.1), (.6, .8), (.9, .5), (1, .28)], width=W*1.12)]),
  # The change mark. It sits after a word that can be swapped for another.
  'turn': mark([dict(points=line((17, 35), ((27, 46), (38, 58), (49, 70)), ((60, 57), (71, 45), (85, 31))),
                     pressure=[(0, .6), (.2, .95), (.48, 1.15), (.7, .9), (1, .42)], width=W*1.18)]),
  # Crossing out a price.
  'strike': mark([dict(points=line((3, 66), ((28, 58), (52, 50), (97, 31))),
                     pressure=[(0, .5), (.15, .95), (.55, 1.05), (.85, .75), (1, .3)], width=W*1.0)]),
  # Five strokes for a voice, the way the app draws every recording.
  'voice': mark([dict(points=line((x, 50-h), ((x+.8, 50-h/3), (x-.8, 50+h/3), (x, 50+h))), pressure=[(0, .62), (.25, 1), (.7, 1), (1, .5)], width=W*.98, nib=0)
                 for x, h in ((12, 11), (31, 30), (50, 42), (69, 22), (88, 12))]),
  # A nib, for writing instead of speaking.
  'nib': mark([
      dict(points=line((13, 88), ((18, 64), (30, 44), (53, 30)), ((58, 36), (64, 43), (70, 48)), ((56, 71), (37, 83), (13, 88))),
           pressure=[(0, .7), (.3, 1), (.55, .95), (.85, 1), (1, .6)], width=W*.92),
      dict(points=line((15, 86), ((25, 76), (34, 67), (43, 58))), pressure=[(0, .5), (.5, .9), (1, .75)], width=W*.8),
      dict(points=line((53, 31), ((61, 24), (69, 17), (77, 11)), ((82, 14), (87, 19), (90, 24)), ((84, 32), (77, 41), (70, 49))),
           pressure=[(0, .8), (.4, 1), (.7, 1), (1, .7)], width=W*.92)]),
  # A shirt pocket, for lines you keep with you.
  'pocket': mark([
      dict(points=line((17, 17), ((40, 14.5), (62, 14.5), (84, 16)), ((85, 34), (84, 52), (83, 66)), ((72, 74), (61, 81), (50, 88)), ((39, 81), (28, 74), (17, 67)), ((16, 50), (16, 34), (17.5, 15))),
           pressure=[(0, .7), (.2, 1), (.5, 1), (.75, 1), (1, .55)], width=W*.95),
      dict(points=line((18, 35), ((40, 33), (62, 33), (83, 34.5))), pressure=[(0, .55), (.4, 1), (1, .5)], width=W*.82)]),
  # A small box, drawn in one go. The corners overshoot a little.
  'box': mark([dict(points=line((15, 17), ((38, 14.5), (62, 14.5), (85, 16)), ((86.5, 38), (86, 62), (85, 85)), ((62, 86.5), (38, 86.5), (15, 85)), ((13.5, 62), (14, 38), (16, 12))),
                     pressure=[(0, .6), (.2, .95), (.5, 1), (.8, .95), (1, .5)], width=W*.72)]),
}


def block(w=240, h=60, seed=11):
    """One pull of a broad brush, for the button that moves the lesson on. Its
    edges are never quite straight, and it runs a little dry where it ends."""
    rng = np.random.default_rng(seed)
    def edge(n, waves):
        x = np.linspace(0, 1, n)
        return x*w, sum(a*np.sin(2*np.pi*(f*x + rng.random())) for f, a in waves)
    slow = ((.8, .55), (2.1, .35), (5.3, .22), (11, .12))
    x, up = edge(26, slow); _, down = edge(26, slow)
    top = np.c_[2.2 + x*.978, 1.5 + up]; foot = np.c_[1.4 + x*.974, h - 1.5 + down]
    rows = np.linspace(2.5, h - 2.5, 15)
    left = np.c_[1.6 + 1.1*np.sin(rows*.21) + rng.normal(0, .35, len(rows)), rows][::-1]
    right = np.c_[w - 1.2 - 5.2*rng.random(len(rows))**1.8, rows]
    d = curve(np.vstack([top, right, foot[::-1], left]), closed=True, tension=.42)
    for y, long, thick in ((.17, 20, .55), (.33, 34, .75), (.395, 15, .5), (.66, 27, .7), (.81, 40, .6)):
        a, b = w - 4 - long, w + 3
        d += f'M{fmt(a)} {fmt(y*h)}L{fmt(a + long*.4)} {fmt(y*h - thick*.6)}L{fmt(b)} {fmt(y*h - thick)}L{fmt(b)} {fmt(y*h + thick)}L{fmt(a + long*.5)} {fmt(y*h + thick*.5)}Z'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" preserveAspectRatio="none"><path fill-rule="evenodd" d="{d}"/></svg>\n'


def main():
    Path("src/media/ink-block.svg").write_text(block())
    Path("src/pen-marks.json").write_text(json.dumps(MARKS, separators=(",", ":")) + "\n")
    # Stylesheets use one mark as a mask, for the arrow on anything that unfolds.
    shape = "".join(f'<path d="{d}"/>' for d in MARKS["turn"]["ink"])
    Path("src/media/pen-turn.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{shape}</svg>\n')
    print({name: len("".join(m["ink"])) for name, m in MARKS.items()})


if __name__ == "__main__":
    main()
