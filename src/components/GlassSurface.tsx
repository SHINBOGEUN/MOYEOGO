import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { resolveGlassSurface, type GlassSurfaceKind, type GlassSurfaceResolved } from '../domain/glassSurface';
import { withAlpha } from '../theme/color';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { GLASS_BLUR_ENABLED } from './glassConfig';

// 글래스 v4c 표면 (구성안 docs/02_디자인/글래스_v4_구성안.md §2·§10). 흐림(expo-blur)은 이 부품과 GlassButton 안에서만 쓴다.
//  panel  = 유리 판: 그림자 0 12 32 → 흐림 → glass 채움 → 위 0→42% 광택 → 1px 테두리(왼쪽 위 rimA → rimB → 오른쪽 아래 rimEnd)
//  strong = 시트·확인창: panel과 같고 채움만 glassStrong
//  row    = 판 안 행: 흐림 없음, rowGlass + 위 1px 빛 + 둘레
//  field  = 입력칸: 흐림 없음, fieldGlass + 안쪽 그림자
//  photo  = v3 사진 위 유리, solid = v3 내용 판 (둘 다 261217_18에서 정리)
// 흐림 불가(Android 11 이하·대상 없음) → 같은 층 + 진한 대체 채움(glassFlat·glassStrongFlat). 유리 효과 줄이기 → v3 불투명 판. 렌즈 없음.
export { GLASS_BLUR_ENABLED } from './glassConfig';
export type { GlassSurfaceKind } from '../domain/glassSurface';

export type BlurTargetRef = ComponentRef<typeof View>;
// Android 흐림 대상 ①: 화면 전체 배경 사진(GlassBackgroundProvider의 BlurTargetView). 모든 유리 판·버튼이 이 배경을 흐린다.
export const BackgroundBlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);
// Android 흐림 대상 ②: v3 표지 사진 프레임(PhotoBlurFrame). 없으면 배경 대상을 쓴다.
const PhotoBlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);

/** Modal 안(별도 창): 흐림 대상이 다른 창에 있으므로 비워 둔다 → Android는 진한 대체 채움, iOS는 대상 없이 흐림 */
export function ModalGlassScope({ children }: { children: ReactNode }) {
  return (
    <BackgroundBlurTargetContext.Provider value={null}>
      <PhotoBlurTargetContext.Provider value={null}>{children}</PhotoBlurTargetContext.Provider>
    </BackgroundBlurTargetContext.Provider>
  );
}

/** 사진 + 그 위 사진 유리. photo는 흐림 대상 안에, children(사진 유리 표면들)은 대상 바깥 형제로 둔다. */
export function PhotoBlurFrame({ photo, children, style }: { photo: ReactNode; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const target = useRef<BlurTargetRef>(null);
  return (
    <View style={style}>
      <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>{photo}</BlurTargetView>
      <PhotoBlurTargetContext.Provider value={target}>{children}</PhotoBlurTargetContext.Provider>
    </View>
  );
}

/** 떠 있는 시트 모서리 (구성안 §2: 판 24) */
export const GLASS_SHEET_RADIUS = 24;

const CORNER_KEYS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'] as const;

export const ANDROID_API_LEVEL = Platform.OS === 'android' ? Number(Platform.Version) : 0;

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
  /** 기본 = 판·시트 24, 행 16, 입력 14 (v3 photo·solid는 radiusSurface) */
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
  if (kind === 'field') return theme.radius.field;
  return theme.radiusSurface;
}

export function GlassSurface({ kind, radius: radiusProp, style, children, ...viewProps }: GlassSurfaceProps) {
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  const backgroundTarget = useContext(BackgroundBlurTargetContext);
  const photoTarget = useContext(PhotoBlurTargetContext);
  const target = kind === 'photo' ? photoTarget ?? backgroundTarget : backgroundTarget;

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
              tint={kind === 'photo' ? 'dark' : theme.chromeTint}
              intensity={kind === 'photo' ? theme.photoBlur : theme.glassBlurIntensity}
              blurTarget={target ?? undefined}
              blurMethod="dimezisBlurViewSdk31Plus"
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: fillColor(theme, kind, resolved) }]} />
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
      {kind === 'photo' ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, radiusStyle, { borderWidth: 1, borderColor: theme.photoGlassEdge }]} />
      ) : null}
      {children}
    </View>
  );
}

function fillColor(theme: Theme, kind: GlassSurfaceKind, resolved: GlassSurfaceResolved): string {
  if (kind === 'photo') return theme.photoGlass;
  if (kind === 'strong') return resolved === 'blur' ? theme.glassStrong : theme.glassStrongFlat;
  return resolved === 'blur' ? theme.glass : theme.glassFlat;
}

function shellStyle(theme: Theme, kind: GlassSurfaceKind, resolved: GlassSurfaceResolved, radius: number): ViewStyle {
  if (resolved === 'solid') {
    // v3 불투명 판 (solid 종류, 또는 유리 효과 줄이기)
    if (kind === 'field') return { borderRadius: radius, backgroundColor: theme.fieldBg, borderWidth: 1, borderColor: theme.fieldEdge };
    return {
      borderRadius: radius,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.surfaceEdge,
      boxShadow: theme.isDark ? undefined : `0px 1px 2px ${theme.surfaceShadow}`,
    };
  }
  if (kind === 'photo') {
    return { borderRadius: radius, backgroundColor: resolved === 'flat' ? theme.photoGlassSolid : 'transparent' };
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
