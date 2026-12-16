// 유리 버튼 실험 화면 (개발 전용 POC, 작업지시 docs/04_작업지시/261216_13_유리버튼실험.md).
// 구성안 docs/02_디자인/버튼유리_구성안.md v2 L1: Skia가 표지 사진·배경 그림을 그리고 버튼 자리에서 굴절.
// 수학 원형: docs/02_디자인/글래스_시안/gen_lens_buttons.py `glass()` → SkSL. 구역당 캔버스 1개(버튼마다 X).
// 실제 화면·공용 부품은 바꾸지 않는다. App.tsx는 __DEV__ && ENABLE_BUTTON_LAB일 때만 지연 require로 연다.
import { AlphaType, Canvas, ColorType, Fill, ImageShader, Shader, Skia, useImage, type SkImage, type Uniforms } from '@shopify/react-native-skia';
import { BlurView } from 'expo-blur';
import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, StatusBar as NativeStatusBar, StyleSheet, Text, View, useWindowDimensions, type LayoutChangeEvent, type StyleProp, type TextStyle } from 'react-native';
import Animated, { Easing, useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { resolveGlassSurface, type GlassSurfaceResolved } from '../domain/glassSurface';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';
import { DEFAULT_THEME_ID, photoOverlay, themes, type Theme, type ThemeId } from '../theme/themes';
import { themeBackgroundAssets } from './GlassBackground';
import { useReduceMotion } from './GlassButton';
import { GLASS_BLUR_ENABLED, GLASS_LENS_ENABLED } from './glassConfig';

const coverAssets: number[] = [
  require('../../assets/covers/cover-1.jpg'),
  require('../../assets/covers/cover-2.jpg'),
  require('../../assets/covers/cover-3.jpg'),
  require('../../assets/covers/cover-4.jpg'),
  require('../../assets/covers/cover-5.jpg'),
];

// ── 조절값 (사용자 요청 "조금 더 강하게": 시안 bend 26·rim 0.42·disp 0.22보다 세게) ──
type LabParams = { bend: number; rim: number; disp: number; zoom: number; glow: number };
const DEFAULT_PARAMS: LabParams = { bend: 36, rim: 0.62, disp: 0.34, zoom: 1.07, glow: 1.4 };
const PARAM_SPECS: { key: keyof LabParams; label: string; min: number; max: number; step: number; digits: number }[] = [
  { key: 'bend', label: '굴절 세기', min: 0, max: 60, step: 2, digits: 0 },
  { key: 'rim', label: '가장자리 두께', min: 0.3, max: 0.8, step: 0.02, digits: 2 },
  { key: 'disp', label: '색 갈라짐', min: 0, max: 0.6, step: 0.02, digits: 2 },
  { key: 'zoom', label: '가운데 확대', min: 1.0, max: 1.15, step: 0.01, digits: 2 },
  { key: 'glow', label: '테두리 빛 세기', min: 0.5, max: 2.0, step: 0.1, digits: 1 },
];

const PRESS_IN_MS = 120;
const PRESS_OUT_MS = 250;
const PRESS_GROW = 0.05;
const MAX_LENSES = 5;

// ── 셰이더: gen_lens_buttons.py glass() 이식 ──
// 둥근 사각 거리장 → 가장자리 비율 t, 밀림 = 법선×bend×t^2.2, R/G/B 세기(1±disp), 가운데 확대,
// 안쪽 빛·두 방향 반사·각도 따라 분홍↔하늘 테두리 빛·얇은 밝은 외곽선. 몸통 흰 칠·바깥 그림자 없음.
// b0..b4 = 렌즈 사각(x,y,w,h; w<=0 꺼짐, 번호 큰 것이 위), s0..s4 = (누름 0~1, 국소 어둡게, 글자 뒤집힘 1/0, -)
const LAB_SKSL = `
uniform shader image;
uniform float4 b0; uniform float4 b1; uniform float4 b2; uniform float4 b3; uniform float4 b4;
uniform float4 s0; uniform float4 s1; uniform float4 s2; uniform float4 s3; uniform float4 s4;
uniform float bend;
uniform float rim;
uniform float disp;
uniform float zoom;
uniform float glow;

float sdRR(float2 p, float2 hs, float r) {
  float2 q = abs(p) - hs + float2(r);
  return min(max(q.x, q.y), 0.0) + length(max(q, float2(0.0))) - r;
}

float lensD(float2 p, float4 b) {
  float2 hs = b.zw * 0.5;
  return sdRR(p - b.xy - hs, hs, min(hs.x, hs.y));
}

// xy = 가장자리 밀림, z = 가운데 확대, w = 안쪽 1 / 바깥 0
float4 lensInfo(float2 p, float4 b, float4 s) {
  if (b.z <= 0.0) { return float4(0.0, 0.0, 1.0, 0.0); }
  float d = lensD(p, b);
  if (d >= 0.0) { return float4(0.0, 0.0, 1.0, 0.0); }
  float r = min(b.z, b.w) * 0.5;
  float t = clamp(1.0 + d / (r * (rim + 0.15)), 0.0, 1.0);
  float2 ex = float2(0.5, 0.0);
  float2 ey = float2(0.0, 0.5);
  float2 n = float2(lensD(p + ex, b) - lensD(p - ex, b), lensD(p + ey, b) - lensD(p - ey, b));
  n = n / max(length(n), 0.0001);
  float2 off = n * bend * (1.0 + 0.15 * s.x) * pow(t, 2.2);
  return float4(off, zoom * (1.0 + 0.06 * s.x), 1.0);
}

float2 warp(float2 q, float4 b, float4 info, float k) {
  if (info.w < 0.5) { return q; }
  float2 c = b.xy + b.zw * 0.5;
  return c + (q - c) / info.z + info.xy * k;
}

float3 shade(float3 col, float2 p, float4 b, float4 s) {
  if (b.z <= 0.0) { return col; }
  float d = lensD(p, b);
  if (d > 0.5) { return col; }
  float r = min(b.z, b.w) * 0.5;
  float t = clamp(1.0 + d / (r * (rim + 0.15)), 0.0, 1.0);
  float aa = clamp(-d / 0.8 + 0.5, 0.0, 1.0);
  float3 o = col;
  if (s.z > 0.5) { o = o * 0.92 + 0.08; } else { o = o * (1.0 - s.y); }
  float2 v = p - b.xy - b.zw * 0.5;
  float ang = atan(v.y, v.x);
  float m = sin(ang + 0.6) * 0.5 + 0.5;
  float3 rimc = mix(float3(0.667, 0.922, 1.0), float3(1.0, 0.667, 0.824), m);
  float spec = pow(max(cos(ang + 2.3), 0.0), 3.0) * 0.35 + pow(max(cos(ang - 0.8), 0.0), 4.0) * 0.45;
  float gk = glow * (1.0 + 0.4 * s.x);
  float g = (0.38 * pow(t, 3.0) + spec * pow(t, 6.0)) * gk;
  o = o + (float3(1.0) - o) * clamp(g, 0.0, 1.0);
  o = mix(o, rimc, clamp(pow(t, 4.0) * 0.30 * gk, 0.0, 0.85));
  float edgeLine = clamp(1.0 - abs(-d - 1.2), 0.0, 1.0) * clamp(0.65 * gk, 0.0, 1.0);
  o = mix(o, rimc, edgeLine);
  return mix(col, o, aa);
}

half4 main(float2 p) {
  float4 i0 = lensInfo(p, b0, s0);
  float4 i1 = lensInfo(p, b1, s1);
  float4 i2 = lensInfo(p, b2, s2);
  float4 i3 = lensInfo(p, b3, s3);
  float4 i4 = lensInfo(p, b4, s4);
  float inside = max(max(max(i0.w, i1.w), max(i2.w, i3.w)), i4.w);
  float3 col = float3(image.eval(p).rgb);
  if (inside > 0.5) {
    float3 kk = float3(1.0 + disp, 1.0, 1.0 - disp);
    float2 qr = p; float2 qg = p; float2 qb = p;
    // 빛은 위 렌즈(번호 큰 것)부터 지난다 → 겹친 렌즈(지출 추가 안 + 원)
    qr = warp(qr, b4, i4, kk.x); qg = warp(qg, b4, i4, kk.y); qb = warp(qb, b4, i4, kk.z);
    qr = warp(qr, b3, i3, kk.x); qg = warp(qg, b3, i3, kk.y); qb = warp(qb, b3, i3, kk.z);
    qr = warp(qr, b2, i2, kk.x); qg = warp(qg, b2, i2, kk.y); qb = warp(qb, b2, i2, kk.z);
    qr = warp(qr, b1, i1, kk.x); qg = warp(qg, b1, i1, kk.y); qb = warp(qb, b1, i1, kk.z);
    qr = warp(qr, b0, i0, kk.x); qg = warp(qg, b0, i0, kk.y); qb = warp(qb, b0, i0, kk.z);
    col = float3(image.eval(qr).r, image.eval(qg).g, image.eval(qb).b);
    float l = dot(col, float3(0.2126, 0.7152, 0.0722));
    col = clamp(mix(float3(l), col, 1.3) * 1.04, 0.0, 1.0);
  }
  col = shade(col, p, b0, s0);
  col = shade(col, p, b1, s1);
  col = shade(col, p, b2, s2);
  col = shade(col, p, b3, s3);
  col = shade(col, p, b4, s4);
  return half4(half3(col), 1.0);
}
`;

function makeLabEffect() {
  try {
    return Skia.RuntimeEffect.Make(LAB_SKSL);
  } catch {
    return null;
  }
}
// 생성 실패 → null → resolveGlassSurface가 흐림/그림으로 내림 (빈 판 없음)
const LAB_EFFECT = makeLabEffect();

// ── 렌즈 배치 ──
type Rect = { x: number; y: number; w: number; h: number };
type Tone = { flip: boolean; dim: number };
const NEUTRAL_TONE: Tone = { flip: false, dim: 0 };

function topRects(width: number, height: number, topInset: number): Rect[] {
  const capsuleY = height - 16 - 56;
  return [
    { x: 16, y: topInset + 52, w: 48, h: 48 }, // 0 뒤로 원 48
    { x: width - 16 - 76, y: topInset + 56, w: 76, h: 40 }, // 1 수정 캡슐
    { x: 16, y: capsuleY, w: 168, h: 56 }, // 2 지출 추가 캡슐
    { x: 24, y: capsuleY + 8, w: 40, h: 40 }, // 3 캡슐 안 + 원 (겹친 렌즈)
    { x: width - 16 - 136, y: capsuleY, w: 136, h: 56 }, // 4 정산 보기 알약
  ];
}

function bottomRects(width: number): Rect[] {
  return [
    { x: 16, y: 16, w: 52, h: 52 }, // 0 원
    { x: width - 16 - 52, y: 16, w: 52, h: 52 }, // 1 원
    { x: 16, y: 88, w: width - 32, h: 64 }, // 2 새 여행 만들기
  ];
}

// ── 글자 대비: 버튼 뒤 밝기 (gen_lens_buttons.py lum·국소 어둡게) ──
function lum(r: number, g: number, b: number) {
  const f = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** frame = 그림이 cover로 깔린 사각(rect와 같은 좌표계). 휘도 > 0.5 뒤집기, < 0.4 해제, 그 사이 유지 */
function measureTone(image: SkImage, frame: Rect, rect: Rect, prev: Tone, dimOn: boolean, flipOn: boolean): Tone {
  try {
    const iw = image.width();
    const ih = image.height();
    const s = Math.max(frame.w / iw, frame.h / ih);
    const ox = frame.x + (frame.w - iw * s) / 2;
    const oy = frame.y + (frame.h - ih * s) / 2;
    const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)));
    const x0 = clampInt((rect.x + rect.w * 0.2 - ox) / s, 0, iw - 1);
    const x1 = clampInt((rect.x + rect.w * 0.8 - ox) / s, x0 + 1, iw);
    const y0 = clampInt((rect.y + rect.h * 0.25 - oy) / s, 0, ih - 1);
    const y1 = clampInt((rect.y + rect.h * 0.75 - oy) / s, y0 + 1, ih);
    const width = x1 - x0;
    const height = y1 - y0;
    const px = image.readPixels(x0, y0, { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul });
    if (!(px instanceof Uint8Array)) return prev;
    const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 400)));
    const values: number[] = [];
    for (let yy = 0; yy < height; yy += step) {
      for (let xx = 0; xx < width; xx += step) {
        const i = (yy * width + xx) * 4;
        values.push(lum(px[i], px[i + 1], px[i + 2]));
      }
    }
    if (values.length === 0) return prev;
    values.sort((a, b) => a - b);
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const hi = values[Math.floor(values.length * 0.9)] ?? mean;
    const flip = flipOn && (mean > 0.5 ? true : mean < 0.4 ? false : prev.flip);
    // 흰 글자 대비 3:1 → hi × (1-dim)^2.2 ≤ 0.3
    const dim = dimOn && !flip && hi > 0.3 ? Math.min(0.6, Math.max(0, 1 - (0.3 / hi) ** (1 / 2.2))) : 0;
    return { flip, dim };
  } catch {
    return prev;
  }
}

