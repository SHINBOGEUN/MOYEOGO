# v2 이미지 정리 시안 생성기 (design 261216). 무료: SVG 코드 → 헤드리스 Chrome → PNG/JPG.
# 대비: 리본 불투명도는 테마 blobAlpha 이하(A 0.6) — C·B는 0.85까지 contrast.py 통과 확인.
# 실행: python gen_images_v2.py  → 이미지v2/ 아래 bg-{A,B,C}.png(1080x2340), cover-{1..5}-{A,B,C}.jpg(1600x900),
#        brand-mark-{A,B,C}.png(512), app-icon-C.png(1024), 비교 시안 images_v2_before_after.png
import pathlib, subprocess, sys
from PIL import Image
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
from tokens import TOKENS
OUT = HERE / "이미지v2"
OUT.mkdir(exist_ok=True)
CHROME = r"C:/Program Files/Google/Chrome/Application/chrome.exe"
ASSETS = (HERE / "../../../assets").resolve().as_uri()

PAL = {
 "C": dict(sky=("#6CC9EC", "#D4F3F7"), sun="#FFB38A", far="#86A9FF", mid="#45BFB2", near="#1F857F", water=("#38B6D4", "#1A779F"),
           land="#9BE8C2", route="#E0603F", paper="#E6F6FB", contour="#86C5D6", tree="#17655F", glow="#FFFFFF"),
 "A": dict(sky=("#271C52", "#E86A4C"), sun="#FFC48A", far="#5A49B4", mid="#36296F", near="#1A1438", water=("#43409A", "#18163E"),
           land="#2BB3A5", route="#FF8A66", paper="#1F1838", contour="#4E4596", tree="#120E2A", glow="#FFD9C4"),
 "B": dict(sky=("#F4C3A6", "#F8ECDB"), sun="#EE9F80", far="#BCD7C6", mid="#93BB9F", near="#5F8E73", water=("#97C8CE", "#649FA8"),
           land="#E7D0A2", route="#B84731", paper="#F5ECDC", contour="#D8C09B", tree="#44705A", glow="#FFF7EC"),
}

def bg_svg(k):
    t = TOKENS[k]; b0, b1, b2 = t["bgBase"]; c = t["blobs"]; dark = t["isDark"]
    calm = b1
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="2340" viewBox="0 0 1080 2340">
<defs>
 <linearGradient id="base" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{b0}"/><stop offset=".5" stop-color="{b1}"/><stop offset="1" stop-color="{b2}"/></linearGradient>
 <linearGradient id="r1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c[1]}"/><stop offset="1" stop-color="{c[0]}"/></linearGradient>
 <linearGradient id="r2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{c[2]}"/><stop offset="1" stop-color="{c[1]}"/></linearGradient>
 <linearGradient id="r3" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="{c[3]}"/><stop offset="1" stop-color="{c[0]}"/></linearGradient>
 <radialGradient id="light" cx=".2" cy=".08" r=".6"><stop offset="0" stop-color="#fff" stop-opacity="{.35 if dark else .75}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
 <linearGradient id="calm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{calm}" stop-opacity="0"/><stop offset=".3" stop-color="{calm}" stop-opacity="{.55 if dark else .5}"/><stop offset=".7" stop-color="{calm}" stop-opacity="{.55 if dark else .5}"/><stop offset="1" stop-color="{calm}" stop-opacity="0"/></linearGradient>
