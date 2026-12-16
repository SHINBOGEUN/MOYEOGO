# 글래스 v4 (design 261217): 사진 배경 전체 + 모든 판·버튼·행·입력·탭·머리줄을 유리로. 대비 검사 + 시안.
# 실행: python gen_v4.py → v4시안/v4_C_home.png, v4_C_trip.png, v4_C_settle.png, v4_A_home.png, v4시안/contrast_v4.md
import pathlib, subprocess, sys
import numpy as np
from PIL import Image, ImageFilter
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
import gen_v3 as v3
IMG = HERE / "이미지v3"; OUT = HERE / "v4시안"; OUT.mkdir(exist_ok=True)
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"

# ── v4 유리 토큰 (v3 토큰 위에 덮어씀) ──
G = {
 "C": dict(veil="rgba(255,255,255,0.18)",            # 사진 배경 위 전체 얇은 베일
           glass="rgba(255,255,255,0.50)", glassStrong="rgba(255,255,255,0.66)", glassTint="light", glassBlur=60,
           rowGlass="rgba(255,255,255,0.24)",           # 판 안 행·작은 버튼(흐림 없음, 판이 이미 흐림)
           fieldGlass="rgba(255,255,255,0.62)",
           rimA="rgba(255,255,255,0.90)", rimB="rgba(255,255,255,0.18)",   # 1px 테두리 왼쪽 위 → 오른쪽 아래
           sheen="rgba(255,255,255,0.38)",               # 위 0→42% 안쪽 광택
           shadow="rgba(10,40,60,0.18)",
           ink="#0F2A3A", glassMuted="#264452",          # 유리 위 보조 글자(옅은 회색 금지)
           primaryGlass="rgba(10,95,103,0.82)", onPrimary="#FFFFFF",
           secondaryGlass="rgba(255,255,255,0.62)", tabSelected="rgba(255,255,255,0.80)", tabOn="#0A5D65",
           chipP="rgba(221,239,241,0.85)", chipPText="#0A5D65", chipS="rgba(220,238,227,0.85)", chipSText="#1B5E3E",
           chipW="rgba(248,230,214,0.90)", chipWText="#8A4612", amount="#0F2A3A", accent="#06444A"),
 "A": dict(veil="rgba(10,12,22,0.40)",
           glass="rgba(16,18,32,0.58)", glassStrong="rgba(16,18,32,0.72)", glassTint="dark", glassBlur=60,
           rowGlass="rgba(255,255,255,0.05)", fieldGlass="rgba(16,18,32,0.55)",
           rimA="rgba(255,255,255,0.45)", rimB="rgba(255,255,255,0.06)", sheen="rgba(255,255,255,0.09)",
           shadow="rgba(0,0,0,0.45)", ink="#F2F3F8", glassMuted="#DADEE9",
           primaryGlass="rgba(242,193,78,0.70)", onPrimary="#1A1405",
           secondaryGlass="rgba(255,255,255,0.08)", tabSelected="rgba(255,255,255,0.14)", tabOn="#FBE3A6",
           chipP="rgba(242,193,78,0.12)", chipPText="#FFF0C8", chipS="rgba(76,195,143,0.12)", chipSText="#DAFAEA",
           chipW="rgba(255,177,92,0.12)", chipWText="#FFEEDA", amount="#FFFFFF", accent="#FBE3A6"),
}

def bg_extremes(blur):
    px = []
    for n in range(1, 6):
        im = Image.open(IMG / f"cover-{n}.jpg").convert("RGB"); w, h = im.size; k = 844 / h
        im = im.resize((round(w * k), 844)); x = (im.width - 390) // 2
        a = np.asarray(im.crop((x, 0, x + 390, 844)).filter(ImageFilter.GaussianBlur(blur))).reshape(-1, 3)[::37]
        px += [tuple(int(c) for c in p) + (1.0,) for p in a]
    L = [v3.lum(p) for p in px]
    return [px[int(np.argmin(L))], px[int(np.argmax(L))]]

