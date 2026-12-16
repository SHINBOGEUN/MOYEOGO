# 버튼 유리 v2(제어센터형) 시안: 실제 굴절 계산(numpy)으로 렌더 → SkSL/AGSL로 옮길 수학의 원형.
# 실행: python gen_lens_buttons.py → 버튼유리/lens_*.png, 라벨 대비 출력
import pathlib, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
HERE = pathlib.Path(__file__).parent
OUT = HERE / "버튼유리"; OUT.mkdir(exist_ok=True)
S = 2  # 2배 해상도
FONT = "C:/Windows/Fonts/malgunbd.ttf"

# ── 렌즈 파라미터(토큰 후보) ──
P = dict(rim=0.42,        # 굴절 가장자리 두께 = 짧은 변 절반 × rim
         bend=26,         # 가장자리 최대 밀림(px@1x)
         zoom=1.06,       # 가운데 확대
         disp=0.22,       # 색 갈라짐(가장자리 R/B 밀림 차, bend 비율)
         blur=0.6,        # 안쪽 살짝 흐림(px@1x)
         sat=1.30, bright=1.04,
         dim=0.14,        # 안쪽 국소 어둡게(흰 글자 대비)
         glow=0.38,       # 가장자리 안쪽 흰 빛
         line=0.9, target=3.0)  # target: 흰 글자 최소 대비 → 국소 어둡게 자동       # 1px 테두리

def sdf_rrect(h, w, r):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
    cx, cy = (w - 1) / 2, (h - 1) / 2
    qx = np.abs(xx - cx) - (w / 2 - r); qy = np.abs(yy - cy) - (h / 2 - r)
    out = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    return -out, xx, yy, cx, cy  # 안쪽 양수

def sample(img, x, y):
    h, w = img.shape[:2]
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    a = img[y0, x0]; b = img[y0, x0 + 1]; c = img[y0 + 1, x0]; d = img[y0 + 1, x0 + 1]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy

def glass(canvas, box, pressed=False, tint=None, p=P):
    """canvas: PIL RGB(배경, 이미 그려진 것). box=(x,y,w,h)@1x. 렌즈를 그 자리에 합성."""
    x, y, w, h = [v * S for v in box]
    r = min(w, h) / 2
    src = canvas.filter(ImageFilter.GaussianBlur(p["blur"] * S))
    src = ImageEnhance.Brightness(ImageEnhance.Color(src).enhance(p["sat"])).enhance(p["bright"])
    A = np.asarray(src).astype(np.float64)
    d, xx, yy, cx, cy = sdf_rrect(h, w, r)
    T = r * p["rim"] * 2 * 0.5 + r * 0.15
    t = np.clip(1 - d / T, 0, 1); prof = t ** 2.2
    # 바깥 방향 법선(가장자리까지의 방향)
    gy, gx = np.gradient(-d); n = np.hypot(gx, gy) + 1e-6; nx, ny = gx / n, gy / n
    zoom = p["zoom"] * (1.06 if pressed else 1)
    bend = p["bend"] * S * (1.15 if pressed else 1)
    bx = cx + (xx - cx) / zoom; by = cy + (yy - cy) / zoom
    out = np.zeros((h, w, 3))
    for ch, k in ((0, 1 + p["disp"]), (1, 1.0), (2, 1 - p["disp"])):
        sx = x + bx + nx * bend * prof * k; sy = y + by + ny * bend * prof * k
        out[..., ch] = sample(A[..., ch:ch + 1], sx, sy)[..., 0]
    # 국소 어둡게 + 색조
    # 국소 어둡게(Apple 'localized dimming'): 가운데 글자 영역 밝은 쪽 10% 기준으로 대비 target 맞을 때까지
    core = out[int(h*.25):int(h*.75), int(w*.2):int(w*.8)].reshape(-1, 3)[::5]
    hi = np.percentile([lum(c) for c in core], 90)
    dim = p["dim"]; mean = float(np.mean([lum(c) for c in core]))
    glass.last_flip = mean > 0.45  # 밝은 뒤 → 글자를 어두운 색으로 뒤집음(Apple: 작은 요소는 밝기에 따라 뒤집힘)
    if glass.last_flip:
        lo = np.percentile([lum(c) for c in core], 10); dim = 0.0
        glass.last_dim = 0.0
        out = out * 0.92 + 255 * 0.08
    while not glass.last_flip and (1.05) / (hi * (1 - dim) ** 2.2 + .05) < p.get("target", 0) and dim < .6: dim += .02
    if not glass.last_flip:
        glass.last_dim = dim
        out = out * (1 - dim)
    if tint is not None: out = out * (1 - tint[3]) + np.array(tint[:3]) * tint[3]
    # 가장자리 안쪽 흰 빛 + 위 왼쪽 반사 + 아래 오른쪽 반사
    ang = np.arctan2(yy - cy, xx - cx)
    # 무지개 테두리: 각도에 따라 분홍↔하늘
    pink = np.array([255, 170, 210]); cyan = np.array([170, 235, 255])
    mixc = (np.sin(ang * 1.0 + 0.6) * 0.5 + 0.5)[..., None]
    rimc = pink * mixc + cyan * (1 - mixc)
    spec = np.clip(np.cos(ang + 2.3), 0, 1) ** 3 * 0.35 + np.clip(np.cos(ang - 0.8), 0, 1) ** 4 * 0.45
    g = (p["glow"] * t ** 3 + spec * t ** 6) * (1.4 if pressed else 1)
    out = out + (255 - out) * np.clip(g, 0, 1)[..., None]
    band = (t ** 4 * 0.30)[..., None]
    out = out * (1 - band) + rimc * band
    line = np.clip(1 - np.abs(d - 1.2 * S) / (1.0 * S), 0, 1)[..., None] * p["line"]
    out = out * (1 - line) + rimc * line
    alpha = np.clip(d / (0.8 * S) + 0.5, 0, 1)
    base = np.asarray(canvas).astype(np.float64)[y:y + h, x:x + w]
    comp = base * (1 - alpha[..., None]) + out * alpha[..., None]
    canvas.paste(Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8)), (x, y))
    return canvas