</defs>
<rect width="1080" height="2340" fill="url(#base)"/>
<path d="M-120 380 C 200 120, 520 520, 820 260 S 1200 120, 1240 300 L 1240 760 C 900 900, 600 560, 300 780 S -80 900, -120 820 Z" fill="url(#r1)" opacity="{.6 if dark else .78}"/>
<path d="M-140 1500 C 180 1320, 420 1700, 760 1480 S 1180 1380, 1240 1560 L 1240 2000 C 900 2140, 520 1820, 200 2060 S -100 2140, -140 2080 Z" fill="url(#r2)" opacity="{.6 if dark else .72}"/>
<path d="M600 1980 C 760 1900, 980 2060, 1240 1940 L 1240 2400 L 420 2400 C 480 2200, 520 2040, 600 1980 Z" fill="url(#r3)" opacity="{.6 if dark else .85}"/>
<path d="M-60 260 C 300 40, 700 380, 1140 120" stroke="#fff" stroke-opacity="{.35 if dark else .7}" stroke-width="6" fill="none"/>
<path d="M-60 1460 C 300 1300, 640 1620, 1140 1420" stroke="#fff" stroke-opacity="{.25 if dark else .6}" stroke-width="5" fill="none"/>
<rect width="1080" height="2340" fill="url(#calm)"/>
<rect width="1080" height="2340" fill="url(#light)"/>
<path d="M140 2140 C 320 1960, 520 2200, 700 2000 S 930 1880, 980 1960" stroke="{t['accentRust']}" stroke-width="7" stroke-dasharray="4 22" stroke-linecap="round" fill="none" opacity=".75"/>
<circle cx="980" cy="1960" r="16" fill="{t['accentRust']}" opacity=".9"/>
</svg>"""

# 맨 배경 위 글자 보호: 실제 픽셀 휘도를 제한(부족한 곳만 바탕색 쪽으로 부드럽게 섞음).
# 전 영역: ink 4.5 이상 / 위 머리 띠(0~22%): muted 4.5 이상. 밝은 테마 = 최소 휘도, 어두운 테마 = 최대 휘도.
HEAD_BAND = 0.22
def lum_of(hexc):
    h = hexc.lstrip("#"); v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    v = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in v]
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]

def lum_limits(k):
    t = TOKENS[k]; li, lm = lum_of(t["ink"]), lum_of(t["muted"])
    if t["isDark"]:  # 배경이 충분히 어두워야 함: (Lt+.05)/(L+.05) >= 4.6
        return ("max", (li + .05) / 4.6 - .05, (lm + .05) / 4.6 - .05)
    # 밝은 테마는 유리(투명 52~55%)를 거친 보조 글자까지 지키려고 바닥을 더 높임(ink 6.2배)
    return ("min", 6.2 * (li + .05) - .05, 4.6 * (lm + .05) - .05)

def tonemap(png_path, k, out_jpg):
    import numpy as np
    from PIL import ImageFilter
    t = TOKENS[k]; kind, whole, head = lum_limits(k)
    im = Image.open(png_path).convert("RGB"); a = np.asarray(im).astype(np.float64) / 255
    tgt = np.array([int(t["bgBase"][1][i:i+2], 16) for i in (1, 3, 5)]) / 255
    tl = lum_of(t["bgBase"][1])
    H = a.shape[0]
    for _ in range(4):  # 반복: 섞은 뒤 다시 재서 남은 부족분을 채움
        lin = np.where(a <= 0.03928, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        L = lin @ np.array([0.2126, 0.7152, 0.0722])
        lim = np.full(L.shape, whole); lim[: int(H * HEAD_BAND)] = head
        need = (L < lim) if kind == "min" else (L > lim)
        if not need.any():
            break
        with np.errstate(divide="ignore", invalid="ignore"):
            f = np.clip(np.where(need, (lim - L) / (tl - L), 0), 0, 1)
        f = np.clip(f * 1.2 + np.where(need, 0.05, 0), 0, 1)
        fm = Image.fromarray((f * 255).astype("uint8")).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(28))
        f = np.maximum(np.asarray(fm).astype(np.float64) / 255, f)[..., None]
        a = a * (1 - f) + tgt * f
    outa = a
    Image.fromarray((outa * 255).round().astype("uint8")).save(out_jpg, quality=84, optimize=True, progressive=True)

def hills(y, amp, color, seed, h=900):
    xs = [0, 320, 640, 960, 1280, 1600]
    ys = [y + amp * ((i * 37 + seed * 53) % 7 - 3) / 3 for i in range(len(xs))]
    d = f"M0 {h} L0 {ys[0]:.0f}"
    for i in range(1, len(xs)):
        mx = (xs[i - 1] + xs[i]) / 2
        d += f" Q {mx:.0f} {ys[i-1] - amp*0.9:.0f} {xs[i]} {ys[i]:.0f}"
    return f'<path d="{d} L1600 {h} Z" fill="{color}"/>'

def trees(p, y0, n, scale=1.0):
    out = ""
    for i in range(n):
        x = 40 + i * (1560 / n) + (i * 29 % 40)
        hgt = (90 + (i * 47 % 70)) * scale
        out += f'<path d="M{x:.0f} {y0 - hgt:.0f} L{x - hgt*0.32:.0f} {y0} L{x + hgt*0.32:.0f} {y0} Z" fill="{p["tree"]}"/>'
    return out

def cover_svg(motif, k):
    p = PAL[k]
    defs = f"""<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{p['sky'][0]}"/><stop offset="1" stop-color="{p['sky'][1]}"/></linearGradient>
