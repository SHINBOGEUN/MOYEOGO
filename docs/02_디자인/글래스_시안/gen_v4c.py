# 글래스 v4c (design 261217): 훨씬 투명한 유리(판·버튼 가운데까지 사진 비침), 렌즈 전부 끔.
# 읽힘은 불투명 채움 대신 글자 둘레 후광(halo, 겹친 text-shadow) + 굵은 글자로.
# 실행: python gen_v4c.py → v4시안/v4c_sheet.png, v4c_buttons.png, contrast_v4c.md
import pathlib, subprocess, sys, re
from PIL import Image
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
import gen_v3 as v3, gen_v4 as v4
OUT = v4.OUT; CHROME = v4.CHROME

# 판·행·입력 투명도(v4 → v4c)
PANEL = {
 "C": dict(veil="rgba(255,255,255,0.10)", glass="rgba(255,255,255,0.20)", glassStrong="rgba(255,255,255,0.34)",
           rowGlass="rgba(255,255,255,0.12)", fieldGlass="rgba(255,255,255,0.30)", sheen="rgba(255,255,255,0.30)",
           tabSelected="rgba(255,255,255,0.40)"),
 "A": dict(veil="rgba(10,12,22,0.30)", glass="rgba(16,18,32,0.26)", glassStrong="rgba(16,18,32,0.40)",
           rowGlass="rgba(255,255,255,0.05)", fieldGlass="rgba(16,18,32,0.30)", sheen="rgba(255,255,255,0.10)",
           tabSelected="rgba(255,255,255,0.16)"),
}
# 글자 후광: 짙은 쪽(어두운 글자 → 흰 후광, 밝은 글자 → 어두운 후광). haloA = 글자 획 바로 옆의 실효 덮임(겹친 그림자 2겹 실측 근사)
HALO = {"C": dict(dark="255,255,255", light="0,36,42"), "A": dict(dark="255,240,200", light="6,8,18")}
HALO_A = 0.70
BTN = {
 "C": dict(pri=(6, 74, 81), priA=.26, priText="#FFFFFF", sec=(255, 255, 255), secA=.12, secText="#0F2A3A",
           glow=(170, 245, 240), glowA=.30, spec=.60, rimTop=.98, rimBottom=.55),
 "A": dict(pri=(242, 193, 78), priA=.26, priText="#FFFFFF", sec=(255, 255, 255), secA=.06, secText="#FFFFFF",
           glow=(255, 232, 170), glowA=.28, spec=.40, rimTop=.85, rimBottom=.35),
}

def halo_color(k, fg):
    dark_text = v3.lum(fg) < .3
    return tuple(int(x) for x in (HALO[k]["dark"] if dark_text else HALO[k]["light"]).split(","))

def pair(k, name, fg, bases, rows, need=4.5):
    body = min(v3.ratio(fg, b) for b in bases)
    h = halo_color(k, fg)
    halo = min(v3.ratio(fg, v3.over(h + (HALO_A,), b)) for b in bases)
    rows.append((name, body, halo, need))

def checks(k):
    g = {**v4.G[k], **PANEL[k]}; b = BTN[k]; rows = []
    base = [v3.over(g["veil"], x) for x in v4.bg_extremes(15)]
    card = [v3.over(g["glass"], x) for x in base]; cardS = [v3.over(g["sheen"], c) for c in card] + card
    row = [v3.over(g["rowGlass"], c) for c in cardS]
    pair(k, "판 본문 ink", g["ink"], cardS, rows); pair(k, "판 보조 glassMuted", g["glassMuted"], cardS, rows)
    pair(k, "행 제목·금액", g["ink"], row, rows); pair(k, "행 보조", g["glassMuted"], row, rows)
    for nm, bg_, fg in (("진행 칩", "chipP", "chipPText"), ("완료 칩", "chipS", "chipSText"), ("대기 칩", "chipW", "chipWText")):
        pair(k, nm, g[fg], [v3.over(g[bg_], r) for r in row], rows)
    for where, unders in (("맨 사진 위", base), ("판 위", card)):
        pri = [v3.over(b["pri"] + (b["priA"],), u) for u in unders]
        pri += [v3.over((255, 255, 255, b["spec"] * .3), p) for p in pri]          # 글자 윗줄에 걸리는 반사광 꼬리
        pair(k, f"주 버튼 글자 · {where}", b["priText"], pri, rows)
        sec = [v3.over(b["sec"] + (b["secA"],), u) for u in unders]
        sec += [v3.over((255, 255, 255, b["spec"] * .3), s) for s in sec]
        pair(k, f"보조 버튼 글자 · {where}", b["secText"], sec, rows)
    tab = [v3.over(g["glass"], x) for x in base]
    pair(k, "탭 글자", g["glassMuted"], tab, rows); pair(k, "고른 탭", g["tabOn"], [v3.over(g["tabSelected"], t) for t in tab], rows)
    return rows

