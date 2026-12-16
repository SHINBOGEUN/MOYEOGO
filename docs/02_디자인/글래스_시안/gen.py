# 모여Go 글래스 테마 시안 생성기 (design). 색은 tokens.py가 정본.
# 실행: python gen.py <출력폴더>  → A/B/C.html + index.html
# 규칙 반영: 버튼은 단색, 목록 카드는 흐림 없는 반투명(glass), 흐림(.blur)은 로그인 카드·하단 탭·모달만.
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from tokens import TOKENS, ORDER

DESC = {
 "C": "기본 테마. 하늘색·민트 물빛 배경에 맑은 흰 유리, 청록 버튼. 가장 산뜻하고 요즘 앱 느낌입니다.<br>흐림이 없는 곳(목록 카드)은 유리 70%로 진하게 해 글씨가 흐려지지 않게 했습니다.",
 "A": "남보라 밤하늘에 노을빛이 번지는 다크 테마. 밝은 산호색 버튼에 어두운 글자, 사진과 지도가 가장 돋보입니다.<br>밤에 눈이 편하지만, 휴대폰 시스템 창(알림 확인창·키보드)은 밝게 뜨는 한계가 있습니다.",
 "B": "지금의 여행일기 색(종이 베이지·녹슨 주황·명조 제목)을 그대로 두고 카드만 젖빛 유리로 바꾼 테마입니다.<br>지금 앱과 가장 비슷하고, 글씨가 가장 차분하게 읽힙니다.",
}

def rgba(hexc, a):
    h = hexc[1:]
    return f"rgba({int(h[0:2],16)},{int(h[2:4],16)},{int(h[4:6],16)},{a})"

def css_vars(t):
    serif = '"Noto Serif KR","Nanum Myeongjo","Batang",serif'
    sans = '"Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif'
    b = t["bgBase"]
    v = {
     "bg": f"linear-gradient(165deg,{b[0]} 0%,{b[1]} 50%,{b[2]} 100%)",
     "b1": t["blobs"][0], "b2": t["blobs"][1], "b3": t["blobs"][2], "b4": t["blobs"][3], "bop": t["blobAlpha"],
     "glass": t["glass"], "glassBlur": t["glassOnBlur"], "glass2": t["glassStrong"], "blur": f'{int(t["blurIntensity"]*0.5)}px',
     "edge": t["glassEdge"], "edge2": t["glassEdgeInner"], "shadow": f'0 8px 24px {t["shadow"]}',
     "ink": t["ink"], "muted": t["muted"], "faint": t["faint"], "link": t["link"],
     "primary": t["primary"], "onPrimary": t["onPrimary"],
     "chipP": t["primaryPale"], "chipPT": t["primaryPaleText"], "chipG": t["successPale"], "chipGT": t["successText"],
     "chipO": t["warnPale"], "chipOT": t["warnText"], "chipN": t["neutralPale"], "chipNT": t["neutralText"],
     "green": t["success"], "onGreen": t["onSuccess"], "danger": t["dangerText"],
     "secBg": t["secondaryBg"], "secEdge": t["secondaryEdge"], "secText": t["secondaryText"],
     "field": t["fieldBg"], "fieldEdge": t["fieldEdge"],
     "teal": t["accentTeal"], "rust": t["accentRust"], "navIcon": t["navIcon"], "navRing": t["navSelectedRing"],
     "navDot": t["navSelectedDot"], "navSel": rgba(t["navSelectedRing"], 0.14),
     "togOn": t["toggleOn"], "disBg": t["disabledBg"], "disText": t["disabledText"], "togOff": t["toggleOff"],
     "head": serif if t["headingFamily"] == "serif" else sans, "headW": t["headingWeight"], "line": t["line"],
    }
    return "".join(f"--{k}:{val};" for k, val in v.items())

