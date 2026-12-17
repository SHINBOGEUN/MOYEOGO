# 로고 v5 (N1b 모닥불 청록) 후처리 — 무료 스크립트만 (design 261217).
# 실행: python process_v5.py → 적용/ (brand-mark 512·1024, app-icon 1024, adaptive fg·bg, splash-mark, preview.png)
import pathlib
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = pathlib.Path(__file__).parent
OUT = HERE / "적용"; OUT.mkdir(exist_ok=True)
SRC = np.asarray(Image.open(HERE / "N1b_모닥불_청록.png").convert("RGB")).astype(float)
T0, T1 = 103, 921            # 생성 타일 범위
GROUP = (235, 795)          # 방울 4개 + 불씨가 들어 있는 상자(여유 포함)

# 1) 타일 바탕을 평면(x,y 1차식)으로 맞춤 → 깨끗한 그라데이션의 정본
yy, xx = np.mgrid[0:1024, 0:1024]
ring = (xx > T0 + 40) & (xx < T1 - 40) & (yy > T0 + 40) & (yy < T1 - 40) & ~((xx > 215) & (xx < 815) & (yy > 215) & (yy < 815))
A = np.c_[xx[ring], yy[ring], np.ones(ring.sum())]
coef = [np.linalg.lstsq(A, SRC[..., c][ring], rcond=None)[0] for c in range(3)]
plane = lambda X, Y: np.stack([coef[c][0] * X + coef[c][1] * Y + coef[c][2] for c in range(3)], -1)
BG = plane(xx, yy)
TOP = plane(np.array(512), np.array(T0)); BOT = plane(np.array(512), np.array(T1)); MID = plane(np.array(512), np.array(512))
hexc = lambda c: "#%02X%02X%02X" % tuple(int(round(v)) for v in np.clip(c, 0, 255))
print("bg top", hexc(TOP), "mid", hexc(MID), "bottom", hexc(BOT))

# 2) 방울·불씨 떼어 내기: 바탕과의 색 거리 → 알파, 바탕 색을 빼서 원래 색 복원
d = np.sqrt(((SRC - BG) ** 2).sum(-1))
alpha = np.clip((d - 10) / 45, 0, 1)
box = np.zeros_like(alpha); g0, g1 = GROUP; box[g0:g1, g0:g1] = 1
alpha *= box
a3 = np.maximum(alpha, 1e-3)[..., None]
fg = np.clip((SRC - BG * (1 - a3)) / a3, 0, 255)
FG = Image.fromarray(np.dstack([fg, alpha * 255]).astype(np.uint8), "RGBA").crop((g0, g0, g1, g1))
FG.save(OUT / "_group.png")
GW = g1 - g0                 # 560

def gradient(size, top=TOP, bot=BOT, diag=True):
    # 원본처럼 위·오른쪽이 밝고 아래·왼쪽이 어두운 평면을 size에 맞게 다시 그림
    s = (T1 - T0) / size
    Y, X = np.mgrid[0:size, 0:size]
    return Image.fromarray(np.clip(plane(T0 + X * s, T0 + Y * s), 0, 255).astype(np.uint8), "RGB")

def place(canvas, group_px):
    g = FG.resize((group_px, group_px), Image.LANCZOS)
    o = (canvas.width - group_px) // 2
    canvas.alpha_composite(g, (o, o)) if canvas.mode == "RGBA" else canvas.paste(g, (o, o), g)
    return canvas

def rounded_mask(size, r):
    m = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), r * 4, fill=255)
    return m.resize((size, size), Image.LANCZOS)

# 방울 무리 크기: 원본 타일(817) 안에서 560 → 0.685
RATIO = GW / (T1 - T0)

# (1) 앱 안 표식 = 타일 전체(둥근 네모, 바깥 투명)
def brand(size):
    pad = round(size * .03)           # 그림자·가장자리 여유 없이 거의 꽉
    inner = size - pad * 2
    tile = gradient(inner).convert("RGBA"); place(tile, round(inner * RATIO))
    tile.putalpha(rounded_mask(inner, round(inner * .235)))
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0)); out.alpha_composite(tile, (pad, pad)); return out
for s in (512, 1024):
    brand(s).save(OUT / f"brand-mark-{s}.png")
brand(1024).save(OUT / "brand-mark.png")

# (2) 앱 아이콘 = 꽉 찬 정사각(모서리는 OS가 깎음), 흰 모서리 없음
icon = gradient(1024).convert("RGBA"); place(icon, round(1024 * .66)); icon.convert("RGB").save(OUT / "app-icon.png")

# (3) Android adaptive: 108dp 중 안전 원 66dp(61%) → 무리 46%면 대각선 끝까지 원 안
fgc = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0)); place(fgc, round(1024 * .46)); fgc.save(OUT / "adaptive-foreground.png")
gradient(1024).save(OUT / "adaptive-background.png")
# 스플래시 = 타일 표식(밝은 바탕 위), 이미지 폭은 app.json imageWidth로
brand(1024).save(OUT / "splash-mark.png")

