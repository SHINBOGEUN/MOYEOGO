# WCAG 대비 계산: 유리색을 배경 이미지의 가장 밝은/어두운 지점(바탕 3색 + 색덩어리 정점)에 겹친 최악값.
# 실행: python contrast.py  → 표(markdown) 출력, 실패가 있으면 종료코드 1
import re, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from tokens import TOKENS, ORDER

def parse(c):
    c = c.strip()
    if c.startswith("#"):
        h = c[1:]
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1.0)
    r, g, b, a = [float(x) for x in re.findall(r"[\d.]+", c)]
    return (r, g, b, a)

def over(top, under):
    r, g, b, a = parse(top) if isinstance(top, str) else top
    R, G, B, _ = parse(under) if isinstance(under, str) else under
    return (r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1.0)

def lum(c):
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b, _ = c
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)

def ratio(fg, bg):
    a, b = lum(fg), lum(bg)
    return (max(a, b) + 0.05) / (min(a, b) + 0.05)

def worst(fg, bgs):
    return min(ratio(over(fg, b) if parse(fg)[3] < 1 else parse(fg), b) for b in bgs)

BG_FILES = {k: pathlib.Path(__file__).parent / ("이미지v3" if k == "A" else "이미지v2") / f"bg-{k}.jpg" for k in "ABC"}  # A = 밤 글래스(261216)
HEAD_BAND = 0.22

def _pixels(k):
    f = BG_FILES[k]
    if not f.exists():
        return None
    from PIL import Image
    im = Image.open(f).convert("RGB").resize((108, 234))
    return [im.getpixel((x, y)) + (1.0,) for y in range(234) for x in range(108)], 234

def real_extremes(k):
    px = _pixels(k)
    if not px:
        return []
    pts = px[0]
    return [min(pts, key=lum), max(pts, key=lum)]

def real_bare_checks(k, t):
    """맨 배경 위 글자: 전 영역 ink 4.5, 위 머리 띠 muted 4.5 (실제 그림 픽셀 최악값)"""
    px = _pixels(k)
    if not px:
        return []
    pts, h = px
    head = pts[: int(h * HEAD_BAND) * 108]
    if k == "A":  # 밤 글래스: 맨 배경 글자는 머리 띠 왼쪽 60%(제목·로고)만 허용. 나머지 글자는 전부 판/알약 위
        head = [p for i, p in enumerate(head) if (i % 108) < 65]
        return [("실제 배경 그림: ink / 머리 띠 왼쪽 60%(A)", min(ratio(parse(t["ink"]), p) for p in head), 4.5),
                ("실제 배경 그림: muted / 머리 띠 왼쪽 60%(A)", min(ratio(parse(t["muted"]), p) for p in head), 4.5)]
    return [("실제 배경 그림: ink / 전 영역", min(ratio(parse(t["ink"]), p) for p in pts), 4.5),
            ("실제 배경 그림: muted / 위 머리 띠", min(ratio(parse(t["muted"]), p) for p in head), 4.5)]

