# 글래스 v3 (design 261216): 토큰 정본 + 조용한 배경 JPG + 대비 검사 + 시안(홈·여행 상세·정산 × C·A)
# 실행: python gen_v3.py  → 이미지v3/bg3-{C,A,B}.jpg, v3시안/v3_{C,A,B}.png, v3시안/contrast_v3.md (실패 시 종료코드 1)
import pathlib, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = pathlib.Path(__file__).parent
IMG = HERE / "이미지v3"; OUT = HERE / "v3시안"; OUT.mkdir(exist_ok=True)
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"

# ── 토큰 정본 (v3). 이름은 역할 그대로 → src/theme/themes.ts ──
# bg: 화면 바탕(단색) + bleed(바탕 JPG에만 그려지는 은은한 빛 번짐 2개: (x, y, 반지름, rgba))
# surface: 내용 판(불투명). surfaceAlt: 묶음 안 채움·보조 버튼·입력칸. surfaceEdge: 판 머리카락 테두리
# chrome*: 떠 있는 유리(탭 바·머리줄·시트·토스트). photo*: 사진 위 유리(테마 무관)
COMMON = dict(photoGlass="rgba(8,12,22,0.52)", photoGlassEdge="rgba(255,255,255,0.32)", photoText="#FFFFFF",
              photoMuted="#FFFFFF", photoBlur=40, photoScrimBottom="rgba(0,0,0,0.50)",
              radiusSurface=20, radiusPill=999, chromeBlurIntensity=80)