BASE_CSS = """
*{box-sizing:border-box;margin:0;padding:0}
body{background:var(--page);font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif;padding:36px 28px}
.stage{display:flex;gap:36px;justify-content:center;align-items:flex-start}
.col{display:flex;flex-direction:column;align-items:center;gap:14px}
.cap{font-size:14px;color:var(--capc);font-weight:600}
.phone{width:390px;height:844px;border-radius:48px;position:relative;overflow:hidden;background:var(--bg);color:var(--ink);
 box-shadow:0 0 0 10px #0b0b0f,0 0 0 11px #3a3a44,0 30px 70px rgba(0,0,0,.3)}
.blob{position:absolute;border-radius:50%;filter:blur(18px);opacity:var(--bop)}
.scr{position:absolute;inset:0;display:flex;flex-direction:column;padding:0 18px}
.sb{height:50px;display:flex;align-items:flex-end;justify-content:space-between;padding:0 14px 8px;font-size:15px;font-weight:700;flex:none}
.sb i{display:inline-block;width:18px;height:10px;border:1.6px solid currentColor;border-radius:3px;margin-left:5px;position:relative}
.sb i:after{content:"";position:absolute;inset:1.5px;right:4px;background:currentColor;border-radius:1px}
.g{background:var(--glass);border:1px solid var(--edge);box-shadow:var(--shadow),inset 0 0 0 .5px var(--edge2);border-radius:22px}
.blur{background:var(--glassBlur);-webkit-backdrop-filter:blur(var(--blur)) saturate(140%);backdrop-filter:blur(var(--blur)) saturate(140%)}
.row{display:flex;align-items:center}
.sp{flex:1}
.h{font-family:var(--head);font-weight:var(--headW)}
.btn{height:54px;border-radius:16px;border:0;width:100%;font-size:17px;font-weight:700;color:var(--onPrimary);background:var(--primary);font-family:inherit;box-shadow:0 6px 16px rgba(0,0,0,.14)}
.btn.green{background:var(--green);color:var(--onGreen)}
.sec2{height:48px;border-radius:14px;width:100%;font-size:15px;font-weight:700;color:var(--secText);background:var(--secBg);border:1px solid var(--secEdge);font-family:inherit}
.fld{height:52px;border-radius:14px;background:var(--field);border:1px solid var(--fieldEdge);display:flex;align-items:center;padding:0 16px;font-size:16px;color:var(--ink)}
.lbl{font-size:13px;font-weight:700;color:var(--muted);margin:0 0 7px 4px}
.chip{display:inline-flex;align-items:center;height:24px;padding:0 9px;border-radius:12px;font-size:12px;font-weight:700;white-space:nowrap}
.cP{background:var(--chipP);color:var(--chipPT)} .cG{background:var(--chipG);color:var(--chipGT)}
.cO{background:var(--chipO);color:var(--chipOT)} .cN{background:var(--chipN);color:var(--chipNT)}
.muted{color:var(--muted)} .faint{color:var(--faint)} .link{color:var(--link);font-weight:700}
.av{width:44px;height:44px;display:flex;align-items:center;justify-content:center}
.av b{width:36px;height:36px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:15px;color:#fff;
 background:linear-gradient(135deg,#3f8f9a,#7a6fd0);border:2px solid var(--edge)}
.top{height:52px;flex:none}
.word{font-size:21px;font-weight:800;letter-spacing:-.02em}
.word em{font-style:normal;color:var(--teal)}
.nav{position:absolute;left:12px;right:12px;bottom:14px;min-height:72px;border-radius:26px;display:flex;justify-content:space-around;align-items:center;padding:0 6px;border:1px solid var(--edge);box-shadow:var(--shadow)}
.nav a{width:62px;height:60px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:12px;font-weight:700;color:var(--navIcon);position:relative}
.nav a.on{color:var(--navRing)}
.nav a.off{opacity:.45}
.nav a.on .ic{background:var(--navSel);box-shadow:0 0 0 1.5px var(--navRing)}
.nav a.on .ic:after{content:"";position:absolute;width:7px;height:7px;border-radius:50%;background:var(--navDot);top:-1px;right:-1px}
.ic{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;position:relative}
.ic svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.sech{display:flex;align-items:center;justify-content:space-between;margin:16px 4px 8px}
.sech h3{font-size:17px}
.sech a{font-size:13px;min-height:44px;display:flex;align-items:center}
.trip{display:flex;align-items:center;gap:12px;padding:10px 14px;min-height:66px;border-radius:18px;margin-bottom:8px}
.date{width:44px;text-align:center;line-height:1.15}
.date b{display:block;font-size:17px} .date span{font-size:12px;color:var(--muted);font-weight:700}
.tn{font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis} .td{font-size:12px;color:var(--muted);margin-top:2px}
.amt{text-align:right;font-size:14px;font-weight:800} .amt div{margin-top:3px}
.num{font-variant-numeric:tabular-nums}
.tog{width:51px;height:31px;border-radius:16px;background:var(--togOn);padding:3px;display:flex;justify-content:flex-end}
.tog i{width:25px;height:25px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.3)}
.tc{flex:1;border-radius:18px;padding:6px;min-height:150px;position:relative;border:1.5px solid transparent}
.tc.on{border:2.5px solid var(--navRing)}
.tc .chk{position:absolute;top:-8px;right:-8px;width:24px;height:24px;border-radius:50%;background:var(--navRing);color:var(--onPrimary);font-size:14px;font-weight:900;display:flex;align-items:center;justify-content:center;border:2px solid var(--edge)}
.prev{height:96px;border-radius:13px;overflow:hidden;position:relative}
"""

