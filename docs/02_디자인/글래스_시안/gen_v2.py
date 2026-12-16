# 리퀴드 글래스 v2 시안 (design 261216). 실행: python gen_v2.py <출력폴더> → v2_C.html, v2_A.html, v2_B.html
# 앱과 같게: 진짜 흐림(backdrop-filter)은 떠 있는 바(헤더·탭·FAB·시트)만. 카드는 흐림 없이 광택+테두리 반사+깊이 그림자.
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from tokens import TOKENS
from gen import css_vars, BASE_CSS, LOGO, ICONS, PHOTO, blobs, sb

def v2_vars(t):
    keys = ["glassV2", "glassBarV2", "rimTop", "rimBottom", "sheenTop", "sheenBottom", "specular", "primaryGlass",
            "buttonSheen", "secondaryGlass", "successGlass", "shadowDeep", "shadowContact"]
    return "".join(f"--{k}:{t[k]};" for k in keys)

CSS = """
.lg{position:relative;background:linear-gradient(180deg,var(--sheenTop),var(--sheenBottom) 55%),var(--glassV2);border-radius:24px;
 box-shadow:0 16px 40px var(--shadowDeep),0 2px 6px var(--shadowContact),inset 0 1px 0 var(--specular),inset 0 -1px 0 var(--rimBottom)}
.lg:before{content:"";position:absolute;inset:0;border-radius:inherit;padding:1.2px;pointer-events:none;
 background:linear-gradient(140deg,var(--rimTop) 0%,rgba(255,255,255,0) 32%,rgba(255,255,255,0) 62%,var(--rimTop) 100%);
 -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude;opacity:.9}
.bar{background:linear-gradient(180deg,var(--sheenTop),var(--sheenBottom) 60%),var(--glassBarV2);
 -webkit-backdrop-filter:blur(14px) saturate(180%);backdrop-filter:blur(14px) saturate(180%)}
.pill{border-radius:999px}
.gbtn{height:54px;border-radius:999px;border:0;width:100%;font-size:17px;font-weight:800;color:var(--onPrimary);font-family:inherit;position:relative;
 background:linear-gradient(180deg,var(--buttonSheen),rgba(255,255,255,0) 55%),var(--primaryGlass);
 box-shadow:0 10px 24px var(--shadowDeep),inset 0 1px 0 rgba(255,255,255,.55),inset 0 -2px 6px rgba(0,0,0,.12)}
.gbtn.s{background:linear-gradient(180deg,var(--buttonSheen),rgba(255,255,255,0) 55%),var(--successGlass);color:var(--onGreen)}
.gbtn.sec{background:linear-gradient(180deg,var(--sheenTop),rgba(255,255,255,0) 60%),var(--secondaryGlass);color:var(--secText);height:48px;font-size:15px;
 box-shadow:0 6px 16px var(--shadowContact),inset 0 1px 0 var(--specular),inset 0 0 0 1px var(--rimBottom)}
.gbtn.dan{background:linear-gradient(180deg,var(--sheenTop),rgba(255,255,255,0) 60%),var(--secondaryGlass);color:var(--danger);height:48px;font-size:15px;
 box-shadow:0 6px 16px var(--shadowContact),inset 0 1px 0 var(--specular),inset 0 0 0 1px var(--rimBottom)}
.circ{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px;color:var(--ink)}
.tabv2{position:absolute;left:14px;right:78px;bottom:18px;height:64px;display:flex;align-items:center;justify-content:space-around;padding:0 6px}
.tabv2 a{flex:1;height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font-size:12px;font-weight:700;color:var(--navIcon);border-radius:999px;position:relative}
.tabv2 a.on{font-weight:800;color:var(--navRing);background:linear-gradient(180deg,var(--specular),rgba(255,255,255,0) 70%),var(--navSel);box-shadow:inset 0 0 0 1px var(--rimTop)}
.tabv2 a.off{color:var(--disText)} .tabv2 a.off svg{opacity:.5}
.tabv2.lensbar{-webkit-backdrop-filter:none;backdrop-filter:none;
 background:linear-gradient(180deg,var(--sheenTop),var(--sheenBottom) 60%),linear-gradient(var(--glassBlur),var(--glassBlur)),var(--bg);
 box-shadow:0 16px 40px var(--shadowDeep),0 2px 6px var(--shadowContact),inset 0 1px 0 var(--specular),inset 0 0 14px rgba(255,255,255,.28)}
.tabv2 svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.fab{position:absolute;right:14px;bottom:18px;width:56px;height:64px;border-radius:999px;display:flex;align-items:center;justify-content:center}
.fab b{font-size:30px;font-weight:400;color:var(--ink)}
.under{position:absolute;left:0;right:0;pointer-events:none}
"""

