import { Canvas, Fill, ImageShader, Shader, Skia, type SkImage } from '@shopify/react-native-skia';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { resolveGlassSurface, type GlassSurfaceRequest, type GlassSurfaceResolved } from '../domain/glassSurface';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';
import { lens, type Theme } from '../theme/themes';
import { useGlassBackground } from './GlassBackground';
import { GLASS_BLUR_ENABLED, GLASS_LENS_ENABLED } from './glassConfig';

// 흐림(expo-blur)·렌즈(Skia)는 이 부품 안에서만 쓴다. 스위치는 ./glassConfig.ts.
export { GLASS_BLUR_ENABLED } from './glassConfig';

export type BlurTargetRef = ComponentRef<typeof View>;
// Android 흐림 대상 ①: 루트 배경을 감싼 BlurTargetView (목록 카드). BlurView가 자기 대상 안에 들어가면 안 된다.
export const BlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);
// Android 흐림 대상 ②: 화면 스크롤 콘텐츠를 감싼 BlurTargetView (떠 있는 헤더·+ 원·시트·토스트). 감싸기는 261216_9.
export const ContentBlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);

/** Modal 안(별도 창): 흐림 대상이 다른 창에 있으므로 비워 둔다 → Android는 resolve가 그림으로 내림, iOS는 대상 없이 흐림 */
// 그림 바탕은 glassV2 대신 glassStrong (glassV2 대비는 테마 배경 위에서만 계산됨 — 어두운 scrim 위는 미검증)
const ModalScopeContext = createContext(false);

export function ModalGlassScope({ children }: { children: ReactNode }) {
  return (
    <ModalScopeContext.Provider value>
      <BlurTargetContext.Provider value={null}>
        <ContentBlurTargetContext.Provider value={null}>{children}</ContentBlurTargetContext.Provider>
      </BlurTargetContext.Provider>
    </ModalScopeContext.Provider>
  );
}

/** 떠 있는 시트 모서리 (구성안 §6) */
export const GLASS_SHEET_RADIUS = 34;

const CORNER_KEYS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'] as const;

const PLATFORM_SUPPORTS_BLUR = Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 31);
const API_LEVEL = Platform.OS === 'android' ? Number(Platform.Version) : 0;

// ── 렌즈 셰이더 (POC 유리 실험실 LENS_SKSL 그대로, 빛 반사 상수만 themes.ts `lens`에서) ──
// 둥근 사각 SDF, 가장자리 edge 안쪽에서 배경 좌표를 안쪽으로 당김 + 9탭 흐림 + 위·왼쪽 빛 반사
const LENS_SKSL = `
uniform shader image;
uniform float2 size;
uniform float2 origin;
uniform float radius;
uniform float edge;
uniform float strength;
uniform float scale;
uniform float blur;
uniform float4 tint;

float sdRR(float2 p, float2 b, float r) {
  float2 q = abs(p) - b + float2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, float2(0.0))) - r;
}

half4 main(float2 xy) {
  float2 hs = size * 0.5;
  float2 p = xy - hs;
  float d = sdRR(p, hs, radius);
  if (d > 0.0) { return half4(0.0); }
  float t = clamp(1.0 + d / edge, 0.0, 1.0);
  float k = t * t;
  float2 ex = float2(0.5, 0.0);
  float2 ey = float2(0.0, 0.5);
  float2 n = float2(sdRR(p + ex, hs, radius) - sdRR(p - ex, hs, radius), sdRR(p + ey, hs, radius) - sdRR(p - ey, hs, radius));
  n = n / max(length(n), 0.0001);
  float2 world = origin + xy - n * k * strength;
  half4 c = half4(0.0);
  for (int i = -1; i <= 1; i++) {
    for (int j = -1; j <= 1; j++) {
      c += image.eval((world + float2(float(i), float(j)) * blur) * scale);
    }
  }
  c = c / 9.0;
  float3 col = mix(float3(c.rgb), tint.rgb, tint.a);
  float light = clamp(dot(n, normalize(float2(-1.0, -1.0))), 0.0, 1.0);
  col += float3(light * k * ${lens.highlight.toFixed(2)} + k * k * ${lens.inner.toFixed(2)});
  col = min(col, float3(1.0));
  float aa = clamp(-d, 0.0, 1.0);
  return half4(half3(col) * half(aa), half(aa));
}
`;

function makeLensEffect() {
  try {
    return Skia.RuntimeEffect.Make(LENS_SKSL);
  } catch {
    return null;
  }
}
// 셰이더 생성 실패 → null → resolveGlassSurface가 흐림으로 내림 (빈 판 없음)
const LENS_EFFECT = makeLensEffect();

export type LensOrigin = { x: SharedValue<number>; y: SharedValue<number> };