def halo_css(rgb):  # 2겹 후광 = 획 둘레 진한 테 + 넓은 번짐
    return f"0 0 1.5px rgba({rgb},.95),0 0 3px rgba({rgb},.85),0 0 9px rgba({rgb},.60)"

def extra_css(k):
    b = BTN[k]; H = HALO[k]
    rg = lambda c, a: f"rgba({c[0]},{c[1]},{c[2]},{a})"
    dark_halo, light_halo = halo_css(H["dark"]), halo_css(H["light"])
    ink_is_dark = v3.lum(v4.G[k]["ink"]) < .3
    return f"""
.gl{{backdrop-filter:blur(30px) saturate(1.8)!important;-webkit-backdrop-filter:blur(30px) saturate(1.8)!important}}
.ph{{text-shadow:{dark_halo if ink_is_dark else light_halo}}}
.t,.amt,.big{{font-weight:800}} .m,.sec{{font-weight:700}}
.lens{{box-shadow:0 12px 32px {v4.G[k]['shadow']}!important}}
.gb{{position:relative;overflow:hidden;backdrop-filter:blur(8px) saturate(2);-webkit-backdrop-filter:blur(8px) saturate(2);font-weight:800;font-size:1.04em}}
.gb::before{{content:'';position:absolute;left:9%;right:9%;top:6%;height:30%;border-radius:999px 999px 50% 50%/999px 999px 100% 100%;
  background:linear-gradient(rgba(255,255,255,{b['spec']}),rgba(255,255,255,0));pointer-events:none}}
.gb::after{{content:'';position:absolute;inset:0;border-radius:inherit;padding:1.5px;pointer-events:none;
  background:linear-gradient(180deg,rgba(255,255,255,{b['rimTop']}),rgba(255,255,255,.16) 45%,rgba(255,255,255,{b['rimBottom']}));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}}
.gb>span{{position:relative;z-index:2}}
.gpri{{background:linear-gradient(180deg,rgba(255,255,255,0) 62%,{rg(b['glow'], b['glowA'])}),{rg(b['pri'], b['priA'])};color:{b['priText']};
  text-shadow:{light_halo};box-shadow:0 10px 24px {rg(b['pri'], .35)},0 0 0 .5px rgba(255,255,255,.5)}}
.gsec{{background:linear-gradient(180deg,rgba(255,255,255,0) 62%,rgba(255,255,255,{b['glowA']*.8})),{rg(b['sec'], b['secA'])};color:{b['secText']};
  text-shadow:{dark_halo if v3.lum(b['secText']) < .3 else light_halo};box-shadow:0 8px 20px rgba(0,0,0,.16),0 0 0 .5px rgba(255,255,255,.5)}}
.gb.circ{{border-radius:50%}} .gb.circ::before{{left:18%;right:18%}}
.pressed{{transform:scale(1.05)}} .pressed::after{{filter:brightness(1.3)}} .gpri.pressed{{box-shadow:0 14px 32px rgba(0,0,0,.22),0 0 20px 3px rgba(255,255,255,.40)!important}}
.chip{{box-shadow:inset 0 1px 0 rgba(255,255,255,.95),inset 0 0 0 .5px rgba(255,255,255,.5)!important;{'text-shadow:none' if k == 'C' else ''}}}
"""

def convert(html):
    rep = [("class='gl pill pri'", "class='gb gpri pill'"), ("class='gl pill sec2'", "class='gb gsec pill'"),
           ("class='gl circ sec2'", "class='gb gsec circ'"), ("class='gl circ pri'", "class='gb gpri circ'"), ("class='gl circ'", "class='gb gsec circ'"),
           ("다가오는 여행 · 렌즈 카드", "다가오는 여행"), ("class='gl lens'", "class='gl'")]
    for a, b in rep: html = html.replace(a, b)
    return re.sub(r"(class='gb [^']*'[^>]*>)([^<]+)(</div>)", r"\1<span>\2</span>\3", html)

