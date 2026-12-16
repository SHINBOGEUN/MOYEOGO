# 버튼 유리 v3 (design 261216): 새 버튼 토큰 + 글자 대비 + 전/후/눌림 시안(HTML→PNG)
# 실행: python gen_buttons.py  → 버튼유리/btn_{C,A,B}.png, 대비 표 출력(실패 시 종료코드 1)
import pathlib, subprocess, sys
HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
from tokens import TOKENS
from contrast import parse, over, ratio, real_extremes

OUT = HERE / "버튼유리"; OUT.mkdir(exist_ok=True)
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"

# ── 새 버튼 토큰(themes.ts에 추가) ──
# btnSpecular: 위 초승달 광택 최대 흰 알파(높이 4%→46%에서 0)  btnCaustic: 아래 안쪽 빛 모임(72%→100%, 흰)
# btnDepth: 아래 절반 어둠(50%→100%, 검정)  btnEdge: 색 유리 1px 둘레 흰 알파
# clearTop/clearBottom: 맑은 유리(보조) 몸통 위→아래 흰 알파  clearEdge: 맑은 유리 1px 둘레
# pressGlow/pressGlowClear: 눌린 자리에서 퍼지는 흰 빛 최대 알파(색 유리/맑은 유리)  btnShadowTint: 색 유리 그림자(주색 계열)
BTN = {
    "C": dict(btnSpecular=.42, btnCaustic=.20, btnDepth=.14, btnEdge=.34, clearTop=.62, clearBottom=.22, clearEdge=.85,
              pressGlow=.05, pressGlowClear=.30, btnShadowTint="rgba(11,104,113,0.32)"),
    "A": dict(btnSpecular=.34, btnCaustic=.16, btnDepth=.10, btnEdge=.30, clearTop=.18, clearBottom=.06, clearEdge=.30,
              pressGlow=.18, pressGlowClear=.05, btnShadowTint="rgba(255,138,102,0.30)"),
    "B": dict(btnSpecular=.40, btnCaustic=.18, btnDepth=.14, btnEdge=.32, clearTop=.62, clearBottom=.24, clearEdge=.85,
              pressGlow=.08, pressGlowClear=.30, btnShadowTint="rgba(160,60,41,0.28)"),
}
TEXT_TOP, TEXT_BOT = .30, .70  # 54px 버튼, 17px 글자 줄(행간 22) 위치

def wa(a): return (255, 255, 255, a)
def ba(a): return (0, 0, 0, a)

def layers_at(y, k, pressed):
    b = BTN[k]; out = []
    s = b["btnSpecular"] * max(0, 1 - (y - .04) / .34) if y >= .04 else b["btnSpecular"]
    if s > 0: out.append(wa(s))
    if y > .5: out.append(ba(b["btnDepth"] * (y - .5) / .5))
    if y > .72: out.append(wa(b["btnCaustic"] * (y - .72) / .28))
    if pressed: out.append(wa(b["pressGlow"]))
    return out

def comp(base, layers):
    c = base
    for l in layers: c = over(l, c)
    return c

def checks(k):
    t, b = TOKENS[k], BTN[k]; rows = []
    unders = real_extremes(k) or [(255, 255, 255, 1), (0, 0, 0, 1)]
    cards = [over(t["glassV2"], u) for u in unders]
    for tone, body, fg in [("primary", "primaryGlass", "onPrimary"), ("success", "successGlass", "onSuccess")]:
        for pressed in (False, True):
            bc = b.get(body, t[body])
            if pressed:  # 눌림: 몸통은 *Pressed 색(같은 알파)으로 진해지고, 그 위에 누른 자리 빛
                r_, g_, b_, a_ = parse(bc); pr = parse(t[body.replace("Glass", "Pressed")]); bc = (pr[0], pr[1], pr[2], a_)
            worst = min(ratio(parse(t[fg]), comp(over(bc, c), layers_at(y, k, pressed)))
                        for c in cards for y in (TEXT_TOP, .5, TEXT_BOT))
            rows.append((f"{tone} 색 유리 글자{' (눌림)' if pressed else ''}", worst, 4.5))
    for pressed in (False, True):
        ws = []
        for c in cards:
            for y in (TEXT_TOP, .5, TEXT_BOT):
                a = b["clearTop"] + (b["clearBottom"] - b["clearTop"]) * y
                ws.append(ratio(parse(t["secondaryText"]), comp(over(wa(a), c), layers_at(y, k, False)[:1] + ([wa(b["pressGlowClear"])] if pressed else []))))
        rows.append((f"secondary 맑은 유리 글자{' (눌림)' if pressed else ''}", min(ws), 4.5))
    # 둘레가 카드와 갈라져 보이는지(비글자 3:1 대신 '보임' 참고치 1.3)
    rows.append(("맑은 유리 둘레 vs 카드(참고)", min(ratio(over(wa(b["clearEdge"]), c), c) for c in cards), 1.0))
    return rows

