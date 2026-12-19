"""Writes the Mosaic Rush icon/splash SVG sources into assets/ (render with scripts/render-icons.cjs).

The icon: glossy beads riding a conveyor loop around a gold star.
"""
import math

def bead(cx, cy, r, color):
    return (f'<circle cx="{cx:.1f}" cy="{cy + r*0.12:.1f}" r="{r*1.06:.1f}" fill="#120a33" fill-opacity=".35"/>'
            f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{color}"/>'
            f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="url(#shine)"/>'
            f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r*0.96:.1f}" fill="none" stroke="#1e143c" stroke-opacity=".28" stroke-width="{r*0.08:.1f}"/>')

DEFS = '''<defs>
<radialGradient id="bg" cx=".5" cy=".42" r=".72"><stop offset="0" stop-color="#4a3590"/><stop offset=".65" stop-color="#2b2350"/><stop offset="1" stop-color="#181233"/></radialGradient>
<radialGradient id="shine" cx=".36" cy=".3" r=".55"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe680"/><stop offset=".55" stop-color="#ffc83d"/><stop offset="1" stop-color="#f5a70b"/></linearGradient>
<linearGradient id="track" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7b4dff"/><stop offset="1" stop-color="#4a24c9"/></linearGradient>
<filter id="drop" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="16" stdDeviation="14" flood-color="#0b0620" flood-opacity=".55"/></filter>
</defs>'''

COLORS = ['#ef3b4f', '#3d8bff', '#2fc46a', '#ff7ac0', '#ff8a3d', '#33d1c9']

def star_points(cx, cy, outer, inner):
    pts = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        r = outer if i % 2 == 0 else inner
        pts.append(f'{cx + r * math.cos(a):.1f},{cy + r * math.sin(a):.1f}')
    return ' '.join(pts)

def star(cx, cy, r):
    """Chunky gold star with a darker base, rounded points and a shine."""
    inner = r * 0.5
    j = r * 0.14  # stroke-linejoin rounds the points
    return (f'<g filter="url(#drop)">'
            f'<polygon points="{star_points(cx, cy + r*0.08, r, inner)}" fill="#b56d00" stroke="#b56d00" stroke-width="{j:.1f}" stroke-linejoin="round"/>'
            f'<polygon points="{star_points(cx, cy, r, inner)}" fill="url(#gold)" stroke="#ffc83d" stroke-width="{j:.1f}" stroke-linejoin="round"/>'
            f'<polygon points="{star_points(cx, cy + r*0.03, r*0.62, inner*0.62)}" fill="#ffe066" fill-opacity=".55"/>'
            f'<ellipse cx="{cx - r*0.2:.1f}" cy="{cy - r*0.28:.1f}" rx="{r*0.16:.1f}" ry="{r*0.09:.1f}" transform="rotate(-30 {cx - r*0.2:.1f} {cy - r*0.28:.1f})" fill="#fff" fill-opacity=".75"/>'
            f'</g>')

def loop(cx, cy, radius, width, beads=10):
    """Purple conveyor track with beads riding round it."""
    out = [f'<circle cx="{cx}" cy="{cy + width*0.1:.1f}" r="{radius}" fill="none" stroke="#0b0620" stroke-opacity=".45" stroke-width="{width}"/>',
           f'<circle cx="{cx}" cy="{cy}" r="{radius}" fill="none" stroke="url(#track)" stroke-width="{width}"/>',
           f'<circle cx="{cx}" cy="{cy}" r="{radius}" fill="none" stroke="#1e143c" stroke-opacity=".35" stroke-width="{width*0.06:.1f}" stroke-dasharray="{width*0.18:.1f} {width*0.22:.1f}"/>']
    for k in range(beads):
        a = -math.pi / 2 + k / beads * 2 * math.pi
        out.append(bead(cx + radius * math.cos(a), cy + radius * math.sin(a), width * 0.42, COLORS[k % len(COLORS)]))
    return ''.join(out)

def emblem(cx, cy, s):
    """Whole icon art: loop + star. s = scale (1 = full 1024 icon)."""
    return loop(cx, cy, 330 * s, 128 * s) + star(cx, cy, 200 * s)

def svg(size, body, bg=True):
    back = f'<rect width="{size}" height="{size}" fill="url(#bg)"/>' if bg else ''
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">{DEFS}{back}{body}</svg>'

S = 1024
C = S / 2
# full icon (store icon, iOS, web, legacy Android)
open('assets/icon-only.svg', 'w').write(svg(S, emblem(C, C, 1.0)))
# adaptive icon: background (gradient + loop) and foreground (star). Launchers show only the
# middle ~66% of the layer, so everything stays within radius ~330 of the centre.
open('assets/icon-background.svg', 'w').write(svg(S, loop(C, C, 262, 96)))
open('assets/icon-foreground.svg', 'w').write(svg(S, star(C, C, 152), bg=False))
# splash: icon art in the middle of a big screen
SP = 2732
open('assets/splash.svg', 'w').write(svg(SP, emblem(SP / 2, SP / 2 - 80, 1.0)
     + f'<text x="{SP/2}" y="{SP/2 + 600}" text-anchor="middle" font-family="Fredoka, Arial Rounded MT Bold, sans-serif" font-weight="700" font-size="150" fill="#fff">Mosaic Rush</text>'))
open('assets/splash-dark.svg', 'w').write(open('assets/splash.svg').read())
print('ok')
