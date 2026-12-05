#!/usr/bin/env python3
"""Generate the StatSparrow Nerd Visor mark across all site and desktop icons.

This is a deterministic, standard-library-only build. Run with --check in CI.
"""
from __future__ import annotations
import argparse
import os
import struct
import sys
import zlib

BLUE, NAVY, MINT, ICE = "#218FFE", "#071A2D", "#2EE8BD", "#F5F9FC"
BODY = "M5 42 16 31 20 12 30 21 41 17Q50 19 54 30L63 33 52 39Q49 50 39 53L17 55 24 45Z"
WING = "M8 47 25 31 39 37 25 49Z"
DOTS = ((24,40),(30,37),(35,40))
SIZES = (16,24,32,48,64,128,256)

def shapes(small=False, body=BLUE, wing=NAVY, detail=MINT, light=ICE):
    dots = "" if small else "".join(
        f'<circle cx="{x}" cy="{y}" r="2" fill="{detail}"/>' for x,y in DOTS)
    return (f'<path d="{BODY}" fill="{body}"/>'
            f'<path d="{WING}" fill="{wing}"/>' + dots
            + f'<path d="M44 25h9v9h-9z" fill="none" stroke="{detail}" stroke-width="3"/>'
            + f'<circle cx="48" cy="29" r="1.4" fill="{light}"/>')

def svg(small=False, body=BLUE, wing=NAVY, detail=MINT, light=ICE):
    title = "StatSparrow Nerd Visor"
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" '
            f'role="img" aria-label="{title}"><title>{title}</title>'
            + shapes(small,body,wing,detail,light) + '</svg>\n')

def _curve(a,c,b):
    return [((1-t)**2*a[0]+2*(1-t)*t*c[0]+t*t*b[0],
             (1-t)**2*a[1]+2*(1-t)*t*c[1]+t*t*b[1])
            for t in (i/12 for i in range(1,13))]

BODY_POLY = ([(5,42),(16,31),(20,12),(30,21),(41,17)]
             + _curve((41,17),(50,19),(54,30)) + [(63,33),(52,39)]
             + _curve((52,39),(49,50),(39,53)) + [(17,55),(24,45)])
WING_POLY = [(8,47),(25,31),(39,37),(25,49)]

def _inside(x,y,vertices):
    result = False
    left,top = vertices[-1]
    for right,bottom in vertices:
        if (top>y)!=(bottom>y) and x < (right-left)*(y-top)/(bottom-top)+left:
            result = not result
        left,top = right,bottom
    return result

def render(size, tile=False):
    """Antialiased RGBA rows. Dots are dropped at and below 32 px."""
    n = 3 if size<=64 else 2
    rgb = lambda s: tuple(bytes.fromhex(s[1:]))
    blue,navy,mint,ice = map(rgb,(BLUE,NAVY,MINT,ICE))
    rows = []
    for py in range(size):
        row = []
        for px in range(size):
            total = [0,0,0,0]
            for sy in range(n):
                for sx in range(n):
                    x,y = ((px+(sx+.5)/n)*64/size, (py+(sy+.5)/n)*64/size)
                    cornerx, cornery = min(53,max(11,x)), min(53,max(11,y))
                    col = navy if tile and (x-cornerx)**2+(y-cornery)**2<=121 else None
                    if _inside(x,y,BODY_POLY): col = blue
                    if _inside(x,y,WING_POLY): col = navy
                    if size>32 and any((x-dx)**2+(y-dy)**2<=4 for dx,dy in DOTS):
                        col = mint
                    if (42.5<=x<=54.5 and 23.5<=y<=35.5
                            and not (45.5<x<51.5 and 26.5<y<32.5)):
                        col = mint
                    if (x-48)**2+(y-29)**2<=1.4**2: col = ice
                    if col:
                        for k in range(3): total[k]+=col[k]
                        total[3]+=255
            alpha = round(total[3]/(n*n))
            row.append(tuple(round(v*255/total[3]) if alpha else 0
                             for v in total[:3])+(alpha,))
        rows.append(row)
    return rows

def _chunk(tag,data):
    return (struct.pack(">I",len(data))+tag+data
            +struct.pack(">I",zlib.crc32(tag+data)&0xffffffff))

def png(size=128,tile=False):
    raw = bytearray()
    for row in render(size,tile):
        raw.append(0)
        for pixel in row: raw.extend(pixel)
    return (b"\x89PNG\r\n\x1a\n"
            +_chunk(b"IHDR",struct.pack(">IIBBBBB",size,size,8,6,0,0,0))
            +_chunk(b"IDAT",zlib.compress(raw,9))+_chunk(b"IEND",b""))

def _dib(rows):
    size = len(rows)
    data = bytearray(struct.pack("<IiiHHIIiiII",40,size,size*2,1,32,0,
                                 size*size*4,0,0,0,0))
    mask = bytearray()
    for row in reversed(rows):
        bits = bytearray(((size+31)//32)*4)
        for x,(r,g,b,a) in enumerate(row):
            data.extend((b,g,r,a))
            if a==0: bits[x//8]|=0x80>>(x%8)
        mask.extend(bits)
    return bytes(data+mask)

def ico():
    images = [png(n) if n>=64 else _dib(render(n)) for n in SIZES]
    head = bytearray(struct.pack("<HHH",0,1,len(images)))
    offset = 6+16*len(images)
    for size,data in zip(SIZES,images):
        head.extend(struct.pack("<BBBBHHII",size%256,size%256,0,0,1,32,
                                len(data),offset))
        offset+=len(data)
    return bytes(head)+b"".join(images)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BRAND = os.path.join(ROOT,"assets","img","brand")

def outputs():
    windows_icon = ico()
    return {
        os.path.join(ROOT,"assets","img","favicon.svg"):svg(small=True).encode(),
        os.path.join(ROOT,"assets","img","favicon.ico"):windows_icon,
        os.path.join(BRAND,"mark.svg"):svg().encode(),
        os.path.join(BRAND,"mark-blue.svg"):svg(body=BLUE,wing=BLUE,detail=BLUE,light=BLUE).encode(),
        os.path.join(BRAND,"mark-ice.svg"):svg(body=ICE,wing=ICE,detail=ICE,light=ICE).encode(),
        os.path.join(BRAND,"apple-touch-icon.png"):png(180,tile=True),
        os.path.join(HERE,"assets","owcs.ico"):windows_icon,
        os.path.join(HERE,"assets","owcs.png"):png(),
    }

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check",action="store_true")
    args = parser.parse_args()
    bad = []
    for path,data in outputs().items():
        rel = os.path.relpath(path,ROOT)
        if args.check:
            if not os.path.isfile(path) or open(path,"rb").read()!=data: bad.append(rel)
        else:
            os.makedirs(os.path.dirname(path),exist_ok=True)
            with open(path,"wb") as file: file.write(data)
            print("wrote",rel,len(data),"bytes")
    if bad: print("out-of-date icons:",", ".join(bad))
    elif args.check: print("OK icon files match their generator")
    return bool(bad)

if __name__=="__main__":
    sys.exit(main())