LOGO = """<svg width="{s}" height="{s}" viewBox="0 0 40 40"><path d="M5 11 L15 7 L25 11 L35 7 L35 31 L25 35 L15 31 L5 35 Z" fill="var(--glass2)" stroke="var(--teal)" stroke-width="2.2" stroke-linejoin="round"/>
<path d="M15 7 V31 M25 11 V35" stroke="var(--teal)" stroke-width="1.4" opacity=".55"/>
<path d="M9 27 C14 25 13 18 19 18 S26 22 30 14" fill="none" stroke="var(--teal)" stroke-width="2" stroke-dasharray="2.6 2.6" stroke-linecap="round"/>
<circle cx="30" cy="14" r="3.2" fill="var(--rust)"/></svg>"""

ICONS = {
 "모임": '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14c2.4.2 4 1.7 4.5 4.5"/></svg>',
 "여행": '<svg viewBox="0 0 24 24"><circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h6" stroke-dasharray="2.2 2.4"/></svg>',
 "홈": '<svg viewBox="0 0 24 24"><path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z"/></svg>',
 "지도": '<svg viewBox="0 0 24 24"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
 "친구": '<svg viewBox="0 0 24 24"><circle cx="10" cy="8" r="3.4"/><path d="M3.5 20c.7-3.8 3.3-5.6 6.5-5.6 1.6 0 3 .4 4.1 1.2"/><path d="M18 14v6M15 17h6"/></svg>',
}

def nav(sel):
    return '<nav class="nav blur">' + "".join(
        f'<a class="{"on" if k==sel else ""}"><span class="ic">{v}</span>{k}</a>' for k, v in ICONS.items()) + '</nav>'

PHOTO = """<svg viewBox="0 0 350 200" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="sky{u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7b58c"/><stop offset=".55" stop-color="#f6d6b0"/><stop offset="1" stop-color="#bfe0e2"/></linearGradient>
<linearGradient id="sea{u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb3c4"/><stop offset="1" stop-color="#2f7f93"/></linearGradient></defs>
<rect width="350" height="200" fill="url(#sky{u})"/><circle cx="250" cy="92" r="26" fill="#fff3d6" opacity=".95"/>
<path d="M0 130 C60 95 110 80 170 70 C215 62 260 92 350 118 V200 H0Z" fill="#6f8f76"/>
<path d="M0 142 C80 120 150 118 230 128 C280 134 320 140 350 138 V200 H0Z" fill="#4f7663"/>
<rect y="150" width="350" height="50" fill="url(#sea{u})"/>
<path d="M20 164h40M90 172h60M200 162h50M280 176h40" stroke="#e8f6f8" stroke-width="2" stroke-linecap="round" opacity=".7"/>
<path d="M0 150 C40 146 70 152 110 149 S190 145 230 150 290 152 350 148" stroke="#f3e2c2" stroke-width="5" fill="none" opacity=".8"/></svg>"""