T = {
 "C": dict(name="맑은 바다", isDark=False, bg="#F2F6F8",
           bleed=[(0.95, 0.02, 0.75, (14, 124, 134, 0.10)), (0.05, 0.10, 0.65, (110, 170, 230, 0.10))],
           surface="#FFFFFF", surfaceAlt="#EDF2F5", surfaceEdge="rgba(15,42,58,0.07)",
           ink="#0F2A3A", muted="#35525F", faint="#4A6472", link="#085E67",
           primary="#0E7C86", primaryPressed="#0A5F67", onPrimary="#FFFFFF", primaryTonal="#DDEFF1", primaryTonalText="#0A5D65",
           success="#24734F", successTonal="#DCEEE3", successText="#1B5E3E",
           danger="#B3261E", dangerTonal="#F8E1DE", dangerText="#A3221B", warnTonal="#F8E6D6", warnText="#8A4612",
           neutralTonal="#EDF2F5", neutralText="#2D4653", disabledBg="#DCE5EA", disabledText="#56707C",
           fieldBg="#F5F8FA", fieldEdge="#6A8794", placeholder="#56707C", focusEdge="#0E7C86",
           toggleOff="#6A8794", toggleOn="#0E7C86", line="rgba(15,42,58,0.10)",
           chrome="rgba(248,251,252,0.74)", chromeEdge="rgba(255,255,255,0.75)", chromeHair="rgba(15,42,58,0.10)",
           chromeShadow="rgba(15,42,58,0.14)", chromeTint="light", tabSelected="#DDEFF1", tabIcon="#35525F", tabIconOn="#0A5D65",
           scrim="rgba(10,30,45,0.45)"),
 "A": dict(name="깊은 밤", isDark=True, bg="#0A0C16",
           bleed=[(0.10, 0.04, 0.70, (70, 90, 210, 0.22)), (0.95, 0.55, 0.60, (30, 150, 170, 0.12))],
           surface="#151827", surfaceAlt="#1D2135", surfaceEdge="rgba(255,255,255,0.07)",
           ink="#F2F3F8", muted="#BAC0D2", faint="#A3A9BE", link="#F7D98A",
           primary="#F2C14E", primaryPressed="#D9A93A", onPrimary="#1A1405", primaryTonal="rgba(242,193,78,0.14)", primaryTonalText="#F7D98A",
           success="#4CC38F", successTonal="rgba(76,195,143,0.14)", successText="#8FE3BD",
           danger="#FF6B81", dangerTonal="rgba(255,107,129,0.14)", dangerText="#FFA3B1", warnTonal="rgba(255,177,92,0.12)", warnText="#FFD7A0",
           neutralTonal="rgba(255,255,255,0.08)", neutralText="#D5D9E6", disabledBg="#23273A", disabledText="#9097AC",
           fieldBg="#1D2135", fieldEdge="#6E7697", placeholder="#A3A9BE", focusEdge="#F2C14E",
           toggleOff="#6E7697", toggleOn="#F2C14E", line="rgba(255,255,255,0.08)",
           chrome="rgba(20,23,38,0.76)", chromeEdge="rgba(255,255,255,0.12)", chromeHair="rgba(0,0,0,0.40)",
           chromeShadow="rgba(0,0,0,0.45)", chromeTint="dark", tabSelected="rgba(255,255,255,0.12)", tabIcon="#CDD2E0", tabIconOn="#F7D98A",
           scrim="rgba(0,0,0,0.60)"),
 "B": dict(name="종이 위 유리", isDark=False, bg="#F5F0E6",
           bleed=[(0.92, 0.03, 0.70, (184, 71, 49, 0.08)), (0.05, 0.12, 0.60, (220, 180, 110, 0.12))],
           surface="#FFFDF8", surfaceAlt="#EFE8DC", surfaceEdge="rgba(32,34,31,0.07)",
           ink="#20221F", muted="#5B554B", faint="#5D564B", link="#8F3526",
           primary="#B84731", primaryPressed="#8F3526", onPrimary="#FFFFFF", primaryTonal="#F5E1D8", primaryTonalText="#8F3526",
           success="#24734F", successTonal="#E1EDE3", successText="#1F5A3F",
           danger="#B3261E", dangerTonal="#F9E3E0", dangerText="#A3221B", warnTonal="#F6E7D2", warnText="#7F4F1D",
           neutralTonal="#EFE8DC", neutralText="#4A453D", disabledBg="#E6DFD3", disabledText="#6B6458",
           fieldBg="#FAF6EE", fieldEdge="#7E7668", placeholder="#6B6458", focusEdge="#B84731",
           toggleOff="#7E7668", toggleOn="#B84731", line="rgba(32,34,31,0.10)",
           chrome="rgba(250,246,238,0.76)", chromeEdge="rgba(255,255,255,0.75)", chromeHair="rgba(32,34,31,0.10)",
           chromeShadow="rgba(110,80,40,0.14)", chromeTint="light", tabSelected="#F5E1D8", tabIcon="#5B554B", tabIconOn="#8F3526",
           scrim="rgba(32,34,31,0.40)"),
}
for v in T.values(): v.update(COMMON)

# ── 색 계산 ──
def parse(c):
    if isinstance(c, tuple): return c
    c = c.strip()
    if c.startswith("#"): return (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16), 1.0)
    n = [float(x) for x in c[c.index("(") + 1:-1].split(",")]; return (n[0], n[1], n[2], n[3] if len(n) > 3 else 1.0)
def over(top, under):
    r, g, b, a = parse(top); R, G, B, _ = parse(under)
    return (r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1.0)
def lum(c):
    f = lambda v: v / 12.92 if v <= .03928 else ((v + .055) / 1.055) ** 2.4
    r, g, b = [x / 255 for x in parse(c)[:3]]; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b)
def ratio(a, b):
    x, y = lum(a), lum(b); return (max(x, y) + .05) / (min(x, y) + .05)