function LensCanvas({ image, width, height, radius, originX, originY, scale, tint }: {
  image: SkImage; width: number; height: number; radius: number;
  originX: SharedValue<number>; originY: SharedValue<number>; scale: number; tint: string;
}) {
  const tintRgba = useMemo(() => Array.from(Skia.Color(tint)), [tint]);
  // 굴절률 1.2~1.5 → 가장자리 휨 4~10px (기본 1.3 = 6px)
  const strength = (lens.ior - 1) * 20;
  const r = Math.min(radius, width / 2, height / 2);
  const uniforms = useDerivedValue(() => ({
    size: [width, height],
    origin: [originX.value, originY.value],
    radius: r,
    edge: lens.edge,
    strength,
    scale,
    blur: lens.blur,
    tint: tintRgba,
  }));
  // LENS_EFFECT가 없으면 resolve 단계에서 렌즈가 선택되지 않는다 (여기 도달 = 셰이더 있음)
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={LENS_EFFECT!} uniforms={uniforms}>
          <ImageShader image={image} fit="none" tx="clamp" ty="clamp" />
        </Shader>
      </Fill>
    </Canvas>
  );
}

type GlassSurfaceProps = ViewProps & {
  /** (v1 호환) surface 없이 쓸 때: 흐림 켬 */
  blur?: boolean;
  /** (v1 호환) 흐림을 못 켤 때 바탕: card = glass, strong = glassStrong */
  variant?: 'card' | 'strong';
  /** v2 바탕 요청. 실제 바탕은 렌즈 → 흐림 → 그림 순서로만 내려간다(유리 효과 줄이기 = 평판) */
  surface?: GlassSurfaceRequest;
  kind?: 'card' | 'bar' | 'button';
  radius?: number;
  /** 흐림 대상: background = 루트 배경(목록 카드), content = 화면 콘텐츠(떠 있는 헤더·시트) */
  blurTarget?: 'background' | 'content';
  /** 렌즈 원점(루트 좌표). 스크롤 따라가는 카드용. 없으면 배치 때 measureInWindow로 한 번 잰다 */
  lensOrigin?: LensOrigin;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function GlassSurface(props: GlassSurfaceProps) {
  if (props.surface === undefined) return <LegacyGlassSurface {...props} />;
  return <GlassSurfaceV2 {...props} surface={props.surface} />;
}

function cornerStyle(flat: ViewStyle, radius: number): ViewStyle {
  // 시트처럼 위 모서리만 둥근 경우도 바탕 층이 같은 모양을 따르게 한다
  return {
    borderRadius: radius,
    ...Object.fromEntries(CORNER_KEYS.filter((key) => typeof flat[key] === 'number').map((key) => [key, flat[key]])),
  };
}

// ── v1 (기존 호출부 그대로): 흐림 + glassOnBlur / 대체 glass·glassStrong, 1px glassEdge ──
function LegacyGlassSurface({ blur = false, variant = 'card', surface: _surface, kind: _kind, radius: _radius, blurTarget: _blurTarget, lensOrigin: _lensOrigin, style, children, ...viewProps }: GlassSurfaceProps) {
  const { theme } = useTheme();
  const blurTarget = useContext(BlurTargetContext);
  const { reduced } = useGlassPrefs();
  const blurOn = blur
    && GLASS_BLUR_ENABLED
    && !reduced
    && PLATFORM_SUPPORTS_BLUR
    && (Platform.OS === 'ios' || blurTarget !== null);
  const flat = StyleSheet.flatten(style) ?? {};
  const radius = typeof flat.borderRadius === 'number' ? flat.borderRadius : theme.radius.card;
  const radiusStyle = cornerStyle(flat, radius);
  const fallbackBg = variant === 'strong' ? theme.glassStrong : theme.glass;
  return (
    <View
      {...viewProps}
      style={[
        {
          borderRadius: radius,
          borderWidth: 1,
          borderColor: theme.glassEdge,
          backgroundColor: blurOn ? 'transparent' : fallbackBg,
          boxShadow: `0px 8px 24px ${theme.shadow}`,
        },
        style,
      ]}
    >
      {blurOn ? (
        <>
          <BlurView
            tint={theme.blurTint}
            intensity={theme.blurIntensity}
            blurTarget={blurTarget ?? undefined}
            blurMethod="dimezisBlurViewSdk31Plus"
            style={[StyleSheet.absoluteFill, radiusStyle, { overflow: 'hidden' }]}
            pointerEvents="none"
          />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, radiusStyle, { backgroundColor: theme.glassOnBlur }]} />
        </>
      ) : null}
      {children}
    </View>
  );
}

const DEFAULT_RADIUS: Record<NonNullable<GlassSurfaceProps['kind']>, number> = { card: 24, bar: 999, button: 999 };

