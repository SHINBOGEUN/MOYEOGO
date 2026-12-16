# v3 AI 그림 후처리 (design 261216, 무료). 입력: ../AI그림/시험/  출력: 이미지v3/
# 실행: python process_v3.py
import pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = pathlib.Path(__file__).parent
SRC = HERE.parent / "AI그림" / "시험"
OUT = HERE / "이미지v3"; OUT.mkdir(exist_ok=True)
sys.path.insert(0, str(HERE))
from tokens import TOKENS

# ── 1) 로고: 흰 바탕만 투명으로(테두리에서 이어진 흰 영역만 → 지도 안 흰 줄은 유지) ──
def cut_mark():
    im = Image.open(SRC / "L1.png").convert("RGB")
    a = np.asarray(im).astype(np.float64)
    bg = np.array([253, 252, 252], dtype=np.float64)
    dist = np.sqrt(((a - bg) ** 2).sum(-1))
    near = (dist < 60).astype(np.uint8) * 255  # 바탕 후보(가장자리 흐림 포함)
    m = Image.fromarray(near).copy()
    for xy in [(0, 0), (im.width - 1, 0), (0, im.height - 1), (im.width - 1, im.height - 1)]:
        ImageDraw.floodfill(m, xy, 128)
    region = np.asarray(m) == 128  # 테두리와 이어진 바탕
    alpha = np.ones(dist.shape)
    alpha[region] = np.clip((dist[region] - 6) / 54, 0, 1)
    # 반투명 가장자리 색 되살리기(흰색 섞임 제거)
    aa = alpha[..., None]
    rgb = np.where(aa > 0.02, (a - bg * (1 - aa)) / np.maximum(aa, 0.02), a)
    rgba = np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype(np.uint8)
    mark = Image.fromarray(rgba, "RGBA")
    mark = mark.crop(mark.getbbox())
    return mark

def add_rim(mark, px):
    """밤(A) 배경에서도 외곽이 보이게 흰 반투명 테두리(세 테마 공용 한 장)"""
    al = mark.split()[3]
    grown = al.filter(ImageFilter.MaxFilter(px * 2 + 1)).filter(ImageFilter.GaussianBlur(px * 0.35))
    rim = Image.new("RGBA", mark.size, (255, 255, 255, 0)); rim.putalpha(grown.point(lambda v: int(v * 0.85)))
    canvas = Image.new("RGBA", (mark.width + px * 4, mark.height + px * 4), (0, 0, 0, 0))
    o = px * 2
    big = Image.new("RGBA", canvas.size, (0, 0, 0, 0)); big.paste(rim, (o, o)); canvas.alpha_composite(big)
    big2 = Image.new("RGBA", canvas.size, (0, 0, 0, 0)); big2.paste(mark, (o, o)); canvas.alpha_composite(big2)
    return canvas

