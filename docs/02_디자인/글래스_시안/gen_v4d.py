# 글래스 v4d (design 261217): 머리줄 3안 + 읽힘 고침(후광 계산이 아니라 실제 받침). 시안 + 대비(후광 없이).
# 실행: python gen_v4d.py → v4시안/v4d_sheet.png, contrast_v4d.md
import pathlib, subprocess, sys
import numpy as np
from PIL import Image
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
import gen_v3 as v3, gen_v4 as v4
OUT = v4.OUT; CHROME = v4.CHROME

# ── 읽힘 고침 토큰: 판 = 투명 테두리 띠(edge, v4c 값 그대로) + 안쪽 글자 받침(bed) ──
D = {
 "C": dict(veil=(255, 255, 255, .10), tint=(255, 255, 255), edge=.20, bed=.46, band=7, row=.12, ink="#0F2A3A", muted="#1E3A48",
           pri=(6, 74, 81), priEdge=.26, priBed=.80, priText="#FFFFFF", sec=(255, 255, 255), secEdge=.12, secBed=.42, secText="#0F2A3A",
           tabOn="#0A5D65", tabSel=.55, shadow="rgba(10,40,60,0.18)", band_fade=(255, 255, 255), title="#0F2A3A"),
 "A": dict(veil=(10, 12, 22, .30), tint=(16, 18, 32), edge=.26, bed=.59, band=7, row=.04, ink="#F2F3F8", muted="#E4E7F0",
           pri=(242, 193, 78), priEdge=.26, priBed=.62, priText="#1A1405", sec=(16, 18, 32), secEdge=.10, secBed=.52, secText="#FFFFFF",
           tabOn="#FFF0C8", tabSel=.10, shadow="rgba(0,0,0,0.45)", band_fade=(10, 12, 22), title="#F2F3F8"),
 "B": dict(veil=(255, 252, 245, .10), tint=(255, 252, 245), edge=.20, bed=.46, band=7, row=.12, ink="#20221F", muted="#3A362F",
           pri=(143, 53, 38), priEdge=.26, priBed=.86, priText="#FFFFFF", sec=(255, 252, 245), secEdge=.12, secBed=.40, secText="#20221F",
           tabOn="#8F3526", tabSel=.55, shadow="rgba(110,80,40,0.18)", band_fade=(255, 252, 245), title="#20221F"),
}
SPEC_TAIL = .12   # 글자 윗줄에 걸리는 반사광 꼬리(흰)

def checks(k):
    d = D[k]; rows = []
    base = [v3.over(d["veil"], x) for x in v4.bg_extremes(15)]
    bed = [v3.over(d["tint"] + (d["bed"],), b) for b in base]; bedS = bed + [v3.over((255, 255, 255, .10), c) for c in bed]
    row = [v3.over((255, 255, 255, d["row"]), c) for c in bedS]
    add = lambda n, fg, bs: rows.append((n, min(v3.ratio(fg, b) for b in bs)))
    add("판 본문 ink(받침 위)", d["ink"], bedS); add("판 보조 muted(받침 위)", d["muted"], bedS)
    add("행 제목·금액", d["ink"], row); add("행 보조", d["muted"], row)
    for nm, rgb, bd, fg, unders in (("주 버튼(맨 사진 위)", d["pri"], d["priBed"], d["priText"], base), ("주 버튼(판 위)", d["pri"], d["priBed"], d["priText"], bed),
                                     ("보조 버튼(맨 사진 위)", d["sec"], d["secBed"], d["secText"], base), ("보조 버튼(판 위)", d["sec"], d["secBed"], d["secText"], bed)):
        cs = [v3.over(rgb + (bd,), u) for u in unders]; cs += [v3.over((255, 255, 255, SPEC_TAIL), c) for c in cs]
        add(nm + " 글자", fg, cs)
    tab = [v3.over(d["tint"] + (d["bed"],), b) for b in base]
    add("탭 글자(안 고름)", d["muted"], tab); add("고른 탭", d["tabOn"], [v3.over((255, 255, 255, d["tabSel"]), t) for t in tab])
    # 머리줄 H2/H3 흐림 띠: 맨 위 band_fade 70% → 아래로 0. 제목 줄(띠 높이 60%) 지점 = 34%
    band = [v3.over(d["band_fade"] + (.38,), b) for b in base]
    add("머리줄 띠 위 제목(큰 글자 3:1 대상이지만 4.5로 잼)", d["title"], band)
    return rows

def rg(c, a): return f"rgba({c[0]},{c[1]},{c[2]},{a})"

