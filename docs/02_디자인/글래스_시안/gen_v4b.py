# 글래스 v4b (design 261217): v4 + 버튼을 강한 유리로(색 유리 주 버튼·맑은 유리 보조·칩). 대비 + 시안 + 버튼 확대.
# 실행: python gen_v4b.py → v4시안/v4b_sheet.png, v4b_buttons.png, contrast_v4b.md
import pathlib, subprocess, sys
import numpy as np
from PIL import Image
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
import gen_v3 as v3, gen_v4 as v4
OUT = v4.OUT; CHROME = v4.CHROME

# ── 버튼 유리 토큰 ── 몸통은 가로 그라데이션: 가장자리 edge(투명, 사진 비침) → 가운데 bed(글자 밑만 진하게)
B = {
 "C": dict(priRGB=(6, 74, 81), priEdge=.34, priBed=.84, priGlow=(150, 240, 235), priGlowA=.50, priShadow="rgba(10,95,103,0.42)",
           priText="#FFFFFF", priTextShadow="rgba(0,40,45,0.55)",
           secRGB=(255, 255, 255), secEdge=.20, secBed=.62, secText="#0F2A3A", secGlowA=.40, secGlow=(255, 255, 255),
           spec=.70, rimTop=.98, rimBottom=.60, hair=.45),
 "A": dict(priRGB=(242, 193, 78), priEdge=.30, priBed=.86, priGlow=(255, 236, 170), priGlowA=.45, priShadow="rgba(242,193,78,0.40)",
           priText="#1A1405", priTextShadow="rgba(255,240,200,0.35)",
           secRGB=(16, 18, 32), secEdge=.18, secBed=.60, secText="#FFFFFF", secGlowA=.22, secGlow=(255, 255, 255),
           spec=.45, rimTop=.80, rimBottom=.35, hair=.30),
}
SPEC_TOP, SPEC_H = .06, .30          # 위 초승달 광택: 높이 6% → 36%에서 0
GLOW_H = .38                         # 아래 안쪽 빛: 아래 38%
LABEL_ROWS = (.30, .50, .70)

def rgba(rgb, a): return f"rgba({rgb[0]},{rgb[1]},{rgb[2]},{a})"

def layers(k, kind, y, pressed=False):
    b = B[k]; out = []
    s = b["spec"] * max(0, 1 - (y - SPEC_TOP) / SPEC_H) if y >= SPEC_TOP else b["spec"]
    if s > 0: out.append((255, 255, 255, s))
    gy = 1 - y
    if gy < GLOW_H:
        g = b["priGlow"] if kind == "pri" else b["secGlow"]; ga = b["priGlowA"] if kind == "pri" else b["secGlowA"]
        out.append(g + (ga * (1 - gy / GLOW_H),))
    if pressed: out.append((255, 255, 255, 0 if kind == "pri" else .10))
    return out

def checks(k):
    b = B[k]; g = v4.G[k]; rows = []
    base = [v3.over(g["veil"], x) for x in v4.bg_extremes(15)]          # 맨 사진 위(떠 있는 버튼)
    card = [v3.over(g["glass"], x) for x in base]                        # 판 위 버튼
    for kind, rgb, bed, fg in (("pri", b["priRGB"], b["priBed"], b["priText"]), ("sec", b["secRGB"], b["secBed"], b["secText"])):
        for where, unders in (("맨 사진 위", base), ("판 위", card)):
            for pressed in (False, True):
                worst = 9
                for u in unders:
                    body = v3.over(rgb + (bed,), u)
                    for y in LABEL_ROWS:
                        c = body
                        for l in layers(k, kind, y, pressed): c = v3.over(l, c)
                        worst = min(worst, v3.ratio(fg, c))
                rows.append((f"{'주(색 유리)' if kind == 'pri' else '보조(맑은 유리)'} 글자 · {where}{' · 눌림' if pressed else ''}", worst, 4.5))
    return rows

