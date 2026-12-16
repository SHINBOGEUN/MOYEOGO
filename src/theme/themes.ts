// 글래스 v3 테마 3종 토큰. 정본: docs/02_디자인/글래스_시안/gen_v3.py `T`·`COMMON` (구성안 docs/02_디자인/글래스_v3_구성안.md §3).
// 원칙: 내용은 단색 판(surface), 유리는 떠 있는 것(chrome*)과 사진 위(photo*)에만.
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
  /** + 버튼(primary 단색 원) 안쪽 1px 흰 25% */
  fabEdge: string;
  chromeBlurIntensity: number;
  radiusSurface: number;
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
  fabEdge: 'rgba(255,255,255,0.25)',
  chromeBlurIntensity: 80,
  radiusSurface: 20,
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