def css(k):
    d = D[k]; g = v4.G[k]
    halo = "0 0 2px rgba(255,255,255,.7)" if v3.lum(d["ink"]) < .3 else "0 0 3px rgba(0,0,0,.5)"
    return f"""
*{{box-sizing:border-box}} body{{margin:0;background:#111;font-family:'Malgun Gothic',sans-serif;color:{d['ink']}}}
.ph{{width:390px;height:844px;position:relative;overflow:hidden;background-size:cover;background-position:center}}
.ph::before{{content:'';position:absolute;inset:0;background:{rg(d['veil'], d['veil'][3])}}}
.ph>*{{position:absolute;z-index:1}}
.sb{{left:0;right:0;top:0;height:40px;padding:12px 26px 0;font-size:14px;font-weight:800;display:flex;justify-content:space-between;color:{d['title']};z-index:9}}
.gl{{border:{d['band']}px solid transparent;border-radius:24px;
  background:linear-gradient({rg(d['tint'], d['bed'])},{rg(d['tint'], d['bed'])}) padding-box,linear-gradient({rg(d['tint'], d['edge'])},{rg(d['tint'], d['edge'])}) border-box;
  backdrop-filter:blur(30px) saturate(1.8);-webkit-backdrop-filter:blur(30px) saturate(1.8);box-shadow:0 12px 32px {d['shadow']},inset 0 1px 0 rgba(255,255,255,.9);overflow:hidden}}
.gl::before{{content:'';position:absolute;inset:-{d['band']}px;border-radius:24px;pointer-events:none;background:linear-gradient(rgba(255,255,255,.28),rgba(255,255,255,0) 40%)}}
.gl::after{{content:'';position:absolute;inset:-{d['band']}px;border-radius:24px;padding:1.5px;pointer-events:none;
  background:linear-gradient(180deg,rgba(255,255,255,.95),rgba(255,255,255,.15) 45%,rgba(255,255,255,.55));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}}
.gl>*{{position:relative;z-index:1}}
.row{{display:flex;align-items:center;gap:12px;margin:5px 2px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,{d['row']});box-shadow:inset 0 1px 0 rgba(255,255,255,.8),inset 0 0 0 1px rgba(255,255,255,.18)}}
.t{{font-size:16px;font-weight:800}} .m{{font-size:13px;font-weight:700;color:{d['muted']};margin-top:2px}} .amt{{margin-left:auto;font-size:16px;font-weight:800}}
.sec{{font-size:14px;font-weight:800;color:{d['muted']};padding:8px 8px 2px}}
.thumb{{width:56px;height:42px;border-radius:10px;background-size:cover;background-position:center;flex:none}}
.chip{{height:26px;padding:0 10px;border-radius:999px;font-size:12px;font-weight:800;display:inline-flex;align-items:center;margin-left:auto;box-shadow:inset 0 1px 0 rgba(255,255,255,.9)}}
.cp{{background:{g['chipP']};color:{g['chipPText']}}} .cs{{background:{g['chipS']};color:{g['chipSText']}}} .cw{{background:{g['chipW']};color:{g['chipWText']}}}
.b{{position:relative;display:flex;align-items:center;justify-content:center;font-weight:800;overflow:hidden;border-radius:999px;
  backdrop-filter:blur(10px) saturate(2);-webkit-backdrop-filter:blur(10px) saturate(2)}}
.b::before{{content:'';position:absolute;left:10%;right:10%;top:6%;height:30%;border-radius:999px 999px 50% 50%/999px 999px 100% 100%;background:linear-gradient(rgba(255,255,255,.45),rgba(255,255,255,0))}}
.b::after{{content:'';position:absolute;inset:0;border-radius:inherit;padding:1.5px;background:linear-gradient(180deg,rgba(255,255,255,.98),rgba(255,255,255,.16) 45%,rgba(255,255,255,.55));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}}
.b>span{{position:relative;z-index:2}}
.ph>.b{{position:absolute}}
.pri{{color:{d['priText']};background:linear-gradient(180deg,rgba(255,255,255,0) 64%,rgba(255,255,255,.22)),linear-gradient(90deg,{rg(d['pri'], d['priEdge'])},{rg(d['pri'], d['priBed'])} 26%,{rg(d['pri'], d['priBed'])} 74%,{rg(d['pri'], d['priEdge'])});box-shadow:0 10px 24px {rg(d['pri'], .38)}}}
.scd{{color:{d['secText']};background:linear-gradient(180deg,rgba(255,255,255,0) 64%,rgba(255,255,255,.20)),radial-gradient(ellipse at 50% 55%,{rg(d['sec'], d['secBed'])} 0 45%,{rg(d['sec'], d['secEdge'])} 80%);box-shadow:0 8px 18px rgba(0,0,0,.16)}}
.circ{{width:44px;height:44px;border-radius:50%;font-size:20px}}
.tab{{left:16px;right:16px;bottom:20px;height:66px;border-radius:999px!important;display:flex;align-items:center;padding:0 2px}}
.tab div{{flex:1;height:48px;border-radius:999px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:11px;font-weight:800;color:{d['muted']}}}
.tab .on{{background:rgba(255,255,255,{d['tabSel']});color:{d['tabOn']};box-shadow:inset 0 1px 0 rgba(255,255,255,.9)}} .tab .off{{opacity:.45}} .tab b{{font-size:17px}}
.big{{font-size:32px;font-weight:800}}
.band{{left:0;right:0;top:0;height:128px;backdrop-filter:blur(22px) saturate(1.6);-webkit-backdrop-filter:blur(22px) saturate(1.6);
  background:linear-gradient({rg(d['band_fade'], .70)},{rg(d['band_fade'], .38)} 60%,{rg(d['band_fade'], 0)});
  -webkit-mask-image:linear-gradient(#000 55%,transparent);mask-image:linear-gradient(#000 55%,transparent)}}
.slab{{left:0;right:0;top:40px;height:56px;background:{rg(d['tint'], d['edge'])};backdrop-filter:blur(30px);-webkit-backdrop-filter:blur(30px);
  border-top:1px solid rgba(255,255,255,.9);border-left:1px solid rgba(255,255,255,.9);border-right:1px solid rgba(255,255,255,.18);border-bottom:1px solid rgba(255,255,255,.45);
  border-radius:0 0 24px 24px;display:flex;align-items:center;padding:0 10px;gap:8px;background-image:linear-gradient(rgba(255,255,255,.30),rgba(255,255,255,0) 42%)}}
.lbl{{left:0;right:0;bottom:3px;text-align:center;font-size:11px;font-weight:800;color:#fff;text-shadow:0 1px 3px #000;z-index:9}}
.cap{{left:10px;top:{44 + 0}px;color:#fff;font-size:12px;font-weight:800;background:rgba(0,0,0,.55);padding:3px 8px;border-radius:6px;z-index:10}}
"""