def checks(k):
    g = G[k]; rows = []
    base = [v3.over(g["veil"], b) for b in bg_extremes(15)]     # 유리 흐림 60 ≈ 화면 15px
    card = [v3.over(g["glass"], b) for b in base]
    cardTop = [v3.over(g["sheen"], c) for c in card] if k == "A" else card  # A는 광택이 글자 대비를 깎음 → 최악 포함
    row = [v3.over(g["rowGlass"], c) for c in cardTop]
    def add(n, fg, bases, need=4.5): rows.append((n, min(v3.ratio(fg, b) for b in bases), need))
    add("판 본문 ink", g["ink"], cardTop); add("판 보조 glassMuted", g["glassMuted"], cardTop)
    add("판 안 행 ink", g["ink"], row); add("판 안 행 보조", g["glassMuted"], row)
    add("금액", g["amount"], row); add("강조 글자", g["accent"], cardTop)
    add("주 버튼 글자(색 유리, 맨 사진 위)", g["onPrimary"], [v3.over(g["primaryGlass"], b) for b in base])
    add("보조 버튼 글자", g["ink"], [v3.over(g["secondaryGlass"], c) for c in cardTop])
    add("입력 글자", g["ink"], [v3.over(g["fieldGlass"], c) for c in cardTop])
    for nm, bgk, fgk in (("진행 칩", "chipP", "chipPText"), ("완료 칩", "chipS", "chipSText"), ("대기 칩", "chipW", "chipWText")):
        add(nm, g[fgk], [v3.over(g[bgk], c) for c in row])
    tab = [v3.over(g["glass"], b) for b in base]
    add("탭 글자(안 고름)", g["glassMuted"], tab); add("고른 탭", g["tabOn"], [v3.over(g["tabSelected"], c) for c in tab])
    add("맨 사진 위 화면 제목(큰 글자, 그림자)", "#FFFFFF" if k == "A" else g["ink"], base, 3.0) if k == "A" else None
    return rows

def css(k):
    g = G[k]; t = v3.T[k]
    return f"""
*{{box-sizing:border-box}} body{{margin:0;background:#111;font-family:'Malgun Gothic',sans-serif;color:{g['ink']}}}
.ph{{width:390px;height:844px;position:relative;overflow:hidden;background-size:cover;background-position:center}}
.ph::before{{content:'';position:absolute;inset:0;background:{g['veil']}}}
.ph>*{{position:absolute;z-index:1}}
.gl{{background:{g['glass']};backdrop-filter:blur(26px) saturate(1.7);-webkit-backdrop-filter:blur(26px) saturate(1.7);
  box-shadow:0 12px 32px {g['shadow']};border-radius:24px;overflow:hidden}}
.gl::before{{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;
  background:linear-gradient({g['sheen']},rgba(255,255,255,0) 42%)}}
.gl::after{{content:'';position:absolute;inset:0;border-radius:inherit;padding:1px;pointer-events:none;
  background:linear-gradient(135deg,{g['rimA']},{g['rimB']} 55%,{g['rimA'].replace('0.90','0.45').replace('0.45)','0.22)')});
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}}
.gl>*{{position:relative;z-index:1}}
.row{{display:flex;align-items:center;gap:12px;margin:6px 8px;padding:11px 12px;border-radius:16px;background:{g['rowGlass']};
  box-shadow:inset 0 1px 0 {g['rimA']},inset 0 0 0 1px {g['rimB']}}}
.t{{font-size:16px;font-weight:700}} .m{{font-size:13px;font-weight:600;color:{g['glassMuted']};margin-top:2px}} .amt{{margin-left:auto;font-size:16px;font-weight:800;color:{g['amount']}}}
.sec{{font-size:14px;font-weight:800;color:{g['glassMuted']};padding:14px 16px 2px}}
.thumb{{width:56px;height:42px;border-radius:10px;background-size:cover;background-position:center;flex:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,.5)}}
.chip{{height:26px;padding:0 10px;border-radius:999px;font-size:12px;font-weight:800;display:inline-flex;align-items:center;margin-left:auto;box-shadow:inset 0 1px 0 rgba(255,255,255,.6)}}
.cp{{background:{g['chipP']};color:{g['chipPText']}}} .cs{{background:{g['chipS']};color:{g['chipSText']}}} .cw{{background:{g['chipW']};color:{g['chipWText']}}}
.circ{{width:44px;height:44px;border-radius:50%!important;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:800}}
.pill{{border-radius:999px!important;display:flex;align-items:center;justify-content:center;font-weight:800}}
.pri{{background:{g['primaryGlass']}!important;color:{g['onPrimary']}}}
.sec2{{background:{g['secondaryGlass']}!important}}
.tab{{left:16px;right:16px;bottom:20px;height:64px;border-radius:999px!important;display:flex;align-items:center;padding:0 7px}}
.tab div{{flex:1;height:50px;border-radius:999px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;font-weight:700;color:{g['glassMuted']}}}
.tab .on{{background:{g['tabSelected']};color:{g['tabOn']};font-weight:800;box-shadow:inset 0 1px 0 {g['rimA']},0 4px 12px {g['shadow']}}} .tab .off{{opacity:.45}} .tab b{{font-size:17px}}
.field{{margin:8px 12px;height:48px;border-radius:14px;background:{g['fieldGlass']};box-shadow:inset 0 1px 2px {g['shadow']},inset 0 0 0 1px {g['rimB']};display:flex;align-items:center;padding:0 14px;font-size:15px;font-weight:600}}
.big{{font-size:32px;font-weight:800}}
.lens{{box-shadow:0 12px 32px {g['shadow']},inset 0 0 18px rgba(255,255,255,{'.55' if k=='C' else '.18'})}}
.note{{left:0;right:0;bottom:2px;text-align:center;font-size:10px;color:#fff;text-shadow:0 1px 3px #000}}
"""