// ── v2: POC GlassPane — 바탕(렌즈/흐림/그림/평판) + 광택 + 위 반사선 + 테두리 반사 + 그림자 2겹 ──
function GlassSurfaceV2({
  blur: _blur, variant: _variant, surface, kind = 'card', radius: radiusProp, blurTarget = 'background', lensOrigin,
  style, children, onLayout, ...viewProps
}: GlassSurfaceProps & { surface: GlassSurfaceRequest }) {
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  const background = useGlassBackground();
  const backgroundTarget = useContext(BlurTargetContext);
  const contentTarget = useContext(ContentBlurTargetContext);
  const target = blurTarget === 'content' ? contentTarget : backgroundTarget;
  const inModal = useContext(ModalScopeContext);
  const paintBg = inModal ? theme.glassStrong : theme.glassV2;

  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [measured, setMeasured] = useState(false);
  const ownX = useSharedValue(0);
  const ownY = useSharedValue(0);
  const wantsLens = surface === 'lens';

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    onLayout?.(event);
    const { width, height } = event.nativeEvent.layout;
    setSize((current) => (current && Math.abs(current.width - width) < 0.5 && Math.abs(current.height - height) < 0.5 ? current : { width, height }));
    if (wantsLens && !lensOrigin) {
      viewRef.current?.measureInWindow((x, y) => {
        ownX.value = x;
        ownY.value = y;
        setMeasured(true);
      });
    }
  }, [onLayout, wantsLens, lensOrigin, ownX, ownY]);

  const lensReady = LENS_EFFECT !== null
    && background.image !== null
    && !background.stale
    && size !== null && size.width > 0 && size.height > 0
    && (lensOrigin !== undefined || measured);

  const resolved = resolveGlassSurface({
    requested: surface,
    reduced,
    platform: Platform.OS,
    apiLevel: API_LEVEL,
    blurEnabled: GLASS_BLUR_ENABLED,
    lensEnabled: GLASS_LENS_ENABLED,
    lensReady,
    blurTargetReady: target !== null,
  });

  const flat = StyleSheet.flatten(style) ?? {};
  const radius = radiusProp ?? (typeof flat.borderRadius === 'number' ? flat.borderRadius : DEFAULT_RADIUS[kind]);
  const radiusStyle = cornerStyle(flat, radius);

  return (
    <View
      {...viewProps}
      ref={viewRef}
      onLayout={handleLayout}
      style={[surfaceShellStyle(theme, resolved, radius), style]}
    >
      {resolved === 'flat' ? null : (
        <>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, radiusStyle, { overflow: 'hidden', backgroundColor: resolved === 'paint' ? paintBg : 'transparent' }]}>
            {resolved === 'lens' && background.image && size ? (
              <LensCanvas
                image={background.image}
                width={size.width}
                height={size.height}
                radius={radius}
                originX={lensOrigin?.x ?? ownX}
                originY={lensOrigin?.y ?? ownY}
                scale={background.scale}
                tint={theme.glassOnBlur}
              />
            ) : null}
            {resolved === 'blur' ? (
              <>
                <BlurView
                  tint={theme.blurTint}
                  intensity={theme.blurIntensity}
                  blurTarget={target ?? undefined}
                  blurMethod="dimezisBlurViewSdk31Plus"
                  style={StyleSheet.absoluteFill}
                />
                <View style={[StyleSheet.absoluteFill, { backgroundColor: kind === 'bar' ? theme.glassBarV2 : theme.glassOnBlur }]} />
              </>
            ) : null}
            {/* 안쪽 광택: 위→아래, 55%에서 0 */}
            <LinearGradient colors={[theme.sheenTop, theme.sheenBottom]} locations={[0, 0.55]} dither={false} style={StyleSheet.absoluteFill} />
            {/* 위 가장자리 반사 선(가운데로 갈수록 옅게) */}
            <LinearGradient
              colors={[theme.rimTop, theme.sheenBottom, theme.rimTop]}
              locations={[0, 0.5, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              dither={false}
              style={{ position: 'absolute', top: 0, left: radius * 0.6, right: radius * 0.6, height: 1.2 }}
            />
          </View>
          {/* 테두리 반사: 위·왼쪽 밝게, 아래·오른쪽 약하게 + 위 안쪽 1px 하이라이트 (inset 그림자 = 모서리 곡선을 따라감) */}
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, radiusStyle, {
              boxShadow: `inset 1.2px 1.2px 0px ${theme.rimTop}, inset -1px -1px 0px ${theme.rimBottom}, inset 0px 1px 0px ${theme.specular}`,
            }]}
          />
        </>
      )}
      {children}
    </View>
  );
}

function surfaceShellStyle(theme: Theme, resolved: GlassSurfaceResolved, radius: number): ViewStyle {
  if (resolved === 'flat') {
    // 유리 효과 줄이기: 진한 바탕 + 1px 테두리 + 그림자 1겹, 광택·반사 없음
    return {
      borderRadius: radius,
      backgroundColor: theme.glassStrong,
      borderWidth: 1,
      borderColor: theme.glassEdge,
      boxShadow: `0px 16px 40px ${theme.shadowDeep}`,
    };
  }
  return {
    borderRadius: radius,
    boxShadow: `0px 16px 40px ${theme.shadowDeep}, 0px 2px 6px ${theme.shadowContact}`,
  };
}