def btn_css(k):
    b = B[k]; P, S = b["priRGB"], b["secRGB"]
    def body(rgb, e, bed, glow, ga):
        return (f"linear-gradient(180deg,rgba(255,255,255,0) {round((1-GLOW_H)*100)}%,{rgba(glow, ga)} 100%),"
                f"linear-gradient(90deg,{rgba(rgb, e)} 0%,{rgba(rgb, bed)} 28%,{rgba(rgb, bed)} 72%,{rgba(rgb, e)} 100%)")
    return f"""
.gb{{position:relative;overflow:hidden;backdrop-filter:blur(14px) saturate(1.9);-webkit-backdrop-filter:blur(14px) saturate(1.9);font-weight:800}}
.gb::before{{content:'';position:absolute;left:9%;right:9%;top:{SPEC_TOP*100:.0f}%;height:{SPEC_H*100:.0f}%;border-radius:999px 999px 50% 50%/999px 999px 100% 100%;
  background:linear-gradient(rgba(255,255,255,{b['spec']}),rgba(255,255,255,0));pointer-events:none}}
.gb::after{{content:'';position:absolute;inset:0;border-radius:inherit;padding:1.5px;pointer-events:none;
  background:linear-gradient(180deg,rgba(255,255,255,{b['rimTop']}),rgba(255,255,255,.18) 45%,rgba(255,255,255,{b['rimBottom']}));
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude}}
.gb>span{{position:relative;z-index:2}}
.gpri{{background:{body(P, b['priEdge'], b['priBed'], b['priGlow'], b['priGlowA'])};color:{b['priText']};text-shadow:0 1px 5px {b['priTextShadow']};
  box-shadow:0 10px 26px {b['priShadow']},0 2px 4px rgba(0,0,0,.18),0 0 0 .5px rgba(255,255,255,{b['hair']})}}
.gsec{{background:{body(S, b['secEdge'], b['secBed'], b['secGlow'], b['secGlowA'])};color:{b['secText']};
  box-shadow:0 8px 20px rgba(0,0,0,.18),0 0 0 .5px rgba(255,255,255,{b['hair']})}}
.gb.circ{{border-radius:50%}} .gb.circ.gsec{{background:radial-gradient(circle at 50% 55%,{rgba(S, b['secBed'])} 0 38%,{rgba(S, b['secEdge'])} 70%),linear-gradient(180deg,rgba(255,255,255,0) 62%,{rgba(b['secGlow'], b['secGlowA'])})}}
.gb.circ.gpri{{background:radial-gradient(circle at 50% 55%,{rgba(P, b['priBed'])} 0 34%,{rgba(P, b['priEdge'])} 72%),linear-gradient(180deg,rgba(255,255,255,0) 62%,{rgba(b['priGlow'], b['priGlowA'])})}}
.gb.circ::before{{left:18%;right:18%}}
.pressed{{transform:scale(1.04)}} .gsec.pressed{{filter:brightness(1.10)}} .gpri.pressed{{box-shadow:0 14px 34px rgba(0,0,0,.25),0 0 18px 2px rgba(255,255,255,.35)!important}}
.chip{{position:relative;overflow:hidden;box-shadow:inset 0 1px 0 rgba(255,255,255,.95),inset 0 -1px 0 rgba(255,255,255,.35),inset 0 0 0 .5px rgba(255,255,255,.5),0 2px 6px rgba(0,0,0,.10)!important}}
"""

def convert(html):
    """v4 시안의 버튼을 유리 버튼으로 바꿈"""
    rep = [("class='gl pill pri'", "class='gb gpri pill'"), ("class='gl pill sec2'", "class='gb gsec pill'"),
           ("class='gl circ sec2'", "class='gb gsec circ'"), ("class='gl circ pri'", "class='gb gpri circ'"), ("class='gl circ'", "class='gb gsec circ'")]
    for a, b in rep: html = html.replace(a, b)
    import re
    return re.sub(r"(class='gb [^']*'[^>]*>)([^<]+)(</div>)", r"\1<span>\2</span>\3", html)

