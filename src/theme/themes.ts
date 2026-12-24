// B안 테마 3종 낮·노을·밤 (작업지시 261222_52). 정본: docs/02_디자인/B안_규격.md §1(값), 시안 docs/02_디자인/방향_시안4/ (.B 밤·.D 낮·.E 노을).
// 배치·글꼴·크기는 세 테마가 같고 색만 다르다. 유리(흐림·투명 판·테두리 빛) 토큰은 키만 남기고 B 값(불투명·투명 0)을 넣었다 — 옛 유리 규칙은 폐지.
// 테마 선택(ThemeMode) = 휴대폰 따라가기(기본, 밝음→낮·어두움→밤) / 낮 / 노을 / 밤. 옛 저장값 A·B·C는 migrateStoredThemeMode로 옮긴다.
// React Native import 금지 — node 단위 테스트(scripts/theme.test.mjs)에서 직접 읽는다.

export type ThemeId = 'day' | 'dusk' | 'night';
/** 설정에서 고르는 값. system = 휴대폰 밝은/어두운 모드 따라가기 */
export type ThemeMode = 'system' | ThemeId;

/** 세로 그라데이션 (위→아래) 색·위치 */
export type ThemeGradient = { colors: readonly string[]; locations: readonly number[] };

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
  /** B안 규격 1-2: 화면 바탕 그라데이션 (GlassBackgroundProvider가 화면 전체에 고정) */
  bgGradient: ThemeGradient;
  /** B안 규격 1-1: 고른 알약·고른 날짜 바탕 */
  selected: string;
  /** B안 규격 4-4 (261224_62): 화면 바탕 위 겹친 얼굴 원의 둘레(바탕과 같은 색) */
  faceRing: string;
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
  /** 늘 undefined (글꼴은 GlassText가 굵기별 IBM Plex Sans KR로 고른다). 키만 유지 */
  headingFamily: string | undefined;
  /** 큰 제목 굵기: 밤 300, 낮·노을 400 */
  headingWeight: '300' | '400' | '700' | '800';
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
  // B안 규격 1-1: 사진 위 글자·아이콘은 세 테마 모두 #f0ebe0
  photoText: '#F0EBE0',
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

// 유리 효과가 없는 B: 흐림 0, 반사광·테두리 빛·버튼 그림자 투명
const CLEAR = 'rgba(0,0,0,0)';
// 규격 §3: 그림자는 ⋯ 메뉴·알림 띠·시트에만 0 8 28 (GlassSurface strong이 glassShadow로 쓴다)
const FLOAT_SHADOW = 'rgba(10,25,35,0.18)';