def shot(name, k, body, w=390, h=844):
    css = v4.css(k) + extra_css(k)
    f = OUT / f"{name}.html"; f.write_text(f"<!DOCTYPE html><html><head><meta charset=utf-8><style>{css}</style></head><body>{body}</body></html>", encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", f"--window-size={w},{h}",
                    f"--screenshot={OUT / (name + '.png')}", f.as_uri()], capture_output=True)
    return Image.open(OUT / f"{name}.png")

def closeup(k, cover):
    r = lambda p: "".join([f"<div class='gb gpri pill{p}' style='position:relative;width:250px;height:56px;font-size:18px'><span>정산 확정</span></div>",
                           f"<div class='gb gpri circ{p}' style='position:relative;width:62px;height:62px;font-size:30px'><span>+</span></div>",
                           f"<div class='gb gsec pill{p}' style='position:relative;width:90px;height:48px;font-size:17px'><span>D-4</span></div>",
                           f"<div class='gb gsec circ{p}' style='position:relative;width:46px;height:46px;font-size:18px'><span>‹</span></div>"])
    return f"""<div class=ph style="width:820px;height:330px;background-image:url(../이미지v3/{cover});background-position:center 70%">
 <div style="left:24px;top:14px;color:#fff;font-weight:800">{'기본 C' if k=='C' else '깊은 밤 A'} — 위: 평소 / 아래: 누른 순간(1.05배·테두리 빛)</div>
 <div style="left:24px;top:56px;display:flex;gap:22px;align-items:center">{r('')}</div>
 <div style="left:24px;top:150px;display:flex;gap:22px;align-items:center">{r(' pressed')}</div>
 <div class=gl style="left:24px;right:24px;top:232px;height:76px;display:flex;align-items:center;gap:14px;padding:0 16px">
  <span class='chip cs' style="margin:0">정산 완료</span><span class='chip cw' style="margin:0">정산 대기</span>
  <div style="font-weight:800">판 위 글자</div>
  <div class='gb gpri pill' style="position:relative;margin-left:auto;width:170px;height:48px;font-size:16px"><span>여행 열기</span></div>
  <div class='gb gsec pill' style="position:relative;width:90px;height:48px;font-size:16px"><span>수정</span></div></div>
</div>"""

if __name__ == "__main__":
    for k in "CA": v4.G[k].update(PANEL[k])
    bad = 0; lines = ["| 테마 | 쌍 | 채움만(후광 없이) | 후광 포함 | 기준 | 결과(후광 포함) |", "|---|---|---|---|---|---|"]
    for k in "CA":
        for n, body, halo, need in checks(k):
            ok = halo >= need; bad += not ok
            lines.append(f"| {k} | {n} | {body:.2f} | {halo:.2f} | {need} | {'통과' if ok else '**실패**'} |")
    lines.append(f"\n실패 {bad}건 (후광 포함 기준)"); (OUT / "contrast_v4c.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))
    pages = [("v4c_C_home", "C", v4.home("C", "cover-2.jpg")), ("v4c_C_trip", "C", v4.trip("C")), ("v4c_C_settle", "C", v4.settle("C")), ("v4c_A_home", "A", v4.home("A", "cover-4.jpg"))]
    ims = [shot(n, k, convert(b)) for n, k, b in pages]
    sheet = Image.new("RGB", (390 * 4 + 60, 844), (20, 20, 24))
    for i, im in enumerate(ims): sheet.paste(im, (i * 410, 0))
    sheet.save(OUT / "v4c_sheet.png")
    c1 = shot("v4c_btn_C", "C", convert(closeup("C", "cover-2.jpg")), 820, 330); c2 = shot("v4c_btn_A", "A", convert(closeup("A", "cover-4.jpg")), 820, 330)
    bt = Image.new("RGB", (820, 680), (20, 20, 24)); bt.paste(c1, (0, 0)); bt.paste(c2, (0, 350)); bt.save(OUT / "v4c_buttons.png")
    sys.exit(1 if bad else 0)
