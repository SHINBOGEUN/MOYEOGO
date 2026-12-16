# A 테마 "밤 글래스"(클래식 글래스모피즘) — 배경 그림 + 판 채움 알파 계산 + 시안 (design 261216)
# 실행: python gen_theme_A_glass.py → 이미지v3/bg-A.jpg, 이미지v3/bg-A-preview.png, A글래스/mock_A.png
import pathlib, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
HERE = pathlib.Path(__file__).parent
V3 = HERE / "이미지v3"; MOCK = HERE / "A글래스"; MOCK.mkdir(exist_ok=True)
W, H = 1080, 2340
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"

# 바탕: 위 짙은 남색 → 아래 남보라, 가운데 보라 빛 번짐
TOP, BOT, GLOW = (20, 16, 58), (44, 24, 92), (88, 46, 150)
# 구슬: (중심x, 중심y, 반지름, 위왼 색, 아래오른 색) — 화면 가장자리에 걸치게(판 가장자리 뒤로 비침)
ORBS = [
    (930, 170, 270, (255, 92, 150), (255, 160, 70)),    # 위 오른쪽 큰 분홍→주황
    (60, 1020, 190, (255, 120, 90), (255, 70, 140)),     # 왼쪽 가운데 주황→분홍
    (1000, 2120, 330, (255, 200, 70), (255, 110, 60)),   # 아래 오른쪽 큰 노랑→주황
    (990, 760, 52, (255, 170, 60), (255, 100, 90)),      # 오른쪽 위 작은 주황(머리 띠 왼쪽 60%는 비움)
    (1030, 1320, 46, (255, 110, 170), (255, 170, 80)),   # 오른쪽 작은 분홍
    (180, 2260, 150, (255, 90, 150), (255, 150, 70)),    # 아래 왼쪽 분홍
]
RINGS = [(860, 140, 330, 3), (90, 2180, 230, 3), (1080, 1150, 160, 2)]  # 얇은 흰 고리(알파 .55)

def background():
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64)
    t = (yy / (H - 1))[..., None]
    img = np.array(TOP) * (1 - t) + np.array(BOT) * t
    g = np.exp(-(((xx - 540) / 700) ** 2 + ((yy - 1300) / 900) ** 2))[..., None]
    img = img * (1 - g * .45) + np.array(GLOW) * g * .45
    base = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).convert("RGBA")
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0)); orbs = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for cx, cy, r, c1, c2 in ORBS:
        x0, y0 = int(cx - r), int(cy - r); s = 2 * r
        yy2, xx2 = np.mgrid[0:s, 0:s].astype(np.float64)
        d = np.hypot(xx2 - r, yy2 - r)
        tt = np.clip((xx2 + yy2) / (2 * s), 0, 1)[..., None]
        col = np.array(c1) * (1 - tt) + np.array(c2) * tt
        shade = np.clip(1 - (d / r) ** 4 * .25, 0, 1)[..., None]  # 가장자리 살짝 어둡게(구 느낌)
        a = np.clip(r - d + .5, 0, 1) * 255
        tile = Image.fromarray(np.dstack([np.clip(col * shade, 0, 255), a]).astype(np.uint8), "RGBA")
        orbs.paste(tile, (x0, y0), tile)
        gl = Image.new("RGBA", (W, H), (0, 0, 0, 0)); ImageDraw.Draw(gl).ellipse((cx - r * 1.15, cy - r * 1.15, cx + r * 1.15, cy + r * 1.15), fill=tuple(c2) + (90,))
        glow.alpha_composite(gl)
    base.alpha_composite(glow.filter(ImageFilter.GaussianBlur(60)))
    base.alpha_composite(orbs)
    ring = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(ring)
    for cx, cy, r, w in RINGS: d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(255, 255, 255, 140), width=w)
    base.alpha_composite(ring)
    return base.convert("RGB")

def lum(c):
    v = np.asarray(c, dtype=np.float64) / 255
    v = np.where(v <= .03928, v / 12.92, ((v + .055) / 1.055) ** 2.4)
    return v[..., 0] * .2126 + v[..., 1] * .7152 + v[..., 2] * .0722

def min_fill_alpha(bg, tint, fg, need, blur_px):
    """흐림(blur_px) 뒤 판 채움 tint를 몇 % 깔아야 fg 글자가 전 영역 need 이상인가"""
    b = np.asarray(bg.resize((W // 4, H // 4)).filter(ImageFilter.GaussianBlur(blur_px / 4))).astype(np.float64)
    Lf = lum(np.array(fg))
    for a in np.arange(0.0, 0.96, 0.01):
        c = b * (1 - a) + np.array(tint) * a
        L = lum(c); r = (np.maximum(L, Lf) + .05) / (np.minimum(L, Lf) + .05)
        if r.min() >= need: return round(float(a), 2), float(r.min())
    return None, 0

if __name__ == "__main__":
    bg = background()
    for q in range(90, 50, -4):
        bg.save(V3 / "bg-A.jpg", quality=q, optimize=True, progressive=True)
        if (V3 / "bg-A.jpg").stat().st_size <= 150_000: break
    print("bg-A.jpg", (V3 / "bg-A.jpg").stat().st_size // 1000, "KB q", q)
    TINT = (30, 22, 70)
    for name, fg, need in [("흰 본문 #FFFFFF", (255, 255, 255), 4.5), ("muted #DDD6F0", (221, 214, 240), 4.5), ("faint #C9C0E0", (201, 192, 224), 4.5)]:
        for blur in (0, 60):
            a, r = min_fill_alpha(bg, TINT, fg, need, blur)
            print(f"{name}: 흐림 {blur}px → 판 채움 rgba{TINT}+알파 최소 {a} (그때 최저 {r:.2f})")
    # 시안 HTML → PNG
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--window-size=860,844",
                    f"--screenshot={MOCK / 'mock_A.png'}", (MOCK / "mock_A.html").as_uri()], capture_output=True)