export const themes: Record<ThemeId, Theme> = {
  // B 낮 (.D): 위 옅은 하늘 → 아래 물안개, 햇빛색 긴 버튼, 금액 깊은 바다색, 글자 한 단계 굵게(400)
  day: {
    id: 'day',
    name: '낮',
    isDark: false,
    statusBar: 'dark',
    default: false,
    bg: '#E3EBEA',
    bgGradient: { colors: ['#C9DDE6', '#D9E6EA', '#E3EBEA'], locations: [0, 0.45, 0.88] },
    selected: '#FFFFFF',
    faceRing: '#CFE0E7',
    surface: '#F3F7F6',
    surfaceAlt: '#C9DDE5',
    surfaceEdge: '#C5D5D8',
    surfaceShadow: CLEAR,
    line: '#C5D5D8',
    ink: '#12303D',
    muted: '#3D5B67',
    faint: '#466069',
    link: '#0C5570',
    headingFamily: undefined,
    headingWeight: '400',
    primary: '#F1BA58',
    primaryPressed: '#E2A740',
    onPrimary: '#1B2A30',
    primaryPale: CLEAR,
    primaryPaleText: '#0C5570',
    secondaryBg: '#C9DDE5',
    secondaryText: '#12303D',
    success: '#1D5C45',
    successPressed: '#E2A740',
    onSuccess: '#1B2A30',
    successPale: '#D3E6DA',
    successText: '#1D5C45',
    danger: '#9A2F24',
    dangerPressed: '#F3DCD6',
    onDanger: '#9A2F24',
    dangerPale: '#F3DCD6',
    dangerText: '#9A2F24',
    disabledBg: '#CCD8DB',
    disabledText: '#5B727C',
    warnPale: '#F3E3C0',
    warnText: '#6B4708',
    neutralPale: CLEAR,
    neutralText: '#3D5B67',
    fieldBg: CLEAR,
    fieldEdge: '#607B86',
    placeholder: '#466069',
    focusEdge: '#0C5570',
    accentTeal: '#0C5570',
    accentRust: '#F1BA58',
    scrim: 'rgba(18,48,61,0.44)',
    skeleton: '#CDDCE1',
    toggleOff: '#607B86',
    toggleOn: '#0C5570',
    knob: '#FFFFFF',
    keyboardAppearance: 'light',
    radius: RADIUS,
    chrome: '#E3EBEA',
    chromeSolid: '#E3EBEA',
    chromeEdge: '#C5D5D8',
    chromeHair: '#C5D5D8',
    chromeShadow: CLEAR,
    chromeTint: 'light',
    tabSelected: CLEAR,
    tabIcon: '#466069',
    tabIconOn: '#0C5570',
    navSelectedDot: '#0C5570',
    veil: CLEAR,
    glass: CLEAR,
    glassBed: CLEAR,
    glassBandWidth: 0,
    glassStrong: '#F3F7F6',
    glassFlat: CLEAR,
    glassStrongFlat: '#F3F7F6',
    rowGlass: CLEAR,
    fieldGlass: CLEAR,
    rimA: CLEAR,
    rimB: CLEAR,
    rimEnd: CLEAR,
    sheen: CLEAR,
    glassShadow: FLOAT_SHADOW,
    glassBlurIntensity: 0,
    glassMuted: '#3D5B67',
    amount: '#0C5570',
    accent: '#0C5570',
    primaryGlass: '#F1BA58',
    primaryGlassCore: '#F1BA58',
    successGlass: '#F1BA58',
    successGlassCore: '#F1BA58',
    secondaryGlass: CLEAR,
    secondaryGlassCore: CLEAR,
    photoSecondaryGlass: CLEAR,
    photoSecondaryGlassCore: CLEAR,
    dangerOnGlass: '#9A2F24',
    chipInPanel: CLEAR,
    chipInPanelLine: '#C5D5D8',
    chipOwnerText: '#0C5570',
    onPrimaryGlass: '#1B2A30',
    onSecondaryGlass: '#12303D',
    buttonSpecular: CLEAR,
    buttonRim: CLEAR,
    buttonShadow: CLEAR,
    buttonPressLift: '#C9DDE5',
    glassTabSelected: '#FFFFFF',
    glassTabOn: '#0C5570',
    glassChipProgress: CLEAR,
    glassChipProgressText: '#0C5570',
    glassChipDone: '#D3E6DA',
    glassChipDoneText: '#1D5C45',
    glassChipWait: '#F3E3C0',
    glassChipWaitText: '#6B4708',
    haloLight: CLEAR,
    haloDark: CLEAR,
    glassBandFade: 'rgb(227,235,234)',
    ...COMMON,
  },
  // B 노을 (.E): 위 남은 금빛 → 아래 푸른 어스름, 호박색 긴 버튼, 금액 저녁 남색. 굵기는 낮과 같음
  dusk: {
    id: 'dusk',
    name: '노을',
    isDark: false,
    statusBar: 'dark',
    default: false,
    bg: '#BFC7D7',
    bgGradient: { colors: ['#E9D7B0', '#DCD3C1', '#C9CDD3', '#BFC7D7'], locations: [0, 0.34, 0.6, 0.9] },
    selected: '#F3F3F1',
    faceRing: '#E4D5B7',
    surface: '#ECEAE6',
    surfaceAlt: '#B0B8CB',
    surfaceEdge: '#A6AFC3',
    surfaceShadow: CLEAR,
    line: '#A6AFC3',
    ink: '#232A3D',
    muted: '#434A5B',
    faint: '#454C5E',
    link: '#2F3F74',
    headingFamily: undefined,
    headingWeight: '400',
    primary: '#E0A243',
    primaryPressed: '#CF8F2F',
    onPrimary: '#241F1C',
    primaryPale: CLEAR,
    primaryPaleText: '#2F3F74',
    secondaryBg: '#B0B8CB',
    secondaryText: '#232A3D',
    success: '#1C4C3A',
    successPressed: '#CF8F2F',
    onSuccess: '#241F1C',
    successPale: '#CFDDD0',
    successText: '#1C4C3A',
    danger: '#84261F',
    dangerPressed: '#ECD5CD',
    onDanger: '#84261F',
    dangerPale: '#ECD5CD',
    dangerText: '#84261F',
    disabledBg: '#B3BAC9',
    disabledText: '#4F5769',
    warnPale: '#F0DCB0',
    warnText: '#5A3A08',
    neutralPale: CLEAR,
    neutralText: '#434A5B',
    fieldBg: CLEAR,
    fieldEdge: '#646D84',
    placeholder: '#454C5E',
    focusEdge: '#2F3F74',
    accentTeal: '#2F3F74',
    accentRust: '#E0A243',
    scrim: 'rgba(35,42,61,0.48)',
    skeleton: '#B6BFD0',
    toggleOff: '#646D84',
    toggleOn: '#2F3F74',
    knob: '#FFFFFF',
    keyboardAppearance: 'light',
    radius: RADIUS,
    chrome: '#BFC7D7',
    chromeSolid: '#BFC7D7',
    chromeEdge: '#A6AFC3',
    chromeHair: '#A6AFC3',
    chromeShadow: CLEAR,
    chromeTint: 'light',
    tabSelected: CLEAR,
    tabIcon: '#454C5E',
    tabIconOn: '#2F3F74',
    navSelectedDot: '#2F3F74',
    veil: CLEAR,
    glass: CLEAR,
    glassBed: CLEAR,
    glassBandWidth: 0,
    glassStrong: '#ECEAE6',
    glassFlat: CLEAR,
    glassStrongFlat: '#ECEAE6',
    rowGlass: CLEAR,
    fieldGlass: CLEAR,
    rimA: CLEAR,
    rimB: CLEAR,
    rimEnd: CLEAR,
    sheen: CLEAR,
    glassShadow: FLOAT_SHADOW,
    glassBlurIntensity: 0,
    glassMuted: '#434A5B',
    amount: '#2F3F74',
    accent: '#2F3F74',
    primaryGlass: '#E0A243',
    primaryGlassCore: '#E0A243',
    successGlass: '#E0A243',
    successGlassCore: '#E0A243',
    secondaryGlass: CLEAR,
    secondaryGlassCore: CLEAR,
    photoSecondaryGlass: CLEAR,
    photoSecondaryGlassCore: CLEAR,
    dangerOnGlass: '#84261F',
    chipInPanel: CLEAR,
    chipInPanelLine: '#A6AFC3',
    chipOwnerText: '#2F3F74',
    onPrimaryGlass: '#241F1C',
    onSecondaryGlass: '#232A3D',
    buttonSpecular: CLEAR,
    buttonRim: CLEAR,
    buttonShadow: CLEAR,
    buttonPressLift: '#B0B8CB',
    glassTabSelected: '#F3F3F1',
    glassTabOn: '#2F3F74',
    glassChipProgress: CLEAR,
    glassChipProgressText: '#2F3F74',
    glassChipDone: '#CFDDD0',
    glassChipDoneText: '#1C4C3A',
    glassChipWait: '#F0DCB0',
    glassChipWaitText: '#5A3A08',
    haloLight: CLEAR,
    haloDark: CLEAR,
    glassBandFade: 'rgb(191,199,215)',
    ...COMMON,
  },
  // B 밤 (.B): 짙은 남색 한 색, 등불색 긴 버튼·금액, 큰 글자 가늘게(300)
  night: {
    id: 'night',
    name: '밤',
    isDark: true,
    statusBar: 'light',
    default: false,
    bg: '#122028',
    bgGradient: { colors: ['#122028', '#122028'], locations: [0, 1] },
    selected: '#283C46',
    faceRing: '#122028',
    surface: '#1B2C35',
    surfaceAlt: '#1F3039',
    surfaceEdge: '#2A3E48',
    surfaceShadow: CLEAR,
    line: '#2A3E48',
    ink: '#F0EBE0',
    muted: '#A3B3B8',
    faint: '#94A6AC',
    link: '#EEBF7C',
    headingFamily: undefined,
    headingWeight: '300',
    primary: '#EEBF7C',
    primaryPressed: '#DCAB64',
    onPrimary: '#1A2023',
    primaryPale: CLEAR,
    primaryPaleText: '#EEBF7C',
    secondaryBg: '#1F3039',
    secondaryText: '#F0EBE0',
    success: '#A3CFB5',
    successPressed: '#DCAB64',
    onSuccess: '#1A2023',
    successPale: '#23403A',
    successText: '#A3CFB5',
    danger: '#F2A594',
    dangerPressed: '#43302F',
    onDanger: '#F2A594',
    dangerPale: '#43302F',
    dangerText: '#F2A594',
    disabledBg: '#24353E',
    disabledText: '#8397A0',
    warnPale: '#3D3A2C',
    warnText: '#ECCB8F',
    neutralPale: CLEAR,
    neutralText: '#A3B3B8',
    fieldBg: CLEAR,
    fieldEdge: '#6F858E',
    placeholder: '#94A6AC',
    focusEdge: '#EEBF7C',
    accentTeal: '#EEBF7C',
    accentRust: '#EEBF7C',
    scrim: 'rgba(5,11,15,0.64)',
    skeleton: '#1D2F39',
    toggleOff: '#6F858E',
    toggleOn: '#EEBF7C',
    knob: '#122028',
    keyboardAppearance: 'dark',
    radius: RADIUS,
    chrome: '#122028',
    chromeSolid: '#122028',
    chromeEdge: '#2A3E48',
    chromeHair: '#2A3E48',
    chromeShadow: CLEAR,
    chromeTint: 'dark',
    tabSelected: CLEAR,
    tabIcon: '#94A6AC',
    tabIconOn: '#EEBF7C',
    navSelectedDot: '#EEBF7C',
    veil: CLEAR,
    glass: CLEAR,
    glassBed: CLEAR,
    glassBandWidth: 0,
    glassStrong: '#1B2C35',
    glassFlat: CLEAR,
    glassStrongFlat: '#1B2C35',
    rowGlass: CLEAR,
    fieldGlass: CLEAR,
    rimA: CLEAR,
    rimB: CLEAR,
    rimEnd: CLEAR,
    sheen: CLEAR,
    glassShadow: FLOAT_SHADOW,
    glassBlurIntensity: 0,
    glassMuted: '#A3B3B8',
    amount: '#EEBF7C',
    accent: '#EEBF7C',
    primaryGlass: '#EEBF7C',
    primaryGlassCore: '#EEBF7C',
    successGlass: '#EEBF7C',
    successGlassCore: '#EEBF7C',
    secondaryGlass: CLEAR,
    secondaryGlassCore: CLEAR,
    photoSecondaryGlass: CLEAR,
    photoSecondaryGlassCore: CLEAR,
    dangerOnGlass: '#F2A594',
    chipInPanel: CLEAR,
    chipInPanelLine: '#2A3E48',
    chipOwnerText: '#EEBF7C',
    onPrimaryGlass: '#1A2023',
    onSecondaryGlass: '#F0EBE0',
    buttonSpecular: CLEAR,
    buttonRim: CLEAR,
    buttonShadow: CLEAR,
    buttonPressLift: '#1F3039',
    glassTabSelected: '#283C46',
    glassTabOn: '#EEBF7C',
    glassChipProgress: CLEAR,
    glassChipProgressText: '#EEBF7C',
    glassChipDone: '#23403A',
    glassChipDoneText: '#A3CFB5',
    glassChipWait: '#3D3A2C',
    glassChipWaitText: '#ECCB8F',
    haloLight: CLEAR,
    haloDark: CLEAR,
    glassBandFade: 'rgb(18,32,40)',
    ...COMMON,
  },
};