# 미리보기
def preview():
    W, H = 1500, 980
    im = Image.new("RGB", (W, H), (30, 32, 38)); dr = ImageDraw.Draw(im)
    f = lambda n: ImageFont.truetype("C:/Windows/Fonts/malgunbd.ttf", n)
    dr.text((30, 18), "로고 v5 적용본 — 모닥불 청록", fill="white", font=f(30))
    # 홈 화면(배경 사진) 위 아이콘: 둥근 네모(iOS)·원(Android 마스크)
    home = Image.open(HERE.parents[1] / "글래스_시안" / "이미지v3" / "cover-2.jpg").convert("RGB").resize((560, 315)).filter(ImageFilter.GaussianBlur(6))
    im.paste(home, (30, 70)); dr.text((40, 76), "홈 화면 아이콘 (iOS 둥근 네모 / Android 원·물방울 마스크)", fill="white", font=f(18))
    ic = Image.open(OUT / "app-icon.png").convert("RGBA")
    for i, (sz, shape) in enumerate([(120, "sq"), (120, "circle"), (120, "squircle"), (64, "sq")]):
        t = ic.resize((sz, sz), Image.LANCZOS)
        if shape == "circle":
            m = Image.new("L", (sz * 4,) * 2, 0); ImageDraw.Draw(m).ellipse((0, 0, sz * 4 - 1, sz * 4 - 1), fill=255); m = m.resize((sz, sz), Image.LANCZOS)
        else:
            m = rounded_mask(sz, round(sz * (.235 if shape == "sq" else .32)))
        if shape == "circle":  # adaptive = 배경 + 전경을 72/108로 확대 후 원으로
            bg = Image.open(OUT / "adaptive-background.png").convert("RGBA").resize((sz, sz)); fgl = Image.open(OUT / "adaptive-foreground.png").resize((round(sz * 1.5),) * 2, Image.LANCZOS)
            o = (round(sz * 1.5) - sz) // 2; bg.alpha_composite(fgl.crop((o, o, o + sz, o + sz))); t = bg
        t.putalpha(m); x = 50 + i * 135; im.paste(t, (x, 150 + (120 - sz)), t)
        dr.text((x, 285), ["iOS 120", "Android 원", "Android 둥근", "64"][i], fill="white", font=f(15))
    # 원본 대비
    src = Image.open(HERE / "N1b_모닥불_청록.png").resize((260, 260)); im.paste(src, (620, 70))
    im.paste(Image.open(OUT / "app-icon.png").resize((260, 260)), (900, 70))
    dr.text((620, 336), "원본(흰 모서리)", fill="white", font=f(16)); dr.text((900, 336), "아이콘(꽉 찬 사각)", fill="white", font=f(16))
    af = Image.open(OUT / "adaptive-foreground.png").resize((260, 260)); chk = Image.new("RGBA", (260, 260), (120, 120, 120, 255))
    ImageDraw.Draw(chk).ellipse((130 - 79, 130 - 79, 130 + 79, 130 + 79), outline=(255, 210, 0), width=2)  # 안전 원 66/108
    chk.alpha_composite(af); im.paste(chk, (1180, 70)); dr.text((1180, 336), "adaptive 전경 + 안전 원", fill="white", font=f(16))
    # 머리줄 C/A/B 위 표식 34·48
    themes = [("C 맑은 바다", "cover-1.jpg", (255, 255, 255, 26), (255, 255, 255, 107), "#0F2A3A"),
              ("A 깊은 밤", "cover-3.jpg", (10, 12, 22, 77), (16, 18, 32, 133), "#F2F3F8"),
              ("B 종이 위 유리", "cover-4.jpg", (255, 252, 245, 26), (255, 252, 245, 102), "#20221F")]
    mark = Image.open(OUT / "brand-mark-512.png")
    for i, (name, cov, veil, pill, ink) in enumerate(themes):
        x0, y0 = 30 + i * 485, 380
        ph = Image.open(HERE.parents[1] / "글래스_시안" / "이미지v3" / cov).convert("RGB").resize((470, 264)).convert("RGBA")
        ph.alpha_composite(Image.new("RGBA", ph.size, veil))
        for j, sz in enumerate((34, 48)):
            y = 30 + j * 110
            p = Image.new("RGBA", (300, sz + 16), (0, 0, 0, 0)); ImageDraw.Draw(p).rounded_rectangle((0, 0, 299, sz + 15), (sz + 16) // 2, fill=pill, outline=(255, 255, 255, 150))
            ph.alpha_composite(p, (18, y)); m = mark.resize((sz, sz), Image.LANCZOS); ph.alpha_composite(m, (26, y + 8))
            ImageDraw.Draw(ph).text((26 + sz + 10, y + 8 + sz // 2 - 13), "모여Go", fill=ink, font=f(22 if sz == 34 else 26))
            ImageDraw.Draw(ph).text((340, y + 8 + sz // 2 - 10), f"{sz}px", fill=ink, font=f(16))
        # 맨 사진 위(로고만)
        ph.alpha_composite(mark.resize((34, 34), Image.LANCZOS), (380, 210))
        im.paste(ph.convert("RGB"), (x0, y0)); dr.text((x0, y0 + 270), name + " · 머리줄 34 / 48, 오른쪽 아래 = 사진 위 34", fill="white", font=f(15))
    # 스플래시
    sp = Image.new("RGB", (200, 400), (0xEA, 0xF4, 0xF6)); sm = Image.open(OUT / "splash-mark.png").resize((96, 96), Image.LANCZOS); sp.paste(sm, (52, 152), sm)
    im.paste(sp, (30, 700 - 0 + 0) if False else (30, 680 - 0)) if False else None
    sp = sp.resize((140, 280)); im.paste(sp, (30, 685)); dr.text((180, 690), "스플래시: 밝은 바탕 #EAF4F6 + 타일 표식(폭 200dp)", fill="white", font=f(16))
    sp2 = Image.new("RGB", (140, 280), tuple(int(v) for v in MID)); sm2 = Image.open(OUT / "adaptive-foreground.png").resize((140, 140), Image.LANCZOS); sp2.paste(sm2, (0, 70), sm2)
    im.paste(sp2, (640, 685)); dr.text((790, 690), "(참고, 안 씀) 어두운 청록 바탕 스플래시", fill="white", font=f(16))
    im.save(OUT / "preview.png")
preview()