def blobs(screen):
    pos = {
     "login": [("b1", -60, -40, 300), ("b2", 210, 140, 260), ("b3", -80, 470, 320), ("b4", 230, 640, 220)],
     "home": [("b2", 180, -60, 300), ("b1", -90, 260, 280), ("b3", 220, 470, 260), ("b4", -40, 690, 200)],
     "detail": [("b3", -70, -30, 280), ("b4", 230, 220, 220), ("b1", 180, 520, 300), ("b2", -90, 620, 260)],
     "settings": [("b1", 200, -50, 280), ("b3", -90, 200, 260), ("b2", 210, 480, 280), ("b4", -50, 680, 220)],
    }[screen]
    return "".join(f'<div class="blob" style="left:{x}px;top:{y}px;width:{s}px;height:{s}px;background:radial-gradient(circle at 40% 40%,var(--{c}),transparent 68%)"></div>' for c, x, y, s in pos)

def sb():
    return '<div class="sb"><span>9:41</span><span>5G <i></i></span></div>'

def login():
    return f"""<div class="phone">{blobs('login')}<div class="scr">{sb()}
<div style="flex:1;display:flex;flex-direction:column;justify-content:center;padding-bottom:30px">
 <div style="display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:26px">
  <div class="g" style="width:84px;height:84px;border-radius:26px;display:flex;align-items:center;justify-content:center">{LOGO.format(s=52)}</div>
  <div class="word" style="font-size:32px">모여<em>Go</em></div>
  <div class="muted" style="font-size:15px;text-align:center;line-height:1.5">친구들과 떠난 여행,<br>정산도 추억도 한 번에</div>
 </div>
 <div class="g blur" style="padding:22px 18px 18px">
  <div class="lbl">이메일</div><div class="fld" style="margin-bottom:14px">bogeun@example.com</div>
  <div class="lbl">비밀번호</div><div class="fld" style="letter-spacing:3px">••••••••</div>
  <div style="height:44px;display:flex;align-items:center;justify-content:flex-end;font-size:14px;margin-bottom:4px" class="link">비밀번호를 잊으셨나요?</div>
  <button class="btn">로그인</button>
 </div>
 <div style="margin-top:18px;height:48px;display:flex;align-items:center;justify-content:center;font-size:15px" class="muted">처음 오셨나요?&nbsp;<span class="link">회원가입</span></div>
</div></div></div>"""

def home(u):
    return f"""<div class="phone">{blobs('home')}<div class="scr">{sb()}
<div class="top row"><div class="row" style="gap:7px">{LOGO.format(s=30)}<span class="word">모여<em>Go</em></span></div><div class="sp"></div><div class="av"><b>보</b></div></div>
<div style="font-size:22px;font-weight:800;margin:10px 4px 12px;letter-spacing:-.02em">좋은 여행이에요, <span style="color:var(--teal)">지금도.</span></div>
<div class="g" style="padding:12px;border-radius:26px">
 <div class="row" style="gap:8px;margin:0 2px 10px"><span class="chip cN">12.20 – 12.22</span><span style="font-size:15px;font-weight:800;font-style:italic;color:var(--link)">제주 먹방 원정대</span></div>
 <div style="height:178px;border-radius:18px;overflow:hidden;border:1px solid var(--edge)">{PHOTO.format(u=u)}</div>
 <div class="row" style="margin:12px 4px 2px;gap:10px"><div style="min-width:0"><div class="tn" style="font-size:17px">제주 먹방 원정대</div><div class="td">제주특별자치도 제주시 · 4명</div></div><div class="sp"></div>
 <div class="amt num">₩842,000<div><span class="chip cP">진행중</span></div></div></div>
</div>
<div class="sech"><h3 class="h">최근 여행</h3><a class="link">모든 여행 보기 ›</a></div>
<div class="g trip"><div class="date"><b>12.27</b><span>D-11</span></div><div class="sp" style="min-width:0"><div class="tn">연말 부산 모임</div><div class="td">부산 해운대구 · 5명</div></div><div class="amt num">₩0<div><span class="chip cN">여행 예정</span></div></div></div>
<div class="g trip"><div class="date"><b>11.08</b><span>1박</span></div><div class="sp" style="min-width:0"><div class="tn">강릉 바다 기차여행</div><div class="td">강원 강릉시 · 3명</div></div><div class="amt num">₩386,000<div><span class="chip cG">정산완료</span></div></div></div>
<div class="g trip"><div class="date"><b>10.12</b><span>당일</span></div><div class="sp" style="min-width:0"><div class="tn">가평 캠핑</div><div class="td">경기 가평군 · 5명</div></div><div class="amt num">₩512,000<div><span class="chip cO">정산대기</span></div></div></div>
</div>{nav('홈')}</div>"""

