# 결제 잊음 방지 1단계 시안 (design 261217). 글래스 v4d 판 + v4e 버튼, C 테마(+A 확인 1장), 390×844 프레임 9장.
# 실행: python gen_payment_reminder.py → v4시안/payment_reminder_sheet.png
import pathlib, subprocess
HERE = pathlib.Path(__file__).parent
OUT = HERE / "v4시안"; IMG = (HERE / "이미지v3").as_posix()
CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe"

TH = {
 "C": dict(veil="rgba(255,255,255,.10)", plain="linear-gradient(180deg,#EAF4F6,#DCEBEF)", ink="#0F2A3A", muted="#1E3A48",
           bed="rgba(255,255,255,.46)", edge="rgba(255,255,255,.20)", row="rgba(255,255,255,.30)",
           pri=(6, 74, 81), pe=.26, pc=.80, pt="#FFFFFF", sec=(255, 255, 255), se=.12, sc=.42, st="#0F2A3A",
           rim=.60, sheen=.28, shadow="rgba(10,40,60,.20)", sel="rgba(10,93,101,.14)", selT="#0A5D65", tog="#0A5D65"),
 "A": dict(veil="rgba(10,12,22,.30)", plain="linear-gradient(180deg,#151827,#0C0E18)", ink="#F2F3F8", muted="#E4E7F0",
           bed="rgba(16,18,32,.59)", edge="rgba(16,18,32,.26)", row="rgba(16,18,32,.30)",
           pri=(242, 193, 78), pe=.26, pc=.62, pt="#1A1405", sec=(16, 18, 32), se=.10, sc=.52, st="#FFFFFF",
           rim=.32, sheen=.14, shadow="rgba(0,0,0,.40)", sel="rgba(242,193,78,.18)", selT="#FFF0C8", tog="#C99A2E"),
}
rgba = lambda c, a: f"rgba({c[0]},{c[1]},{c[2]},{a})"

def btn(d, tone, label, w="100%", h=48, extra=""):
    c, e, k, t = (d["pri"], d["pe"], d["pc"], d["pt"]) if tone == "pri" else (d["sec"], d["se"], d["sc"], d["st"])
    return (f'<div class="b" style="width:{w};height:{h}px;box-shadow:0 6px 16px {d["shadow"]};{extra}">'
            f'<i style="inset:0;background:linear-gradient(90deg,{rgba(c,e)} 0,{rgba(c,k)} 26%,{rgba(c,k)} 74%,{rgba(c,e)} 100%)"></i>'
            f'<i style="inset:0;background:linear-gradient(180deg,rgba(255,255,255,{d["sheen"]}) 0,rgba(255,255,255,0) 45%)"></i>'
            f'<i style="inset:0;border-radius:999px;border:1px solid rgba(255,255,255,{d["rim"]})"></i>'
            f'<span style="color:{t}">{label}</span></div>')

def card(d, inner, extra=""):
    return (f'<div class="card" style="background:{d["bed"]};box-shadow:inset 0 0 0 7px {d["edge"]},0 10px 26px {d["shadow"]};'
            f'color:{d["ink"]};{extra}">{inner}</div>')

def pill(d, text):  # 떠 있는 머리줄 알약(뒤로·제목)
    return (f'<div class="hdr"><div class="circ" style="background:{rgba(d["sec"], d["sc"])};color:{d["st"]}">‹</div>'
            f'<div class="tp" style="background:{rgba(d["sec"], d["sc"])};color:{d["st"]}">{text}</div></div>')

def field(d, label, value, ph=False, focus=False, tag=""):
    col = d["muted"] if ph else d["ink"]
    bd = f"2px solid {d['selT']}" if focus else "1px solid rgba(255,255,255,.55)"
    caret = f'<b class="caret" style="background:{d["selT"]}"></b>' if focus else ""
    return (f'<div class="fl" style="color:{d["ink"]}">{label}{tag}</div>'
            f'<div class="fd" style="background:{d["row"]};border:{bd};color:{col}">{caret}{value}</div>')

