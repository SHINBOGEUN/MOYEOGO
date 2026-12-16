# 모여Go 글래스 테마 토큰 정본 (design, 261216). themes.ts 작성 시 이 값을 그대로 옮긴다.
# 유리값 glass/glassStrong = "흐림 없음" 기준(정본). glassOnBlur = BlurView 위에 겹치는 색(흐림이 실제로 켜진 곳만).

TOKENS = {
 "C": dict(
  id="C", name="맑은 바다", isDark=False, statusBar="dark", default=True,
  pageBg="#E8F4FA",
  bgBase=["#EAF6FB", "#E3F0FB", "#EEF8F3"], blobs=["#4FD1DF", "#7AA6FF", "#8FE6BD", "#FF9D7E"], blobAlpha=0.8,
  glass="rgba(255,255,255,0.70)", glassOnBlur="rgba(255,255,255,0.55)", glassStrong="rgba(255,255,255,0.82)",
  blurTint="light", blurIntensity=50,
  glassEdge="rgba(255,255,255,0.85)", glassEdgeInner="rgba(15,42,58,0.06)", shadow="rgba(30,80,120,0.14)",
  ink="#0F2A3A", muted="#35525F", faint="#3F5A68", link="#085E67",
  headingFamily="sans", headingWeight="800",
  primary="#0E7C86", primaryPressed="#0A5F67", onPrimary="#FFFFFF", primaryPale="#D3ECEF", primaryPaleText="#0A5D65",
  secondaryBg="rgba(255,255,255,0.78)", secondaryEdge="#5F7D8A", secondaryText="#0F2A3A", secondaryPressed="rgba(255,255,255,0.95)",
  success="#24734F", successPressed="#1B5A3D", onSuccess="#FFFFFF", successPale="#DCEEE3", successText="#1B5E3E",
  danger="#B3261E", dangerPressed="#8E1E18", onDanger="#FFFFFF", dangerPale="#F8E1DE", dangerText="#A3221B",
  disabledBg="#D5E2E8", disabledText="#56707C",
  warnPale="#F8E6D6", warnText="#8A4612", neutralPale="rgba(15,42,58,0.07)", neutralText="#2D4653",
  fieldBg="rgba(255,255,255,0.80)", fieldEdge="#5F7D8A", placeholder="#56707C", focusEdge="#0E7C86",
  line="rgba(15,42,58,0.12)", navIcon="#2F6670", navSelectedRing="#0E7C86", navSelectedDot="#E0603F",
  accentTeal="#0E7C86", accentRust="#E0603F", scrim="rgba(10,30,45,0.45)", skeleton="rgba(15,42,58,0.08)",
  toggleOff="#5F7D8A", toggleOn="#0E7C86", knob="#FFFFFF",
 ),
 "A": dict(
  id="A", name="밤 글래스", isDark=True, statusBar="light", default=False,
  pageBg="#1A1446",
  bgBase=["#14103A", "#22164E", "#2C185C"], blobs=["#FF5C96", "#FFA046", "#FFC846", "#FF6E8C"], blobAlpha=1.0,
  glass="rgba(30,22,70,0.70)", glassOnBlur="rgba(30,22,70,0.64)", glassStrong="rgba(24,18,56,0.90)",
  blurTint="dark", blurIntensity=60,
  glassEdge="rgba(255,255,255,0.28)", glassEdgeInner="rgba(255,255,255,0.06)", shadow="rgba(0,0,0,0.35)",
  ink="#FFFFFF", muted="#ECE7F8", faint="#E2DBF2", link="#FFE08F",
  headingFamily="sans", headingWeight="700",
  primary="#FF8A5C", primaryPressed="#F06A48", onPrimary="#2A1030", primaryPale="rgba(255,110,140,0.16)", primaryPaleText="#FFE2DC",
  secondaryBg="rgba(255,255,255,0.10)", secondaryEdge="#A99FCD", secondaryText="#F6F3FB", secondaryPressed="rgba(255,255,255,0.18)",
  success="#4CC38F", successPressed="#3BAA7A", onSuccess="#0E2A1D", successPale="rgba(76,195,143,0.12)", successText="#C6F7E0",
  danger="#FF6B9A", dangerPressed="#F04F84", onDanger="#2A0A18", dangerPale="rgba(255,107,154,0.18)", dangerText="#FFCADB",
  disabledBg="rgba(255,255,255,0.10)", disabledText="#C9C1DE",
  warnPale="rgba(255,177,92,0.10)", warnText="#FFE8C8", neutralPale="rgba(255,255,255,0.12)", neutralText="#E9E4F7",
  fieldBg="rgba(255,255,255,0.07)", fieldEdge="#A99FCD", placeholder="#DED7EF", focusEdge="#FFB547",
  line="rgba(255,255,255,0.14)", navIcon="#D8D0F0", navSelectedRing="#FFB547", navSelectedDot="#FF5E8E",
  accentTeal="#FFB547", accentRust="#FFC6E0", scrim="rgba(5,4,15,0.60)", skeleton="rgba(255,255,255,0.10)",
  primaryGradient=["#FFB547", "#FF5E8E"], accentPink="#FFC6E0", accentYellow="#FFD36B", titleTracking=1.2, bodyWeight="500",
  toggleOff="#A99FCD", toggleOn="#FF7A6A", knob="#FFFFFF",
 ),
 "B": dict(
  id="B", name="종이 위 유리", isDark=False, statusBar="dark", default=False,
  pageBg="#F6F2E8",
  bgBase=["#F8F3E8", "#F3ECDD", "#EFE5D3"], blobs=["#EFB79A", "#BFD9C9", "#E8D2A6", "#F2A98C"], blobAlpha=0.7,
  glass="rgba(255,252,245,0.72)", glassOnBlur="rgba(255,252,245,0.62)", glassStrong="rgba(255,252,245,0.86)",
  blurTint="light", blurIntensity=40,
  glassEdge="rgba(255,255,255,0.90)", glassEdgeInner="rgba(32,34,31,0.07)", shadow="rgba(120,90,50,0.12)",
  ink="#20221F", muted="#5B554B", faint="#5D564B", link="#8F3526",
  headingFamily="serif", headingWeight="700",
  primary="#B84731", primaryPressed="#8F3526", onPrimary="#FFFFFF", primaryPale="#F5E1D8", primaryPaleText="#8F3526",
  secondaryBg="rgba(255,255,255,0.75)", secondaryEdge="#7E7668", secondaryText="#20221F", secondaryPressed="rgba(255,255,255,0.95)",
  success="#24734F", successPressed="#1B5A3D", onSuccess="#FFFFFF", successPale="#E1EDE3", successText="#1F5A3F",
  danger="#B3261E", dangerPressed="#8E1E18", onDanger="#FFFFFF", dangerPale="#F9E3E0", dangerText="#A3221B",
  disabledBg="#E6DFD3", disabledText="#6B6458",
  warnPale="#F6E7D2", warnText="#7F4F1D", neutralPale="rgba(32,34,31,0.06)", neutralText="#4A453D",
  fieldBg="rgba(255,255,255,0.75)", fieldEdge="#7E7668", placeholder="#6B6458", focusEdge="#2F7F7A",
  line="rgba(32,34,31,0.11)", navIcon="#527B7D", navSelectedRing="#2F7F7A", navSelectedDot="#B84731",
  accentTeal="#2F7F7A", accentRust="#B84731", scrim="rgba(32,34,31,0.40)", skeleton="rgba(32,34,31,0.07)",
  toggleOff="#7E7668", toggleOn="#B84731", knob="#FFFFFF",
 ),
}
ORDER = ["C", "A", "B"]  # 설정 카드 순서: 기본(C) 먼저