def detail():
    def exp(icon, t, who, a):
        return f'<div class="row" style="gap:12px;min-height:56px;border-top:1px solid var(--line)"><div class="ic" style="background:var(--chipN);width:38px;height:38px;color:var(--chipNT);font-size:14px;font-weight:800">{icon}</div><div class="sp"><div style="font-size:15px;font-weight:700">{t}</div><div class="td">{who}</div></div><div class="num" style="font-weight:800;font-size:15px">{a}</div></div>'
    def tr(a, b, amt, me=False):
        if me:
            return f'<div class="row" style="gap:8px;min-height:50px;margin:4px -8px 0;padding:0 8px;border-radius:12px;background:var(--chipP)"><b style="font-size:15px">{a}</b><span class="muted" style="font-size:16px">→</span><b style="font-size:15px">{b}</b><span class="chip" style="background:var(--glass2);color:var(--chipPT)">내가 받을 돈</span><div class="sp"></div><b class="num" style="font-size:17px">{amt}</b></div>'
        return f'<div class="row" style="gap:8px;min-height:46px;border-top:1px solid var(--line)"><b style="font-size:15px">{a}</b><span class="muted" style="font-size:16px">→</span><b style="font-size:15px">{b}</b><div class="sp"></div><b class="num" style="font-size:16px">{amt}</b></div>'
    return f"""<div class="phone">{blobs('detail')}<div class="scr">{sb()}
<div class="top row"><div class="av" style="font-size:28px;font-weight:300;justify-content:flex-start">‹</div><div class="sp" style="text-align:center;font-weight:800;font-size:16px">여행 상세</div><div class="av"><b>보</b></div></div>
<div class="g" style="padding:16px 18px">
 <div class="row"><div class="h" style="font-size:22px">제주 먹방 원정대</div><div class="sp"></div><span class="chip cP">진행중</span></div>
 <div class="td" style="font-size:13px;margin-top:4px">제주시 · 12.20 – 12.22 · 4명 · 총무 보근</div>
 <div class="row" style="margin-top:14px;gap:10px">
  <div class="sp" style="background:var(--field);border:1px solid var(--line);border-radius:14px;padding:10px 12px"><div class="td" style="margin:0">총 지출</div><div class="num" style="font-size:20px;font-weight:800;margin-top:2px">₩842,000</div></div>
  <div class="sp" style="background:var(--field);border:1px solid var(--line);border-radius:14px;padding:10px 12px"><div class="td" style="margin:0">1인 부담</div><div class="num" style="font-size:20px;font-weight:800;margin-top:2px">₩210,500</div></div>
 </div>
</div>
<div class="g" style="padding:4px 16px 4px;margin-top:10px">
 <div class="row" style="height:44px"><b style="font-size:15px">지출 12건</b><div class="sp"></div><span class="link" style="font-size:13px">전체 보기 ›</span></div>
 {exp('식','흑돼지 저녁','보근 결제 · 4명','₩248,000')}
 {exp('차','렌터카 2일','민지 결제 · 4명','₩186,000')}
</div>
<div class="g" style="padding:12px 16px 14px;margin-top:10px">
 <div class="row" style="height:34px"><b class="h" style="font-size:17px">정산 결과</b><div class="sp"></div><span class="td" style="margin:0">3번 보내면 끝나요</span></div>
 <div class="row" style="font-size:14px;margin:0 0 4px"><span class="muted">나(보근)는</span>&nbsp;<b class="num">₩209,500</b>&nbsp;<span class="muted">받아요</span></div>
 {tr('서연','보근','₩160,500',True)}{tr('지훈','보근','₩49,000',True)}{tr('지훈','민지','₩49,500')}
 <button class="btn green" style="margin-top:8px">정산 완료 처리</button>
</div>
</div>{nav('여행')}</div>"""

