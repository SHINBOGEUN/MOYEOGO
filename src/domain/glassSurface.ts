// 표면 바탕 결정 (글래스 v3 구성안 docs/02_디자인/글래스_v3_구성안.md §2). React Native import 금지 — node 테스트에서 직접 읽는다.
// 표면 3종: chrome(떠 있는 유리) · photo(사진 위 유리) · solid(내용 판).
// 유리(chrome·photo)는 흐림 → 불투명 대체(flat) 하나로만 내려간다. 어떤 결과도 "빈(투명) 판"이 아니다.

export type GlassSurfaceKind = 'chrome' | 'photo' | 'solid';
/** blur = 흐림 + 반투명 채움, flat = 불투명 대체(chrome → chromeSolid, photo → 검정 62%), solid = 내용 판 */
export type GlassSurfaceResolved = 'blur' | 'flat' | 'solid';

export type GlassSurfaceInput = {
  kind: GlassSurfaceKind;
  /** 앱 설정 "유리 효과 줄이기" 또는 iOS 투명도 줄이기 (실효값) */
  reduced: boolean;
  platform: string;
  /** Android API 수준 (iOS 등은 무시) */
  apiLevel: number;
  blurEnabled: boolean;
  /** Android 흐림 대상(BlurTargetView) 연결됨. iOS는 대상이 필요 없다 */
  blurTargetReady: boolean;
};

const MIN_ANDROID_API = 31;

function canBlur(input: GlassSurfaceInput): boolean {
  if (!input.blurEnabled) return false;
  if (input.platform === 'ios') return true;
  if (input.platform !== 'android') return false;
  return input.apiLevel >= MIN_ANDROID_API && input.blurTargetReady;
}

export function resolveGlassSurface(input: GlassSurfaceInput): GlassSurfaceResolved {
  if (input.kind === 'solid') return 'solid';
  if (input.reduced) return 'flat';
  return canBlur(input) ? 'blur' : 'flat';
}