def tab(sel):
    items = "".join(f'<a class="{"on" if k == sel else ("off" if k == "지도" else "")}">{v}{k}</a>' for k, v in ICONS.items())
    return f'<nav class="tabv2 bar lensbar lg pill">{items}</nav>'

def fab(label="+"):
    return f'<div class="fab bar lg pill"><b>{label}</b></div>'

def trip_row(d, s, n, dest, amt, chip, cls):
    return (f'<div class="lg row" style="gap:12px;padding:10px 16px;min-height:68px;border-radius:22px;margin-bottom:10px">'
            f'<div class="date"><b>{d}</b><span>{s}</span></div><div class="sp" style="min-width:0"><div class="tn">{n}</div><div class="td">{dest}</div></div>'
            f'<div class="amt num">{amt}<div><span class="chip {cls}">{chip}</span></div></div></div>')

def home(u):
    return f"""<div class="phone">{blobs('home')}<div class="scr">{sb()}
<div class="top row"><div class="row" style="gap:7px">{LOGO.format(s=30)}<span class="word">모여<em>Go</em></span></div><div class="sp"></div>
<div class="circ bar lg pill" style="font-size:15px;font-weight:800;color:#fff;background:linear-gradient(135deg,#3f8f9a,#7a6fd0)">보</div></div>
<div style="font-size:22px;font-weight:800;margin:10px 4px 12px;letter-spacing:-.02em">좋은 여행이에요, <span style="color:var(--teal)">지금도.</span></div>
<div class="lg" style="padding:12px;border-radius:30px">
 <div class="row" style="gap:8px;margin:0 2px 10px"><span class="chip cN">12.20 – 12.22</span><span style="font-size:15px;font-weight:800;font-style:italic;color:var(--link)">제주 먹방 원정대</span></div>
 <div style="height:178px;border-radius:20px;overflow:hidden;box-shadow:inset 0 0 0 1px rgba(255,255,255,.5)">{PHOTO.format(u='v2'+u)}</div>
 <div class="row" style="margin:12px 4px 2px;gap:10px"><div style="min-width:0"><div class="tn" style="font-size:17px">제주 먹방 원정대</div><div class="td">제주특별자치도 제주시 · 4명</div></div><div class="sp"></div>
 <div class="amt num">₩842,000<div><span class="chip cP">진행중</span></div></div></div>
</div>
<div class="sech"><h3 class="h">최근 여행</h3><a class="link">모든 여행 보기 ›</a></div>
{trip_row('12.27','D-11','연말 부산 모임','부산 해운대구 · 5명','₩0','여행 예정','cN')}
{trip_row('11.08','1박','강릉 바다 기차여행','강원 강릉시 · 3명','₩386,000','정산완료','cG')}
{trip_row('10.12','당일','가평 캠핑','경기 가평군 · 5명','₩512,000','정산대기','cO')}
{trip_row('09.03','2박','여수 밤바다','전남 여수시 · 4명','₩624,000','정산완료','cG')}
</div>{tab('홈').replace('class="tabv2', 'style="right:14px" class="tabv2')}</div>"""