def run():
    fails, out = 0, []
    for k in ORDER:
        t = TOKENS[k]
        mid = t["bgBase"][1]
        bg = [parse(c) for c in t["bgBase"]] + [over(b[:3] + (t["blobAlpha"],), mid) for b in [parse(x) for x in t["blobs"]]]
        bg += real_extremes(k)  # 실제 배경 그림의 가장 밝은/어두운 픽셀(있으면)
        card = [over(t["glass"], b) for b in bg]
        cardBlur = [over(t["glassOnBlur"], b) for b in bg]
        strong = [over(t["glassStrong"], b) for b in bg]
        field = [over(t["fieldBg"], c) for c in card]
        solid = lambda c: [parse(c)]
        r_, g_, b_, a_ = parse(t["buttonSheen"]); halfSheen = (r_, g_, b_, a_ * 0.5)  # 글자 줄(높이 중간)의 광택 = 절반
        bare = [parse(c) for c in t["bgBase"]] if k == "A" else bg  # A: 맨 배경 글자는 구슬 없는 자리만(실제 픽셀 검사 별도)
        cardV2 = [over(t["glassV2"], b) for b in bg]
        cardV2 = cardV2 + [over(t["sheenTop"], c) for c in cardV2]
        btnP = [over(halfSheen, over(t["primaryGlass"], c)) for c in cardV2] + [over(t["primaryGlass"], c) for c in cardV2]
        btnS = [over(halfSheen, over(t["successGlass"], c)) for c in cardV2] + [over(t["successGlass"], c) for c in cardV2]
        btnSec = [over(t["secondaryGlass"], c) for c in cardV2]
        mapTiles = [parse("#FFFFFF"), parse("#F2EFE9"), parse("#AADAFF"), parse("#C8E6C9")]  # 밝은 기본 지도: 흰 길·바탕·물·공원
        mapCard = [over(t["glassStrong"], m) for m in mapTiles]
        photoScrim = [over("rgba(0,0,0,0.55)", parse("#FFFFFF")), over("rgba(0,0,0,0.55)", parse("#FFF3D6"))]
        on = lambda tok, base: [over(t[tok], c) for c in base]
        pairs = [
         ("본문 ink / 카드", "ink", card, 4.5), ("보조 muted / 카드", "muted", card, 4.5), ("메타 faint / 카드", "faint", card, 4.5),
         ("링크 link / 카드", "link", card, 4.5),
         ("본문 ink / 흐림 카드(최악)", "ink", cardBlur, 4.5), ("보조 muted / 흐림 카드(최악)", "muted", cardBlur, 4.5),
         ("보조 muted / 모달·탭", "muted", strong, 4.5), ("제목 ink / 맨 배경(큰 글자)", "ink", bare, 3.0),
         ("입력 글자 ink / 입력칸", "ink", field, 4.5), ("placeholder / 입력칸", "placeholder", field, 4.5),
         ("입력 테두리 fieldEdge / 카드", "fieldEdge", card, 3.0), ("보조버튼 테두리 / 카드", "secondaryEdge", card, 3.0),
         ("onPrimary / primary", "onPrimary", solid(t["primary"]), 4.5), ("onPrimary / 눌림", "onPrimary", solid(t["primaryPressed"]), 4.5),
         ("onSuccess / success(정산 완료)", "onSuccess", solid(t["success"]), 4.5), ("onDanger / danger", "onDanger", solid(t["danger"]), 4.5),
         ("보조버튼 글자 / 보조버튼", "secondaryText", on("secondaryBg", card), 4.5),
         ("비활성 글자 / 비활성 바탕", "disabledText", on("disabledBg", card), 3.0),
         ("오류 글자 dangerText / 카드", "dangerText", card, 4.5),
         ("칩 진행중", "primaryPaleText", on("primaryPale", card), 4.5), ("칩 정산완료", "successText", on("successPale", card), 4.5),
         ("칩 정산대기", "warnText", on("warnPale", card), 4.5), ("칩 예정", "neutralText", on("neutralPale", card), 4.5),
         ("탭 아이콘 navIcon / 탭바", "navIcon", strong, 3.0), ("탭 선택 링 / 탭바", "navSelectedRing", strong, 3.0),
         ("토글 켜짐 / 카드", "toggleOn", card, 3.0), ("토글 꺼짐 트랙 / 카드", "toggleOff", card, 3.0),
         ("primary 버튼 면 / 카드", "primary", card, 3.0),
         ("링크 link / 흐림 카드(최악)", "link", cardBlur, 4.5), ("메타 faint / 흐림 카드(최악)", "faint", cardBlur, 4.5),
         ("오류 dangerText / 흐림 카드(최악)", "dangerText", cardBlur, 4.5), ("successText / 흐림 카드(최악)", "successText", cardBlur, 4.5),
         ("링크 link / 모달·탭", "link", strong, 4.5), ("오류 dangerText / 모달·탭", "dangerText", strong, 4.5),
         ("successText / 모달·탭", "successText", strong, 4.5), ("메타 faint / 모달·탭", "faint", strong, 4.5),
         ("칩 진행중 / 흐림 카드", "primaryPaleText", on("primaryPale", cardBlur), 4.5),
         ("내 송금 줄 ink / primaryPale", "ink", on("primaryPale", card), 4.5),
         ("ink / 지도 위 카드(밝은 지도)", "ink", mapCard, 4.5), ("muted / 지도 위 카드(밝은 지도)", "muted", mapCard, 4.5),
         ("링크 / 지도 위 카드", "link", mapCard, 4.5),
         ("흰 글자 / 사진 위 검정55%(흰 사진)", "#FFFFFF", photoScrim, 4.5),
         ("onDanger / danger 눌림", "onDanger", solid(t["dangerPressed"]), 4.5),
         # v2 리퀴드 글래스: 더 투명한 카드 + 위쪽 광택(sheen)까지 겹친 최악값, 색 유리 버튼
         ("v2 본문 ink / 카드(광택 포함)", "ink", cardV2, 4.5), ("v2 보조 muted / 카드(광택 포함)", "muted", cardV2, 4.5),
         ("v2 메타 faint / 카드(광택 포함)", "faint", cardV2, 4.5), ("v2 링크 / 카드(광택 포함)", "link", cardV2, 4.5),
         ("v2 칩 진행중 / 카드", "primaryPaleText", on("primaryPale", cardV2), 4.5), ("v2 칩 정산완료 / 카드", "successText", on("successPale", cardV2), 4.5),
         ("v2 칩 정산대기 / 카드", "warnText", on("warnPale", cardV2), 4.5),
         ("v2 onPrimary / 색 유리 버튼(글자 줄 광택)", "onPrimary", btnP, 4.5), ("v2 onSuccess / 정산 유리 버튼", "onSuccess", btnS, 4.5),
         ("v2 보조 유리 버튼 글자", "secondaryText", btnSec, 4.5)] + ([] if k == "A" else [("v2 색 유리 버튼 면 / 카드", "primaryGlass", cardV2, 3.0)]) + [  # A: 그라데이션 알약은 글자 라벨로 식별(1.4.11 면 대비 불요)
         ("v2 맨 배경 위 ink(큰 글자)", "ink", bare, 3.0),
         ("v2 비활성 탭(지도) disabledText / 탭 렌즈", "disabledText", [over(t["glassOnBlur"], b) for b in bg], 3.0),
         ("v2 유리 효과 줄이기: muted / glassStrong", "muted", strong, 4.5),
        ]
        out.append(f"\n### {k} {t['name']}\n\n| 쌍 | 최저 대비 | 기준 | 결과 |\n|---|---|---|---|")
        for label, r, need in real_bare_checks(k, t):
            ok = r >= need; fails += 0 if ok else 1
            out.append(f"| {label} | {r:.2f} | {need} | {'통과' if ok else '**실패**'} |")
        for label, tok, bases, need in pairs:
            r = worst(t.get(tok, tok), bases)
            ok = r >= need
            fails += 0 if ok else 1
            out.append(f"| {label} | {r:.2f} | {need} | {'통과' if ok else '**실패**'} |")
    print("\n".join(out))
    return fails

if __name__ == "__main__":
    f = run()
    print(f"\n실패 {f}건")
    sys.exit(1 if f else 0)