def cover_extremes(blur):
    """표지 5장(앱 표지 크기로 줄여) blur px 흐린 뒤 가장 밝은/어두운 픽셀. 위 40%(머리줄 버튼 자리)·아래 45%(제목 자리) 따로"""
    top, bot = [], []
    for n in range(1, 6):
        im = Image.open(IMG / f"cover-{n}.jpg").convert("RGB").resize((390, 220)).filter(ImageFilter.GaussianBlur(blur))
        a = np.asarray(im).reshape(-1, 3); h = 220
        for part, rng in ((top, a[: int(h * .4) * 390]), (bot, a[int(h * .55) * 390:])):
            L = [lum(tuple(p) + (1,)) for p in rng[::23]]
            part += [tuple(rng[::23][int(np.argmax(L))]) + (1.0,), tuple(rng[::23][int(np.argmin(L))]) + (1.0,)]
    return top, bot

def checks(k):
    t = T[k]; rows = []
    S = [parse(t["surface"])]; A = [parse(t["surfaceAlt"])]; BG = [parse(t["bg"])]
    add = lambda n, fg, bases, need: rows.append((n, min(ratio(parse(t[fg]) if isinstance(fg, str) and fg in t else parse(fg), b) for b in bases), need))
    for fg in ("ink", "muted", "faint", "link", "successText", "dangerText", "warnText"):
        add(f"{fg} / 판", fg, S, 4.5)
    add("ink / 바탕", "ink", BG, 4.5); add("muted / 바탕(섹션 제목)", "muted", BG, 4.5); add("faint / 묶음 채움", "faint", A, 4.5)
    add("primaryTonalText / 진행중 칩", "primaryTonalText", [over(t["primaryTonal"], s) for s in S], 4.5)
    add("successText / 완료 칩", "successText", [over(t["successTonal"], s) for s in S], 4.5)
    add("warnText / 대기 칩", "warnText", [over(t["warnTonal"], s) for s in S], 4.5)
    add("dangerText / 오류 칩", "dangerText", [over(t["dangerTonal"], s) for s in S], 4.5)
    add("onPrimary / 주 버튼", "onPrimary", [parse(t["primary"]), parse(t["primaryPressed"])], 4.5)
    add("주 버튼 면 / 판(3:1)", "primary", S + BG, 3.0)
    add("입력 글자 ink / 입력칸", "ink", [parse(t["fieldBg"])], 4.5); add("placeholder / 입력칸", "placeholder", [parse(t["fieldBg"])], 4.5)
    add("입력 테두리 / 판", "fieldEdge", S, 3.0); add("토글 꺼짐 / 판", "toggleOff", S, 3.0); add("토글 켜짐 / 판", "toggleOn", S, 3.0)
    add("비활성 글자 / 비활성 바탕", "disabledText", [parse(t["disabledBg"])], 3.0)
    # 떠 있는 유리: 뒤에 흐려진 내용(바탕·판·글자 뭉개진 색·사진) — 흐림 뒤 최악은 판/바탕 그 자체 또는 흐린 사진
    ctop, cbot = cover_extremes(20)
    under = S + BG + ctop + cbot + [over((parse(t["ink"])[:3] + (0.25,)), S[0])]  # 글자 줄이 흐려지면 잉크 25% 섞인 정도
    chrome = [over(t["chrome"], u) for u in under]
    add("떠 있는 유리: 탭 글자 ink", "ink", chrome, 4.5); add("떠 있는 유리: muted(탭 안 고름)", "tabIcon", chrome, 4.5)
    add("떠 있는 유리: 고른 탭", "tabIconOn", [over(t["tabSelected"], c) for c in chrome], 4.5)
    # 사진 위 유리(테마 무관): 흐린 사진 + photoGlass 위 흰 글자
    ptop, pbot = cover_extremes(t["photoBlur"] / 2)
    pg = [over(t["photoGlass"], u) for u in ptop + pbot]
    add("사진 위 유리: 흰 글자(보조 글자도 흰색, 굵기로 위계)", "photoText", pg, 4.5)
    # 사진 위 큰 제목(유리 없이, 아래 그라데이션): 제목 24px 굵게 = 큰 글자 3:1, 아래 50%에 검정 0→50%
    ttl = [over(("rgba(0,0,0,0.40)"), u) for u in cover_extremes(0)[1]]
    add("사진 위 제목(아래 그라데이션 40% 지점, 큰 글자)", "photoText", ttl, 3.0)
    return rows