def detail(narrow=False):
    def tr(a, b, amt, me=False):
        if me:
            return (f'<div class="row" style="gap:8px;min-height:50px;margin:4px -8px 0;padding:0 10px;border-radius:16px;background:linear-gradient(180deg,var(--specular),rgba(255,255,255,0) 60%),var(--chipP);box-shadow:inset 0 0 0 1px var(--rimBottom)">'
                    f'<b style="font-size:15px">{a}</b><span class="muted">→</span><b style="font-size:15px">{b}</b><span class="chip" style="background:var(--glass2);color:var(--chipPT)">내가 받을 돈</span><div class="sp"></div><b class="num" style="font-size:17px">{amt}</b></div>')
        return f'<div class="row" style="gap:8px;min-height:46px;border-top:1px solid var(--line)"><b style="font-size:15px">{a}</b><span class="muted">→</span><b style="font-size:15px">{b}</b><div class="sp"></div><b class="num" style="font-size:16px">{amt}</b></div>'
    return f"""<div class="phone" style="{'width:360px' if narrow else ''}">{blobs('detail')}<div class="scr" style="padding-top:0">
<div style="height:108px"></div>
<div class="lg" style="padding:16px 18px;margin-top:-6px">
 <div class="row"><div class="h" style="font-size:22px">제주 먹방 원정대</div><div class="sp"></div><span class="chip cP">진행중</span></div>
 <div class="td" style="font-size:13px;margin-top:4px">제주시 · 12.20 – 12.22 · 4명 · 총무 보근</div>
 <div class="row" style="margin-top:14px;gap:10px">
  <div class="sp lg" style="padding:10px 14px;border-radius:18px;box-shadow:inset 0 1px 0 var(--specular),0 4px 10px var(--shadowContact)"><div class="td" style="margin:0">총 지출</div><div class="num" style="font-size:20px;font-weight:800;margin-top:2px">₩842,000</div></div>
  <div class="sp lg" style="padding:10px 14px;border-radius:18px;box-shadow:inset 0 1px 0 var(--specular),0 4px 10px var(--shadowContact)"><div class="td" style="margin:0">1인 부담</div><div class="num" style="font-size:20px;font-weight:800;margin-top:2px">₩210,500</div></div>
 </div>
</div>
<div class="lg" style="padding:12px 16px 16px;margin-top:12px">
 <div class="row" style="height:34px"><b class="h" style="font-size:17px">정산 결과</b><div class="sp"></div><span class="td" style="margin:0">3번 보내면 끝나요</span></div>
 <div class="row" style="font-size:14px;margin:0 0 4px"><span class="muted">나(보근)는</span>&nbsp;<b class="num">₩209,500</b>&nbsp;<span class="muted">받아요</span></div>
 {tr('서연','보근','₩160,500',True)}{tr('지훈','보근','₩49,000',True)}{tr('지훈','민지','₩49,500')}
 <button class="gbtn s" style="margin-top:12px">정산 완료 처리</button>
</div>
<div class="lg" style="padding:4px 16px 4px;margin-top:12px">
 <div class="row" style="height:44px"><b style="font-size:15px">지출 12건</b><div class="sp"></div><span class="link" style="font-size:13px">전체 보기 ›</span></div>
 <div class="row" style="gap:12px;min-height:56px;border-top:1px solid var(--line)"><div class="circ" style="width:38px;height:38px;background:var(--chipN);font-size:14px;font-weight:800;color:var(--chipNT)">식</div><div class="sp"><div style="font-size:15px;font-weight:700">흑돼지 저녁</div><div class="td">보근 결제 · 4명</div></div><b class="num">₩248,000</b></div>
 <div class="row" style="gap:12px;min-height:56px;border-top:1px solid var(--line)"><div class="circ" style="width:38px;height:38px;background:var(--chipN);font-size:14px;font-weight:800;color:var(--chipNT)">차</div><div class="sp"><div style="font-size:15px;font-weight:700">렌터카 2일</div><div class="td">민지 결제 · 4명</div></div><b class="num">₩186,000</b></div>
</div>
</div>
<div style="position:absolute;left:0;right:0;top:0;padding:0 18px">{sb()}
 <div class="row" style="height:52px;gap:10px"><div class="circ bar lg pill">‹</div><div class="sp"></div>
 <div class="bar lg pill row" style="height:44px;padding:0 18px;font-weight:800;font-size:15px">여행 상세</div><div class="sp"></div><div class="circ bar lg pill" style="font-size:18px">⋯</div></div></div>
{tab('여행').replace('class="tabv2', 'style="right:14px" class="tabv2') if narrow else tab('여행')}{fab().replace('class="fab', 'style="bottom:94px;height:56px" class="fab') if narrow else fab()}</div>"""

