import { createContext, useContext, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import type { GlassSurfaceKind } from '../domain/glassSurface';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';

// B안 표면 (작업지시 261222_52, 시안 docs/02_디자인/방향_시안4 .B). 흐림·투명 유리 없음 — 옛 유리 규칙 폐지.
// 이름(GlassSurface)과 kind는 화면 코드가 그대로 쓰도록 남겼다.
// 정본 docs/02_디자인/B안_규격.md §3·§4 ("카드 상자로 묶지 않고 여백으로 나눈다").
//  panel  = 내용 묶음: 바탕 없음(theme.glass = 투명), 테두리·그림자 없음. 자리·안쪽 여백만
//  strong = 시트·확인 창·⋯ 메뉴: surface(glassStrong) + 그림자 0 8 28 (규격 §3), 모서리 22
//  row    = 판 안 행: 바탕 없음(rowGlass = 투명)
//  field  = 입력칸: 상자 없음, 아래 1px fieldEdge (규격 4-2)
export { GLASS_BLUR_ENABLED } from './glassConfig';
export type { GlassSurfaceKind } from '../domain/glassSurface';

export type BlurTargetRef = ComponentRef<typeof View>;
/** 옛 Android 흐림 대상. B안은 흐림을 쓰지 않아 늘 null (키만 유지) */
export const BackgroundBlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);

/** Modal 안(별도 창). B안은 흐림이 없어 하는 일 없음 — 사용처 호환용 */
export function ModalGlassScope({ children }: { children: ReactNode }) {
  return (
    <BackgroundBlurTargetContext.Provider value={null}>{children}</BackgroundBlurTargetContext.Provider>
  );
}

/** 시트 위쪽·확인 창 모서리 (규격 §3) */
export const GLASS_SHEET_RADIUS = 22;

export const ANDROID_API_LEVEL = Platform.OS === 'android' ? Number(Platform.Version) : 0;

/** 옛 BlurView 세기 보정. 남은 흐림 사용처 호환용 */
export function blurIntensityProps(intensity: number): { intensity: number; blurReductionFactor?: number } {
  if (Platform.OS !== 'android') return { intensity };
  return { intensity: intensity * 0.1, blurReductionFactor: 0.4 };
}

/** B안: 흐림을 쓰지 않는다(blur 늘 false). reduced는 옛 "유리 효과 줄이기" 값 그대로 돌려준다 */
export function useGlassBlurAvailable(): { reduced: boolean; blur: boolean; target: RefObject<BlurTargetRef | null> | null } {
  const { reduced } = useGlassPrefs();
  const target = useContext(BackgroundBlurTargetContext);
  return { reduced, blur: false, target };
}

type GlassSurfaceProps = ViewProps & {
  kind: GlassSurfaceKind;
  /** 기본 = 판 20, 시트 22, 행 16, 입력 0 */
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function GlassSurface({ kind, radius, style, children, ...viewProps }: GlassSurfaceProps) {
  const styles = useSurfaceStyles();
  return (
    <View {...viewProps} style={[styles[kind], radius !== undefined ? { borderRadius: radius } : null, style]}>
      {children}
    </View>
  );
}

const useSurfaceStyles = makeStyleHook((t: Theme) => ({
  panel: { borderRadius: t.radius.card, backgroundColor: t.glass } satisfies ViewStyle,
  strong: { borderRadius: GLASS_SHEET_RADIUS, backgroundColor: t.glassStrong, boxShadow: `0px 8px 28px ${t.glassShadow}` } satisfies ViewStyle,
  row: { borderRadius: 16, backgroundColor: t.rowGlass } satisfies ViewStyle,
  field: { borderRadius: 0, backgroundColor: t.fieldGlass, borderBottomWidth: 1, borderColor: t.fieldEdge } satisfies ViewStyle,
}));