def square(img, size, fill_ratio):
    s = int(size * fill_ratio)
    w, h = img.size; k = s / max(w, h)
    im = img.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    c = Image.new("RGBA", (size, size), (0, 0, 0, 0)); c.alpha_composite(im, ((size - im.width) // 2, (size - im.height) // 2))
    return c

def gradient_tile(size):
    t = TOKENS["C"]; c = t["blobs"]
    def h2(x): return np.array([int(x[i:i+2], 16) for i in (1, 3, 5)], dtype=np.float64)
    a, b, d = h2(c[1]), h2(c[0]), h2(c[2])
    yy, xx = np.mgrid[0:size, 0:size] / (size - 1)
    tt = (xx + yy) / 2
    col = np.where(tt[..., None] < .55, a + (b - a) * (tt[..., None] / .55), b + (d - b) * ((tt[..., None] - .55) / .45))
    glow = np.exp(-(((xx - .22) ** 2 + (yy - .12) ** 2) / .08))[..., None] * 70
    return Image.fromarray(np.clip(col + glow, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

def lum(rgb):
    v = [c / 255 for c in rgb]; v = [c / 12.92 if c <= .03928 else ((c + .055) / 1.055) ** 2.4 for c in v]
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]
def ratio(a, b):
    x, y = lum(a), lum(b); return (max(x, y) + .05) / (min(x, y) + .05)

if __name__ == "__main__":
    raw = cut_mark()
    rim_px = max(4, raw.width // 60)
    mark = add_rim(raw, rim_px)
    for s in (512, 1024):
        square(mark, s, 0.92).save(OUT / f"brand-mark-{s}.png")
    # 앱 아이콘(iOS·웹): 물빛 타일 + 마크 62%
    tile = gradient_tile(1024); tile.alpha_composite(square(mark, 1024, 0.62)); tile.convert("RGB").save(OUT / "app-icon.png")
    # Android 적응형: 전경(투명, 안전 영역 66% 안 → 마크 56%) + 배경(타일만)
    square(mark, 1024, 0.56).save(OUT / "adaptive-foreground.png")
    gradient_tile(1024).convert("RGB").save(OUT / "adaptive-background.png")
    # 스플래시: 투명 마크(배경색은 app.json backgroundColor #E8F4FA)
    square(mark, 1024, 0.70).save(OUT / "splash-mark.png")

    # 대비 확인: 마크 외곽(흰 테두리) vs 세 테마 배경 최어둠/최밝음, 진청록 vs 밝은 배경
    teal = (27, 105, 117)
    rep = []
    for k in "ABC":
        bgf = HERE / "이미지v2" / f"bg-{k}.jpg"
        px = list(Image.open(bgf).convert("RGB").resize((54, 117)).getdata())
        dark, light = min(px, key=lum), max(px, key=lum)
        edge = (255, 255, 255)
        rep.append(f"{k}: 흰 테두리/가장 어두운 배경 {ratio(edge, dark):.2f}, 진청록 본체/가장 밝은 배경 {ratio(teal, light):.2f}")

    # ── 2) 표지: 수채 흰 가장자리 자르기 → 16:9 1200×675, JPG ≤150KB ──
    crops = {1: ("cover1_islands", .03), 2: ("cover2_coast", .02), 3: ("cover3_hanok", .07), 4: ("cover4_river", .03), 5: ("cover5_forest", .03)}
    sizes = []
    for n, (name, m) in crops.items():
        im = Image.open(SRC / f"{name}.jpg").convert("RGB"); w, h = im.size
        box = (w * m, h * m, w * (1 - m), h * (1 - m)); im = im.crop(tuple(round(v) for v in box))
        w, h = im.size; th = round(w * 9 / 16)
        if th <= h: im = im.crop((0, (h - th) // 2, w, (h - th) // 2 + th))
        else: tw = round(h * 16 / 9); im = im.crop(((w - tw) // 2, 0, (w - tw) // 2 + tw, h))
        im = im.resize((1200, 675), Image.LANCZOS)
        q = 86
        while True:
            p = OUT / f"cover-{n}.jpg"; im.save(p, quality=q, optimize=True, progressive=True)
            if p.stat().st_size <= 150_000 or q <= 60: break
            q -= 4
        sizes.append(f"cover-{n}.jpg {p.stat().st_size//1000}KB q{q}")
    # 미리보기: 세 테마 배경 위 로고(48/34px) + 표지 16:9·4:3 자르기
    html = ["<!DOCTYPE html><html><body style='margin:20px;font-family:Malgun Gothic;background:#eef2f4'>"]
    html.append("<div style='display:flex;gap:16px'>")
    for k in "CAB":
        html.append(f"<div style='width:300px;height:150px;border-radius:20px;background:url(../이미지v2/bg-{k}.jpg) center/cover;display:flex;gap:18px;align-items:center;justify-content:center'>"
                    f"<img src='brand-mark-512.png' width=48><img src='brand-mark-512.png' width=34><b style='font-size:22px;color:{TOKENS[k]['ink']}'>모여<span style='color:{TOKENS[k]['accentTeal']}'>Go</span></b></div>")
    html.append("<img src='app-icon.png' width=150 style='border-radius:34px'><img src='adaptive-foreground.png' width=150 style='background:url(adaptive-background.png) center/cover;border-radius:50%'></div>")
    html.append("<div style='display:grid;grid-template-columns:repeat(5,250px);gap:12px;margin-top:18px'>")
    for n in range(1, 6):
        html.append(f"<div><img src='cover-{n}.jpg' style='width:250px;height:135px;object-fit:cover;border-radius:14px'><br><img src='cover-{n}.jpg' style='width:72px;height:54px;object-fit:cover;border-radius:10px;margin-top:6px'> <small>썸네일 4:3</small></div>")
    html.append("</div></body></html>")
    (OUT / "preview.html").write_text("".join(html), encoding="utf-8")
    print("\n".join(rep)); print("\n".join(sizes))