<linearGradient id="wat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{p['water'][0]}"/><stop offset="1" stop-color="{p['water'][1]}"/></linearGradient>
<radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="{p['glow']}"/><stop offset=".35" stop-color="{p['sun']}"/><stop offset="1" stop-color="{p['sun']}" stop-opacity="0"/></radialGradient></defs>"""
    sky = f'<rect width="1600" height="900" fill="url(#sky)"/><circle cx="1180" cy="300" r="240" fill="url(#sun)"/>'
    route = f'<path d="M180 760 C 420 620, 640 820, 860 640 S 1240 520, 1380 600" stroke="{p["route"]}" stroke-width="9" stroke-dasharray="3 26" stroke-linecap="round" fill="none"/><circle cx="1380" cy="600" r="18" fill="{p["route"]}"/><circle cx="180" cy="760" r="12" fill="#fff" stroke="{p["route"]}" stroke-width="6"/>'
    if motif == 1:  # 지도 경로(등고선)
        rings = "".join(f'<ellipse cx="{cx}" cy="{cy}" rx="{r}" ry="{r*0.62:.0f}" fill="none" stroke="{p["contour"]}" stroke-width="4" opacity=".8"/>' for cx, cy, rr in [(420, 380, 1), (1150, 560, 2)] for r in range(60, 420, 55 if rr == 1 else 65))
        body = f'<rect width="1600" height="900" fill="{p["paper"]}"/>{rings}<path d="M0 720 C 300 680, 520 820, 820 780 S 1300 700, 1600 760 L1600 900 L0 900 Z" fill="url(#wat)" opacity=".85"/>{route}'
    elif motif == 2:  # 해안
        body = sky + hills(470, 50, p["far"], 1) + f'<rect y="560" width="1600" height="340" fill="url(#wat)"/>' + \
               f'<path d="M0 640 C 360 600, 520 700, 900 690 S 1400 640, 1600 660 L1600 900 L0 900 Z" fill="{p["land"]}"/>' + \
               "".join(f'<path d="M{x} {y}h{w}" stroke="#fff" stroke-opacity=".6" stroke-width="5" stroke-linecap="round"/>' for x, y, w in [(140, 600, 120), (520, 590, 160), (980, 610, 140), (1300, 598, 120)]) + \
               f'<path d="M0 900 L0 760 C 240 740, 380 820, 640 900 Z" fill="{p["near"]}"/>'
    elif motif == 3:  # 추억 조각(겹친 색 유리 원 + 경로)
        body = f'<rect width="1600" height="900" fill="{p["paper"]}"/>' + \
               f'<circle cx="460" cy="380" r="300" fill="{p["far"]}" opacity=".75"/><circle cx="820" cy="520" r="260" fill="{p["mid"]}" opacity=".7"/>' + \
               f'<circle cx="1180" cy="330" r="230" fill="{p["sun"]}" opacity=".75"/><circle cx="1240" cy="680" r="170" fill="{p["land"]}" opacity=".8"/>' + \
               '<path d="M220 200 C 600 60, 1000 120, 1460 220" stroke="#fff" stroke-opacity=".7" stroke-width="10" fill="none" stroke-linecap="round"/>' + route
    elif motif == 4:  # 강·산 계곡
        body = sky + hills(420, 70, p["far"], 2) + hills(520, 60, p["mid"], 3) + \
               f'<path d="M640 900 C 700 760, 860 700, 820 600 S 900 520, 980 500 L1010 505 C 940 540, 900 600, 960 660 S 900 800, 940 900 Z" fill="url(#wat)"/>' + \
               hills(700, 50, p["near"], 4)
    else:  # 숲
        body = sky + hills(460, 60, p["far"], 5) + hills(560, 50, p["mid"], 6) + trees(p, 760, 14, 1.3) + \
               f'<rect y="740" width="1600" height="160" fill="{p["near"]}"/>' + trees(p, 900, 10, 1.9)
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">{defs}{body}</svg>'

def mark_svg(k, size=512, tile=False):
    t = TOKENS[k]
    bgtile = ""
    if tile:
        c = t["blobs"]; b = t["bgBase"]
        bgtile = (f'<defs><linearGradient id="ib" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{c[1]}"/><stop offset=".55" stop-color="{c[0]}"/><stop offset="1" stop-color="{c[2]}"/></linearGradient></defs>'
                  f'<rect width="40" height="40" fill="url(#ib)"/><rect x="6" y="6" width="28" height="28" rx="8" fill="#fff" fill-opacity=".38" stroke="#fff" stroke-opacity=".9" stroke-width=".6"/>')
        stroke = "#0E5F67" if not t["isDark"] else "#FFFFFF"
    else:
        stroke = t["accentTeal"]
    s = 0.62 if tile else 1.0
    o = 20 * (1 - s)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 40 40">{bgtile}<g transform="translate({o} {o}) scale({s})">'
            f'<path d="M5 11 L15 7 L25 11 L35 7 L35 31 L25 35 L15 31 L5 35 Z" fill="{"#ffffff" if tile else "none"}" fill-opacity=".55" stroke="{stroke}" stroke-width="2.4" stroke-linejoin="round"/>'
            f'<path d="M15 7 V31 M25 11 V35" stroke="{stroke}" stroke-width="1.4" opacity=".55"/>'
            f'<path d="M9 27 C14 25 13 18 19 18 S26 22 30 14" fill="none" stroke="{stroke}" stroke-width="2.2" stroke-dasharray="2.6 2.6" stroke-linecap="round"/>'
            f'<circle cx="30" cy="14" r="3.4" fill="{t["accentRust"]}"/></g></svg>')

def shoot(svg, path, w, h):
    html = OUT / "_tmp.html"
    html.write_text(f'<!DOCTYPE html><html><body style="margin:0;background:transparent">{svg}</body></html>', encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--default-background-color=00000000", f"--window-size={w},{h}",
                    f"--screenshot={path}", html.as_uri()], capture_output=True)

def phone(bg_url, cover_url, mark_url, k, title):
    t = TOKENS[k]
    ink, muted = t["ink"], t["muted"]
    return f"""<div style="display:flex;flex-direction:column;align-items:center;gap:10px"><div style="width:360px;height:740px;border-radius:44px;overflow:hidden;position:relative;
