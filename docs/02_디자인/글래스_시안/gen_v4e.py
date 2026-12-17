# 글래스 v4e 버튼 (design 261217): "버튼 3개 겹친 느낌" 고침 — 지금(v4d 구현 그대로) vs 고친 안, C·A 확대 비교 + 글자 대비.
# 실행: python gen_v4e.py → v4시안/v4e_buttons.png, v4시안/contrast_v4e.md
import pathlib, subprocess, sys
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
import gen_v3 as v3, gen_v4 as v4
OUT = v4.OUT; CHROME = v4.CHROME
IMG = (HERE / "이미지v3").as_posix()

# 지금 앱 값(src/theme/themes.ts) + 고친 안 값
T = {
 "C": dict(veil="rgba(255,255,255,.10)", cover=1,
           pri=(6, 74, 81), priEdge=.26, priCore=.80, priText="#FFFFFF", priGlow="rgba(170,245,240,.30)", priShadow="rgba(6,74,81,.35)",
           sec=(255, 255, 255), secEdge=.12, secCore=.42, secText="#0F2A3A", secGlow="rgba(255,255,255,.24)", secShadow="rgba(10,40,60,.18)",
           spec=.60, rimTop=.98, rimMid=.16, rimBot=.55,
           # 고친 안
           rim=.60, sheen=.28, shadow="rgba(10,40,60,.20)"),
 "A": dict(veil="rgba(10,12,22,.30)", cover=3,
           pri=(242, 193, 78), priEdge=.26, priCore=.62, priText="#1A1405", priGlow="rgba(255,232,170,.28)", priShadow="rgba(242,193,78,.30)",
           sec=(16, 18, 32), secEdge=.10, secCore=.52, secText="#FFFFFF", secGlow="rgba(255,255,255,.22)", secShadow="rgba(0,0,0,.40)",
           spec=.40, rimTop=.85, rimMid=.16, rimBot=.35,
           rim=.32, sheen=.14, shadow="rgba(0,0,0,.40)"),
}
SHEEN_END = .45   # 반사광은 위 0 → 45% 높이에서 0
LABEL_TOP = .30   # 글자 윗줄이 걸리는 높이(버튼 높이 비율)

rgba = lambda c, a: f"rgba({c[0]},{c[1]},{c[2]},{a})"

def steps(edge, core):
    remain = (1 - core) / (1 - edge); return round(1 - remain ** (1 / 3), 3)

INSETS = [("6%", "6%", "10%", "6%"), ("15%", "15%", "20%", "14%"), ("24%", "24%", "30%", "22%")]

def before(d, kind, label, w, h, floating):
    tone = "pri" if kind == "pri" else "sec"
    c, e, k = d[tone], d[tone + "Edge"], d[tone + "Core"]
    radial = kind != "pri"
    circle = w == h
    hair = "0 0 0 .5px rgba(255,255,255,.5)"
    sh = f"0 10px 26px {d['priShadow']}, 0 2px 4px rgba(0,0,0,.15), {hair}" if tone == "pri" else f"0 8px 20px {d['secShadow']}, {hair}"
    lay = ""
    if radial:
        lay += f'<i style="inset:0;background:{rgba(c, e)}"></i>'
        s = steps(e, k)
        for l, r, t, b in INSETS:
            lay += f'<i style="left:{l};right:{r};top:{t};bottom:{b};border-radius:999px;background:{rgba(c, s)}"></i>'
    else:
        lay += f'<i style="inset:0;background:linear-gradient(90deg,{rgba(c, e)} 0,{rgba(c, k)} 26%,{rgba(c, k)} 74%,{rgba(c, e)} 100%)"></i>'
    lay += f'<i style="inset:0;background:linear-gradient(180deg,transparent 62%,{d[tone + "Glow"]} 100%)"></i>'
    sl = "18%" if circle else "9%"
    lay += (f'<i style="left:{sl};right:{sl};top:6%;height:30%;border-radius:999px;'
            f'background:linear-gradient(180deg,rgba(255,255,255,{d["spec"]}),rgba(255,255,255,0))"></i>')
    lay += (f'<i style="inset:0;border-radius:999px;border:1.5px solid;border-color:rgba(255,255,255,{d["rimTop"]}) '
            f'rgba(255,255,255,{d["rimMid"]}) rgba(255,255,255,{d["rimBot"]}) rgba(255,255,255,{d["rimMid"]})"></i>')
    bf = "backdrop-filter:blur(15px);" if floating else ""
    return (f'<div class="b" style="width:{w}px;height:{h}px;box-shadow:{sh};{bf}">{lay}'
            f'<span style="color:{d[tone + "Text"]}">{label}</span></div>')