def parts():
    return f"""<div class="phone">{blobs('settings')}<div class="scr">{sb()}
<div class="h" style="font-size:22px;margin:14px 4px 12px">부품 모음</div>
<div class="lg" style="padding:16px">
 <div class="lbl">주 버튼 · 색 유리 (알약형)</div><button class="gbtn">지출 저장</button>
 <div style="height:10px"></div><button class="gbtn s">정산 완료 처리</button>
 <div style="height:14px"></div><div class="lbl">보조 · 위험 버튼 · 맑은 유리</div>
 <div class="row" style="gap:10px"><button class="gbtn sec">계속 추가</button><button class="gbtn dan">🗑 삭제</button></div>
</div>
<div class="lg" style="padding:14px 16px;margin-top:12px">
 <div class="lbl">구분 버튼 (선택 = 렌즈 캡슐)</div>
 <div class="bar lg pill row" style="height:48px;padding:4px">
  <div class="sp pill row" style="height:40px;justify-content:center;font-weight:800;font-size:14px;color:var(--navRing);background:linear-gradient(180deg,var(--specular),rgba(255,255,255,0) 70%),var(--navSel);box-shadow:inset 0 0 0 1px var(--rimTop),0 4px 10px var(--shadowContact)">전체 송금</div>
  <div class="sp row" style="height:40px;justify-content:center;font-weight:700;font-size:14px;color:var(--muted)">내 송금만</div></div>
 <div class="row" style="margin-top:14px;min-height:56px;gap:10px"><div class="sp"><div style="font-size:15px;font-weight:700">유리 효과 줄이기</div><div class="td" style="font-size:12px">흐림·렌즈를 끄고 진한 바탕으로 보여요</div></div>
  <div class="pill" style="width:58px;height:34px;padding:3px;display:flex;justify-content:flex-start;background:var(--togOff);box-shadow:inset 0 1px 2px rgba(0,0,0,.25)"><i class="lg pill" style="width:40px;height:28px;background:linear-gradient(180deg,#fff,#eef2f4)"></i></div></div>
 <div class="row" style="gap:8px;margin-top:8px"><span class="chip cP">진행중</span><span class="chip cG">정산완료</span><span class="chip cO">정산대기</span><span class="chip cN">여행 예정</span></div>
</div>
<div class="under" style="bottom:0;height:300px;background:var(--scrimV2)"></div>
<div class="bar lg" style="position:absolute;left:8px;right:8px;bottom:8px;border-radius:34px;padding:10px 18px 18px">
 <div style="width:36px;height:5px;border-radius:3px;background:var(--line);margin:0 auto 12px"></div>
 <div class="h" style="font-size:17px;margin-bottom:6px">정산을 완료할까요?</div>
 <div class="muted" style="font-size:14px;line-height:1.5;margin-bottom:14px">모든 송금이 끝난 뒤 완료로 표시해 주세요. 완료하면 지출 추가가 잠깁니다.</div>
 <div class="row" style="gap:10px"><button class="gbtn sec">취소</button><button class="gbtn s" style="height:48px;font-size:15px">완료 표시</button></div>
</div>
</div></div>"""

def page(k):
    t = TOKENS[k]
    page_bg = "#0d0c1c" if t["isDark"] else ("#dcecf4" if k == "C" else "#efe8da")
    capc = "rgba(255,255,255,.7)" if t["isDark"] else "#4a4a4a"
    scrim = "rgba(5,4,15,.35)" if t["isDark"] else "rgba(10,30,45,.12)"
    cols = [(home(k), "홈 · 대표 카드·탭 = 렌즈(배경만 휨, 탭 밑 목록 안 비침)"), (detail(), "상세 · 헤더·+ = 흐림(목록 비침), 탭 = 렌즈"), (detail(True), "상세 360폭 · + 원은 탭 위로"), (parts(), "부품 · 유리 버튼·구분·유리 효과 줄이기·시트")]
    body = "".join(f'<div class="col">{h}<div class="cap">{c}</div></div>' for h, c in cols)
    return f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>모여Go 리퀴드 글래스 v2 {k}</title>
<style>:root{{--page:{page_bg};--capc:{capc};--scrimV2:linear-gradient(180deg,rgba(0,0,0,0),{scrim});{css_vars(t)}{v2_vars(t)}}}{BASE_CSS}{CSS}</style></head><body><div class="stage">{body}</div></body></html>"""

if __name__ == "__main__":
    OUT = pathlib.Path(sys.argv[1])
    for k in ("C", "A", "B"):
        (OUT / f"v2_{k}.html").write_text(page(k), encoding="utf-8")
    print("ok")