def label(canvas, cxy, text, size, bold=True, color=(255, 255, 255)):
    halo = (255, 255, 255, 140) if color[0] < 100 else (0, 0, 0, 150)
    f = ImageFont.truetype(FONT, size * S)
    x, y = cxy[0] * S, cxy[1] * S
    sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0)); d = ImageDraw.Draw(sh)
    d.text((x, y), text, font=f, fill=halo, anchor="mm")
    sh = sh.filter(ImageFilter.GaussianBlur(2.5 * S))
    c = canvas.convert("RGBA"); c.alpha_composite(sh)
    ImageDraw.Draw(c).text((x, y), text, font=f, fill=color + (255,), anchor="mm")
    return c.convert("RGB")

def cover(path, w, h):
    im = Image.open(path).convert("RGB"); iw, ih = im.size; k = max(w / iw, h / ih)
    im = im.resize((round(iw * k), round(ih * k)), Image.LANCZOS)
    return im.crop(((im.width - w) // 2, (im.height - h) // 2, (im.width - w) // 2 + w, (im.height - h) // 2 + h))

def lum(c):
    v = [x / 255 for x in c]; v = [x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4 for x in v]
    return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]

def label_contrast(canvas, box):
    x, y, w, h = [v * S for v in box]
    reg = np.asarray(canvas.crop((x, y, x + w, y + h)).filter(ImageFilter.GaussianBlur(2 * S))).reshape(-1, 3)
    L = sorted(lum(p) for p in reg[:: 7])
    worst = L[int(len(L) * 0.95)]  # 밝은 쪽 5% 제외한 최악(글자 그림자 효과 별도)
    return (1.05) / (worst + .05)

def screen_trip(theme_bg, cover_path, name, pressed_idx=None):
    W, H = 412, 560
    cv = cover(theme_bg, W * S, H * S)
    hero = cover(cover_path, W * S, 330 * S); cv.paste(hero, (0, 0))
    btns = [("circle", (18, 52, 48, 48), "‹", 26), ("cap", (318, 56, 76, 40), "수정", 15),
            ("main", (18, 238, 200, 64), "지출 추가", 17), ("cap2", (232, 242, 162, 56), "정산 보기", 16)]
    cs = []
    for i, (kind, b, t, sz) in enumerate(btns):
        glass(cv, b, pressed=(i == pressed_idx)); cs.append((t, round(glass.last_dim, 2), "어두운 글자" if glass.last_flip else "흰 글자"))
        col = (15, 42, 58) if glass.last_flip else (255, 255, 255)
        if kind == "main":
            glass(cv, (b[0] + 8, b[1] + 8, 48, 48), pressed=(i == pressed_idx), p={**P, "bend": 14, "glow": .45})
            cv = label(cv, (b[0] + 32, b[1] + 31), "+", 30, color=col)
            cv = label(cv, (b[0] + 128, b[1] + 32), t, sz, color=col)
        else:
            cv = label(cv, (b[0] + b[2] / 2, b[1] + b[3] / 2), t, sz, color=col)
    # 아래: 기존 흰 유리 카드(비교)
    d = Image.new("RGBA", cv.size, (0, 0, 0, 0)); g = ImageDraw.Draw(d)
    g.rounded_rectangle((18 * S, 348 * S, (W - 18) * S, 540 * S), 22 * S, fill=(255, 255, 255, 140), outline=(255, 255, 255, 230), width=S)
    c = cv.convert("RGBA"); c.alpha_composite(d); cv = c.convert("RGB")
    f = ImageFont.truetype(FONT, 15 * S); ImageDraw.Draw(cv).text((36 * S, 372 * S), "지출 목록 카드 (흰 유리, 버튼 없음)", font=f, fill=(15, 42, 58))
    cv.save(OUT / f"lens_{name}.png"); return cs

def screen_bare(theme_bg, name):
    W, H = 412, 420
    cv = cover(theme_bg, W * S, H * S)
    for b, t in [((40, 60, 96, 96), "+"), ((150, 60, 96, 96), "₩"), ((40, 190, 332, 72), "새 여행 만들기")]:
        glass(cv, b); col = (15, 42, 58) if glass.last_flip else (255, 255, 255)
        cv = label(cv, (b[0] + b[2] / 2, b[1] + b[3] / 2), t, 22 if len(t) == 1 else 17, color=col)
    cv.save(OUT / f"lens_{name}.png")

if __name__ == "__main__":
    V2 = HERE / "이미지v2"; V3 = HERE / "이미지v3"
    c1 = screen_trip(V2 / "bg-C.jpg", V3 / "cover-2.jpg", "trip_C")
    screen_trip(V2 / "bg-C.jpg", V3 / "cover-2.jpg", "trip_C_pressed", pressed_idx=2)
    c2 = screen_trip(V2 / "bg-A.jpg", V3 / "cover-5.jpg", "trip_A")
    screen_trip(V2 / "bg-C.jpg", V3 / "cover-3.jpg", "trip_C_hanok")
    screen_bare(V2 / "bg-A.jpg", "bare_A"); screen_bare(V2 / "bg-C.jpg", "bare_C")
    print("자동 어둡게(몸통 대비 3.0 맞춤 + 글자 그림자) cover-2:", c1, " cover-5:", c2)
