// 글래스 테마 3종 토큰. 정본: docs/02_디자인/글래스_시안/tokens.py (값·키 이름 그대로).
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
  pageBg: string;
  bgBase: string[];
  blobs: string[];
  blobAlpha: number;
  glass: string;
  glassOnBlur: string;
  glassStrong: string;
  blurTint: 'light' | 'dark';
  blurIntensity: number;
  glassEdge: string;
  glassEdgeInner: string;
  shadow: string;
  ink: string;
  muted: string;
  faint: string;
  link: string;
  /** undefined = 시스템 기본 글꼴(sans), 'serif' = 명조 계열 */
  headingFamily: string | undefined;
  headingWeight: '700' | '800';
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  primaryPale: string;
  primaryPaleText: string;
  secondaryBg: string;
  secondaryEdge: string;
  secondaryText: string;
  secondaryPressed: string;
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
  line: string;
  navIcon: string;
  navSelectedRing: string;
  navSelectedDot: string;
  accentTeal: string;
  accentRust: string;
  scrim: string;
  skeleton: string;
  toggleOff: string;
  toggleOn: string;
  knob: string;
  keyboardAppearance: 'light' | 'dark';
  radius: ThemeRadius;
  // ---- 리퀴드 글래스 v2 (tokens.py V2 블록) ----
  glassV2: string;
  glassBarV2: string;
  rimTop: string;
  rimBottom: string;
  sheenTop: string;
  sheenBottom: string;
  specular: string;
  primaryGlass: string;
  buttonSheen: string;
  secondaryGlass: string;
  successGlass: string;
  shadowDeep: string;
  shadowContact: string;
};

const RADIUS: ThemeRadius = { card: 22, photo: 26, nav: 26, row: 18, field: 14, button: 16 };

