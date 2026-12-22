// 글래스 v3 테마 3종 토큰. 정본: docs/02_디자인/글래스_시안/gen_v3.py `T`·`COMMON` (구성안 docs/02_디자인/글래스_v3_구성안.md §3).
// v4c 유리 토큰(veil·glass…halo)은 docs/02_디자인/글래스_v4_구성안.md §10·§9·§4 / gen_v4c.py 정본, v4d 변경(받침·버튼 가운데·글자색·띠)은 §11-3 / gen_v4d.py 정본. v3 값(surface 등)은 '유리 효과 줄이기' 대체로 쓴다.
// 기존 역할 키(…Pale = gen_v3 …Tonal, secondaryBg = surfaceAlt 등)는 이름을 유지하고 v3 값을 넣었다.
// React Native import 금지 — node 단위 테스트(scripts/theme.test.mjs)에서 직접 읽는다.

export type ThemeId = 'A' | 'B' | 'C';

export type ThemeRadius = {
  card: number;
  photo: number;
  nav: number;
  row: number;
  field: number;
  button: number;
};

export type Theme = {
  id: ThemeId;
  name: string;
  isDark: boolean;
  statusBar: 'light' | 'dark';
  default: boolean;
  // ---- 바탕·판 (§2) ----
  /** 화면 바탕 단색 (바탕 JPG bg-*.jpg 아래) */
  bg: string;
  /** 내용 판(불투명) */
  surface: string;
  /** 묶음 안 채움·보조 버튼 */
  surfaceAlt: string;
  /** 판 바깥 1px 테두리 */
  surfaceEdge: string;
  /** 판 그림자 0 1 2 (C·B만, A는 투명) */
  surfaceShadow: string;
  /** 판 안 행 구분선 */
  line: string;
  // ---- 글자 ----
  ink: string;
  muted: string;
  faint: string;
  link: string;
  /** undefined = 시스템 기본 글꼴(sans), 'serif' = 명조 계열 */
  headingFamily: string | undefined;
  headingWeight: '700' | '800';
  // ---- 역할 색 ----
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  /** gen_v3 primaryTonal (진행중·내 차례 칩) */
  primaryPale: string;
  /** gen_v3 primaryTonalText */
  primaryPaleText: string;
  /** 보조 버튼 바탕 = surfaceAlt */
  secondaryBg: string;
  secondaryText: string;
  success: string;
  successPressed: string;
  onSuccess: string;
  successPale: string;
  successText: string;
  danger: string;
  dangerPressed: string;
  onDanger: string;
  dangerPale: string;
  dangerText: string;
  disabledBg: string;
  disabledText: string;
  warnPale: string;
  warnText: string;
  neutralPale: string;
  neutralText: string;
  fieldBg: string;
  fieldEdge: string;
  placeholder: string;
  focusEdge: string;
  accentTeal: string;
  accentRust: string;
  scrim: string;
  skeleton: string;
  toggleOff: string;
  toggleOn: string;
  knob: string;
  keyboardAppearance: 'light' | 'dark';
  radius: ThemeRadius;
  // ---- 떠 있는 유리 chrome (탭 바·머리줄·시트·토스트) ----
  chrome: string;
  /** 흐림 불가(Android 11 이하)·유리 효과 줄이기 때 chrome 대신 (= surface 96%) */
  chromeSolid: string;
  chromeEdge: string;
  chromeHair: string;
  chromeShadow: string;
  chromeTint: 'light' | 'dark';
  tabSelected: string;
  tabIcon: string;
  tabIconOn: string;
  /** 친구 요청 배지 점 */
  navSelectedDot: string;
  // ---- 사진 위 유리 (테마 무관, gen_v3 COMMON) ----
  photoGlass: string;
  photoGlassEdge: string;
  /** 흐림 불가·유리 효과 줄이기 때 사진 유리 대신 (검정 62%) */
  photoGlassSolid: string;
  photoText: string;
  photoBlur: number;
  photoScrimBottom: string;
  /** 사진 유리 안의 강조 알약·로그인 입력칸 바탕 (흰 92%) */
  photoPill: string;
  /** photoPill 위 진한 글자 */
  photoPillText: string;
  /** 입력칸 글자. 없으면 ink. 사진 카드 테마(photoCardTheme)에서만 흰 입력칸용으로 따로 준다 */
  fieldText?: string;
  chromeBlurIntensity: number;
  radiusSurface: number;
  // ---- 글래스 v4c: 사진 배경 위 투명 유리 (구성안 docs/02_디자인/글래스_v4_구성안.md §10 > §9 > §4, gen_v4c.py) ----
  /** 배경 표지 사진 위 전체 베일 */
  veil: string;
  /** 유리 판(panel) 채움 = v4d 가장자리 띠(glassBandWidth) 투명도 */
  glass: string;
  /** v4d L4: 판 안쪽 글자 받침 (가장자리 띠 안쪽에 한 겹 더) */
  glassBed: string;
  /** v4d L4: 맑게 비치는 판 가장자리 띠 폭(px) */
  glassBandWidth: number;
  /** 시트·확인창(strong) 채움 */
  glassStrong: string;
  /** 흐림 불가(Android 11 이하·대상 없음) 때 panel 대체 = 같은 채움보다 진한 v3 surface 혼합 */
  glassFlat: string;
  /** 흐림 불가 때 strong 대체 */
  glassStrongFlat: string;
  /** 판 안 행(흐림 없음) */
  rowGlass: string;
  /** 입력칸(흐림 없음) */
  fieldGlass: string;
  /** 유리 1px 테두리: 왼쪽 위 rimA → 가운데 rimB → 오른쪽 아래 rimEnd(rimA 절반) */
  rimA: string;
  rimB: string;
  rimEnd: string;
  /** 위 0→42% 광택 */
  sheen: string;
  /** 유리 판 그림자 0 12 32 */
  glassShadow: string;
  /** 판·시트 흐림 세기 (CSS 30px 근사) */
  glassBlurIntensity: number;
  /** 유리 위 보조 글자 (muted·faint 대신) */
  glassMuted: string;
  amount: string;
  accent: string;
  /** 주 버튼 몸통 가장자리 (26%) */
  primaryGlass: string;
  /** v4d: 주 버튼 글자 밑 (가로 그라데이션 26~74%) */
  primaryGlassCore: string;
  successGlass: string;
  /** v4d: 정산 버튼 글자 밑 (앱 전용 — 구성안 표에 없음. C·B는 successPressed 색 88%, A 70%: 흰·짙은 글자 4.5 이상) */
  successGlassCore: string;
  /** 보조 버튼 가장자리 */
  secondaryGlass: string;
  /** v4d: 보조·원 버튼 가운데 (원형) */
  secondaryGlassCore: string;
  /** 261222_42: 사진 위 보조·위험 버튼·소제목·머리줄 알약 가장자리 (판 안 보조 버튼은 secondaryGlass 그대로) */
  photoSecondaryGlass: string;
  /** 261222_42: 사진 위 보조 버튼 글자 밑 (26~74%, 원은 이 한 색) */
  photoSecondaryGlassCore: string;
  /** 261222_42: 사진 위(floating) 위험 버튼 글자·! 아이콘 */
  dangerOnGlass: string;
  /** 261222_42: 판 안 칩 채움 / 1px 테두리 (멤버 칩, 여행 예정·D-day 칩) */
  chipInPanel: string;
  chipInPanelLine: string;
  /** 261222_42: 칩 안 "모임장" 글자 */
  chipOwnerText: string;
  /** 유리 주·정산 버튼 글자 (v4d: A는 #1A1405, C·B 흰색) */
  onPrimaryGlass: string;
  /** 유리 보조 버튼 글자 */
  onSecondaryGlass: string;
  /** v4e: 버튼 전체 위→아래 반사광 시작색 (높이 45%에서 0) */
  buttonSpecular: string;
  /** v4e: 버튼 1px 테두리 한 색 */
  buttonRim: string;
  /** v4e: 버튼 그림자 하나 0 6 16 (주·보조 공통) */
  buttonShadow: string;
  /** 보조 버튼 눌림 10% 밝게 */
  buttonPressLift: string;
  /** 탭 바 고른 캡슐 / 글자 */
  glassTabSelected: string;
  glassTabOn: string;
  /** 유리 위 칩 (진행·완료·대기) 바탕 / 글자 */
  glassChipProgress: string;
  glassChipProgressText: string;
  glassChipDone: string;
  glassChipDoneText: string;
  glassChipWait: string;
  glassChipWaitText: string;
  /** 글자 후광: 어두운 글자 뒤(haloLight) / 밝은 글자 뒤(haloDark). rgb(r,g,b) — 알파는 GlassText가 붙인다 */
  haloLight: string;
  haloDark: string;
  /** v4d 머리줄 흐림 띠·상태바 그라데이션 색. rgb(r,g,b) — 알파는 GlassHeaderBand가 붙인다 */
  glassBandFade: string;
  // ---- 여행 내기 (테마 공통, docs/02_디자인/여행내기_구성안.md §3·§2·§4-0) ----
  /** 조각·말·이름표 바탕 6색(청록·물빛·산호·모래·남청·민트) / 그 위 글자 */
  betSlices: readonly string[];
  betSliceText: readonly string[];
  /** 룰렛 v3 A 무대 경품판(§4-1) 소품색: 테두리·핀·전구·가운데·바늘·받침 */
  betWheel: BetWheelColors;
  /** "사요" 칩·칸 */
  betBuyBg: string;
  betBuyEdge: string;
  betBuyText: string;
  /** "통과" 칸 */
  betPassBg: string;
  betPassText: string;
  /** 1위 배지 */
  betLeadBg: string;
  betLeadText: string;
  /** 흰 유리 카드·말풍선·무대 위 글자(흰 바탕이라 테마와 무관하게 진한 글자) */
  betCard: string;
  betCardOn: string;
  betCardEdge: string;
  betTalk: string;
  betInk: string;
  betInkMuted: string;
  /** 사다리 기둥·가로줄 / 아직 안 열린 칸 */
  betLadderLine: string;
  betCellHidden: string;
  /** 무대 가운데 빛 / 발표 어두운 막 */
  betStageLight: string;
  betDim: string;
  /** 조각 경계·가운데 원·깃발 / 원판 흰 테두리 / "지금" 이름표 / 원판 그림자 */
  betWhite: string;
  betRing: string;
  betNowPill: string;
  betShadow: string;
  /** 달리기 세로 트랙(§4-2 v2): 흙길 / 레인 선 / 2m 줄무늬 / 10m 점선 / 거리 글자 / 아래 이름표 줄 / 결정적 순간 주변 어둡게(rgb, 알파는 그림이 붙임) */
  betTrack: string;
  betTrackLine: string;
  betTrackStripe: string;
  betTrackMark: string;
  betTrackMarkText: string;
  betTrackNames: string;
  betVignette: string;
};