TAB = "<div class='gl tab'><div class=on><b>⌂</b>홈</div><div><b>◎</b>모임</div><div class=off><b>◇</b>지도</div><div><b>○</b>내 정보</div></div>"

def home(k, cover):
    g = G[k]
    return f"""<div class=ph style="background-image:url(../이미지v3/{cover})">
 <div style="left:20px;top:50px;font-size:24px;font-weight:800;color:{'#fff' if k=='A' else g['ink']};{'text-shadow:0 1px 8px rgba(0,0,0,.4)' if k=='A' else 'text-shadow:0 1px 10px rgba(255,255,255,.8)'}">모여Go</div>
 <div class='gl circ' style="right:16px;top:44px;position:absolute">🔔</div>
 <div class='gl lens' style="left:16px;right:16px;top:104px;padding:16px">
  <div class=m style="margin:0">다가오는 여행 · 렌즈 카드</div>
  <div style="font-size:24px;font-weight:800;margin-top:4px">강릉 바다 여행</div>
  <div class=m>12월 20–22일 · 친구 4명</div>
  <div style="display:flex;gap:8px;margin-top:14px"><div class='gl pill pri' style="position:relative;flex:1;height:48px;font-size:16px">여행 열기</div><div class='gl pill sec2' style="position:relative;width:76px;height:48px;font-size:16px">D-4</div></div>
 </div>
 <div class=gl style="left:16px;right:16px;top:322px;padding-bottom:4px">
  <div class=sec>내 여행</div>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-3.jpg)"></div><div><div class=t>경주 한옥 나들이</div><div class=m>11월 · 4명</div></div><span class='chip cs'>정산 완료</span></div>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-5.jpg)"></div><div><div class=t>설악 숲길</div><div class=m>10월 · 3명</div></div><span class='chip cw'>정산 대기</span></div>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-4.jpg)"></div><div><div class=t>춘천 강변</div><div class=m>9월 · 5명</div></div><span class='chip cs'>정산 완료</span></div>
 </div>
 {TAB}<div class=note>홈 ({k}) · 배경 = 다가오는 여행 표지 전체</div></div>"""

