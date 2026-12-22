// B안 글꼴: IBM Plex Sans KR (SIL OFL 1.1, assets/fonts/OFL.txt). 쓰는 굵기 300·400·500·600만 넣는다.
// 글자 스타일의 fontWeight → 굵기별 글꼴 이름. 600보다 굵은 값(700·800·bold)은 600으로 맞춘다.
// React Native import 금지 — node 단위 테스트(scripts/fonts.test.mjs)에서 직접 읽는다.

export type PlexWeight = '300' | '400' | '500' | '600';

/** Font.loadAsync에 넘기는 이름 (expo-font가 이 이름으로 등록) */
export const PLEX_FAMILY: Record<PlexWeight, string> = {
  '300': 'IBMPlexSansKR-Light',
  '400': 'IBMPlexSansKR-Regular',
  '500': 'IBMPlexSansKR-Medium',
  '600': 'IBMPlexSansKR-SemiBold',
};

/** 글꼴을 못 읽어도 이 시간(ms) 뒤에는 시스템 글꼴로 앱을 연다 */
export const FONT_LOAD_TIMEOUT_MS = 2500;

export function plexWeight(fontWeight: unknown): PlexWeight {
  if (fontWeight === 'bold') return '600';
  const n = typeof fontWeight === 'number' ? fontWeight : typeof fontWeight === 'string' ? Number(fontWeight) : NaN;
  if (!Number.isFinite(n)) return '400';
  if (n <= 300) return '300';
  if (n < 500) return '400';
  if (n < 600) return '500';
  return '600';
}

/** 굵기 → 글꼴 이름. fontWeight는 지운다(Android가 한 굵기 글꼴을 또 굵게 칠하지 않게) */
export function plexFontStyle(fontWeight: unknown): { fontFamily: string; fontWeight: 'normal' } {
  return { fontFamily: PLEX_FAMILY[plexWeight(fontWeight)], fontWeight: 'normal' };
}