export type BetWheelColors = {
  rimLight: string;
  rimMid: string;
  rimDark: string;
  sand: string;
  sandDeep: string;
  screw: string;
  pinLight: string;
  pinMid: string;
  pinEdge: string;
  bulb: string;
  pedestalLight: string;
  pedestalDark: string;
  floor: string;
  floorClear: string;
  vignette: string;
  vignetteClear: string;
  hubLight: string;
  hubSand: string;
  hubInnerLight: string;
  hubInnerDark: string;
  hubText: string;
  needleLight: string;
  needleMid: string;
  needleShade: string;
  needleDark: string;
  needleEdge: string;
  shade: string;
  gloss: string;
  rimGloss: string;
  rimOuter: string;
};

const RADIUS: ThemeRadius = { card: 20, photo: 26, nav: 31, row: 20, field: 14, button: 999 };

const COMMON = {
  photoGlass: 'rgba(8,12,22,0.52)',
  photoGlassEdge: 'rgba(255,255,255,0.32)',
  photoGlassSolid: 'rgba(8,12,22,0.62)',
  photoText: '#FFFFFF',
  photoBlur: 40,
  photoScrimBottom: 'rgba(0,0,0,0.50)',
  photoPill: 'rgba(255,255,255,0.92)',
  photoPillText: '#0F2A3A',
  chromeBlurIntensity: 80,
  radiusSurface: 20,
  // 여행 내기: 구성안 §3 표(대비 5.39 이상), 테마 공통
  betSlices: ['#0A5D65', '#8FD9D4', '#B8442A', '#F3E3B5', '#2F4E73', '#A8E0BF'],
  betSliceText: ['#FFFFFF', '#0F2A3A', '#FFFFFF', '#0F2A3A', '#FFFFFF', '#0F2A3A'],
  betWheel: {
    rimLight: '#22949D',
    rimMid: '#0A5D65',
    rimDark: '#053338',
    sand: '#F3E3B5',
    sandDeep: '#B8913A',
    screw: '#8A6A22',
    pinLight: '#FFFBEA',
    pinMid: '#F3D88A',
    pinEdge: '#5B4A1E',
    bulb: '#FFF3C4',
    pedestalLight: '#0E6F78',
    pedestalDark: '#063A40',
    floor: 'rgba(5,30,38,0.45)',
    floorClear: 'rgba(5,30,38,0)',
    vignette: 'rgba(0,20,26,0.28)',
    vignetteClear: 'rgba(0,20,26,0)',
    hubLight: '#FFF8E2',
    hubSand: '#D9BE78',
    hubInnerLight: '#1B8C95',
    hubInnerDark: '#063F45',
    hubText: '#FFFFFF',
    needleLight: '#E0664A',
    needleMid: '#B8442A',
    needleShade: '#8E3320',
    needleDark: '#6E2617',
    needleEdge: '#5A1E12',
    shade: 'rgba(0,0,0,0.3)',
    gloss: 'rgba(255,255,255,0.7)',
    rimGloss: 'rgba(255,255,255,0.28)',
    rimOuter: 'rgba(255,255,255,0.55)',
  },
  betBuyBg: 'rgba(184,68,42,0.15)',
  betBuyEdge: '#B8442A',
  betBuyText: '#7A2A17',
  betPassBg: 'rgba(255,255,255,0.40)',
  betPassText: '#1E3A48',
  betLeadBg: '#F3C94E',
  betLeadText: '#3A2A00',
  betCard: 'rgba(255,255,255,0.34)',
  betCardOn: 'rgba(255,255,255,0.62)',
  betCardEdge: 'rgba(255,255,255,0.70)',
  betTalk: 'rgba(255,255,255,0.72)',
  betInk: '#0F2A3A',
  betInkMuted: '#35525F',
  betLadderLine: 'rgba(15,42,58,0.55)',
  betCellHidden: 'rgba(255,255,255,0.45)',
  betStageLight: 'rgba(255,255,255,0.55)',
  betDim: 'rgba(5,20,28,0.35)',
  betWhite: '#FFFFFF',
  betRing: 'rgba(255,255,255,0.90)',
  betNowPill: 'rgba(255,255,255,0.85)',
  betShadow: '#0A283C',
  betTrack: '#E9CF97',
  betTrackLine: 'rgba(255,255,255,0.75)',
  betTrackStripe: 'rgba(255,255,255,0.28)',
  betTrackMark: 'rgba(122,82,30,0.35)',
  betTrackMarkText: '#5A3E14',
  betTrackNames: 'rgba(255,255,255,0.55)',
  betVignette: 'rgb(10,20,30)',
} as const;