def trip(k):
    g = G[k]
    return f"""<div class=ph style="background-image:url(../이미지v3/cover-2.jpg)">
 <div class='gl' style="left:0;right:0;top:0;height:100px;border-radius:0 0 24px 24px;display:flex;align-items:flex-end;padding:0 16px 12px;gap:12px">
  <div class='gl circ sec2' style="position:relative">‹</div><div style="font-size:18px;font-weight:800;flex:1">강릉 바다 여행</div><div class='gl pill sec2' style="position:relative;height:40px;padding:0 16px;font-size:14px">수정</div></div>
 <div class=gl style="left:16px;right:16px;top:116px;padding:16px">
  <div class=m style="margin:0">총 지출</div><div class=big>₩482,000</div>
  <div class=m>1인당 <b style="color:{g['accent']}">₩120,500</b> · 지출 9건 · 4명</div>
  <div style="display:flex;gap:8px;margin-top:12px"><div class='row' style="margin:0;flex:1;justify-content:center;font-weight:800">📷 사진 12</div><div class='row' style="margin:0;flex:1;justify-content:center;font-weight:800">👥 멤버 4</div></div>
 </div>
 <div class=gl style="left:16px;right:16px;top:322px;padding-bottom:4px">
  <div class=sec>지출 내역</div>
  <div class=row><div><div class=t>회센터 저녁</div><div class=m>민수가 냄 · 4명</div></div><div class=amt>₩168,000</div></div>
  <div class=row><div><div class=t>펜션 1박</div><div class=m>지은이 냄 · 4명</div></div><div class=amt>₩220,000</div></div>
  <div class=row><div><div class=t>주유</div><div class=m>내가 냄 · 4명</div></div><div class=amt>₩94,000</div></div>
 </div>
 <div class='gl circ pri' style="right:20px;bottom:100px;width:60px;height:60px;font-size:30px;position:absolute">+</div>
 {TAB}<div class=note>여행 상세 (C) · 배경 = 이 여행 표지 전체</div></div>"""

def settle(k):
    g = G[k]
    return f"""<div class=ph style="background-image:url(../이미지v3/cover-2.jpg)">
 <div class='gl' style="left:0;right:0;top:0;height:100px;border-radius:0 0 24px 24px;display:flex;align-items:flex-end;padding:0 16px 12px;gap:12px">
  <div class='gl circ sec2' style="position:relative">‹</div><div style="font-size:18px;font-weight:800">정산</div></div>
 <div class=gl style="left:16px;right:16px;top:116px;padding:16px">
  <div class=m style="margin:0">강릉 바다 여행 · 4명</div><div class=big>₩482,000</div><div class=m>1인당 ₩120,500 · 송금 2번이면 끝나요</div></div>
 <div class=gl style="left:16px;right:16px;top:262px;padding-bottom:4px">
  <div class=sec>보낼 돈</div>
  <div class=row><div><div class=t>하늘 → 지은</div><div class=m>펜션·주유 몫</div></div><div class=amt>₩99,500</div></div>
  <div class=row><div><div class=t>나 → 민수</div><div class=m>회센터 몫</div></div><div class=amt>₩26,500</div><span class='chip cp' style="margin-left:6px">내 차례</span></div>
 </div>
 <div class=gl style="left:16px;right:16px;top:458px;padding-bottom:8px">
  <div class=sec>메모 남기기</div><div class=field>계좌는 카톡으로 보낼게요</div></div>
 <div class='gl' style="left:0;right:0;bottom:0;height:106px;border-radius:24px 24px 0 0;padding:14px 16px 0">
  <div class='gl pill pri' style="position:relative;height:54px;font-size:18px">정산 확정</div></div>
 <div class=note>정산 (C) · 숫자·목록도 유리 판(진하게)</div></div>"""

if __name__ == "__main__":
    bad = 0; lines = ["| 테마 | 쌍 | 최악 대비 | 기준 | 결과 |", "|---|---|---|---|---|"]
    for k in "CA":
        for r in checks(k):
            if not r: continue
            n, v, need = r; ok = v >= need; bad += not ok
            lines.append(f"| {k} | {n} | {v:.2f} | {need} | {'통과' if ok else '**실패**'} |")
    lines.append(f"\n실패 {bad}건"); (OUT / "contrast_v4.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(l for l in lines if "통과" not in l))
    pages = {"v4_C_home": ("C", home("C", "cover-2.jpg")), "v4_C_trip": ("C", trip("C")), "v4_C_settle": ("C", settle("C")), "v4_A_home": ("A", home("A", "cover-4.jpg"))}
    for name, (k, body) in pages.items():
        f = OUT / f"{name}.html"; f.write_text(f"<!DOCTYPE html><html><head><meta charset=utf-8><style>{css(k)}</style></head><body>{body}</body></html>", encoding="utf-8")
        subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--window-size=390,844",
                        f"--screenshot={OUT / (name + '.png')}", f.as_uri()], capture_output=True)
    ims = [Image.open(OUT / f"{n}.png") for n in pages]
    sheet = Image.new("RGB", (390 * 4 + 60, 844), (20, 20, 24))
    for i, im in enumerate(ims): sheet.paste(im, (i * 410, 0))
    sheet.save(OUT / "v4_sheet.png")
    sys.exit(1 if bad else 0)
