import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { resolveGlassSurface, type GlassSurfaceKind, type GlassSurfaceResolved } from '../domain/glassSurface';
import { withAlpha } from '../theme/color';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { GLASS_BLUR_ENABLED } from './glassConfig';

// 글래스 v4c 표면 (구성안 docs/02_디자인/글래스_v4_구성안.md §2·§10). 흐림(expo-blur)은 이 부품과 GlassButton 안에서만 쓴다.
//  panel  = 유리 판: 그림자 0 12 32 → 흐림 → glass 채움 → (v4d §11-3) 안쪽 받침 glassBed(가장자리 7px 띠 제외) → 위 0→42% 광택 → 1px 테두리(왼쪽 위 rimA → rimB → 오른쪽 아래 rimEnd)
//  strong = 시트·확인창: panel과 같고 채움만 glassStrong
//  row    = 판 안 행: 흐림 없음, rowGlass + 위 1px 빛 + 둘레
//  field  = 입력칸: 흐림 없음, fieldGlass + 안쪽 그림자
// 흐림 불가(Android 11 이하·대상 없음) → 같은 층 + 진한 대체 채움(glassFlat·glassStrongFlat). 유리 효과 줄이기 → v3 불투명 판. 렌즈 없음.
export { GLASS_BLUR_ENABLED } from './glassConfig';
export type { GlassSurfaceKind } from '../domain/glassSurface';

export type BlurTargetRef = ComponentRef<typeof View>;
// Android 흐림 대상 ①: 화면 전체 배경 사진(GlassBackgroundProvider의 BlurTargetView). 모든 유리 판·버튼이 이 배경을 흐린다.
export const BackgroundBlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);

/** Modal 안(별도 창): 흐림 대상이 다른 창에 있으므로 비워 둔다 → Android는 진한 대체 채움, iOS는 대상 없이 흐림 */
export function ModalGlassScope({ children }: { children: ReactNode }) {
  return (
    <BackgroundBlurTargetContext.Provider value={null}>{children}</BackgroundBlurTargetContext.Provider>
  );
}

/** 떠 있는 시트 모서리 (구성안 §2: 판 24) */
export const GLASS_SHEET_RADIUS = 24;

const CORNER_KEYS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'] as const;

export const ANDROID_API_LEVEL = Platform.OS === 'android' ? Number(Platform.Version) : 0;

// Android expo-blur는 tint 색 덮개를 (intensity/100 × 0.69~0.78) 알파로 흐림 위에 깐다(A dark #191919 ≈ .48, C·B light 흰 ≈ .55).
// 그 위에 glass·glassBed를 또 얹으면 A 판이 거의 검은 불투명 판이 된다(261217 모임 탭 빈 카드). 표면 색은 테마 토큰만 쓰도록
// intensity를 1/10로 낮춰 덮개를 지우고, blurReductionFactor(기본 4)도 같은 비율로 낮춰 흐림 반경은 그대로 둔다.
const ANDROID_TINT_SCALE = 0.1;
const DEFAULT_BLUR_REDUCTION = 4;
export function blurIntensityProps(intensity: number): { intensity: number; blurReductionFactor?: number } {
  if (Platform.OS !== 'android') return { intensity };
  return { intensity: intensity * ANDROID_TINT_SCALE, blurReductionFactor: DEFAULT_BLUR_REDUCTION * ANDROID_TINT_SCALE };
}

/** 지금 흐림을 쓸 수 있는지 (GlassButton용). 판 안 버튼은 흐림을 쓰지 않으므로 떠 있는 버튼만 묻는다 */
export function useGlassBlurAvailable(): { reduced: boolean; blur: boolean; target: RefObject<BlurTargetRef | null> | null } {
  const { reduced } = useGlassPrefs();
  const target = useContext(BackgroundBlurTargetContext);
  const resolved = resolveGlassSurface({
    kind: 'panel',
    reduced,
    platform: Platform.OS,
    apiLevel: ANDROID_API_LEVEL,
    blurEnabled: GLASS_BLUR_ENABLED,
    blurTargetReady: target !== null,
  });
  return { reduced, blur: resolved === 'blur', target };
}

