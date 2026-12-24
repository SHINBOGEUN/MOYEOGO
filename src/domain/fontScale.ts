// 261224_65 M3 글자 배율 문턱 한 곳. 안드로이드 fontScale 1.3은 float(1.2999…)로 들어와 `>= 1.3`이 거짓이 된다.
// React Native import 금지 — scripts/font-scale.test.mjs가 직접 읽는다.

/** "글자 1.3배 이상" 판단 문턱(float 오차 허용) */
export const LARGE_FONT_SCALE = 1.29;

/** 글자 1.3배 이상(큰 글자 배치)인지 */
export function isLargeFontScale(fontScale: number): boolean {
  return fontScale >= LARGE_FONT_SCALE;
}