export const themes: Record<ThemeId, Theme> = {
  C: {
    id: 'C',
    name: '맑은 바다',
    isDark: false,
    statusBar: 'dark',
    default: true,
    bg: '#F2F6F8',
    surface: '#FFFFFF',
    surfaceAlt: '#EDF2F5',
    surfaceEdge: 'rgba(15,42,58,0.07)',
    surfaceShadow: 'rgba(15,42,58,0.04)',
    line: 'rgba(15,42,58,0.10)',
    ink: '#0F2A3A',
    muted: '#35525F',
    faint: '#4A6472',
    link: '#085E67',
    headingFamily: undefined,
    headingWeight: '800',
    primary: '#0E7C86',
    primaryPressed: '#0A5F67',
    onPrimary: '#FFFFFF',
    primaryPale: '#DDEFF1',
    primaryPaleText: '#0A5D65',
    secondaryBg: '#EDF2F5',
    secondaryText: '#0F2A3A',
    success: '#24734F',
    successPressed: '#1B5A3D',
    onSuccess: '#FFFFFF',
    successPale: '#DCEEE3',
    successText: '#1B5E3E',
    danger: '#B3261E',
    dangerPressed: '#8E1E18',
    onDanger: '#FFFFFF',
    dangerPale: '#F8E1DE',
    dangerText: '#A3221B',
    disabledBg: '#DCE5EA',
    disabledText: '#56707C',
    warnPale: '#F8E6D6',
    warnText: '#8A4612',
    neutralPale: '#EDF2F5',
    neutralText: '#2D4653',
    fieldBg: '#F5F8FA',
    fieldEdge: '#6A8794',
    placeholder: '#56707C',
    focusEdge: '#0E7C86',
    accentTeal: '#0E7C86',
    accentRust: '#E0603F',
    scrim: 'rgba(10,30,45,0.45)',
    skeleton: 'rgba(15,42,58,0.08)',
    toggleOff: '#6A8794',
    toggleOn: '#0E7C86',
    knob: '#FFFFFF',
    keyboardAppearance: 'light',
    radius: RADIUS,
    chrome: 'rgba(248,251,252,0.74)',
    chromeSolid: 'rgba(255,255,255,0.96)',
    chromeEdge: 'rgba(255,255,255,0.75)',
    chromeHair: 'rgba(15,42,58,0.10)',
    chromeShadow: 'rgba(15,42,58,0.14)',
    chromeTint: 'light',
    tabSelected: '#DDEFF1',
    tabIcon: '#35525F',
    tabIconOn: '#0A5D65',
    navSelectedDot: '#E0603F',
    veil: 'rgba(255,255,255,0.10)',
    glass: 'rgba(255,255,255,0.20)',
    glassBed: 'rgba(255,255,255,0.46)',
    glassBandWidth: 7,
    glassStrong: 'rgba(255,255,255,0.34)',
    glassFlat: 'rgba(255,255,255,0.72)',
    glassStrongFlat: 'rgba(255,255,255,0.86)',
    rowGlass: 'rgba(255,255,255,0.12)',
    fieldGlass: 'rgba(255,255,255,0.30)',
    rimA: 'rgba(255,255,255,0.90)',
    rimB: 'rgba(255,255,255,0.18)',
    rimEnd: 'rgba(255,255,255,0.45)',
    sheen: 'rgba(255,255,255,0.30)',
    glassShadow: 'rgba(10,40,60,0.18)',
    glassBlurIntensity: 70,
    glassMuted: '#1E3A48',
    amount: '#0F2A3A',
    accent: '#06444A',
    primaryGlass: 'rgba(6,74,81,0.26)',
    primaryGlassCore: 'rgba(6,74,81,0.80)',
    successGlass: 'rgba(36,115,79,0.26)',
    successGlassCore: 'rgba(27,90,61,0.88)',
    secondaryGlass: 'rgba(255,255,255,0.12)',
    secondaryGlassCore: 'rgba(255,255,255,0.42)',
    photoSecondaryGlass: 'rgba(255,255,255,0.22)',
    photoSecondaryGlassCore: 'rgba(255,255,255,0.68)',
    dangerOnGlass: '#8E1E18',
    chipInPanel: 'rgba(255,255,255,0.30)',
    chipInPanelLine: 'rgba(15,42,58,0.16)',
    chipOwnerText: '#084A50',
    onPrimaryGlass: '#FFFFFF',
    onSecondaryGlass: '#0F2A3A',
    buttonSpecular: 'rgba(255,255,255,0.28)',
    buttonRim: 'rgba(255,255,255,0.60)',
    buttonShadow: 'rgba(10,40,60,0.20)',
    buttonPressLift: 'rgba(255,255,255,0.10)',
    glassTabSelected: 'rgba(255,255,255,0.55)',
    glassTabOn: '#0A5D65',
    glassChipProgress: 'rgba(221,239,241,0.85)',
    glassChipProgressText: '#0A5D65',
    glassChipDone: 'rgba(220,238,227,0.85)',
    glassChipDoneText: '#1B5E3E',
    glassChipWait: 'rgba(248,230,214,0.90)',
    glassChipWaitText: '#8A4612',
    haloLight: 'rgb(255,255,255)',
    haloDark: 'rgb(0,36,42)',
    glassBandFade: 'rgb(255,255,255)',
    ...COMMON,
  },
  A: {
    id: 'A',
    name: '깊은 밤',
    isDark: true,
    statusBar: 'light',
    default: false,
    bg: '#0A0C16',
    surface: '#151827',
    surfaceAlt: '#1D2135',
    surfaceEdge: 'rgba(255,255,255,0.07)',
    surfaceShadow: 'rgba(0,0,0,0)',
    line: 'rgba(255,255,255,0.08)',
    ink: '#F2F3F8',
    muted: '#BAC0D2',
    faint: '#A3A9BE',
    link: '#F7D98A',
    headingFamily: undefined,
    headingWeight: '800',
    primary: '#F2C14E',
    primaryPressed: '#D9A93A',
    onPrimary: '#1A1405',
    primaryPale: 'rgba(242,193,78,0.14)',
    primaryPaleText: '#F7D98A',
    secondaryBg: '#1D2135',
    secondaryText: '#F2F3F8',
    success: '#4CC38F',
    successPressed: '#3BAA7A',
    onSuccess: '#0E2A1D',
    successPale: 'rgba(76,195,143,0.14)',
    successText: '#8FE3BD',
    danger: '#FF6B81',
    dangerPressed: '#F0566E',
    onDanger: '#2A0A18',
    dangerPale: 'rgba(255,107,129,0.14)',
    dangerText: '#FFA3B1',
    disabledBg: '#23273A',
    disabledText: '#9097AC',
    warnPale: 'rgba(255,177,92,0.12)',
    warnText: '#FFD7A0',
    neutralPale: 'rgba(255,255,255,0.08)',
    neutralText: '#D5D9E6',
    fieldBg: '#1D2135',
    fieldEdge: '#6E7697',
    placeholder: '#A3A9BE',
    focusEdge: '#F2C14E',
    accentTeal: '#F7D98A',
    accentRust: '#F2C14E',
    scrim: 'rgba(0,0,0,0.60)',
    skeleton: 'rgba(255,255,255,0.10)',
    toggleOff: '#6E7697',
    toggleOn: '#F2C14E',
    knob: '#FFFFFF',
    keyboardAppearance: 'dark',
    radius: RADIUS,
    chrome: 'rgba(20,23,38,0.76)',
    chromeSolid: 'rgba(21,24,39,0.96)',
    chromeEdge: 'rgba(255,255,255,0.12)',
    chromeHair: 'rgba(0,0,0,0.40)',
    chromeShadow: 'rgba(0,0,0,0.45)',
    chromeTint: 'dark',
    tabSelected: 'rgba(255,255,255,0.12)',
    tabIcon: '#CDD2E0',
    tabIconOn: '#F7D98A',
    navSelectedDot: '#FF6B81',
    veil: 'rgba(10,12,22,0.30)',
    glass: 'rgba(16,18,32,0.26)',
    glassBed: 'rgba(16,18,32,0.59)',
    glassBandWidth: 7,
    glassStrong: 'rgba(16,18,32,0.40)',
    glassFlat: 'rgba(21,24,39,0.78)',
    glassStrongFlat: 'rgba(21,24,39,0.90)',
    rowGlass: 'rgba(255,255,255,0.04)',
    fieldGlass: 'rgba(16,18,32,0.30)',
    rimA: 'rgba(255,255,255,0.45)',
    rimB: 'rgba(255,255,255,0.06)',
    rimEnd: 'rgba(255,255,255,0.22)',
    sheen: 'rgba(255,255,255,0.10)',
    glassShadow: 'rgba(0,0,0,0.45)',
    glassBlurIntensity: 70,
    glassMuted: '#E4E7F0',
    amount: '#FFFFFF',
    accent: '#FBE3A6',
    primaryGlass: 'rgba(242,193,78,0.26)',
    primaryGlassCore: 'rgba(242,193,78,0.62)',
    successGlass: 'rgba(76,195,143,0.26)',
    successGlassCore: 'rgba(76,195,143,0.80)',
    secondaryGlass: 'rgba(16,18,32,0.10)',
    secondaryGlassCore: 'rgba(16,18,32,0.52)',
    photoSecondaryGlass: 'rgba(16,18,32,0.24)',
    photoSecondaryGlassCore: 'rgba(16,18,32,0.64)',
    dangerOnGlass: '#FFC2CB',
    chipInPanel: 'rgba(255,255,255,0.08)',
    chipInPanelLine: 'rgba(255,255,255,0.18)',
    chipOwnerText: '#FFF0C8',
    onPrimaryGlass: '#1A1405',
    onSecondaryGlass: '#FFFFFF',
    buttonSpecular: 'rgba(255,255,255,0.14)',
    buttonRim: 'rgba(255,255,255,0.32)',
    buttonShadow: 'rgba(0,0,0,0.40)',
    buttonPressLift: 'rgba(255,255,255,0.10)',
    glassTabSelected: 'rgba(255,255,255,0.10)',
    glassTabOn: '#FFF0C8',
    glassChipProgress: 'rgba(242,193,78,0.12)',
    glassChipProgressText: '#FFF0C8',
    glassChipDone: 'rgba(76,195,143,0.12)',
    glassChipDoneText: '#DAFAEA',
    glassChipWait: 'rgba(255,177,92,0.12)',
    glassChipWaitText: '#FFEEDA',
    haloLight: 'rgb(255,240,200)',
    haloDark: 'rgb(6,8,18)',
    glassBandFade: 'rgb(10,12,22)',
    ...COMMON,
  },
  B: {
    id: 'B',
    name: '종이 위 유리',
    isDark: false,
    statusBar: 'dark',
    default: false,
    bg: '#F5F0E6',
    surface: '#FFFDF8',
    surfaceAlt: '#EFE8DC',
    surfaceEdge: 'rgba(32,34,31,0.07)',
    surfaceShadow: 'rgba(32,34,31,0.04)',
    line: 'rgba(32,34,31,0.10)',
    ink: '#20221F',
    muted: '#5B554B',
    faint: '#5D564B',
    link: '#8F3526',
    headingFamily: 'serif',
    headingWeight: '700',
    primary: '#B84731',
    primaryPressed: '#8F3526',
    onPrimary: '#FFFFFF',
    primaryPale: '#F5E1D8',
    primaryPaleText: '#8F3526',
    secondaryBg: '#EFE8DC',
    secondaryText: '#20221F',
    success: '#24734F',
    successPressed: '#1B5A3D',
    onSuccess: '#FFFFFF',
    successPale: '#E1EDE3',
    successText: '#1F5A3F',
    danger: '#B3261E',
    dangerPressed: '#8E1E18',
    onDanger: '#FFFFFF',
    dangerPale: '#F9E3E0',
    dangerText: '#A3221B',
    disabledBg: '#E6DFD3',
    disabledText: '#6B6458',
    warnPale: '#F6E7D2',
    warnText: '#7F4F1D',
    neutralPale: '#EFE8DC',
    neutralText: '#4A453D',
    fieldBg: '#FAF6EE',
    fieldEdge: '#7E7668',
    placeholder: '#6B6458',
    focusEdge: '#B84731',
    accentTeal: '#2F7F7A',
    accentRust: '#B84731',
    scrim: 'rgba(32,34,31,0.40)',
    skeleton: 'rgba(32,34,31,0.07)',
    toggleOff: '#7E7668',
    toggleOn: '#B84731',
    knob: '#FFFFFF',
    keyboardAppearance: 'light',
    radius: RADIUS,
    chrome: 'rgba(250,246,238,0.76)',
    chromeSolid: 'rgba(255,253,248,0.96)',
    chromeEdge: 'rgba(255,255,255,0.75)',
    chromeHair: 'rgba(32,34,31,0.10)',
    chromeShadow: 'rgba(110,80,40,0.14)',
    chromeTint: 'light',
    tabSelected: '#F5E1D8',
    tabIcon: '#5B554B',
    tabIconOn: '#8F3526',
    navSelectedDot: '#B84731',
    // v4c 유리 (B는 design 확인 대기: docs/02_디자인/글래스_v4_B값_요청.md)
    veil: 'rgba(255,252,245,0.10)',
    glass: 'rgba(255,252,245,0.20)',
    glassBed: 'rgba(255,252,245,0.46)',
    glassBandWidth: 7,
    glassStrong: 'rgba(255,252,245,0.34)',
    glassFlat: 'rgba(255,253,248,0.72)',
    glassStrongFlat: 'rgba(255,253,248,0.86)',
    rowGlass: 'rgba(255,252,245,0.12)',
    fieldGlass: 'rgba(255,252,245,0.30)',
    rimA: 'rgba(255,255,255,0.90)',
    rimB: 'rgba(255,255,255,0.18)',
    rimEnd: 'rgba(255,255,255,0.45)',
    sheen: 'rgba(255,255,255,0.30)',
    glassShadow: 'rgba(110,80,40,0.18)',
    glassBlurIntensity: 70,
    glassMuted: '#3A362F',
    amount: '#20221F',
    accent: '#8F3526',
    primaryGlass: 'rgba(143,53,38,0.26)',
    primaryGlassCore: 'rgba(143,53,38,0.86)',
    successGlass: 'rgba(36,115,79,0.26)',
    successGlassCore: 'rgba(27,90,61,0.88)',
    secondaryGlass: 'rgba(255,252,245,0.12)',
    secondaryGlassCore: 'rgba(255,252,245,0.40)',
    photoSecondaryGlass: 'rgba(255,252,245,0.22)',
    photoSecondaryGlassCore: 'rgba(255,252,245,0.68)',
    dangerOnGlass: '#8E1E18',
    chipInPanel: 'rgba(255,252,245,0.30)',
    chipInPanelLine: 'rgba(32,34,31,0.16)',
    chipOwnerText: '#7A2A1E',
    onPrimaryGlass: '#FFFFFF',
    onSecondaryGlass: '#20221F',
    buttonSpecular: 'rgba(255,255,255,0.28)',
    buttonRim: 'rgba(255,255,255,0.60)',
    buttonShadow: 'rgba(110,80,40,0.20)',
    buttonPressLift: 'rgba(255,255,255,0.10)',
    glassTabSelected: 'rgba(255,252,245,0.55)',
    glassTabOn: '#8F3526',
    glassChipProgress: 'rgba(245,225,216,0.85)',
    glassChipProgressText: '#8F3526',
    glassChipDone: 'rgba(225,237,227,0.85)',
    glassChipDoneText: '#1F5A3F',
    glassChipWait: 'rgba(246,231,210,0.90)',
    glassChipWaitText: '#7F4F1D',
    haloLight: 'rgb(255,255,255)',
    haloDark: 'rgb(40,24,16)',
    glassBandFade: 'rgb(255,252,245)',
    ...COMMON,
  },
};