type GlassSurfaceProps = ViewProps & {
  kind: GlassSurfaceKind;
  /** 기본 = 판·시트 24, 행 16, 입력 14 */
  radius?: number;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

function cornerStyle(flat: ViewStyle, radius: number): ViewStyle {
  // 시트처럼 위 모서리만 둥근 경우도 바탕 층이 같은 모양을 따르게 한다
  return {
    borderRadius: radius,
    ...Object.fromEntries(CORNER_KEYS.filter((key) => typeof flat[key] === 'number').map((key) => [key, flat[key]])),
  };
}

function defaultRadius(theme: Theme, kind: GlassSurfaceKind): number {
  if (kind === 'panel' || kind === 'strong') return GLASS_SHEET_RADIUS;
  if (kind === 'row') return 16;
  return theme.radius.field;
}

export function GlassSurface({ kind, radius: radiusProp, style, children, ...viewProps }: GlassSurfaceProps) {
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  const target = useContext(BackgroundBlurTargetContext);

  const resolved = resolveGlassSurface({
    kind,
    reduced,
    platform: Platform.OS,
    apiLevel: ANDROID_API_LEVEL,
    blurEnabled: GLASS_BLUR_ENABLED,
    blurTargetReady: target !== null,
  });

  const flat = StyleSheet.flatten(style) ?? {};
  const radius = radiusProp ?? (typeof flat.borderRadius === 'number' ? flat.borderRadius : defaultRadius(theme, kind));
  const radiusStyle = cornerStyle(flat, radius);
  const isPanel = (kind === 'panel' || kind === 'strong') && resolved !== 'solid';

  return (
    <View {...viewProps} style={[shellStyle(theme, kind, resolved, radius), style]}>
      {resolved === 'blur' || isPanel ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, radiusStyle, { overflow: 'hidden' }]}>
          {resolved === 'blur' ? (
            <BlurView
              tint={theme.chromeTint}
              {...blurIntensityProps(theme.glassBlurIntensity)}
              blurTarget={target ?? undefined}
              blurMethod="dimezisBlurViewSdk31Plus"
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: fillColor(theme, kind, resolved) }]} />
          {resolved === 'blur' && isPanel ? (
            // v4d L4: 가장자리 띠(glassBandWidth)는 맑게 두고 안쪽만 글자 받침(glassBed). 흐림 개수는 그대로
            <View style={[bedStyle(radiusStyle, theme.glassBandWidth), { backgroundColor: theme.glassBed }]} />
          ) : null}
          {isPanel ? (
            <LinearGradient
              colors={[theme.sheen, withAlpha(theme.sheen, 0)]}
              locations={[0, 0.42]}
              style={StyleSheet.absoluteFill}
            />
          ) : null}
        </View>
      ) : null}
      {isPanel ? (
        // 1px 테두리: 135° 그라데이션을 변마다 색으로 근사 (왼쪽·위 rimA, 오른쪽 rimB, 아래 rimEnd)
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            radiusStyle,
            { borderWidth: 1, borderTopColor: theme.rimA, borderLeftColor: theme.rimA, borderRightColor: theme.rimB, borderBottomColor: theme.rimEnd },
          ]}
        />
      ) : null}
      {children}
    </View>
  );
}

/** 안쪽 받침: inset = 띠 폭, 모서리 = 바깥 − 띠 폭(0 아래로는 안 감) */
function bedStyle(radiusStyle: ViewStyle, band: number): ViewStyle {
  const inner = (value: unknown) => Math.max(0, (typeof value === 'number' ? value : 0) - band);
  return {
    position: 'absolute',
    top: band,
    left: band,
    right: band,
    bottom: band,
    borderRadius: inner(radiusStyle.borderRadius),
    ...Object.fromEntries(CORNER_KEYS.filter((key) => typeof radiusStyle[key] === 'number').map((key) => [key, inner(radiusStyle[key])])),
  };
}

function fillColor(theme: Theme, kind: GlassSurfaceKind, resolved: GlassSurfaceResolved): string {
  if (kind === 'strong') return resolved === 'blur' ? theme.glassStrong : theme.glassStrongFlat;
  return resolved === 'blur' ? theme.glass : theme.glassFlat;
}

function shellStyle(theme: Theme, kind: GlassSurfaceKind, resolved: GlassSurfaceResolved, radius: number): ViewStyle {
  if (resolved === 'solid') {
    // v3 불투명 판 (유리 효과 줄이기)
    if (kind === 'field') return { borderRadius: radius, backgroundColor: theme.fieldBg, borderWidth: 1, borderColor: theme.fieldEdge };
    return {
      borderRadius: radius,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.surfaceEdge,
      boxShadow: theme.isDark ? undefined : `0px 1px 2px ${theme.surfaceShadow}`,
    };
  }
  if (kind === 'row') {
    return { borderRadius: radius, backgroundColor: theme.rowGlass, borderWidth: 1, borderColor: theme.rimB, borderTopColor: theme.rimA };
  }
  if (kind === 'field') {
    return {
      borderRadius: radius,
      backgroundColor: theme.fieldGlass,
      borderWidth: 1,
      borderColor: theme.rimB,
      boxShadow: `inset 0px 2px 6px ${theme.glassShadow}`,
    };
  }
  // panel·strong: 채움은 안쪽 층이 그리고, 바깥은 그림자만
  return { borderRadius: radius, backgroundColor: 'transparent', boxShadow: `0px 12px 32px ${theme.glassShadow}` };
}
