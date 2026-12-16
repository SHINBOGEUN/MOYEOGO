import { BlurTargetView, BlurView } from 'expo-blur';
import { createContext, useContext, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { resolveGlassSurface, type GlassSurfaceKind, type GlassSurfaceResolved } from '../domain/glassSurface';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { GLASS_BLUR_ENABLED } from './glassConfig';

// 표면 3종 (글래스 v3 구성안 §2). 흐림(expo-blur)은 이 부품 안에서만 쓴다. 스위치는 ./glassConfig.ts.
//  chrome = 떠 있는 유리(탭 바·머리줄·시트·토스트): 흐림 80 + chrome 채움 + 안쪽 1px chromeEdge + 바깥 0.5px chromeHair + 그림자
//  photo  = 사진 위 유리: 흐림 40 dark + photoGlass + 안쪽 1px photoGlassEdge
//  solid  = 내용 판: surface + 1px surfaceEdge (+ C·B 옅은 그림자)
// 흐림 불가(Android 11 이하·대상 없음)·유리 효과 줄이기 → chrome = chromeSolid, photo = 검정 62%. 유리 위에 유리를 올리지 않는다.
export { GLASS_BLUR_ENABLED } from './glassConfig';
export type { GlassSurfaceKind } from '../domain/glassSurface';

export type BlurTargetRef = ComponentRef<typeof View>;
// Android 흐림 대상 ①: 화면 스크롤 콘텐츠를 감싼 BlurTargetView (chrome: 떠 있는 헤더·탭 바·토스트). BlurView가 자기 대상 안에 들어가면 안 된다.
export const ContentBlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);
// Android 흐림 대상 ②: 표지 사진을 감싼 BlurTargetView (photo). PhotoBlurFrame이 넣어 준다.
const PhotoBlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);

/** Modal 안(별도 창): 흐림 대상이 다른 창에 있으므로 비워 둔다 → Android는 불투명 대체, iOS는 대상 없이 흐림 */
export function ModalGlassScope({ children }: { children: ReactNode }) {
  return (
    <ContentBlurTargetContext.Provider value={null}>
      <PhotoBlurTargetContext.Provider value={null}>{children}</PhotoBlurTargetContext.Provider>
    </ContentBlurTargetContext.Provider>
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

/** 떠 있는 시트 모서리 (구성안 §4: 시트·확인창 chrome 모서리 24) */
export const GLASS_SHEET_RADIUS = 24;

const CORNER_KEYS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'] as const;

const API_LEVEL = Platform.OS === 'android' ? Number(Platform.Version) : 0;

type GlassSurfaceProps = ViewProps & {
  kind: GlassSurfaceKind;
  /** 기본 = radiusSurface(20) */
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

export function GlassSurface({ kind, radius: radiusProp, style, children, ...viewProps }: GlassSurfaceProps) {
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  const contentTarget = useContext(ContentBlurTargetContext);
  const photoTarget = useContext(PhotoBlurTargetContext);
  const target = kind === 'photo' ? photoTarget : contentTarget;

  const resolved = resolveGlassSurface({
    kind,
    reduced,
    platform: Platform.OS,
    apiLevel: API_LEVEL,
    blurEnabled: GLASS_BLUR_ENABLED,
    blurTargetReady: target !== null,
  });

  const flat = StyleSheet.flatten(style) ?? {};
  const radius = radiusProp ?? (typeof flat.borderRadius === 'number' ? flat.borderRadius : theme.radiusSurface);
  const radiusStyle = cornerStyle(flat, radius);

  return (
    <View {...viewProps} style={[shellStyle(theme, kind, resolved, radius), style]}>
      {resolved === 'blur' ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, radiusStyle, { overflow: 'hidden' }]}>
          <BlurView
            tint={kind === 'photo' ? 'dark' : theme.chromeTint}
            intensity={kind === 'photo' ? theme.photoBlur : theme.chromeBlurIntensity}
            blurTarget={target ?? undefined}
            blurMethod="dimezisBlurViewSdk31Plus"
            style={StyleSheet.absoluteFill}
          />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: kind === 'photo' ? theme.photoGlass : theme.chrome }]} />
        </View>
      ) : null}
      {kind === 'solid' ? null : (
        // 안쪽 1px 테두리 (chromeEdge / photoGlassEdge)
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, radiusStyle, { borderWidth: 1, borderColor: kind === 'photo' ? theme.photoGlassEdge : theme.chromeEdge }]}
        />
      )}
      {children}
    </View>
  );
}

function shellStyle(theme: Theme, kind: GlassSurfaceKind, resolved: GlassSurfaceResolved, radius: number): ViewStyle {
  if (kind === 'solid') {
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
  return {
    borderRadius: radius,
    backgroundColor: resolved === 'flat' ? theme.chromeSolid : 'transparent',
    boxShadow: `0px 0px 0px 0.5px ${theme.chromeHair}, 0px 8px 24px ${theme.chromeShadow}`,
  };
}
