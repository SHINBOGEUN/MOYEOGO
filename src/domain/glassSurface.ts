// 표면 바탕 결정 (글래스 v4c 구성안 docs/02_디자인/글래스_v4_구성안.md §2·§10). React Native import 금지 — node 테스트에서 직접 읽는다.
// 표면 종류:
//   panel  = 유리 판(카드·탭 바·머리줄·아래 버튼 줄·토스트): 흐림 + glass
//   strong = 시트·확인창: 흐림 + glassStrong
//   row    = 판 안 행: 흐림 없음, rowGlass (판이 이미 흐림)
//   field  = 입력칸: 흐림 없음, fieldGlass + 안쪽 그림자
//   photo  = v3 사진 위 유리 (261217_18에서 정리)
//   solid  = v3 내용 판 (261217_18에서 panel로 옮김)
// 어떤 결과도 "빈(투명) 판"이 아니다: blur는 채움과 함께, flat은 더 진한 대체 채움, tint는 채움만, solid는 불투명 판.

export type GlassSurfaceKind = 'panel' | 'strong' | 'row' | 'field' | 'photo' | 'solid';
/**
 * blur  = 흐림 + 반투명 채움
 * flat  = 흐림 불가 대체(panel → glassFlat, strong → glassStrongFlat, photo → 검정 62%)
 * tint  = 흐림 없이 반투명 채움만(row·field)
 * solid = 불투명 v3 판(solid 종류, 또는 유리 효과 줄이기의 panel·strong·row·field)
 */
export type GlassSurfaceResolved = 'blur' | 'flat' | 'tint' | 'solid';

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

export function canBlur(input: Omit<GlassSurfaceInput, 'kind' | 'reduced'>): boolean {
  if (!input.blurEnabled) return false;
  if (input.platform === 'ios') return true;
  if (input.platform !== 'android') return false;
  return input.apiLevel >= MIN_ANDROID_API && input.blurTargetReady;
}

export function resolveGlassSurface(input: GlassSurfaceInput): GlassSurfaceResolved {
  if (input.kind === 'solid') return 'solid';
  if (input.kind === 'photo') {
    if (input.reduced) return 'flat';
    return canBlur(input) ? 'blur' : 'flat';
  }
  // 유리 효과 줄이기 → 모든 유리는 v3 불투명 판
  if (input.reduced) return 'solid';
  if (input.kind === 'row' || input.kind === 'field') return 'tint';
  return canBlur(input) ? 'blur' : 'flat';
}