# ---- 리퀴드 글래스 v2 (261216) — 세 테마 같은 키. 구성안: ../리퀴드글래스_v2_구성안.md
# glassV2: 목록 카드 바탕(더 투명). 읽힘은 배경 이미지가 이미 흐린 색 덩어리라서 + 아래 대비 검사로 보장.
# rimTop/rimBottom: 테두리 그라데이션(위·왼쪽 밝게 → 아래 어둡게) = 빛 반사 가장자리.
# sheenTop/sheenBottom: 카드 안쪽 위→아래 광택 그라데이션. specular: 위 가장자리 안쪽 1px 하이라이트 선.
# primaryGlass/secondaryGlass: 색 유리 버튼(단색 대신). shadowDeep/shadowContact: 떠 있는 깊이 그림자 2겹.
V2 = {
 "C": dict(glassV2="rgba(255,255,255,0.52)", glassBarV2="rgba(255,255,255,0.60)",
           rimTop="rgba(255,255,255,0.95)", rimBottom="rgba(255,255,255,0.20)",
           sheenTop="rgba(255,255,255,0.50)", sheenBottom="rgba(255,255,255,0.00)", specular="rgba(255,255,255,0.90)",
           primaryGlass="rgba(11,104,113,0.94)", buttonSheen="rgba(255,255,255,0.16)", secondaryGlass="rgba(255,255,255,0.40)", successGlass="rgba(29,96,66,0.94)",
           shadowDeep="rgba(20,70,110,0.20)", shadowContact="rgba(20,70,110,0.12)"),
 "A": dict(glassV2="rgba(30,22,70,0.66)", glassBarV2="rgba(30,22,70,0.60)",
           rimTop="rgba(255,255,255,0.34)", rimBottom="rgba(255,255,255,0.06)",
           sheenTop="rgba(255,255,255,0.05)", sheenBottom="rgba(255,255,255,0.00)", specular="rgba(255,255,255,0.40)",
           primaryGlass="rgba(255,138,102,0.92)", buttonSheen="rgba(255,255,255,0.14)", secondaryGlass="rgba(255,255,255,0.08)", successGlass="rgba(76,195,143,0.92)",
           shadowDeep="rgba(0,0,0,0.45)", shadowContact="rgba(0,0,0,0.30)"),
 "B": dict(glassV2="rgba(255,252,245,0.55)", glassBarV2="rgba(255,252,245,0.64)",
           rimTop="rgba(255,255,255,0.95)", rimBottom="rgba(255,255,255,0.25)",
           sheenTop="rgba(255,255,255,0.45)", sheenBottom="rgba(255,255,255,0.00)", specular="rgba(255,255,255,0.90)",
           primaryGlass="rgba(160,60,41,0.94)", buttonSheen="rgba(255,255,255,0.16)", secondaryGlass="rgba(255,255,255,0.42)", successGlass="rgba(29,96,66,0.94)",
           shadowDeep="rgba(110,80,40,0.18)", shadowContact="rgba(110,80,40,0.10)"),
}
for _k, _v in V2.items():
    TOKENS[_k].update(_v)