/** 설정 화면 테마 칸 순서: 휴대폰 따라가기(기본) 먼저 */
export const THEME_ORDER: ThemeId[] = ['day', 'dusk', 'night'];
export const THEME_MODE_ORDER: ThemeMode[] = ['system', 'day', 'dusk', 'night'];
export const DEFAULT_THEME_MODE: ThemeMode = 'system';
/** 휴대폰 모드를 모를 때(첫 그림·테스트) 쓰는 테마 */
export const DEFAULT_THEME_ID: ThemeId = 'day';
/** 옛 키 그대로 쓴다. 값만 새 이름(system·day·dusk·night)으로 바뀌고, 옛 값은 읽을 때 옮긴다 */
export const THEME_STORAGE_KEY = 'moyeogo.theme.v1';

export const THEME_MODE_LABEL: Record<ThemeMode, string> = { system: '휴대폰 따라가기', day: '낮', dusk: '노을', night: '밤' };

/**
 * 옛 테마 값 → 새 테마 선택 (261222_52 매핑).
 *  C 맑은 바다(옛 기본) → system(휴대폰 따라가기, 새 기본) / A 깊은 밤 → night / B 종이 위 유리(밝은 색) → day.
 *  새 값은 그대로, 그 밖의 값·없음 → system.
 */