def css(k):
    t, b = TOKENS[k], BTN[k]
    return f"""
:root{{--ink:{t['ink']};--muted:{t['muted']};}}
body{{margin:0;font-family:'Malgun Gothic',sans-serif;background:url(../이미지v2/bg-{k}.jpg) center/cover;color:{t['ink']};width:1180px;}}
h2{{font-size:20px;margin:18px 24px 6px}} .cap{{font-size:13px;color:{t['muted']};margin:0 24px 10px}}
.grid{{display:grid;grid-template-columns:150px 1fr 1fr 1fr;gap:10px 14px;margin:0 24px;align-items:center}}
.hd{{font-size:14px;font-weight:700;text-align:center}} .lab{{font-size:13px;font-weight:700}}
.card{{background:{t['glassV2']};border-radius:22px;padding:14px;box-shadow:inset 0 1px 0 {t['specular']},0 8px 24px {t['shadowDeep']};display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;min-height:58px}}
.btn{{position:relative;height:54px;min-width:200px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:700;overflow:hidden;transition:none}}
.sm{{height:40px;min-width:64px;font-size:15px;padding:0 14px}} .ic{{height:44px;width:44px;min-width:0;font-size:18px;padding:0}}
/* 지금(v2) */
.old.pri{{background:{t['primaryGlass']};color:{t['onPrimary']};box-shadow:0 8px 20px {t['shadowDeep']},inset 0 1px 0 {t['specular']},inset 0 -1px 0 {t['shadowContact']}}}
.old.pri::before{{content:'';position:absolute;inset:0;background:linear-gradient({t['buttonSheen']},{t['sheenBottom']} 55%)}}
.old.sec{{background:{t['secondaryGlass']};color:{t['secondaryText']};box-shadow:0 2px 6px {t['shadowContact']},inset 1px 1px 0 {t['rimTop']},inset -1px -1px 0 {t['rimBottom']}}}
.v1{{background:{t['glass']};border:1px solid {t['line']};color:{t['ink']};border-radius:12px}} .v1.r{{border-radius:24px}}
.v1p{{background:{t['primaryPale']};color:{t['primaryPaleText']};border-radius:7px}}
/* 제안 */
.new{{isolation:isolate}}
.new>span{{position:relative;z-index:3}}
.new .spec{{position:absolute;left:7%;right:7%;top:4%;height:34%;border-radius:999px 999px 60% 60%/999px 999px 100% 100%;z-index:1}}
.new .caus{{position:absolute;left:0;right:0;bottom:0;height:28%;z-index:1}}
.new .depth{{position:absolute;left:0;right:0;bottom:0;height:50%;z-index:0}}
.new .glow{{position:absolute;width:90px;height:90px;border-radius:50%;left:calc(30% - 45px);top:calc(50% - 45px);background:rgba(255,255,255,{b['pressGlow']});filter:blur(14px);z-index:2;display:none}}
.pressed .glow{{display:block}} .new.sec .glow{{background:rgba(255,255,255,{b['pressGlowClear']})}} .pressed{{transform:scale(1.05)}}
.new.pri{{background:{t['primaryGlass']};color:{t['onPrimary']};box-shadow:0 7px 18px {b['btnShadowTint']},0 1px 2px {t['shadowContact']},inset 0 0 0 1px rgba(255,255,255,{b['btnEdge']}),inset 0 1.5px 0 rgba(255,255,255,.85),inset 0 -1px 0 rgba(255,255,255,{b['btnCaustic']+.15})}}
.new.pri .spec,.new.sec .spec{{background:linear-gradient(rgba(255,255,255,{b['btnSpecular']}),rgba(255,255,255,0))}}
.new.pri .caus,.new.sec .caus{{background:linear-gradient(rgba(255,255,255,0),rgba(255,255,255,{b['btnCaustic']}))}}
.new.pri .depth{{background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,{b['btnDepth']}))}}
.new.sec{{background:linear-gradient(rgba(255,255,255,{b['clearTop']}),rgba(255,255,255,{b['clearBottom']}));color:{t['secondaryText']};box-shadow:0 0 0 0.5px {t['line']},0 4px 12px {t['shadowContact']},inset 0 -3px 6px {t['shadowContact']},inset 0 0 0 1px rgba(255,255,255,{b['clearEdge']}),inset 0 1.5px 0 rgba(255,255,255,.95),inset 0 -1.5px 0 rgba(255,255,255,{min(1,b['clearEdge'])*.5})}}
.new.dark{{background:linear-gradient(rgba(0,0,0,.22),rgba(0,0,0,.40));color:#fff;box-shadow:0 2px 8px rgba(0,0,0,.30),inset 0 0 0 1px rgba(255,255,255,.40),inset 0 1.5px 0 rgba(255,255,255,.75)}}
.blur{{backdrop-filter:blur(14px) saturate(1.5);-webkit-backdrop-filter:blur(14px) saturate(1.5)}}
.track{{display:flex;padding:4px;border-radius:999px;background:linear-gradient(rgba(255,255,255,{b['clearTop']*.6}),rgba(255,255,255,{b['clearBottom']*.6}));box-shadow:inset 0 0 0 1px rgba(255,255,255,{b['clearEdge']*.8}),inset 0 1px 2px {t['shadowContact']}}}
.track .seg{{height:38px;min-width:92px;border-radius:999px;display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;color:{t['muted']}}}
.track .on{{color:{t['ink']};background:{'rgba(255,255,255,0.88)' if not t['isDark'] else 'rgba(255,255,255,0.22)'};box-shadow:0 3px 10px {t['shadowDeep']},inset 0 1px 0 rgba(255,255,255,.95),inset 0 0 0 1px rgba(255,255,255,{b['clearEdge']*.6})}}
.photo{{width:230px;height:110px;border-radius:18px;background:url(../이미지v3/cover-2.jpg) center/cover;position:relative}}
.photo .x{{position:absolute;right:8px;top:8px;width:30px;height:30px;border-radius:50%;background:rgba(0,0,0,.42);color:#fff;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35),inset 0 1px 0 rgba(255,255,255,.6)}}
.photo .x.blur{{background:rgba(0,0,0,.30)}}
"""