def chip(d, t, on=False):
    return (f'<span class="chip" style="background:{d["sel"] if on else d["row"]};color:{d["selT"] if on else d["ink"]};'
            f'{"border:1.5px solid " + d["selT"] if on else ""}">{t}</span>')

def frame(k, bg, body, cap, sheet="", dim=False):
    d = TH[k]
    back = f"linear-gradient({d['veil']},{d['veil']}),url(file:///{IMG}/{bg}) center/cover" if bg else d["plain"]
    shade = '<div class="dim"></div>' if dim else ""
    return (f'<div class="wrap"><div class="ph" style="background:{back}"><div class="sb" style="color:{d["ink"]}">21:04</div>'
            f'{body}{shade}{sheet}</div><div class="cap">{cap}</div></div>')

def sheet(d, inner):
    return (f'<div class="sh" style="background:{d["bed"]};box-shadow:inset 0 0 0 7px {d["edge"]};color:{d["ink"]}">'
            f'<div class="grab"></div><div class="shh"><b>결제 문자 붙여넣기</b><span class="x">×</span></div>{inner}</div>')

MSG = "[Web발신]<br>KB국민 승인 홍*동<br>12,000원 일시불<br>12/20 13:42 제주해녀식당<br>누적 1,284,300원"

def form_body(d, banner="", amount="", amount_tag="", title_focus=False):
    paste = btn(d, "sec", "결제 문자 붙여넣기", h=48)
    note = f'<div class="hint" style="color:{d["muted"]}">금액만 읽어요 · 문자는 저장하지 않아요</div>'
    f1 = field(d, "무엇을 결제했나요?", "예: 저녁 식사", ph=True, focus=title_focus)
    chips = '<div class="fl" style="color:' + d["ink"] + '">자주 쓰는 내역</div><div class="chips">' + "".join(chip(d, t) for t in ["식비", "카페", "숙소", "교통"]) + "</div>"
    f2 = field(d, "결제 금액", (amount + " 원") if amount else "금액 입력", ph=not amount, tag=amount_tag)
    return (pill(d, "지출 기록") + '<div class="pg">' + banner +
            f'<div class="h1" style="color:{d["ink"]}">지출을 기록해요</div>' + paste + note +
            card(d, f1 + chips + f2, "margin-top:12px") + "</div>")