export const LEGACY_THEME_MAP: Readonly<Record<string, ThemeMode>> = { C: 'system', A: 'night', B: 'day' };

export function parseThemeMode(value: unknown): ThemeMode {
  if (value === 'system' || value === 'day' || value === 'dusk' || value === 'night') return value;
  if (typeof value === 'string' && Object.prototype.hasOwnProperty.call(LEGACY_THEME_MAP, value)) return LEGACY_THEME_MAP[value];
  return DEFAULT_THEME_MODE;
}

/** 저장값을 읽어 새 선택값과 "다시 저장해야 하는지"(옛 값·깨진 값)를 돌려준다 */
export function migrateStoredThemeMode(value: unknown): { mode: ThemeMode; rewrite: boolean } {
  const mode = parseThemeMode(value);
  const rewrite = value !== null && value !== undefined && value !== mode;
  return { mode, rewrite };
}

/** 선택값 + 휴대폰 모드 → 실제 테마. system: 어두움 → 밤, 그 밖(밝음·모름) → 낮 */
export function resolveThemeId(mode: ThemeMode, colorScheme: string | null | undefined): ThemeId {
  if (mode !== 'system') return mode;
  return colorScheme === 'dark' ? 'night' : 'day';
}

/** 옛 이름 호환: 테마 id만 받는 곳 */
export function parseThemeId(value: unknown): ThemeId {
  return resolveThemeId(parseThemeMode(value), null);
}

