// 유리 판 바탕 결정 (구성안 docs/02_디자인/리퀴드글래스_v2_구성안.md §3b). React Native import 금지 — node 테스트에서 직접 읽는다.
// 내려가는 순서는 렌즈 → 흐림 → 그림 하나뿐. 'flat'은 유리 효과 줄이기 전용. 어떤 결과도 "빈(투명) 판"이 아니다.

export type GlassSurfaceRequest = 'lens' | 'blur' | 'paint';
export type GlassSurfaceResolved = 'lens' | 'blur' | 'paint' | 'flat';

export type GlassSurfaceInput = {
  requested: GlassSurfaceRequest;
  /** 앱 설정 "유리 효과 줄이기" 또는 iOS 투명도 줄이기 (실효값) */
  reduced: boolean;
  platform: string;
  /** Android API 수준 (iOS 등은 무시) */
  apiLevel: number;
  blurEnabled: boolean;
  lensEnabled: boolean;
  /** 셰이더 생성 성공 + 현재 크기와 맞는 배경 그림 있음 + 판 위치·크기 측정 끝 */
  lensReady: boolean;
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
  if (input.reduced) return 'flat';
  const oldAndroid = input.platform === 'android' && !(input.apiLevel >= MIN_ANDROID_API);
  if (input.requested === 'lens') {
    // 렌즈는 Android 12(API 31) 이상·iOS에서만 (측정 범위 밖은 그림)
    if (oldAndroid) return 'paint';
    if (input.lensEnabled && input.lensReady && (input.platform === 'ios' || input.platform === 'android')) return 'lens';
    return canBlur(input) ? 'blur' : 'paint';
  }
  if (input.requested === 'blur') return canBlur(input) ? 'blur' : 'paint';
  return 'paint';
}