def bg_jpg(k):
    t = T[k]; W, H = 540, 1170
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float64)
    img = np.ones((H, W, 3)) * np.array(parse(t["bg"])[:3])
    for (cx, cy, r, (R, G, B, a)) in t["bleed"]:
        d = np.hypot(xx / W - cx, (yy / H - cy) * H / W) / r
        m = (np.exp(-d ** 2 * 2.2) * a)[..., None]
        img = img * (1 - m) + np.array([R, G, B]) * m
    img += np.random.default_rng(1).normal(0, 1.2, img.shape)  # 띠 방지 미세 노이즈
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).resize((1080, 2340), Image.BICUBIC).save(IMG / f"bg3-{k}.jpg", quality=82, optimize=True)

def css(k):
    t = T[k]; dark = t["isDark"]
    return f"""
*{{box-sizing:border-box}} body{{margin:0;display:flex;gap:28px;padding:0 14px;background:{'#05060c' if dark else '#d9e0e4'};font-family:'Malgun Gothic',sans-serif;color:{t['ink']}}}
.ph{{width:390px;height:844px;position:relative;overflow:hidden;background:url(../이미지v3/bg3-{k}.jpg) center/390px 844px}}
.sec{{font-size:15px;font-weight:700;color:{t['muted']};margin:22px 22px 8px}}
.card{{background:{t['surface']};border-radius:20px;box-shadow:0 0 0 1px {t['surfaceEdge']}{'' if dark else ',0 1px 2px rgba(15,42,58,.04)'};margin:0 16px}}
.row{{display:flex;align-items:center;gap:12px;padding:13px 16px;border-top:1px solid {t['line']}}} .row:first-child{{border-top:0}}
.thumb{{width:56px;height:42px;border-radius:10px;background-size:cover;background-position:center;flex:none}}
.t{{font-size:16px;font-weight:700}} .m{{font-size:13px;color:{t['faint']};margin-top:2px}} .amt{{font-size:16px;font-weight:700;margin-left:auto}}
.chrome{{background:{t['chrome']};backdrop-filter:blur(26px) saturate(1.6);-webkit-backdrop-filter:blur(26px) saturate(1.6);box-shadow:inset 0 0 0 1px {t['chromeEdge']},0 0 0 .5px {t['chromeHair']},0 8px 24px {t['chromeShadow']}}}
.tab{{position:absolute;left:16px;right:16px;bottom:20px;height:62px;border-radius:999px;display:flex;align-items:center;justify-content:space-around;padding:0 6px}}
.tab div{{flex:1;height:50px;border-radius:999px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;color:{t['tabIcon']};gap:1px}}
.tab .on{{background:{t['tabSelected']};color:{t['tabIconOn']};font-weight:800}} .tab .off{{opacity:.45}} .tab b{{font-size:17px;font-weight:400}}
.pglass{{background:{t['photoGlass']};backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);box-shadow:inset 0 0 0 1px {t['photoGlassEdge']};color:#fff}}
.circ{{width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:700}}
.pill{{border-radius:999px;display:inline-flex;align-items:center;justify-content:center;font-weight:700}}
.btn{{height:52px;border-radius:999px;background:{t['primary']};color:{t['onPrimary']};font-size:17px;font-weight:700;display:flex;align-items:center;justify-content:center}}
.chip{{height:26px;padding:0 10px;border-radius:999px;font-size:12px;font-weight:700;display:inline-flex;align-items:center}}
.cp{{background:{t['primaryTonal']};color:{t['primaryTonalText']}}} .cs{{background:{t['successTonal']};color:{t['successText']}}} .cw{{background:{t['warnTonal']};color:{t['warnText']}}}
.hero{{position:absolute;left:0;right:0;top:0;background-size:cover;background-position:center}}
.hero::after{{content:'';position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.18),rgba(0,0,0,0) 30%,rgba(0,0,0,0) 50%,{t['photoScrimBottom']})}}
.hero>*{{position:absolute;z-index:2}}
.fab{{position:absolute;right:20px;bottom:96px;width:58px;height:58px;border-radius:50%;background:{t['primary']};color:{t['onPrimary']};font-size:30px;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 20px {t['chromeShadow']},inset 0 0 0 1px rgba(255,255,255,.25)}}
.hdr{{position:absolute;left:0;right:0;top:0;height:96px;padding:50px 16px 0;display:flex;align-items:center;justify-content:space-between;z-index:5}}
.big{{font-size:30px;font-weight:800;letter-spacing:-.3px}}
.yel{{color:{t['link']}}}
.lbl{{position:absolute;bottom:4px;left:0;right:0;text-align:center;font-size:11px;color:{t['faint']}}}
"""