/** B안 규격 1-3: 사진이 없는 자리의 하늘 (고정 색, 시각 계산 없음). Theme 키가 아니라 테마별 상수 */
export const NO_PHOTO_SKY: Record<ThemeId, ThemeGradient> = {
  day: {
    colors: ['#5F9DBB', '#86B6CB', '#B3D2DC', '#E4EEEC', '#4F8C9F', '#7FB0BE', 'rgba(180,210,220,0.75)', 'rgba(217,230,234,0)'],
    locations: [0, 0.26, 0.5, 0.659, 0.661, 0.8, 0.92, 1],
  },
  dusk: {
    colors: ['#8F9BB6', '#A9B0BF', '#CDC5B3', '#E8C98A', '#F5DBA0', '#56637F', '#8491AB', 'rgba(172,180,197,0.75)', 'rgba(203,207,210,0)'],
    locations: [0, 0.22, 0.42, 0.57, 0.659, 0.661, 0.78, 0.91, 1],
  },
  night: {
    colors: ['#182B38', '#26414F', '#3A5160', '#6D6A72', '#B08D72', '#D6B078', '#0F1D25', '#152A34', '#122028'],
    locations: [0, 0.22, 0.38, 0.52, 0.61, 0.66, 0.662, 0.8, 1],
  },
};

