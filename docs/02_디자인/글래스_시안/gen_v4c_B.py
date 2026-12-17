# v4c B(종이 위 유리) 값 확인 + 시안 1장 (design 261217). pl 요청 문서: ../글래스_v4_B값_요청.md
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import gen_v3 as v3, gen_v4 as v4, gen_v4c as c
from PIL import Image
v4.G["B"] = dict(veil="rgba(255,252,245,0.10)", glass="rgba(255,252,245,0.20)", glassStrong="rgba(255,252,245,0.34)", glassTint="light", glassBlur=60,
    rowGlass="rgba(255,252,245,0.12)", fieldGlass="rgba(255,252,245,0.30)", rimA="rgba(255,255,255,0.90)", rimB="rgba(255,255,255,0.18)",
    sheen="rgba(255,255,255,0.30)", shadow="rgba(110,80,40,0.18)", ink="#20221F", glassMuted="#4A453D",
    primaryGlass="rgba(143,53,38,0.26)", onPrimary="#FFFFFF", secondaryGlass="rgba(255,252,245,0.12)", tabSelected="rgba(255,252,245,0.40)", tabOn="#8F3526",
    chipP="rgba(245,225,216,0.85)", chipPText="#8F3526", chipS="rgba(225,237,227,0.85)", chipSText="#1F5A3F", chipW="rgba(246,231,210,0.90)", chipWText="#7F4F1D",
    amount="#20221F", accent="#8F3526")
c.PANEL["B"] = {}
c.HALO["B"] = dict(dark="255,255,255", light="40,24,16")
c.BTN["B"] = dict(pri=(143, 53, 38), priA=.26, priText="#FFFFFF", sec=(255, 252, 245), secA=.12, secText="#20221F",
                  glow=(255, 224, 200), glowA=.30, spec=.60, rimTop=.98, rimBottom=.55)
v3.T["B"]  # 존재 확인
rows = c.checks("B")
bad = [r for r in rows if r[2] < r[3]]
for n, b, h, need in rows: print(f"| B | {n} | {b:.2f} | {h:.2f} | {need} |")
# 대비 보조: accent(#8F3526) 글자 / 판
g = v4.G["B"]; base = [v3.over(g["veil"], x) for x in v4.bg_extremes(15)]; card = [v3.over(g["glass"], x) for x in base]
acc = min(v3.ratio("#8F3526", x) for x in card); acch = min(v3.ratio("#8F3526", v3.over((255, 255, 255, c.HALO_A), x)) for x in card)
print(f"| B | 강조 accent / 판 | {acc:.2f} | {acch:.2f} | 4.5 |")
c.shot("v4c_B_home", "B", c.convert(v4.home("B", "cover-3.jpg")))
c.shot("v4c_B_settle", "B", c.convert(v4.settle("B")))
a, b2 = Image.open(c.OUT / "v4c_B_home.png"), Image.open(c.OUT / "v4c_B_settle.png")
s = Image.new("RGB", (800, 844), (20, 20, 24)); s.paste(a, (0, 0)); s.paste(b2, (410, 0)); s.save(c.OUT / "v4c_B_sheet.png")
print("실패", len(bad))