def mini(k):
    t = TOKENS[k]; b = t["bgBase"]
    return (f'<div class="prev" style="background:linear-gradient(165deg,{b[0]},{b[2]})">'
            f'<div style="position:absolute;left:-20px;top:-20px;width:80px;height:80px;border-radius:50%;background:radial-gradient(circle,{t["blobs"][0]},transparent 68%);opacity:{t["blobAlpha"]}"></div>'
            f'<div style="position:absolute;right:-24px;bottom:-24px;width:90px;height:90px;border-radius:50%;background:radial-gradient(circle,{t["blobs"][1]},transparent 68%);opacity:{t["blobAlpha"]}"></div>'
            f'<div style="position:absolute;left:10px;right:10px;top:12px;height:40px;border-radius:10px;background:{t["glass"]};border:1px solid {t["glassEdge"]};padding:7px 8px">'
            f'<div style="height:6px;width:60%;border-radius:3px;background:{t["ink"]};opacity:.85"></div><div style="height:5px;width:40%;border-radius:3px;background:{t["muted"]};margin-top:6px"></div></div>'
            f'<div style="position:absolute;left:10px;right:10px;bottom:12px;height:20px;border-radius:7px;background:{t["primary"]}"></div></div>')

def settings(cur):
    cards = ""
    for k in ORDER:
        t = TOKENS[k]
        on = k == cur
        cards += (f'<div class="tc {"on" if on else ""}">{mini(k)}'
                  f'<div style="text-align:center;margin-top:7px;font-size:14px;font-weight:800">{t["name"]}</div>'
                  f'<div style="text-align:center;font-size:12px;min-height:16px" class="muted">{"기본" if t["default"] else ("다크" if t["isDark"] else "&nbsp;")}</div>'
                  f'{"<span class=chk>✓</span>" if on else ""}</div>')
    return f"""<div class="phone">{blobs('settings')}<div class="scr">{sb()}
<div class="top row"><div class="av" style="font-size:28px;font-weight:300;justify-content:flex-start">‹</div><div class="sp" style="text-align:center;font-weight:800;font-size:16px">내 계정</div><div class="av"></div></div>
<div class="g row" style="padding:14px 16px;gap:14px"><div class="av"><b style="width:52px;height:52px;font-size:20px">보</b></div><div class="sp"><div style="font-size:17px;font-weight:800">보근</div><div class="td" style="font-size:13px">bogeun@example.com</div></div><span class="muted" style="font-size:20px">›</span></div>
<div class="sech" style="margin-top:20px"><h3 class="h">앱 설정</h3></div>
<div class="g" style="padding:4px 16px">
 <div class="row" style="min-height:64px;gap:12px"><div class="sp"><div style="font-size:15px;font-weight:700">알림 받기</div><div class="td" style="font-size:13px">친구, 모임, 정산 기기 알림 설정</div></div><div class="tog"><i></i></div></div>
</div>
<div class="g" style="padding:14px 16px 16px;margin-top:10px">
 <div style="font-size:15px;font-weight:700">화면 테마</div>
 <div class="td" style="font-size:13px;margin:3px 0 14px">누르면 바로 바뀌어요. 이 휴대폰에만 저장돼요.</div>
 <div class="row" style="gap:10px;align-items:stretch">{cards}</div>
</div>
<div style="height:16px"></div>
<button class="sec2">로그아웃</button>
<div class="faint" style="font-size:12px;text-align:center;margin-top:12px">모여Go 1.0.0</div>
</div>{nav('')}</div>"""


def auth_shell(title, desc, card, below, blobkey='login'):
    return f"""<div class="phone">{blobs(blobkey)}<div class="scr">{sb()}
<div class="top row"><div class="av" style="font-size:28px;font-weight:300;justify-content:flex-start">‹</div><div class="sp"></div></div>
<div style="padding:8px 4px 0"><div class="h" style="font-size:24px">{title}</div><div class="muted" style="font-size:15px;line-height:1.55;margin-top:8px">{desc}</div></div>
<div class="g blur" style="padding:20px 18px 18px;margin-top:18px">{card}</div>
{below}
</div></div>"""