SB = "<div class=sb><span>9:41</span><span>▮▮ ◔ ▰</span></div>"

def trip_cards(top):
    return f"""<div class=gl style="left:16px;right:16px;top:{top}px;padding:8px 10px">
  <div class=m style="margin:0">총 지출</div><div class=big>₩482,000</div><div class=m>1인당 ₩120,500 · 지출 9건 · 4명</div></div>
 <div class=gl style="left:16px;right:16px;top:{top + 150}px;padding:4px 4px">
  <div class=sec>지출 내역</div>
  <div class=row><div><div class=t>회센터 저녁</div><div class=m>민수가 냄 · 4명</div></div><div class=amt>₩168,000</div></div>
  <div class=row><div><div class=t>펜션 1박</div><div class=m>지은이 냄 · 4명</div></div><div class=amt>₩220,000</div></div>
  <div class=row><div><div class=t>주유</div><div class=m>내가 냄 · 4명</div></div><div class=amt>₩94,000</div></div></div>"""

def hdr(k, variant):
    d = D[k]
    pills = f"""<div class='b scd circ' style="left:16px;top:48px"><span>‹</span></div>
 <div class='b scd' style="left:68px;top:50px;height:40px;padding:0 16px;font-size:16px"><span>강릉 바다 여행</span></div>
 <div class='b scd' style="right:16px;top:50px;height:40px;padding:0 16px;font-size:14px"><span>수정</span></div>"""
    if variant == "H0":
        return f"""<div class=slab><div style="width:44px;text-align:center;font-size:20px;font-weight:800">‹</div><div style="flex:1;text-align:center;font-weight:800">강릉 바다 여행</div>
  <div style="height:38px;padding:0 16px;border-radius:19px;background:rgba(255,255,255,.12);box-shadow:inset 0 1px 0 rgba(255,255,255,.8);display:flex;align-items:center;font-size:14px;font-weight:800">수정</div></div>"""
    if variant == "H1": return pills
    if variant == "H2":
        return f"""<div class=band></div><div class='b scd circ' style="left:16px;top:48px"><span>‹</span></div>
 <div style="left:70px;top:58px;font-size:18px;font-weight:800;color:{d['title']}">강릉 바다 여행</div>
 <div class='b scd' style="right:16px;top:50px;height:40px;padding:0 16px;font-size:14px"><span>수정</span></div>"""
    if variant == "H3": return "<div class=band></div>" + pills

def trip_page(k, variant, top=112, scrolled=False, cover="cover-2.jpg", label=""):
    t = trip_cards(top - (70 if scrolled else 0))
    return f"<div class=ph style=\"background-image:url(../이미지v3/{cover})\">{t}{hdr(k, variant)}{SB}<div class=lbl>{label}</div></div>"