def after(d, kind, label, w, h, floating):
    tone = "pri" if kind == "pri" else "sec"
    c, e, k = d[tone], d[tone + "Edge"], d[tone + "Core"]
    circle = w == h
    fill = rgba(c, k) if circle else f"linear-gradient(90deg,{rgba(c, e)} 0,{rgba(c, k)} 26%,{rgba(c, k)} 74%,{rgba(c, e)} 100%)"
    lay = f'<i style="inset:0;background:{fill}"></i>'
    lay += f'<i style="inset:0;background:linear-gradient(180deg,rgba(255,255,255,{d["sheen"]}) 0,rgba(255,255,255,0) {int(SHEEN_END*100)}%)"></i>'
    lay += f'<i style="inset:0;border-radius:999px;border:1px solid rgba(255,255,255,{d["rim"]})"></i>'
    bf = "backdrop-filter:blur(15px);" if floating else ""
    return (f'<div class="b" style="width:{w}px;height:{h}px;box-shadow:0 6px 16px {d["shadow"]};{bf}">{lay}'
            f'<span style="color:{d[tone + "Text"]}">{label}</span></div>')

def panel(k, fn, title):
    d = T[k]
    items = [fn(d, "pri", "정산 보기", 220, 52, False), fn(d, "sec", "수정", 112, 44, False),
             fn(d, "sec", "내 여행", 132, 40, True), fn(d, "sec", "+", 56, 56, True)]
    ink = "#0F2A3A" if k == "C" else "#F2F3F8"
    return (f'<div class="p" style="background:linear-gradient({d["veil"]},{d["veil"]}),url(file:///{IMG}/cover-{d["cover"]}.jpg) center/cover">'
            f'<div class="t" style="color:{ink}">{k} · {title}</div>'
            f'<div class="g">{items[0]}{items[1]}</div><div class="g">{items[2]}{items[3]}</div></div>')

def page():
    rows = "".join(f'<div class="r">{panel(k, before, "지금 v4d (겹친 층 6장)")}{panel(k, after, "고친 안 v4e (한 덩어리)")}</div>' for k in "CA")
    return f"""<!doctype html><meta charset=utf-8><style>
body{{margin:0;background:#222;font-family:'Malgun Gothic',sans-serif}}
.r{{display:flex;gap:8px;padding:8px}}
.p{{width:400px;height:250px;border-radius:14px;position:relative;overflow:hidden;padding:14px;box-sizing:border-box}}
.t{{font:700 13px 'Malgun Gothic';padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.0);text-shadow:0 0 6px rgba(127,127,127,.6)}}
.g{{display:flex;gap:18px;align-items:center;margin-top:30px;padding-left:6px}}
.b{{position:relative;border-radius:999px;overflow:hidden;display:flex;align-items:center;justify-content:center;flex:none}}
.b>i{{position:absolute;display:block}}
.b>span{{position:relative;font:800 16.6px 'Malgun Gothic'}}
</style>{rows}"""

def contrast():
    base = [v3.over(v3.parse(T[k]["veil"]), x) for k in "CA" for x in []]  # placeholder
    lines = ["# v4e 버튼 글자 대비 (후광 없이, 사진 5장 최악 픽셀 + 베일, 글자 윗줄 반사광 꼬리 포함)", "", "| 테마 | 버튼 | 최저 대비 | 판정 |", "|---|---|---|---|"]
    fails = 0
    for k in "CA":
        d = T[k]
        bases = [v3.over(v3.parse(d["veil"]), x) for x in v4.bg_extremes(15)]
        tail = d["sheen"] * (1 - LABEL_TOP / SHEEN_END)
        for tone, name in (("pri", "주 알약"), ("sec", "보조 알약·원")):
            cols = []
            for b in bases:
                c = v3.over(d[tone] + (d[tone + "Core"],), b)
                cols += [c, v3.over((255, 255, 255, tail), c)]
            r = min(v3.ratio(d[tone + "Text"], c) for c in cols)
            ok = r >= 4.5; fails += not ok
            lines.append(f"| {k} | {name} | {r:.2f} | {'통과' if ok else '실패'} |")
    lines += ["", f"실패 {fails}건. 반사광 꼬리: C {T['C']['sheen']*(1-LABEL_TOP/SHEEN_END):.3f}, A {T['A']['sheen']*(1-LABEL_TOP/SHEEN_END):.3f} (흰)."]
    (OUT / "contrast_v4e.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))

if __name__ == "__main__":
    h = OUT / "v4e_buttons.html"; h.write_text(page(), encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--force-device-scale-factor=2",
                    "--window-size=824,532", f"--screenshot={(OUT / 'v4e_buttons.png').as_posix()}", h.as_uri()], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    contrast()
