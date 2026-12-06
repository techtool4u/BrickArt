"""Writes the Mosaic Rush icon/splash SVG sources into assets/ (render with scripts/render-icons.cjs)."""
import math

def bead(cx, cy, r, color):
    return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{color}"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="url(#shine)"/>'
            f'<circle cx="{cx}" cy="{cy}" r="{r - r*0.04}" fill="none" stroke="#1e143c" stroke-opacity=".28" stroke-width="{r*0.08}"/>')

DEFS = '''<defs>
<radialGradient id="bg" cx=".5" cy=".38" r=".75"><stop offset="0" stop-color="#a77dff"/><stop offset=".6" stop-color="#6a3cf2"/><stop offset="1" stop-color="#3d1fb0"/></radialGradient>
<radialGradient id="shine" cx=".36" cy=".3" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="frame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe07a"/><stop offset="1" stop-color="#f5a70b"/></linearGradient>
<filter id="drop" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="18" stdDeviation="16" flood-color="#1a0f4a" flood-opacity=".45"/></filter>
</defs>'''

COLORS = ['#ef3b4f', '#3d8bff', '#2fc46a', '#ff7ac0', '#ff8a3d', '#33d1c9']

def tray(cx, cy, s):
    """A yellow box holding 3x2 glossy beads, plus one bead hopping in. s = scale (1 = full icon)."""
    w, h = 560 * s, 380 * s
    x, y = cx - w / 2, cy - h / 2
    out = [f'<g filter="url(#drop)">',
           f'<rect x="{x}" y="{y + 22*s}" width="{w}" height="{h}" rx="{70*s}" fill="#b56d00"/>',
           f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{70*s}" fill="url(#frame)"/>',
           f'<rect x="{x + 34*s}" y="{y + 34*s}" width="{w - 68*s}" height="{h - 68*s}" rx="{44*s}" fill="#ffd34d"/>']
    r = 68 * s
    for i, col in enumerate(COLORS):
        bx = cx + (i % 3 - 1) * 158 * s
        by = cy + (i // 3 - 0.5) * 150 * s
        out.append(f'<circle cx="{bx}" cy="{by + 6*s}" r="{r + 8*s}" fill="#1e143c" fill-opacity=".22"/>')
        out.append(bead(bx, by, r, col))
    out.append('</g>')
    # a bead arcing into the box from the conveyor
    out.append(bead(cx + 250 * s, cy - 300 * s, 62 * s, '#ffe066'))
    for k, (dx, dy, rr) in enumerate([(170, -360, 9), (110, -385, 7), (52, -392, 5)]):
        out.append(f'<circle cx="{cx + dx*s}" cy="{cy + dy*s}" r="{rr*s}" fill="#fff" fill-opacity="{0.7 - k*0.2}"/>')
    return ''.join(out)

def ring(size, inset, width):
    """Conveyor track around the box with beads riding on it."""
    x = inset; w = size - 2 * inset
    out = [f'<rect x="{x}" y="{x}" width="{w}" height="{w}" rx="{w*0.24}" fill="none" stroke="#2b2160" stroke-opacity=".55" stroke-width="{width}"/>']
    per = 4 * w
    for k in range(14):
        d = (k / 14) * per + 60
        side, t = divmod(d, w)
        px, py = [(x + t, x), (x + w, x + t), (x + w - t, x + w), (x, x + w - t)][int(side) % 4]
        if k % 3 != 1:
            out.append(bead(px, py, width * 0.36, COLORS[k % len(COLORS)]))
    return ''.join(out)

def svg(size, body, bg=True):
    back = f'<rect width="{size}" height="{size}" fill="url(#bg)"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{DEFS}{back}{body}</svg>'

S = 1024
# full icon (store icon, iOS, legacy Android): ring + box
open('assets/icon-only.svg', 'w').write(svg(S, ring(S, 92, 64) + tray(S / 2, S / 2 + 50, 1.0)))
# adaptive icon: background (gradient + ring) and foreground (box) kept inside the 66% safe zone
def round_ring(size, radius, width):
    # circular conveyor that stays inside every launcher mask (visible area is ~66% of the layer)
    c = size / 2
    out = [f'<circle cx="{c}" cy="{c}" r="{radius}" fill="none" stroke="#2b2160" stroke-opacity=".5" stroke-width="{width}"/>']
    for k in range(12):
        if k % 3 == 1:
            continue
        a = k / 12 * 2 * math.pi + 0.3
        out.append(bead(c + radius * math.cos(a), c + radius * math.sin(a), width * 0.36, COLORS[k % len(COLORS)]))
    return ''.join(out)

open('assets/icon-background.svg', 'w').write(svg(S, round_ring(S, 300, 44)))
open('assets/icon-foreground.svg', 'w').write(svg(S, tray(S / 2, S / 2 + 30, 0.72), bg=False))
# splash: icon art in the middle of a big purple screen
SP = 2732
open('assets/splash.svg', 'w').write(svg(SP, f'<g transform="translate({SP/2 - 512},{SP/2 - 560})">' + ring(S, 92, 64) + tray(S / 2, S / 2 + 50, 1.0) + '</g>'
     + f'<text x="{SP/2}" y="{SP/2 + 620}" text-anchor="middle" font-family="Fredoka, Arial Rounded MT Bold, sans-serif" font-weight="700" font-size="150" fill="#fff">Mosaic Rush</text>'))
open('assets/splash-dark.svg', 'w').write(open('assets/splash.svg').read())
print('ok')