def lnk(t, pre="", disabled=False):
    col = "color:var(--faint)" if disabled else ""
    return f'<div style="min-height:48px;display:flex;align-items:center;justify-content:center;font-size:14px"><span class="muted">{pre}</span><span class="link" style="{col}">{t}</span></div>'

def reset_email():
    card = """<div class="lbl">이메일</div><div class="fld" style="margin-bottom:18px">bogeun@naver.com</div>
<button class="btn">인증번호 받기</button>"""
    return auth_shell("비밀번호 찾기", "가입한 이메일을 적어 주세요.<br>새 비밀번호를 정할 수 있는 6자리 인증번호를 보내 드려요.", card, lnk("로그인으로 돌아가기"))

def reset_code(err=False):
    edge = "border:2px solid var(--danger)" if err else "border:2px solid var(--teal)"
    msg = ('<div class="row" style="gap:6px;margin:8px 2px 0;font-size:13px;color:var(--danger);font-weight:700"><span style="width:18px;height:18px;border-radius:50%;border:1.6px solid var(--danger);display:inline-flex;align-items:center;justify-content:center;font-size:11px">!</span>번호가 맞지 않거나 시간이 지났어요. 다시 받아 주세요.</div>' if err else "")
    timer = ('<span style="color:var(--danger);font-weight:800">시간이 끝났어요</span>' if err else '남은 시간 <b class="num" style="color:var(--ink)">2:41</b>')
    card = f"""<div class="row" style="margin:0 2px 10px"><span class="chip cN">bogeun@naver.com</span><div class="sp"></div><span style="font-size:13px" class="muted">{timer}</span></div>
<div class="lbl">인증번호</div><div class="fld num" style="{edge};font-size:24px;font-weight:800;letter-spacing:10px;justify-content:center">{'482915' if err else '4829<span style="opacity:.35">__</span>'}</div>{msg}
<button class="btn" style="margin-top:18px;{'background:var(--disBg);color:var(--disText);box-shadow:none' if err else ''}">확인</button>"""
    below = (lnk("인증번호 다시 받기") if err else lnk("인증번호 다시 받기 0:42", disabled=True)) + lnk("수정하기", "이메일을 잘못 입력했나요?&nbsp;") + lnk("로그인으로 돌아가기")
    desc = "입력한 주소로 가입된 계정이 있으면 6자리 인증번호를 보냈어요. 메일함과 스팸함을 확인해 주세요."
    return auth_shell("인증번호 입력", desc, card, below)

def reset_pw():
    def req(t, ok):
        ic = ('<span style="width:20px;height:20px;border-radius:50%;background:var(--chipG);color:var(--chipGT);display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:900">✓</span>' if ok
              else '<span style="width:20px;height:20px;border-radius:50%;border:1.6px solid var(--faint);display:inline-block"></span>')
        return f'<div class="row" style="gap:8px;min-height:26px;font-size:13px;font-weight:700;color:{"var(--chipGT)" if ok else "var(--muted)"}">{ic}{t}{" 완료" if ok else ""}</div>'
    eye = '<span class="sp"></span><span class="muted" style="font-size:13px;font-weight:700;min-width:44px;text-align:right">보기</span>'
    card = f"""<div class="lbl">새 비밀번호</div><div class="fld" style="letter-spacing:3px;border:2px solid var(--teal)">••••••••••{eye}</div>
<div style="margin:10px 4px 14px">{req('8자 이상', True)}{req('영문 대문자 포함', True)}{req('특수문자 포함', False)}</div>
<div class="lbl">비밀번호 확인</div><div class="fld" style="letter-spacing:3px;border:2px solid var(--danger)">•••••••{eye}</div>
<div class="row" style="gap:6px;margin:8px 2px 0;font-size:13px;color:var(--danger);font-weight:700"><span style="width:18px;height:18px;border-radius:50%;border:1.6px solid var(--danger);display:inline-flex;align-items:center;justify-content:center;font-size:11px">!</span>비밀번호 확인이 일치하지 않아요.</div>
<button class="btn" style="margin-top:18px;background:var(--disBg);color:var(--disText);box-shadow:none">비밀번호 바꾸기</button>"""
    return auth_shell("새 비밀번호", "앞으로 로그인할 때 쓸 비밀번호를 정해 주세요.", card, lnk("그만두고 로그인으로"))