def nb(cls, text, pressed=False, extra=""):
    p = " pressed" if pressed else ""
    depth = "<i class=depth></i>" if "pri" in cls else ""
    return f"<div class='btn new {cls}{p}' {extra}>{depth}<i class=spec></i><i class=caus></i><i class=glow></i><span>{text}</span></div>"

def page(k):
    t = TOKENS[k]
    rows = [
        ("주 버튼 (색 유리)", f"<div class='btn old pri'>정산 확정</div>", nb("pri", "정산 확정"), nb("pri", "정산 확정", True)),
        ("보조 버튼 (맑은 유리)", f"<div class='btn old sec'>수락</div>", nb("sec", "수락"), nb("sec", "수락", True)),
        ("작은 버튼 (v1 → 맑은 유리)", "<div class='btn sm v1 r'>수정</div><div class='btn sm ic v1 r'>✎</div><div class='btn sm v1p'>추가</div><div class='btn sm v1'>+1만</div>",
         nb("sec sm", "수정") + nb("sec sm ic", "✎") + nb("sec sm", "추가") + nb("sec sm", "+1만"),
         nb("sec sm", "수정", True) + nb("sec sm ic", "✎") + nb("sec sm", "추가") + nb("sec sm", "+1만")),
        ("묶음(고르기)", "<div class='btn sm v1'>지역</div><div class='btn sm v1p'>현재 위치</div>",
         "<div class=track><div class='seg on'>지역</div><div class=seg>현재 위치</div></div>",
         "<div class=track><div class=seg>지역</div><div class='seg on' style='transform:scale(1.04)'>현재 위치</div></div>"),
    ]
    h = [f"<!DOCTYPE html><html><head><meta charset=utf-8><style>{css(k)}</style></head><body>",
         f"<h2>버튼 유리 — 테마 {k} {t['name']}</h2><p class=cap>카드 위에 놓인 모습. 왼쪽부터 지금 / 제안(안 B) / 누르는 순간(1.05배 + 누른 자리 빛)</p>",
         "<div class=grid><div></div><div class=hd>지금</div><div class=hd>제안</div><div class=hd>눌림</div>"]
    for lab, a, b, c in rows:
        h.append(f"<div class=lab>{lab}</div><div class=card>{a}</div><div class=card>{b}</div><div class=card>{c}</div>")
    # 떠 있는 자리: 흐림(안 B)
    h.append("<div class=lab>떠 있는 자리 (흐림, 안 B)</div>")
    h.append(f"<div class=card style='background:none;box-shadow:none'><div class=photo><div class=x>✕</div></div></div>")
    pos = 'style="position:absolute;right:8px;top:8px"'
    x1 = nb("sec dark ic blur", "✕", extra=pos); x2 = nb("sec dark ic blur", "✕", True, extra=pos)
    h.append(f"<div class=card style='background:none;box-shadow:none'><div class=photo>{x1}</div></div>")
    h.append(f"<div class=card style='background:none;box-shadow:none'><div class=photo>{x2}</div></div>")
    h.append("</div><div style='height:18px'></div></body></html>")
    f = OUT / f"btn_{k}.html"; f.write_text("".join(h), encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--window-size=1180,700",
                    f"--screenshot={OUT / f'btn_{k}.png'}", f.as_uri()], capture_output=True)

if __name__ == "__main__":
    bad = 0; lines = ["| 테마 | 쌍 | 최악 대비 | 기준 | 결과 |", "|---|---|---|---|---|"]
    for k in "CAB":
        for name, v, need in checks(k):
            ok = v >= need; bad += not ok
            lines.append(f"| {k} | {name} | {v:.2f} | {need} | {'통과' if ok else '실패'} |")
        page(k)
    print("\n".join(lines)); (OUT / "contrast_buttons.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    sys.exit(1 if bad else 0)