function measureAll(image: SkImage | null, frame: Rect, rects: Rect[], prev: Tone[], dimOn: boolean, flipOn: boolean): Tone[] {
  if (!image) return prev;
  return rects.map((rect, i) => measureTone(image, frame, rect, prev[i] ?? NEUTRAL_TONE, dimOn, flipOn));
}

// ── 셰이더 uniform (누름·스크롤은 UI 스레드에서) ──
function useLensUniforms(rects: Rect[], tones: Tone[], presses: SharedValue<number>[], scrollY: SharedValue<number>, params: LabParams, motion: boolean) {
  return useDerivedValue<Uniforms>(() => {
    const out: Uniforms = { bend: params.bend, rim: params.rim, disp: params.disp, zoom: params.zoom, glow: params.glow };
    for (let i = 0; i < MAX_LENSES; i += 1) {
      const rect = rects[i];
      if (!rect) {
        out[`b${i}`] = [0, 0, 0, 0];
        out[`s${i}`] = [0, 0, 0, 0];
        continue;
      }
      const press = presses[i].value;
      const grow = motion ? 1 + PRESS_GROW * press : 1;
      const w = rect.w * grow;
      const h = rect.h * grow;
      out[`b${i}`] = [rect.x - (w - rect.w) / 2, rect.y - scrollY.value - (h - rect.h) / 2, w, h];
      const tone = tones[i] ?? { flip: false, dim: 0 };
      out[`s${i}`] = [press, tone.dim, tone.flip ? 1 : 0, 0];
    }
    return out;
  }, [rects, tones, presses, scrollY, params, motion]);
}

