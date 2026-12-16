# 글래스 테마 배경 이미지 생성: assets/theme/bg-{C,A,B}.png (1080x2340)
# 내용 = bgBase 3색 세로(165deg) 그라데이션 + blobs 4개(흐린 큰 원, 불투명 blobAlpha, 가장자리 쪽).
# 배치는 docs/02_디자인/글래스_시안/gen.py 의 'home' 배치(390x844 기준)를 1080 폭으로 확대.
# 실행: python scripts/gen-theme-bg.py [tokens.py가 있는 폴더]
# 끝에 테마별 최밝/최어둠 픽셀과 contrast.py가 가정한 범위를 출력한다(범위 밖이면 종료코드 1).
import math
import pathlib
import re
import sys

import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
TOKENS_DIR = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "docs" / "02_디자인" / "글래스_시안"
sys.path.insert(0, str(TOKENS_DIR))
from tokens import TOKENS, ORDER  # noqa: E402

W, H = 1080, 2340
SCALE = W / 390
MAX_BYTES = 300 * 1024
OUT = ROOT / "assets" / "theme"

# gen.py 'home': (blob 번호, left, top, size) — 390 폭 기준. 지름은 화면폭 0.6~0.8로 맞춘다.
LAYOUT = [(1, 180, -60, 300), (0, -90, 260, 280), (2, 220, 470, 260), (3, -40, 690, 200)]
MIN_D, MAX_D = 0.6 * 390, 0.8 * 390
BLUR = round(18 * SCALE)


def rgb(hex_color):
    h = hex_color.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64)


def gradient(base):
    # CSS linear-gradient(165deg, c0 0%, c1 50%, c2 100%)
    a = math.radians(165)
    dx, dy = math.sin(a), -math.cos(a)
    length = abs(W * dx) + abs(H * dy)
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float64)
    t = ((xs + 0.5 - W / 2) * dx + (ys + 0.5 - H / 2) * dy) / length + 0.5
    t = np.clip(t, 0, 1)[..., None]
    c0, c1, c2 = (rgb(c) for c in base)
    lo = c0 + (c1 - c0) * (t / 0.5)
    hi = c1 + (c2 - c1) * ((t - 0.5) / 0.5)
    return np.where(t < 0.5, lo, hi)


def blob_alpha(x, y, size):
    # radial-gradient(circle at 40% 40%, color, transparent 68%) — farthest-corner 반지름의 68%까지 선형 감소
    cx, cy = x + 0.4 * size, y + 0.4 * size
    r = 0.68 * math.hypot(0.6 * size, 0.6 * size)
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float64)
    d = np.hypot(xs + 0.5 - cx, ys + 0.5 - cy)
    a = np.clip(1 - d / r, 0, 1)
    img = Image.fromarray((a * 255).round().astype(np.uint8), "L").filter(ImageFilter.GaussianBlur(BLUR))
    return np.asarray(img, dtype=np.float64) / 255


def render(t):
    img = gradient(t["bgBase"])
    for idx, x, y, size in LAYOUT:
        d = min(max(size, MIN_D), MAX_D)
        a = blob_alpha(x * SCALE, y * SCALE, d * SCALE)[..., None] * t["blobAlpha"]
        img = img * (1 - a) + rgb(t["blobs"][idx]) * a
    # 노이즈는 넣지 않음: 넣으면 PNG가 1MB 이상(300KB 제한). 흐린 그라데이션이라 1단계 계단은 눈에 안 띔
    return np.clip(img.round(), 0, 255).astype(np.uint8)


def lum(c):
    def ch(v):
        v = v / 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = c[:3]
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def assumed_range(t):
    # contrast.py와 같은 바탕 집합: bgBase 3색 + 각 blob을 blobAlpha로 가운데색 위에 겹친 값
    mid = rgb(t["bgBase"][1])
    pts = [rgb(c) for c in t["bgBase"]] + [rgb(b) * t["blobAlpha"] + mid * (1 - t["blobAlpha"]) for b in t["blobs"]]
    ls = [lum(p) for p in pts]
    return min(ls), max(ls)


def lum_map(arr):
    v = arr.astype(np.float64) / 255
    lin = np.where(v <= 0.03928, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
    return lin @ np.array([0.2126, 0.7152, 0.0722])


def save(arr, path):
    img = Image.fromarray(arr, "RGB")
    img.save(path, optimize=True)
    if path.stat().st_size <= MAX_BYTES:
        return "full"
    # 크기 초과 시 절반 해상도로 저장(흐린 그림이라 cover 확대해도 차이 없음)
    img.resize((W // 2, H // 2), Image.LANCZOS).save(path, optimize=True)
    return "half"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    bad = 0
    for k in ORDER:
        t = TOKENS[k]
        arr = render(t)
        path = OUT / f"bg-{k}.png"
        mode = save(arr, path)
        L = lum_map(arr)
        lo_i, hi_i = np.unravel_index(L.argmin(), L.shape), np.unravel_index(L.argmax(), L.shape)
        lo_c, hi_c = arr[lo_i], arr[hi_i]
        a_lo, a_hi = assumed_range(t)
        ok = L.min() >= a_lo - 1e-3 and L.max() <= a_hi + 1e-3
        bad += 0 if ok else 1
        hexc = lambda c: "#%02X%02X%02X" % tuple(int(x) for x in c)
        print(f"{k}: {path.name} {path.stat().st_size // 1024}KB ({mode}) | "
              f"darkest {hexc(lo_c)} L={L.min():.4f} brightest {hexc(hi_c)} L={L.max():.4f} | "
              f"assumed L {a_lo:.4f}..{a_hi:.4f} {'OK' if ok else 'OUT OF RANGE'}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