def page():
    C, A = TH["C"], TH["A"]
    frames = []
    # 1 알림
    noti = (f'<div class="noti"><div class="nh"><span class="ic">G</span>모여Go · 지금</div>'
            f'<div class="nt">제주 우정여행 · 2일째</div><div class="nb">오늘 결제한 것 다 적었나요? 빠진 게 있으면 눌러서 바로 적어요.</div></div>'
            f'<div class="noti" style="opacity:.92"><div class="nh"><span class="ic">G</span>모여Go · 어제</div>'
            f'<div class="nt">제주 우정여행 · 마지막 날</div><div class="nb">여행 마지막 날이에요. 오늘 결제한 것 다 적었나요?</div></div>')
    frames.append(frame("C", "", '<div class="lock">' + noti + "</div>", "① 21:00 알림 (보통 날 / 마지막 날)"))
    # 2 알림으로 열린 지출 화면
    banner = card(C, f'<div class="bt">저녁 확인 · 2일째</div><div class="bd" style="color:{C["muted"]}">오늘 결제한 것 중 빠진 게 있으면 적어 주세요.</div>'
                  f'<div class="lk" style="color:{C["selT"]}">다 적었어요 ›</div>', "padding:14px 18px;margin-bottom:12px")
    frames.append(frame("C", "cover-1.jpg", form_body(C, banner), "② 알림을 누르면: 그 여행의 지출 입력 + 저녁 확인 띠"))
    # 3 시트 비어 있음 (iOS 안내 포함)
    s3 = sheet(C, f'<div class="sd" style="color:{C["muted"]}">카드·은행 결제 문자를 넣으면 금액만 읽어요. 문자는 이 폰 밖으로 나가지 않고, 닫으면 지워져요.</div>'
               + btn(C, "sec", "클립보드에서 붙여넣기", h=48) +
               f'<div class="ta" style="background:{C["row"]};color:{C["muted"]}">여기에 직접 붙여넣어도 돼요</div>'
               f'<div class="ios" style="color:{C["muted"]}"><span class="ii">i</span>아이폰에서는 결제 자동 감지가 지원되지 않아요. 결제 문자 붙여넣기와 저녁 알림을 써 주세요.</div>')
    frames.append(frame("C", "cover-1.jpg", form_body(C), "③ 붙여넣기 시트 (아이폰 안내 = iOS에서만)", s3, dim=True))
    # 4 금액 찾음 → 확인
    def confirm(d, replace=False):
        q = "입력 중인 금액을 바꿀까요?" if replace else "이 결제를 지출에 추가할까요?"
        btns = (btn(d, "sec", "그대로 두기" if replace else "무시", w="38%") + btn(d, "pri", "바꾸기" if replace else "추가", w="58%"))
        return sheet(d, f'<div class="ta sm" style="background:{d["row"]};color:{d["muted"]}">{MSG}</div>'
                     f'<div class="cf"><div class="q">{q}</div><div class="amt">12,000<small>원</small></div>'
                     f'<div class="sd" style="color:{d["muted"]};text-align:center">{"지금 적힌 34,000원 → 12,000원" if replace else "개인 결제라면 무시해 주세요."}</div></div>'
                     f'<div class="row2">{btns}</div>')
    frames.append(frame("C", "cover-1.jpg", form_body(C), "④ 금액 찾음 → 확인 (자동 저장 없음)", confirm(C), dim=True))
    # 5 실패
    s5 = sheet(C, f'<div class="ta sm" style="background:{C["row"]};color:{C["muted"]}">[해외결제] USD 23.50 승인<br>LOTTE DUTY FREE</div>'
               f'<div class="cf"><div class="q">금액을 찾지 못했어요</div><div class="sd" style="color:{C["muted"]};text-align:center">원화 결제 금액이 없는 문자예요. 직접 입력해 주세요.</div></div>'
               f'<div class="row2">{btn(C, "sec", "다시 붙여넣기", w="44%")}{btn(C, "pri", "직접 입력", w="52%")}</div>')
    frames.append(frame("C", "cover-1.jpg", form_body(C), "⑤ 읽기 실패 (빈 칸·해외 통화·숫자 없음)", s5, dim=True))
    # 6 취소 문자
    s6 = sheet(C, f'<div class="ta sm" style="background:{C["row"]};color:{C["muted"]}">[Web발신]<br>KB국민 승인취소 홍*동<br>12,000원</div>'
               f'<div class="cf"><div class="q">취소 문자예요</div><div class="sd" style="color:{C["muted"]};text-align:center">취소된 결제는 추가하지 않아요. 이미 적었다면 지출 목록에서 지워 주세요.</div></div>'
               f'<div class="row2">{btn(C, "sec", "다시 붙여넣기", w="44%")}{btn(C, "pri", "닫기", w="52%")}</div>')
    frames.append(frame("C", "cover-1.jpg", form_body(C), "⑥ 취소 문자", s6, dim=True))
    # 7 추가 후 입력 화면
    tag = f'<span class="tag" style="background:{C["sel"]};color:{C["selT"]}">문자에서 읽음</span>'
    frames.append(frame("C", "cover-1.jpg", form_body(C, amount="12,000", amount_tag=tag, title_focus=True)
                        + f'<div class="kb">키보드 (제목 칸에 커서)</div>', "⑦ [추가] 후: 금액만 채움, 제목 빈칸에 커서"))
    # 8 설정
    rem = (f'<div class="tr"><div><div class="rt">알림 받기</div><div class="rd" style="color:{C["muted"]}">친구, 모임, 정산 기기 알림 설정</div></div><span class="tg on" style="background:{C["tog"]}"><b></b></span></div>'
           f'<div class="dv"></div>'
           f'<div class="tr"><div><div class="rt">여행 중 저녁 결제 확인</div><div class="rd" style="color:{C["muted"]}">여행 기간 매일 정한 시각에 알려요</div></div></div>'
           f'<div class="fl" style="color:{C["ink"]}">받을 여행</div><div class="chips">{chip(C, "내가 총무인 여행 (기본)", True)}{chip(C, "모든 여행")}{chip(C, "끄기")}</div>'
           f'<div class="fl" style="color:{C["ink"]}">시각</div><div class="chips">{chip(C, "20시")}{chip(C, "21시", True)}{chip(C, "22시")}</div>'
           f'<div class="ios" style="color:{C["muted"]}"><span class="ii">i</span>아이폰에서는 결제 자동 감지가 지원되지 않아요. 결제 문자 붙여넣기와 저녁 알림을 써 주세요.</div>')
    set_body = (pill(C, "내 정보") + '<div class="pg"><div class="sec" style="color:' + C["ink"] + '">앱 설정</div>' + card(C, rem, "padding:16px 18px") + "</div>")
    frames.append(frame("C", "", set_body, "⑧ 설정 (배경 없음) — 받을 여행 3택 + 시각 3택"))
    # 9 A 테마 확인 + 금액 바꾸기
    frames.append(frame("A", "cover-3.jpg", form_body(A, amount="34,000"), "⑨ A 테마 · 이미 금액이 있을 때", confirm(A, True), dim=True))
    return f"""<!doctype html><meta charset=utf-8><style>
body{{margin:0;background:#1d1f24;font-family:'Malgun Gothic',sans-serif;display:grid;grid-template-columns:repeat(3,410px);gap:14px;padding:14px}}
.wrap{{width:410px}} .cap{{color:#e8e8e8;font:700 15px 'Malgun Gothic';padding:8px 4px}}
.ph{{width:390px;height:844px;border-radius:30px;position:relative;overflow:hidden;margin-left:10px}}
.sb{{position:absolute;top:10px;left:26px;font:700 13px sans-serif}}
.hdr{{position:absolute;top:40px;left:18px;display:flex;gap:10px}}
.circ{{width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:800 26px sans-serif;border:1px solid rgba(255,255,255,.6);backdrop-filter:blur(15px)}}
.tp{{height:40px;margin-top:2px;padding:0 18px;border-radius:999px;display:flex;align-items:center;font:800 16px 'Malgun Gothic';border:1px solid rgba(255,255,255,.6);backdrop-filter:blur(15px)}}
.pg{{position:absolute;top:100px;left:18px;right:18px}}
.h1{{font:800 22px 'Malgun Gothic';margin:4px 0 12px;text-shadow:0 0 8px rgba(255,255,255,.5)}}
.sec{{font:800 15px 'Malgun Gothic';margin:4px 0 8px}}
.card{{border-radius:22px;padding:16px;backdrop-filter:blur(15px);border:1px solid rgba(255,255,255,.55)}}
.bt{{font:800 15px 'Malgun Gothic'}} .bd{{font:600 13px 'Malgun Gothic';margin-top:3px}} .lk{{font:800 13px 'Malgun Gothic';margin-top:8px;text-align:right}}
.hint{{font:600 12px 'Malgun Gothic';margin:6px 4px 0;text-align:center}}
.fl{{font:700 13px 'Malgun Gothic';margin:12px 0 6px;display:flex;gap:8px;align-items:center}}
.fl:first-child{{margin-top:0}}
.fd{{height:52px;border-radius:14px;display:flex;align-items:center;padding:0 14px;font:700 15px 'Malgun Gothic';box-sizing:border-box;font-variant-numeric:tabular-nums}}
.caret{{display:inline-block;width:2px;height:20px;margin-right:4px}}
.chips{{display:flex;flex-wrap:wrap;gap:6px}}
.chip{{height:36px;padding:0 13px;border-radius:999px;display:inline-flex;align-items:center;font:700 13px 'Malgun Gothic';box-sizing:border-box}}
.tag{{font:800 12px 'Malgun Gothic';padding:3px 9px;border-radius:999px}}
.b{{position:relative;border-radius:999px;overflow:hidden;display:flex;align-items:center;justify-content:center;flex:none;box-sizing:border-box}}
.b>i{{position:absolute;display:block}} .b>span{{position:relative;font:800 15.6px 'Malgun Gothic'}}
.dim{{position:absolute;inset:0;background:rgba(0,0,0,.28)}}
.sh{{position:absolute;left:0;right:0;bottom:0;border-radius:28px 28px 0 0;padding:10px 20px 30px;backdrop-filter:blur(24px);border-top:1px solid rgba(255,255,255,.6)}}
.grab{{width:40px;height:4px;border-radius:2px;background:rgba(128,128,128,.5);margin:0 auto 10px}}
.shh{{display:flex;justify-content:space-between;align-items:center;font:800 17px 'Malgun Gothic';margin-bottom:8px}} .x{{font:400 26px sans-serif;width:44px;text-align:center}}
.sd{{font:600 13px 'Malgun Gothic';line-height:1.45;margin-bottom:12px}}
.ta{{min-height:110px;border-radius:14px;padding:12px 14px;margin-top:12px;font:600 14px 'Malgun Gothic';border:1px solid rgba(255,255,255,.55);box-sizing:border-box;line-height:1.45}}
.ta.sm{{min-height:0;font-size:13px;margin-top:4px;max-height:96px;overflow:hidden}}
.cf{{padding:16px 0 4px}} .q{{font:800 17px 'Malgun Gothic';text-align:center}}
.amt{{font:800 34px 'Malgun Gothic';text-align:center;margin:6px 0 4px;font-variant-numeric:tabular-nums}} .amt small{{font-size:18px;margin-left:2px}}
.row2{{display:flex;justify-content:space-between;margin-top:8px}}
.ios{{display:flex;gap:8px;font:600 12px 'Malgun Gothic';line-height:1.45;margin-top:14px}}
.ii{{flex:none;width:18px;height:18px;border-radius:50%;border:1.5px solid currentColor;font:800 11px sans-serif;display:flex;align-items:center;justify-content:center;margin-top:1px}}
.kb{{position:absolute;left:0;right:0;bottom:0;height:270px;background:rgba(235,238,242,.96);display:flex;align-items:center;justify-content:center;color:#667;font:700 14px 'Malgun Gothic'}}
.lock{{position:absolute;inset:0;background:linear-gradient(180deg,#2b3a4a,#14202c);padding:90px 12px}}
.noti{{background:rgba(245,247,250,.94);border-radius:22px;padding:14px 16px;margin-bottom:10px;color:#111}}
.nh{{font:700 12px 'Malgun Gothic';color:#555;display:flex;gap:6px;align-items:center}} .ic{{width:18px;height:18px;border-radius:5px;background:#0A5D65;color:#fff;font:800 11px sans-serif;display:flex;align-items:center;justify-content:center}}
.nt{{font:800 15px 'Malgun Gothic';margin-top:6px}} .nb{{font:500 14px 'Malgun Gothic';margin-top:2px;line-height:1.4}}
.tr{{display:flex;justify-content:space-between;align-items:center;min-height:56px}} .rt{{font:800 15px 'Malgun Gothic'}} .rd{{font:600 13px 'Malgun Gothic';margin-top:2px}}
.tg{{width:52px;height:32px;border-radius:16px;display:flex;align-items:center;padding:0 3px;box-sizing:border-box;justify-content:flex-end}} .tg b{{width:26px;height:26px;border-radius:50%;background:#fff}}
.dv{{height:1px;background:rgba(255,255,255,.6);margin:8px 0}}
</style>{''.join(frames)}"""

if __name__ == "__main__":
    h = OUT / "payment_reminder_sheet.html"; h.write_text(page(), encoding="utf-8")
    subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--allow-file-access-from-files", "--window-size=1286,2706",
                    f"--screenshot={(OUT / 'payment_reminder_sheet.png').as_posix()}", h.as_uri()], check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print("ok")