function LensCanvas({ image, frame, uniforms }: { image: SkImage; frame: Rect; uniforms: SharedValue<Uniforms> }) {
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={LAB_EFFECT!} uniforms={uniforms}>
          <ImageShader image={image} fit="cover" rect={{ x: frame.x, y: frame.y, width: frame.w, height: frame.h }} tx="clamp" ty="clamp" />
        </Shader>
      </Fill>
    </Canvas>
  );
}

// ── 버튼 (RN 글자·아이콘 위, 누르면 1.05배 + 셰이더 누름값) ──
function LabButton({ rect, presses, motion, mode, theme, label, children }: {
  rect: Rect; presses: SharedValue<number>[]; motion: boolean; mode: GlassSurfaceResolved; theme: Theme; label: string; children: ReactNode;
}) {
  const drive = presses[0];
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: motion ? 1 + PRESS_GROW * drive.value : 1 }] }));
  const press = (to: number) => {
    for (const value of presses) {
      value.value = to === 1
        ? withTiming(1, { duration: PRESS_IN_MS, easing: Easing.out(Easing.quad) })
        : withTiming(0, { duration: PRESS_OUT_MS, easing: Easing.out(Easing.back(2.2)) });
    }
  };
  const radius = Math.min(rect.w, rect.h) / 2;
  return (
    <Animated.View style={[{ position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h }, animated]}>
      {mode === 'lens' ? null : <FallbackPlate mode={mode} theme={theme} radius={radius} />}
      <Pressable
        style={[StyleSheet.absoluteFill, { borderRadius: radius, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }]}
        onPressIn={() => press(1)}
        onPressOut={() => press(0)}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** 렌즈를 못 쓸 때 같은 자리 판: 흐림(iOS) → 그림 → (줄이기) 평판. 빈 판 없음 */
function FallbackPlate({ mode, theme, radius }: { mode: GlassSurfaceResolved; theme: Theme; radius: number }) {
  if (mode === 'blur') {
    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
        <BlurView tint={theme.blurTint} intensity={theme.blurIntensity} style={StyleSheet.absoluteFill} />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.glassOnBlur }]} />
      </View>
    );
  }
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, {
        borderRadius: radius,
        backgroundColor: theme.glassStrong,
        borderWidth: mode === 'flat' ? 1 : 0,
        borderColor: theme.glassEdge,
      }]}
    />
  );
}