background:url('{bg_url}') center/cover;box-shadow:0 0 0 9px #0b0b0f,0 24px 60px rgba(0,0,0,.3);color:{ink};font-family:'Malgun Gothic',sans-serif">
<div style="padding:52px 18px 0"><div style="display:flex;align-items:center;gap:8px"><img src="{mark_url}" style="width:34px;height:34px"><b style="font-size:21px">모여<span style="color:{t['accentTeal']}">Go</span></b></div>
<div style="font-size:21px;font-weight:800;margin:14px 2px 12px">좋은 여행이에요, <span style="color:{t['accentTeal']}">지금도.</span></div>
<div style="padding:11px;border-radius:28px;background:linear-gradient(180deg,{t['sheenTop']},{t['sheenBottom']} 55%),{t['glassV2']};box-shadow:0 16px 40px {t['shadowDeep']},inset 0 1px 0 {t['specular']}">
<div style="font-size:12px;font-weight:700;margin:0 0 8px 4px;color:{muted}">12.20 – 12.22 · <i style="color:{t['link']}">제주 먹방 원정대</i></div>
<img src="{cover_url}" style="width:100%;height:170px;object-fit:cover;border-radius:18px;display:block">
<div style="margin:10px 4px 2px;font-weight:800">제주 먹방 원정대</div><div style="margin:0 4px;font-size:12px;color:{muted}">사진 없는 여행 · 기본 표지</div></div>
<div style="margin-top:14px;padding:12px 16px;border-radius:22px;background:linear-gradient(180deg,{t['sheenTop']},{t['sheenBottom']} 55%),{t['glassV2']};box-shadow:0 10px 24px {t['shadowDeep']},inset 0 1px 0 {t['specular']};display:flex;gap:12px;align-items:center">
<img src="{cover_url}" style="width:54px;height:54px;border-radius:14px;object-fit:cover"><div><b style="font-size:15px">강릉 바다 기차여행</b><div style="font-size:12px;color:{muted}">강원 강릉시 · 3명</div></div></div>
</div></div><div style="font-size:14px;font-weight:700;color:#444">{title}</div></div>"""

if __name__ == "__main__":
    for k in "ABC":
        shoot(bg_svg(k), OUT / f"bg-{k}.png", 1080, 2340)
        tonemap(OUT / f"bg-{k}.png", k, OUT / f"bg-{k}.jpg")
        (OUT / f"bg-{k}.png").unlink()
        shoot(mark_svg(k), OUT / f"brand-mark-{k}.png", 512, 512)
        for m in range(1, 6):
            png = OUT / f"cover-{m}-{k}.png"
            shoot(cover_svg(m, k), png, 1600, 900)
            Image.open(png).convert("RGB").save(OUT / f"cover-{m}-{k}.jpg", quality=86)
            png.unlink()
    shoot(mark_svg("C", 1024, tile=True), OUT / "app-icon-C.png", 1024, 1024)
    # 표지 모음 미리보기
    cells = "".join(f'<img src="cover-{m}-{k}.jpg" style="width:300px;height:169px;border-radius:14px;object-fit:cover">' for k in "CAB" for m in range(1, 6))
    (OUT / "covers.html").write_text(f'<!DOCTYPE html><html><body style="margin:20px;background:#eef2f4;display:grid;grid-template-columns:repeat(5,300px);gap:14px">{cells}</body></html>', encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--window-size=1620,620", f"--screenshot={HERE / 'images_v2_covers.png'}", (OUT / "covers.html").as_uri()], capture_output=True)
    # 전/후 비교: C·A
    cols = ""
    for k, cov in (("C", 2), ("A", 2)):
        cols += phone(f"{ASSETS}/theme/bg-{k}.png", f"{ASSETS}/trip-cover-{cov}-coast.jpg", f"{ASSETS}/moyeogo-route-mark.png", k, f"지금 {k} (배경·표지·로고)")
        cols += phone(f"bg-{k}.jpg", f"cover-{cov}-{k}.jpg", f"brand-mark-{k}.png", k, f"제안 {k}")
    (OUT / "compare.html").write_text(f'<!DOCTYPE html><html><body style="margin:24px;background:#dfe6ea;display:flex;gap:30px">{cols}</body></html>', encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--window-size=1640,840", f"--screenshot={HERE / 'images_v2_before_after.png'}", (OUT / "compare.html").as_uri()], capture_output=True)
    (OUT / "_tmp.html").unlink(missing_ok=True)
    print("ok")