export const themes: Record<ThemeId, Theme> = {
  C: {
    id: 'C',
    name: '맑은 바다',
    isDark: false,
    statusBar: 'dark',
    default: true,
    pageBg: '#E8F4FA',
    bgBase: ['#EAF6FB', '#E3F0FB', '#EEF8F3'],
    blobs: ['#4FD1DF', '#7AA6FF', '#8FE6BD', '#FF9D7E'],
    blobAlpha: 0.8,
    glass: 'rgba(255,255,255,0.70)',
    glassOnBlur: 'rgba(255,255,255,0.55)',
    glassStrong: 'rgba(255,255,255,0.82)',
    blurTint: 'light',
    blurIntensity: 50,
    glassEdge: 'rgba(255,255,255,0.85)',
    glassEdgeInner: 'rgba(15,42,58,0.06)',
    shadow: 'rgba(30,80,120,0.14)',
    ink: '#0F2A3A',
    muted: '#35525F',
    faint: '#456170',
    link: '#0A6670',
    headingFamily: undefined,
    headingWeight: '800',
    primary: '#0E7C86',
    primaryPressed: '#0A5F67',
    onPrimary: '#FFFFFF',
    primaryPale: '#D3ECEF',
    primaryPaleText: '#0A5D65',
    secondaryBg: 'rgba(255,255,255,0.78)',
    secondaryEdge: '#5F7D8A',
    secondaryText: '#0F2A3A',
    secondaryPressed: 'rgba(255,255,255,0.95)',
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
    disabledBg: '#D5E2E8',
    disabledText: '#56707C',
    warnPale: '#F8E6D6',
    warnText: '#8A4612',
    neutralPale: 'rgba(15,42,58,0.07)',
    neutralText: '#2D4653',
    fieldBg: 'rgba(255,255,255,0.80)',
    fieldEdge: '#5F7D8A',
    placeholder: '#56707C',
    focusEdge: '#0E7C86',
    line: 'rgba(15,42,58,0.12)',
    navIcon: '#2F6670',
    navSelectedRing: '#0E7C86',
    navSelectedDot: '#E0603F',
    accentTeal: '#0E7C86',
    accentRust: '#E0603F',
    scrim: 'rgba(10,30,45,0.45)',
    skeleton: 'rgba(15,42,58,0.08)',
    toggleOff: '#5F7D8A',
    toggleOn: '#0E7C86',
    knob: '#FFFFFF',
    keyboardAppearance: 'light',
    radius: RADIUS,
    glassV2: 'rgba(255,255,255,0.52)',
    glassBarV2: 'rgba(255,255,255,0.60)',
    rimTop: 'rgba(255,255,255,0.95)',
    rimBottom: 'rgba(255,255,255,0.20)',
    sheenTop: 'rgba(255,255,255,0.50)',
    sheenBottom: 'rgba(255,255,255,0.00)',
    specular: 'rgba(255,255,255,0.90)',
    primaryGlass: 'rgba(11,104,113,0.94)',
    buttonSheen: 'rgba(255,255,255,0.16)',
    secondaryGlass: 'rgba(255,255,255,0.40)',
    successGlass: 'rgba(29,96,66,0.94)',
    shadowDeep: 'rgba(20,70,110,0.20)',
    shadowContact: 'rgba(20,70,110,0.12)',
  },
  A: {
    id: 'A',
    name: '밤 노을',
    isDark: true,
    statusBar: 'light',
    default: false,
    pageBg: '#1D1735',
    bgBase: ['#17132F', '#221A3D', '#2B1A2E'],
    blobs: ['#E0674B', '#7B5CFF', '#25B3A6', '#FF9F6B'],
    blobAlpha: 0.6,
    glass: 'rgba(34,27,64,0.74)',
    glassOnBlur: 'rgba(34,27,64,0.60)',
    glassStrong: 'rgba(26,21,50,0.88)',
    blurTint: 'dark',
    blurIntensity: 40,
    glassEdge: 'rgba(255,255,255,0.16)',
    glassEdgeInner: 'rgba(255,255,255,0.05)',
    shadow: 'rgba(0,0,0,0.35)',
    ink: '#F6F3FB',
    muted: '#D3CCE4',
    faint: '#C0B7D6',
    link: '#7FE0D4',
    headingFamily: undefined,
    headingWeight: '800',
    primary: '#FF8A66',
    primaryPressed: '#EE7350',
    onPrimary: '#24142A',
    primaryPale: 'rgba(255,138,102,0.20)',
    primaryPaleText: '#FFC9B6',
    secondaryBg: 'rgba(255,255,255,0.10)',
    secondaryEdge: '#8F86AD',
    secondaryText: '#F6F3FB',
    secondaryPressed: 'rgba(255,255,255,0.18)',
    success: '#4CC38F',
    successPressed: '#3BAA7A',
    onSuccess: '#0E2A1D',
    successPale: 'rgba(76,195,143,0.20)',
    successText: '#A6F0CC',
    danger: '#FF6B9A',
    dangerPressed: '#F04F84',
    onDanger: '#2A0A18',
    dangerPale: 'rgba(255,107,154,0.18)',
    dangerText: '#FFB0CB',
    disabledBg: 'rgba(255,255,255,0.10)',
    disabledText: '#A79EBF',
    warnPale: 'rgba(255,177,92,0.20)',
    warnText: '#FFDDB0',
    neutralPale: 'rgba(255,255,255,0.12)',
    neutralText: '#E9E4F7',
    fieldBg: 'rgba(255,255,255,0.07)',
    fieldEdge: '#8F86AD',
    placeholder: '#BDB4D4',
    focusEdge: '#7FE0D4',
    line: 'rgba(255,255,255,0.14)',
    navIcon: '#A9DDD6',
    navSelectedRing: '#7FE0D4',
    navSelectedDot: '#FF8A66',
    accentTeal: '#7FE0D4',
    accentRust: '#FF8A66',
    scrim: 'rgba(5,4,15,0.60)',
    skeleton: 'rgba(255,255,255,0.10)',
    toggleOff: '#8F86AD',
    toggleOn: '#FF8A66',
    knob: '#FFFFFF',
    keyboardAppearance: 'dark',
    radius: RADIUS,
    glassV2: 'rgba(40,32,74,0.72)',
    glassBarV2: 'rgba(30,24,58,0.62)',
    rimTop: 'rgba(255,255,255,0.42)',
    rimBottom: 'rgba(255,255,255,0.05)',
    sheenTop: 'rgba(255,255,255,0.07)',
    sheenBottom: 'rgba(255,255,255,0.00)',
    specular: 'rgba(255,255,255,0.40)',
    primaryGlass: 'rgba(255,138,102,0.92)',
    buttonSheen: 'rgba(255,255,255,0.14)',
    secondaryGlass: 'rgba(255,255,255,0.10)',
    successGlass: 'rgba(76,195,143,0.92)',
    shadowDeep: 'rgba(0,0,0,0.45)',
    shadowContact: 'rgba(0,0,0,0.30)',
  },
  B: {
    id: 'B',
    name: '종이 위 유리',
    isDark: false,
    statusBar: 'dark',
    default: false,
    pageBg: '#F6F2E8',
    bgBase: ['#F8F3E8', '#F3ECDD', '#EFE5D3'],
    blobs: ['#EFB79A', '#BFD9C9', '#E8D2A6', '#F2A98C'],
    blobAlpha: 0.7,
    glass: 'rgba(255,252,245,0.72)',
    glassOnBlur: 'rgba(255,252,245,0.62)',
    glassStrong: 'rgba(255,252,245,0.86)',
    blurTint: 'light',
    blurIntensity: 40,
    glassEdge: 'rgba(255,255,255,0.90)',
    glassEdgeInner: 'rgba(32,34,31,0.07)',
    shadow: 'rgba(120,90,50,0.12)',
    ink: '#20221F',
    muted: '#5B554B',
    faint: '#655E53',
    link: '#8F3526',
    headingFamily: 'serif',
    headingWeight: '700',
    primary: '#B84731',
    primaryPressed: '#8F3526',
    onPrimary: '#FFFFFF',
    primaryPale: '#F5E1D8',
    primaryPaleText: '#8F3526',
    secondaryBg: 'rgba(255,255,255,0.75)',
    secondaryEdge: '#8C8475',
    secondaryText: '#20221F',
    secondaryPressed: 'rgba(255,255,255,0.95)',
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
    neutralPale: 'rgba(32,34,31,0.06)',
    neutralText: '#4A453D',
    fieldBg: 'rgba(255,255,255,0.75)',
    fieldEdge: '#8C8475',
    placeholder: '#6B6458',
    focusEdge: '#2F7F7A',
    line: 'rgba(32,34,31,0.11)',
    navIcon: '#527B7D',
    navSelectedRing: '#2F7F7A',
    navSelectedDot: '#B84731',
    accentTeal: '#2F7F7A',
    accentRust: '#B84731',
    scrim: 'rgba(32,34,31,0.40)',
    skeleton: 'rgba(32,34,31,0.07)',
    toggleOff: '#8C8475',
    toggleOn: '#B84731',
    knob: '#FFFFFF',
    keyboardAppearance: 'light',
    radius: RADIUS,
    glassV2: 'rgba(255,252,245,0.55)',
    glassBarV2: 'rgba(255,252,245,0.64)',
    rimTop: 'rgba(255,255,255,0.95)',
    rimBottom: 'rgba(255,255,255,0.25)',
    sheenTop: 'rgba(255,255,255,0.45)',
    sheenBottom: 'rgba(255,255,255,0.00)',
    specular: 'rgba(255,255,255,0.90)',
    primaryGlass: 'rgba(160,60,41,0.94)',
    buttonSheen: 'rgba(255,255,255,0.16)',
    secondaryGlass: 'rgba(255,255,255,0.42)',
    successGlass: 'rgba(29,96,66,0.94)',
    shadowDeep: 'rgba(110,80,40,0.18)',
    shadowContact: 'rgba(110,80,40,0.10)',
  },
};

/** 렌즈(Skia 굴절) 상수 — 세 테마 공통. 구성안 §3a. ior 허용 1.2~1.5, 휨 = (ior−1)×20px */
export const lens = { ior: 1.3, edge: 12, blur: 5, highlight: 0.55, inner: 0.10, maxScale: 2 } as const;

/** 설정 화면 카드 순서: 기본(C) 먼저 */
export const THEME_ORDER: ThemeId[] = ['C', 'A', 'B'];
export const DEFAULT_THEME_ID: ThemeId = 'C';
export const THEME_STORAGE_KEY = 'moyeogo.theme.v1';

/** 사진 위 글자 덮개 — 테마와 무관하게 고정 */
export const photoOverlay = { bg: 'rgba(0,0,0,0.55)', text: '#FFFFFF' } as const;

export function parseThemeId(value: unknown): ThemeId {
  return value === 'A' || value === 'B' || value === 'C' ? value : DEFAULT_THEME_ID;
}