def home_page(k, cover):
    d = D[k]
    return f"""<div class=ph style="background-image:url(../이미지v3/{cover})">
 <div style="left:20px;top:52px;font-size:24px;font-weight:800;color:{d['title']}">모여Go</div>
 <div class='b scd circ' style="right:16px;top:46px"><span>🔔</span></div>
 <div class=gl style="left:16px;right:16px;top:106px;padding:8px 10px">
  <div class=m style="margin:0">다가오는 여행</div><div style="font-size:24px;font-weight:800;margin-top:2px">강릉 바다 여행</div><div class=m>12월 20–22일 · 친구 4명</div>
  <div style="display:flex;gap:8px;margin-top:12px"><div class='b pri' style="flex:1;height:50px;font-size:17px"><span>여행 열기</span></div><div class='b scd' style="width:76px;height:50px;font-size:16px"><span>D-4</span></div></div></div>
 <div class=gl style="left:16px;right:16px;top:330px;padding:4px 4px">
  <div class=sec>내 여행</div>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-3.jpg)"></div><div><div class=t>경주 한옥 나들이</div><div class=m>11월 · 4명</div></div><span class='chip cs'>정산 완료</span></div>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-5.jpg)"></div><div><div class=t>설악 숲길</div><div class=m>10월 · 3명</div></div><span class='chip cw'>정산 대기</span></div>
  <div class=row><div class=thumb style="background-image:url(../이미지v3/cover-4.jpg)"></div><div><div class=t>춘천 강변</div><div class=m>9월 · 5명</div></div><span class='chip cs'>정산 완료</span></div></div>
 <div class='gl tab'><div class=on><b>⌂</b>홈</div><div><b>◎</b>모임</div><div class=off><b>◇</b>지도</div><div><b>○</b>내 정보</div></div>
 {SB}<div class=lbl>홈 {k} · 머리줄 H3(쉴 때) + 읽힘 고침</div></div>"""

def shot(name, k, body, w=390, h=844):
    f = OUT / f"{name}.html"; f.write_text(f"<!DOCTYPE html><html><head><meta charset=utf-8><style>{css(k)}</style></head><body>{body}</body></html>", encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", f"--window-size={w},{h}",
                    f"--screenshot={OUT / (name + '.png')}", f.as_uri()], capture_output=True)
    return Image.open(OUT / f"{name}.png")

if __name__ == "__main__":
    lines = ["| 테마 | 쌍 (후광 없이) | 최악 대비 | 기준 | 결과 |", "|---|---|---|---|---|"]; bad = 0
    for k in "CAB":
        for n, v in checks(k):
            ok = v >= 4.5; bad += not ok; lines.append(f"| {k} | {n} | {v:.2f} | 4.5 | {'통과' if ok else '**실패**'} |")
    lines.append(f"\n실패 {bad}건 (후광 없이 잼)"); (OUT / "contrast_v4d.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(l for l in lines if "통과" not in l))
    heads = [shot("v4d_H0", "C", trip_page("C", "H0", label="H0 지금(v4c): 판 한 장")),
             shot("v4d_H1", "C", trip_page("C", "H1", label="H1 판 없음 + 떠 있는 유리 알약")),
             shot("v4d_H2", "C", trip_page("C", "H2", label="H2 부드러운 흐림 띠(경계 없음)")),
             shot("v4d_H3", "C", trip_page("C", "H3", scrolled=True, label="H3(추천) 쉴 땐 H1, 스크롤하면 띠"))]
    fulls = [shot("v4d_C_home", "C", home_page("C", "cover-2.jpg")), shot("v4d_C_trip", "C", trip_page("C", "H1", label="여행 상세 C · H3 쉴 때 + 읽힘 고침")),
             shot("v4d_A_home", "A", home_page("A", "cover-4.jpg"))]
    W = 390; sheet = Image.new("RGB", (W * 4 + 60, 330 + 20 + 844), (20, 20, 24))
    from PIL import ImageDraw, ImageFont
    caps = ["H0 지금(v4c): 판 한 장", "H1 판 없음 + 떠 있는 유리 알약", "H2 부드러운 흐림 띠(경계 없음)", "H3 추천: 쉴 땐 H1, 스크롤하면 띠"]
    f = ImageFont.truetype("C:/Windows/Fonts/malgunbd.ttf", 17)
    for i, im in enumerate(heads):
        cr = im.crop((0, 0, W, 330)); dr = ImageDraw.Draw(cr); dr.rectangle((0, 296, W, 330), fill=(0, 0, 0)); dr.text((12, 300), caps[i], font=f, fill=(255, 255, 255))
        sheet.paste(cr, (i * (W + 20), 0))
    for i, im in enumerate(fulls): sheet.paste(im, (i * (W + 20), 350))
    sheet.save(OUT / "v4d_sheet.png")
    sys.exit(1 if bad else 0)