function ButtonLabel({ text, tone, theme, size = 16 }: { text: string; tone: Tone | undefined; theme: Theme; size?: number }) {
  const flipped = tone?.flip ?? false;
  const flipInk = (theme.isDark ? themes[DEFAULT_THEME_ID] : theme).ink;
  return (
    <Text
      style={{
        color: flipped ? flipInk : photoOverlay.text,
        fontSize: size,
        fontWeight: '700',
        textShadowColor: flipped ? photoOverlay.text : photoOverlay.bg,
        textShadowRadius: flipped ? 8 : 6,
        textShadowOffset: { width: 0, height: flipped ? 0 : 1 },
      }}
    >
      {text}
    </Text>
  );
}

/** JS fps (requestAnimationFrame). 자기만 다시 그린다 */
const FpsMeter = memo(function FpsMeter({ style }: { style: StyleProp<TextStyle> }) {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    let frames = 0;
    let last = Date.now();
    let id = 0;
    const loop = () => {
      frames += 1;
      const now = Date.now();
      if (now - last >= 500) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, []);
  return <Text style={style}>JS {fps} fps</Text>;
});

/** 슬라이더 패키지 없이: 막대를 누르거나 끌어서 + −/+ 버튼 */
function ParamRow({ label, value, min, max, step, digits, onChange, styles }: {
  label: string; value: number; min: number; max: number; step: number; digits: number;
  onChange: (next: number) => void; styles: LabStyles;
}) {
  const [trackWidth, setTrackWidth] = useState(1);
  const snap = (v: number) => Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min));
  const fromX = (x: number) => onChange(snap(min + (Math.min(Math.max(x, 0), trackWidth) / trackWidth) * (max - min)));
  const ratio = (value - min) / (max - min);
  return (
    <View style={styles.paramRow}>
      <Text style={styles.paramLabel}>{label}</Text>
      <Pressable style={styles.stepButton} onPress={() => onChange(snap(value - step))} accessibilityRole="button" accessibilityLabel={`${label} 줄이기`}>
        <Text style={styles.stepText}>−</Text>
      </Pressable>
      <View
        style={styles.track}
        onLayout={(event: LayoutChangeEvent) => setTrackWidth(Math.max(1, event.nativeEvent.layout.width))}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(event) => fromX(event.nativeEvent.locationX)}
        onResponderMove={(event) => fromX(event.nativeEvent.locationX)}
      >
        <View pointerEvents="none" style={[styles.trackFill, { width: `${Math.round(ratio * 100)}%` }]} />
      </View>
      <Pressable style={styles.stepButton} onPress={() => onChange(snap(value + step))} accessibilityRole="button" accessibilityLabel={`${label} 늘리기`}>
        <Text style={styles.stepText}>+</Text>
      </Pressable>
      <Text style={styles.paramValue}>{value.toFixed(digits)}</Text>
    </View>
  );
}