/** 사진 위 글자 덮개 — 테마와 무관하게 고정 */
export const photoOverlay = { bg: 'rgba(0,0,0,0.55)', text: '#FFFFFF' } as const;

/**
 * 로그인·가입·비밀번호 찾기 테마. 옛 유리안은 사진 전체 배경 위 흰 글자 카드였지만,
 * B안(규격 8-15)은 같은 바탕 그라데이션 위 보통 글자라 고른 테마를 그대로 쓴다. 키는 사용처 호환으로 남김.
 */
export const photoCardThemes: Record<ThemeId, Theme> = themes;

/**
 * B안 규격 §5: 사진(또는 하늘) 위 머리줄이 읽히게 위쪽에 까는 그늘. 사진 위 고정 색.
 * 261223_56 (재점검 1, 하늘처럼 위가 밝은 사진): 맨 위 .60 → 머리줄 아래 끝(상태바+48) .55 → 그 아래 72에 걸쳐 0.
 * 가운데 자리(locations[1])는 상태바 높이에 따라 TopShade가 다시 계산한다. 새하얀 사진에서도 #FFFFFF 글자 4.8
 */
export const PHOTO_TOP_SHADE: ThemeGradient = { colors: ['rgba(0,0,0,0.6)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0)'], locations: [0, 0.4, 1] };
/** 261223_56: 사진 위 머리줄 글자·아이콘(로고·종·뒤로·⋯) — 세 테마 모두 흰색 */
export const PHOTO_CHROME_TEXT = '#FFFFFF';
/** B안 규격 8-3: 사진 모아보기 칸의 "대표"·"나만 보기" 글자 뒤 아래쪽 그늘 (검정 0 → .5, 위→아래) */
/** 261223_55 (점검 1-4): 칸 아래 40%에 검정 0 → .72 — 밝은 사진 위 "나만 보기"도 4.5 이상 */
export const PHOTO_BADGE_SHADE: ThemeGradient = { colors: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.72)'], locations: [0, 1] };
/** 261223_55 (점검 1-5): 밤 내기 그림 뒤 판. 그림 선(betLadderLine 등)이 세 테마 공용이라 밤에만 깐다 */
export const BET_PLATE = '#C9D2D5';
/** 사진 칸 배지 글자(그늘 위) */
export const PHOTO_BADGE_TEXT = '#FFFFFF';
/** 261223_59d 구성안 5-2: 여러 장 고르기에서 안 고른 사진의 표시 원(사진 위 고정 색) — 검정 .42 바탕 + 흰 테두리 */
export const PHOTO_PICK_FILL = 'rgba(0,0,0,0.42)';
export const PHOTO_PICK_RING = '#FFFFFF';

const photoChromeCache = new WeakMap<Theme, Theme>();
/**
 * 사진 위 머리줄(로고·종·뒤로·⋯)용 테마: 글자·아이콘을 PHOTO_CHROME_TEXT(#FFFFFF, 261223_56)로.
 * 테마마다 한 객체만 만들어 makeStyleHook 캐시가 그대로 듣게 한다.
 */
export function photoChromeTheme(t: Theme): Theme {
  let derived = photoChromeCache.get(t);
  if (!derived) {
    derived = { ...t, ink: PHOTO_CHROME_TEXT, onSecondaryGlass: PHOTO_CHROME_TEXT, statusBar: 'light' };
    photoChromeCache.set(t, derived);
  }
  return derived;
}

/**
 * 간편 로그인 버튼 색 (규격 8-15, 261222_54c): 두 회사가 정한 색·표식 규칙 그대로. 테마 색으로 바꾸지 않는다.
 * 카카오 로그인 디자인 가이드(노랑 #FEE500, 표식·글자 #000000 85%), Google 로그인 브랜딩(흰 바탕, #747775 테두리, #1F1F1F 글자, 4색 G)
 */
export const SOCIAL_BRAND = {
  kakao: { bg: '#FEE500', text: 'rgba(0,0,0,0.85)', mark: '#000000' },
  google: { bg: '#FFFFFF', edge: '#747775', text: '#1F1F1F', mark: '#4285F4' },
} as const;