def home_toast(u):
    h = home(u)
    toast = '<div class="blur" style="position:absolute;left:50%;transform:translateX(-50%);bottom:102px;height:48px;border-radius:24px;padding:0 20px;display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;border:1px solid var(--edge);box-shadow:var(--shadow);background:var(--glass2);white-space:nowrap"><span style="color:var(--chipGT)">✓</span>비밀번호를 바꿨어요</div>'
    i = h.rfind("</div>")
    return h[:i] + toast + h[i:]

def reset_page(k):
    t = TOKENS[k]
    page_bg = "#0d0c1c" if t["isDark"] else "#dcecf4"
    capc = "rgba(255,255,255,.7)" if t["isDark"] else "#4a4a4a"
    cols = [(login(), "0 로그인 · 비밀번호 칸 아래 링크"), (reset_email(), "1 이메일 입력"), (reset_code(), "2 인증번호 입력 (타이머)"),
            (reset_code(True), "2' 틀림·만료"), (reset_pw(), "3 새 비밀번호 (조건·불일치)"), (home_toast(k), "4 완료 → 홈 + 토스트")]
    body = "".join(f'<div class="col">{h}<div class="cap">{c}</div></div>' for h, c in cols)
    return f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>모여Go 비밀번호 찾기 {k}</title>
<style>:root{{--page:{page_bg};--capc:{capc};{css_vars(t)}}}{BASE_CSS}</style></head><body><div class="stage">{body}</div></body></html>"""

def page(k):
    t = TOKENS[k]
    page_bg = "#0d0c1c" if t["isDark"] else ("#dcecf4" if k == "C" else "#efe8da")
    capc = "rgba(255,255,255,.7)" if t["isDark"] else "#4a4a4a"
    return f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>모여Go 테마 {k} {t['name']}</title><style>:root{{--page:{page_bg};--capc:{capc};{css_vars(t)}}}{BASE_CSS}</style></head><body>
<div class="stage"><div class="col">{login()}<div class="cap">로그인 (카드 흐림)</div></div><div class="col">{home(k)}<div class="cap">홈 · 대표 여행 유리 카드</div></div><div class="col">{detail()}<div class="cap">여행 상세 + 정산 결과</div></div><div class="col">{settings(k)}<div class="cap">내 계정 · 화면 테마 선택</div></div></div>
</body></html>"""

if __name__ == "__main__":
    OUT = pathlib.Path(sys.argv[1])
    for k in ORDER:
        (OUT / f"{k}.html").write_text(page(k), encoding="utf-8")
    secs = "".join(f'<section><h2>{k}. {TOKENS[k]["name"]}{" (기본)" if TOKENS[k]["default"] else ""}</h2><p>{DESC[k]}</p><iframe src="{k}.html" title="{TOKENS[k]["name"]}"></iframe></section>' for k in ORDER)
    idx = f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>모여Go 화면 테마 3종</title>
<style>body{{margin:0;background:#f2f2f4;font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#1d1d22}}
header{{padding:28px 36px 4px}}h1{{font-size:24px;margin:0 0 6px}}header p{{margin:0;color:#555;font-size:14px}}
section{{padding:22px 36px 8px}}h2{{font-size:20px;margin:0 0 6px}}section p{{margin:0 0 12px;color:#444;font-size:14px;line-height:1.6;max-width:1100px}}
iframe{{width:100%;max-width:1760px;height:960px;border:0;border-radius:18px;display:block;box-shadow:0 6px 24px rgba(0,0,0,.08)}}</style></head><body>
<header><h1>모여Go 화면 테마 3종 (설정에서 선택)</h1><p>처음엔 C 맑은 바다로 시작하고, 내 계정 › 앱 설정 › 화면 테마에서 바꿀 수 있습니다. 흐림은 로그인 카드·하단 탭·창(모달)에만 쓰고, 나머지 카드는 흐림 없이도 읽히는 반투명 유리입니다.</p></header>
{secs}</body></html>"""
    (OUT / "index.html").write_text(idx, encoding="utf-8")
    for k in ("C", "A"):
        (OUT / f"reset_{k}.html").write_text(reset_page(k), encoding="utf-8")
    print("ok")