function Chip({ title, selected, onPress, styles }: { title: string; selected: boolean; onPress: () => void; styles: LabStyles }) {
  return (
    <Pressable style={[styles.chip, selected && styles.chipSelected]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{title}</Text>
    </Pressable>
  );
}

const MODE_NAMES: Record<GlassSurfaceResolved, string> = { lens: '렌즈', blur: '흐림', paint: '그림', flat: '평판' };

export function ButtonGlassLab({ onClose }: { onClose: () => void }) {
  const { theme: appTheme } = useTheme();
  const { reduced } = useGlassPrefs();
  const reduceMotion = useReduceMotion();
  const motion = !reduceMotion;
  const { width, height } = useWindowDimensions();
  const topInset = Platform.OS === 'android' ? (NativeStatusBar.currentHeight ?? 24) : 50;

  const [labThemeId, setLabThemeId] = useState<ThemeId>(appTheme.id);
  const theme = themes[labThemeId];
  const styles = useMemo(() => createLabStyles(theme), [theme]);
  const [cover, setCover] = useState(0);
  const [params, setParams] = useState<LabParams>(DEFAULT_PARAMS);
  const [dimOn, setDimOn] = useState(true);
  const [flipOn, setFlipOn] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [json, setJson] = useState<string | null>(null);

  const topH = Math.round(height * 0.42);
  const bottomH = height - topH;
  const topFrame = useMemo<Rect>(() => ({ x: 0, y: 0, w: width, h: topH }), [width, topH]);
  // 아래 구역 배경은 앱처럼 화면 전체에 cover로 깔린 그림의 아래 부분
  const bottomFrame = useMemo<Rect>(() => ({ x: 0, y: -topH, w: width, h: height }), [width, height, topH]);
  const tRects = useMemo(() => topRects(width, topH, topInset), [width, topH, topInset]);
  const bRects = useMemo(() => bottomRects(width), [width]);

  const coverImage = useImage(coverAssets[cover]);
  const bgImage = useImage(themeBackgroundAssets[labThemeId]);

  const tp0 = useSharedValue(0);
  const tp1 = useSharedValue(0);
  const tp2 = useSharedValue(0);
  const tp3 = useSharedValue(0);
  const tp4 = useSharedValue(0);
  const bp0 = useSharedValue(0);
  const bp1 = useSharedValue(0);
  const bp2 = useSharedValue(0);
  const topPresses = useMemo(() => [tp0, tp1, tp2, tp3, tp4], [tp0, tp1, tp2, tp3, tp4]);
  const bottomPresses = useMemo(() => [bp0, bp1, bp2], [bp0, bp1, bp2]);
  const noScroll = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const [scrollEndY, setScrollEndY] = useState(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  const [topTones, setTopTones] = useState<Tone[]>([]);
  const [bottomTones, setBottomTones] = useState<Tone[]>([]);
  useEffect(() => {
    setTopTones((prev) => measureAll(coverImage, topFrame, tRects, prev, dimOn, flipOn));
  }, [coverImage, topFrame, tRects, dimOn, flipOn]);
  useEffect(() => {
    const shifted = bRects.map((rect) => ({ ...rect, y: rect.y - scrollEndY }));
    setBottomTones((prev) => measureAll(bgImage, bottomFrame, shifted, prev, dimOn, flipOn));
  }, [bgImage, bottomFrame, bRects, scrollEndY, dimOn, flipOn]);

  const resolveFor = (ready: boolean) => resolveGlassSurface({
    requested: 'lens',
    reduced,
    platform: Platform.OS,
    apiLevel: Platform.OS === 'android' ? Number(Platform.Version) : 0,
    blurEnabled: GLASS_BLUR_ENABLED,
    lensEnabled: GLASS_LENS_ENABLED,
    lensReady: ready,
    // Modal(별도 창)이라 Android 흐림 대상이 없다 → Android는 그림으로 내림
    blurTargetReady: false,
  });
  const topMode = resolveFor(LAB_EFFECT !== null && coverImage !== null);
  const bottomMode = resolveFor(LAB_EFFECT !== null && bgImage !== null);

  const topUniforms = useLensUniforms(tRects, topTones, topPresses, noScroll, params, motion);
  const bottomUniforms = useLensUniforms(bRects, bottomTones, bottomPresses, scrollY, params, motion);

  const copyValues = () => {
    const text = JSON.stringify({ ...params, localDim: dimOn, labelFlip: flipOn, cover: cover + 1, theme: labThemeId });
    console.log('[ButtonGlassLab]', text);
    setJson(text);
  };

  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {/* 위 절반: 표지 사진 + 버튼 */}
        <View style={{ height: topH, overflow: 'hidden' }}>
          <Image source={coverAssets[cover]} resizeMode="cover" style={StyleSheet.absoluteFill} />
          {topMode === 'lens' && coverImage ? <LensCanvas image={coverImage} frame={topFrame} uniforms={topUniforms} /> : null}
          <View style={[styles.topStrip, { top: topInset + 4 }]}>
            <Pressable style={styles.photoChip} onPress={onClose} accessibilityRole="button" accessibilityLabel="실험 화면 닫기">
              <Text style={styles.photoChipText}>닫기</Text>
            </Pressable>
            <Text style={styles.photoChipText}>{`위 ${MODE_NAMES[topMode]} · 아래 ${MODE_NAMES[bottomMode]}`}</Text>
            <FpsMeter style={[styles.photoChip, styles.photoChipText]} />
          </View>
          <LabButton rect={tRects[0]} presses={[tp0]} motion={motion} mode={topMode} theme={theme} label="뒤로">
            <ButtonLabel text="‹" tone={topTones[0]} theme={theme} size={30} />
          </LabButton>
          <LabButton rect={tRects[1]} presses={[tp1]} motion={motion} mode={topMode} theme={theme} label="수정">
            <ButtonLabel text="수정" tone={topTones[1]} theme={theme} size={15} />
          </LabButton>
          <LabButton rect={tRects[2]} presses={[tp2, tp3]} motion={motion} mode={topMode} theme={theme} label="지출 추가">
            <View style={{ width: 40 + 8 }} />
            <View style={{ flex: 1, alignItems: 'center' }}>
              <ButtonLabel text="지출 추가" tone={topTones[2]} theme={theme} />
            </View>
          </LabButton>
          {/* + 원은 지출 추가 캡슐 안의 겹친 렌즈. 누름은 캡슐이 받는다 */}
          <View pointerEvents="none" style={{ position: 'absolute', left: tRects[3].x, top: tRects[3].y, width: tRects[3].w, height: tRects[3].h, alignItems: 'center', justifyContent: 'center' }}>
            {topMode === 'lens' ? null : <FallbackPlate mode={topMode} theme={theme} radius={tRects[3].w / 2} />}
            <ButtonLabel text="+" tone={topTones[3]} theme={theme} size={24} />
          </View>
          <LabButton rect={tRects[4]} presses={[tp4]} motion={motion} mode={topMode} theme={theme} label="정산 보기">
            <ButtonLabel text="정산 보기" tone={topTones[4]} theme={theme} />
          </LabButton>
        </View>

        {/* 아래 절반: 실험 테마 맨 배경 + 버튼 (세로 스크롤 → 굴절이 따라오는지) */}
        <View style={{ height: bottomH, overflow: 'hidden' }}>
          <Image source={themeBackgroundAssets[labThemeId]} resizeMode="cover" style={{ position: 'absolute', left: 0, top: -topH, width, height }} />
          {bottomMode === 'lens' && bgImage ? <LensCanvas image={bgImage} frame={bottomFrame} uniforms={bottomUniforms} /> : null}
          <Animated.ScrollView
            style={StyleSheet.absoluteFill}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onScrollEndDrag={(event) => setScrollEndY(event.nativeEvent.contentOffset.y)}
            onMomentumScrollEnd={(event) => setScrollEndY(event.nativeEvent.contentOffset.y)}
          >
            <View style={{ height: bottomH * 2.2 }}>
              <LabButton rect={bRects[0]} presses={[bp0]} motion={motion} mode={bottomMode} theme={theme} label="원 버튼 1">
                <ButtonLabel text="‹" tone={bottomTones[0]} theme={theme} size={30} />
              </LabButton>
              <LabButton rect={bRects[1]} presses={[bp1]} motion={motion} mode={bottomMode} theme={theme} label="원 버튼 2">
                <ButtonLabel text="+" tone={bottomTones[1]} theme={theme} size={26} />
              </LabButton>
              <LabButton rect={bRects[2]} presses={[bp2]} motion={motion} mode={bottomMode} theme={theme} label="새 여행 만들기">
                <ButtonLabel text="새 여행 만들기" tone={bottomTones[2]} theme={theme} size={17} />
              </LabButton>
              <Text style={[styles.scrollHint, { top: 172 }]}>위아래로 끌어 보세요 — 배경은 그대로, 버튼 굴절이 따라와야 해요</Text>
              {reduced ? <Text style={[styles.scrollHint, { top: 200 }]}>유리 효과 줄이기가 켜져 있어 평판으로 보여요 (내 계정 → 유리 효과 줄이기)</Text> : null}
            </View>
          </Animated.ScrollView>
        </View>

        {/* 조절 막대 */}
        <View style={[styles.panel, { maxHeight: panelOpen ? height * 0.36 : undefined }]}>
          <Pressable style={styles.panelHandle} onPress={() => setPanelOpen((open) => !open)} accessibilityRole="button">
            <Text style={styles.panelTitle}>{panelOpen ? '조절 접기 ▼' : '조절 펴기 ▲'}</Text>
          </Pressable>
          {panelOpen ? (
            <ScrollView contentContainerStyle={styles.panelBody}>
              <View style={styles.chipRow}>
                <Text style={styles.paramLabel}>표지</Text>
                {coverAssets.map((_, i) => <Chip key={i} title={`${i + 1}`} selected={cover === i} onPress={() => setCover(i)} styles={styles} />)}
              </View>
              <View style={styles.chipRow}>
                <Text style={styles.paramLabel}>테마</Text>
                {(['A', 'B', 'C'] as ThemeId[]).map((id) => <Chip key={id} title={id} selected={labThemeId === id} onPress={() => setLabThemeId(id)} styles={styles} />)}
              </View>
              {PARAM_SPECS.map((spec) => (
                <ParamRow
                  key={spec.key}
                  label={spec.label}
                  value={params[spec.key]}
                  min={spec.min}
                  max={spec.max}
                  step={spec.step}
                  digits={spec.digits}
                  onChange={(next) => setParams((current) => ({ ...current, [spec.key]: next }))}
                  styles={styles}
                />
              ))}
              <View style={styles.chipRow}>
                <Chip title={`국소 어둡게 ${dimOn ? '켬' : '끔'}`} selected={dimOn} onPress={() => setDimOn((on) => !on)} styles={styles} />
                <Chip title={`글자 뒤집기 ${flipOn ? '켬' : '끔'}`} selected={flipOn} onPress={() => setFlipOn((on) => !on)} styles={styles} />
              </View>
              <View style={styles.chipRow}>
                <Chip title="값 복사" selected={false} onPress={copyValues} styles={styles} />
                <Chip title="기본값" selected={false} onPress={() => setParams(DEFAULT_PARAMS)} styles={styles} />
              </View>
              {json ? <Text selectable style={styles.json}>{json}</Text> : null}
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

type LabStyles = ReturnType<typeof createLabStyles>;

function createLabStyles(t: Theme) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: t.pageBg },
    topStrip: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    photoChip: { backgroundColor: photoOverlay.bg, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, overflow: 'hidden' },
    photoChipText: { color: photoOverlay.text, fontSize: 12, fontWeight: '700' },
    scrollHint: { position: 'absolute', left: 16, right: 16, color: photoOverlay.text, fontSize: 12, textShadowColor: photoOverlay.bg, textShadowRadius: 4 },
    panel: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.glassStrong, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 1, borderColor: t.glassEdge },
    panelHandle: { alignItems: 'center', paddingVertical: 10 },
    panelTitle: { color: t.ink, fontSize: 13, fontWeight: '700' },
    panelBody: { paddingHorizontal: 16, paddingBottom: 28, gap: 10 },
    chipRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    chip: { minWidth: 36, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: t.secondaryEdge, backgroundColor: t.secondaryBg, alignItems: 'center' },
    chipSelected: { backgroundColor: t.primary, borderColor: t.primary },
    chipText: { color: t.secondaryText, fontSize: 13, fontWeight: '700' },
    chipTextSelected: { color: t.onPrimary },
    paramRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    paramLabel: { width: 86, color: t.ink, fontSize: 13, fontWeight: '600' },
    stepButton: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: t.secondaryEdge, backgroundColor: t.secondaryBg, alignItems: 'center', justifyContent: 'center' },
    stepText: { color: t.secondaryText, fontSize: 16, fontWeight: '700' },
    track: { flex: 1, height: 28, borderRadius: 14, backgroundColor: t.toggleOff, overflow: 'hidden', justifyContent: 'center' },
    trackFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: t.primary },
    paramValue: { width: 40, textAlign: 'right', color: t.ink, fontSize: 13, fontVariant: ['tabular-nums'] },
    json: { color: t.ink, fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  });
}