def shot(name, k, body, w=390, h=844):
    css = v4.css(k) + btn_css(k)
    f = OUT / f"{name}.html"; f.write_text(f"<!DOCTYPE html><html><head><meta charset=utf-8><style>{css}</style></head><body>{body}</body></html>", encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", f"--window-size={w},{h}",
                    f"--screenshot={OUT / (name + '.png')}", f.as_uri()], capture_output=True)
    return Image.open(OUT / f"{name}.png")

def closeup(k, cover):
    r = lambda pressed: f"""
  <div class='gb gpri pill{' pressed' if pressed else ''}' style="position:relative;width:250px;height:56px;font-size:18px"><span>정산 확정</span></div>
  <div class='gb gpri circ{' pressed' if pressed else ''}' style="position:relative;width:62px;height:62px;font-size:30px"><span>+</span></div>
  <div class='gb gsec pill{' pressed' if pressed else ''}' style="position:relative;width:90px;height:48px;font-size:17px"><span>D-4</span></div>
  <div class='gb gsec circ{' pressed' if pressed else ''}' style="position:relative;width:46px;height:46px;font-size:18px"><span>‹</span></div>"""
    return f"""<div class=ph style="width:820px;height:330px;background-image:url(../이미지v3/{cover});background-position:center 70%">
 <div style="left:24px;top:14px;color:#fff;font-weight:800;text-shadow:0 1px 4px #000">{'기본 C' if k=='C' else '깊은 밤 A'} — 위: 평소 / 아래: 누른 순간(1.04배·밝게)</div>
 <div style="left:24px;top:56px;display:flex;gap:22px;align-items:center">{r(False)}</div>
 <div style="left:24px;top:150px;display:flex;gap:22px;align-items:center">{r(True)}</div>
 <div class=gl style="left:24px;right:24px;top:232px;height:76px;display:flex;align-items:center;gap:14px;padding:0 16px">
  <span class='chip cs' style="margin:0">정산 완료</span><span class='chip cw' style="margin:0">정산 대기</span><span class='chip cp' style="margin:0">내 차례</span>
  <div class='gb gpri pill' style="position:relative;margin-left:auto;width:170px;height:48px;font-size:16px"><span>여행 열기</span></div>
  <div class='gb gsec pill' style="position:relative;width:90px;height:48px;font-size:16px"><span>수정</span></div></div>
</div>"""

if __name__ == "__main__":
    bad = 0; lines = ["| 테마 | 쌍 | 최악 대비 | 기준 | 결과 |", "|---|---|---|---|---|"]
    for k in "CA":
        for n, v, need in checks(k):
            ok = v >= need; bad += not ok; lines.append(f"| {k} | {n} | {v:.2f} | {need} | {'통과' if ok else '**실패**'} |")
    lines.append(f"\n실패 {bad}건"); (OUT / "contrast_v4b.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(l for l in lines if "통과" not in l))
    pages = [("v4b_C_home", "C", v4.home("C", "cover-2.jpg")), ("v4b_C_trip", "C", v4.trip("C")), ("v4b_C_settle", "C", v4.settle("C")), ("v4b_A_home", "A", v4.home("A", "cover-4.jpg"))]
    ims = [shot(n, k, convert(b)) for n, k, b in pages]
    sheet = Image.new("RGB", (390 * 4 + 60, 844), (20, 20, 24))
    for i, im in enumerate(ims): sheet.paste(im, (i * 410, 0))
    sheet.save(OUT / "v4b_sheet.png")
    c1 = shot("v4b_btn_C", "C", closeup("C", "cover-2.jpg"), 820, 330); c2 = shot("v4b_btn_A", "A", closeup("A", "cover-4.jpg"), 820, 330)
    bt = Image.new("RGB", (820, 680), (20, 20, 24)); bt.paste(c1, (0, 0)); bt.paste(c2, (0, 350)); bt.save(OUT / "v4b_buttons.png")
    sys.exit(1 if bad else 0)