/** 설정 화면 카드 순서: 기본(C) 먼저 */
export const THEME_ORDER: ThemeId[] = ['C', 'A', 'B'];
export const DEFAULT_THEME_ID: ThemeId = 'C';
export const THEME_STORAGE_KEY = 'moyeogo.theme.v1';

/** 사진 위 글자 덮개 — 테마와 무관하게 고정 */
export const photoOverlay = { bg: 'rgba(0,0,0,0.55)', text: '#FFFFFF' } as const;

/**
 * 사진 유리 카드 위 테마 (로그인·가입·비밀번호 찾기, 구성안 §5).
 * 글자·상태색은 어두운 바탕용(A), 글자는 흰색(photoText), 입력칸은 흰 92% + 진한 글자(C 입력 색), 주 버튼은 고른 테마 색.
 * 테마마다 한 번만 만들어 같은 객체를 돌려준다(스타일 캐시 열쇠).
 */
function makePhotoCardTheme(base: Theme): Theme {
  const dark = themes.A;
  const light = themes.C;
  return {
    ...dark,
    id: base.id,
    name: base.name,
    default: base.default,
    statusBar: 'light',
    ink: base.photoText,
    muted: base.photoText,
    faint: base.photoText,
    link: base.photoText,
    headingFamily: base.headingFamily,
    headingWeight: base.headingWeight,
    primary: base.primary,
    primaryPressed: base.primaryPressed,
    onPrimary: base.onPrimary,
    fieldBg: base.photoPill,
    // 로그인 입력칸은 흰 입력칸 그대로(진한 글자) — 유리 입력칸(field)도 같은 흰 바탕
    fieldGlass: base.photoPill,
    fieldEdge: light.fieldEdge,
    fieldText: light.ink,
    placeholder: light.placeholder,
    focusEdge: light.focusEdge,
    keyboardAppearance: 'light',
  };
}

export const photoCardThemes: Record<ThemeId, Theme> = {
  A: makePhotoCardTheme(themes.A),
  B: makePhotoCardTheme(themes.B),
  C: makePhotoCardTheme(themes.C),
};

export function parseThemeId(value: unknown): ThemeId {
  return value === 'A' || value === 'B' || value === 'C' ? value : DEFAULT_THEME_ID;
}