TAB = "<div class='tab chrome'><div class='on'><b>⌂</b>홈</div><div><b>◎</b>모임</div><div class='off'><b>◇</b>지도</div><div><b>○</b>내 정보</div></div>"

def html(k):
    t = T[k]
    home = f"""<div class=ph>
 <div class=hero style="height:330px;background-image:url(../이미지v3/cover-2.jpg)">
  <div style="left:20px;top:52px;font-size:22px;font-weight:800;color:#fff;text-shadow:0 1px 6px rgba(0,0,0,.35)">모여Go</div>
  <div class='circ pglass' style="right:16px;top:46px">🔔</div>
  <div class=pglass style="left:16px;right:16px;bottom:16px;border-radius:20px;padding:14px 16px;display:flex;align-items:center;gap:12px">
   <div style="flex:1"><div style="font-size:12px;opacity:1;font-weight:600;font-weight:700">다가오는 여행</div><div style="font-size:20px;font-weight:800;margin-top:2px">강릉 바다 여행</div><div style="font-size:13px;opacity:1;font-weight:600;margin-top:2px">12월 20–22일 · 친구 4명</div></div>
   <div class='pill' style="height:40px;padding:0 16px;background:rgba(255,255,255,.92);color:#0F2A3A;font-size:15px">D-4</div>
  </div>
 </div>
 <div style="height:330px"></div>
 <div class=sec>내 여행</div>
 <div class=card>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-3.jpg)"></div><div><div class=t>경주 한옥 나들이</div><div class=m>11월 · 4명</div></div><span class='chip cs' style="margin-left:auto">정산 완료</span></div>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-5.jpg)"></div><div><div class=t>설악 숲길</div><div class=m>10월 · 3명</div></div><span class='chip cw' style="margin-left:auto">정산 대기</span></div>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-4.jpg)"></div><div><div class=t>춘천 강변</div><div class=m>9월 · 5명</div></div><span class='chip cs' style="margin-left:auto">정산 완료</span></div>
 </div>
 {TAB}<div class=lbl>홈 · ② 사진 위 유리 + ① 단색 목록</div></div>"""
    trip = f"""<div class=ph>
 <div class=hero style="height:300px;background-image:url(../이미지v3/cover-2.jpg)">
  <div class='circ pglass' style="left:16px;top:46px">‹</div>
  <div class='pill pglass' style="right:16px;top:47px;height:40px;padding:0 16px;font-size:14px">수정</div>
  <div style="left:20px;bottom:86px;color:#fff"><div style="font-size:26px;font-weight:800">강릉 바다 여행</div><div style="font-size:13px;font-weight:700;margin-top:2px">12월 20–22일 · 민수 지은 하늘 나</div></div>
  <div class=pglass style="left:16px;right:16px;bottom:14px;border-radius:18px;padding:10px 16px;display:flex;gap:18px;align-items:center">
   <div><div style="font-size:12px;opacity:1;font-weight:600;font-weight:700">총 지출</div><div style="font-size:20px;font-weight:800">₩482,000</div></div>
   <div><div style="font-size:12px;opacity:1;font-weight:600;font-weight:700">1인당</div><div style="font-size:20px;font-weight:800">₩120,500</div></div>
   <div class='pill' style="margin-left:auto;height:36px;padding:0 14px;background:rgba(255,255,255,.92);color:#0F2A3A;font-size:14px">사진 12</div>
  </div>
 </div>
 <div style="height:300px"></div>
 <div class=sec>지출 9건</div>
 <div class=card>
  <div class=row><div><div class=t>회센터 저녁</div><div class=m>민수가 냄 · 4명</div></div><div class=amt>₩168,000</div></div>
  <div class=row><div><div class=t>펜션 1박</div><div class=m>지은이 냄 · 4명</div></div><div class=amt>₩220,000</div></div>
  <div class=row><div><div class=t>주유</div><div class=m>내가 냄 · 4명</div></div><div class=amt>₩94,000</div></div>
 </div>
 <div class=fab>+</div>
 {TAB}<div class=lbl>여행 상세 · 위 사진 + 아래 단색</div></div>"""
    settle = f"""<div class=ph>
 <div class='hdr chrome' style="border-radius:0;box-shadow:0 .5px 0 {t['chromeHair']}"><div class='circ' style="background:{t['surfaceAlt']}">‹</div><div style="font-size:17px;font-weight:800">정산</div><div style="width:42px"></div></div>
 <div style="height:106px"></div>
 <div class=card style="padding:18px 18px 16px"><div style="font-size:13px;font-weight:700;color:{t['muted']}">강릉 바다 여행 · 4명</div><div class=big style="margin-top:4px">₩482,000</div><div style="font-size:14px;color:{t['muted']};margin-top:4px">1인당 ₩120,500 · 송금 2번이면 끝나요</div></div>
 <div class=sec>보낼 돈</div>
 <div class=card>
  <div class=row><div><div class=t>하늘 → 지은</div><div class=m>펜션·주유 몫</div></div><div class=amt>₩99,500</div></div>
  <div class=row><div><div class=t>나 → 민수</div><div class=m>회센터 몫</div></div><div class=amt>₩26,500</div><span class='chip cp'>내 차례</span></div>
 </div>
 <div class=sec>낸 돈 / 쓴 돈</div>
 <div class=card>
  <div class=row><div class=t>민수</div><div class=amt style="font-weight:600;color:{t['muted']}">낸 ₩168,000 · 쓴 ₩120,500</div></div>
  <div class=row><div class=t>지은</div><div class=amt style="font-weight:600;color:{t['muted']}">낸 ₩220,000 · 쓴 ₩120,500</div></div>
 </div>
 <div class=chrome style="position:absolute;left:0;right:0;bottom:0;height:104px;padding:14px 16px 0;border-radius:24px 24px 0 0"><div class=btn>정산 확정</div></div>
 <div class=lbl style="bottom:2px">정산 · ① 전부 단색, 아래 버튼 줄만 유리</div></div>"""
    return f"<!DOCTYPE html><html><head><meta charset=utf-8><style>{css(k)}</style></head><body>{home}{trip}{settle}</body></html>"

if __name__ == "__main__":
    bad = 0; lines = ["| 테마 | 쌍 | 최악 대비 | 기준 | 결과 |", "|---|---|---|---|---|"]
    for k in "CAB":
        bg_jpg(k)
        for n, v, need in checks(k):
            ok = v >= need; bad += not ok
            lines.append(f"| {k} | {n} | {v:.2f} | {need} | {'통과' if ok else '**실패**'} |")
        f = OUT / f"v3_{k}.html"; f.write_text(html(k), encoding="utf-8")
        subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--window-size=1226,844",
                        f"--screenshot={OUT / f'v3_{k}.png'}", f.as_uri()], capture_output=True)
    lines.append(f"\n실패 {bad}건")
    (OUT / "contrast_v3.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(l for l in lines if "통과" not in l))
    sys.exit(1 if bad else 0)
