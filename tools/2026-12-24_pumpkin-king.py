"""Run with Python 3 and Pillow. Default builds and checks both sheets and preview."""
from pathlib import Path
import sys
from PIL import Image, ImageOps

ASSETS = Path(__file__).resolve().parents[1] / 'assets'
NAME = '2026-12-24_pumpkin-king'
OUT = ASSETS / 'haunted'
FILES = {'boss': OUT / (NAME+'.png'), 'shield': OUT / (NAME+'-shield.png')}
NEAREST = Image.Resampling.NEAREST


def cells(sheet):
    for y in range(0, sheet.height, 256):
        for x in range(0, 1024, 256):
            yield sheet.crop((x, y, x+256, y+256))


def verify(sheet, kind):
    boss = kind == 'boss'
    if sheet.mode != 'RGBA' or sheet.size != (1024, 1024 if boss else 512):
        raise ValueError('wrong sheet format or size')
    for i, cell in enumerate(cells(sheet)):
        alpha = cell.getchannel('A')
        box = alpha.getbbox()
        if not box or sum(alpha.histogram()[1:255]):
            raise ValueError(f'{kind} {i}: empty or partial alpha')
        l, t, r, b = box
        if min(l, t, 256-r, 256-b) < 4:
            raise ValueError(f'{kind} {i}: margin {box}')
        if boss:
            if b != 241 or (i < 3 and t < 24):
                raise ValueError(f'anchor {i}: {box}')
        elif (abs(l+r-256)>4 or abs(t+b-256)>4 or
              not 234 <= r-l <= 248 or not 234 <= b-t <= 248 or
              alpha.crop((72,72,184,184)).getbbox()):
            raise ValueError(f'ring {i}: {box}')


def check(kind):
    with Image.open(FILES[kind]) as sheet:
        verify(sheet, kind)
    print(kind, 'OK')


# Body midpoints measured in source pixels from the left of each 313px
# sampling window. Exclude the trailing cape, vine and puffed cheeks.
CENTERS = (176, 172, 174, 175, 173, 173, 172, 174,
           176, 174, 171, 166, 173, 172, 171, 160)


def build(kind):
    boss = kind == 'boss'
    part = 'body' if boss else 'shield'
    src = Image.open(ASSETS / 'concepts' / f'{NAME}-{part}-source.png').convert('RGBA')
    mask = src.getchannel('A').point(lambda a: 255 if a >= 150 else 0)
    clean = Image.new('RGBA', src.size)
    clean.paste(src.convert('RGB'), mask=mask)
    sheet = Image.new('RGBA', (1024, 1024 if boss else 512))
    step = src.width // 4
    for i in range(16 if boss else 8):
        x, y = i % 4 * step, i // 4 * step
        tile = clean.crop((x, y, x+step, y+step))
        bounds = tile.getbbox()
        art = tile.crop(bounds)
        cell = Image.new('RGBA', (256, 256))
        if boss:
            # Keep one scale for the entire cast. Limit exaggerated source
            # breathing to a six-pixel excursion without enlarging squash poses.
            w = round(art.width * .89)
            h = (207, 210, 204)[i] if i < 3 else round(art.height * .89)
            dx = 128 - round((CENTERS[i]-bounds[0]) * .89)
            sprite = art.resize((w,h), NEAREST)
            dy = 241-sprite.getbbox()[3]
            if i < 3:
                # Register the loose cape edge separately to keep the hem
                # within the shield arc. The pumpkin starts at x=44.
                split = 44-dx
                hem = sprite.crop((0,0,split,h)).resize((12,h), NEAREST)
                cell.paste(hem, (32,dy))
                cell.paste(sprite.crop((split,0,w,h)), (44,dy))
            else:
                cell.paste(sprite, (dx,dy))
        else:
            cell.paste(art.resize((244,244), NEAREST), (6,6))
        sheet.paste(cell, (i%4*256, i//4*256))
    verify(sheet, kind)
    sheet.save(FILES[kind])
    check(kind)


def preview():
    for kind in FILES:
        check(kind)
    bodies, rings = [list(cells(Image.open(path))) for path in FILES.values()]
    board = Image.new('RGB', (1536, 9*192), '#18132c')
    board.paste('#f6edda', (768,0,1536,6*192))

    def place(tile, col, row):
        small = tile.resize((192,192), NEAREST)
        board.paste(small, (col*192,row*192), small)

    for i, tile in enumerate(bodies + rings):
        for offset in (0,4):
            place(tile, i%4+offset, i//4)
    for i, ring in enumerate(rings):
        place(Image.alpha_composite(bodies[0],ring), i, 6)
        gray = ImageOps.grayscale(ring).convert('RGBA')
        gray.putalpha(ring.getchannel('A'))
        place(gray, i, 7)
    bobo = Image.open(ASSETS/'characters/2026-10-16_bobo-idle-hd.png').convert('RGBA')
    hop = Image.open(OUT/'2026-11-15_pumpkin-hop.png').crop((0,0,64,64)).convert('RGBA')
    for i, tile in enumerate((bobo, hop, bodies[0], bodies[1], bodies[2], bodies[0])):
        frame = Image.new('RGBA',(256,256))
        frame.paste(tile, ((256-tile.width)//2,241-tile.getbbox()[3]))
        place(frame, i+1, 8)
    board.save(OUT / (NAME+'-preview.png'))


if __name__ == '__main__':
    args = sys.argv[1:]
    if not args:
        for name in FILES:
            build(name)
        preview()
    elif args == ['preview']:
        preview()
    elif len(args)==2 and args[0] in ('check','build') and args[1] in FILES:
        (check if args[0]=='check' else build)(args[1])
    else:
        sys.exit('Usage: [preview | (build | check) (boss | shield)]')
