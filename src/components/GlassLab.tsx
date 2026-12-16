// 유리 실험실 (개발 전용 POC). docs/02_디자인/리퀴드글래스_v2_기술조사.md §4.
// App.tsx에서 ENABLE_GLASS_LAB(__DEV__)일 때만 require로 늦게 불러온다 → 실제 앱 화면·설치형 빌드에는 영향 없음.
// 모드: ① 그린 유리(흐림 없음) ② 흐림(expo-blur, 카드=배경 대상 / 떠 있는 바=콘텐츠 대상) ③ 흐림+렌즈(Skia 굴절 셰이더, 대표 카드·탭 알약)
// 흐림을 GlassSurface 밖에서 쓰는 유일한 예외(실험용). 채택되면 GlassSurface로 옮기고 이 파일은 정리한다.
import {
  Canvas,
  Fill,
  ImageFormat,
  ImageShader,
  PaintStyle,
  Shader,
  Skia,
  StrokeCap,
  TileMode,
  useImage,
  type SkImage,
} from '@shopify/react-native-skia';
import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Image, Modal, PixelRatio, Platform, Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { THEME_ORDER, themes, type Theme, type ThemeId } from '../theme/themes';

type TargetRef = RefObject<ComponentRef<typeof View> | null>;
type LabMode = 'paint' | 'blur' | 'lens';

// 리퀴드 글래스 v2 토큰 (docs/02_디자인/글래스_시안/tokens.py V2 블록). 채택 전이라 themes.ts에는 아직 넣지 않는다.
type V2Tokens = {
  glassV2: string; glassBarV2: string; rimTop: string; rimBottom: string; sheenTop: string; sheenBottom: string;
  specular: string; shadowDeep: string; shadowContact: string;
};
const V2: Record<ThemeId, V2Tokens> = {
  C: { glassV2: 'rgba(255,255,255,0.52)', glassBarV2: 'rgba(255,255,255,0.60)', rimTop: 'rgba(255,255,255,0.95)', rimBottom: 'rgba(255,255,255,0.20)',
    sheenTop: 'rgba(255,255,255,0.50)', sheenBottom: 'rgba(255,255,255,0.00)', specular: 'rgba(255,255,255,0.90)',
    shadowDeep: 'rgba(20,70,110,0.20)', shadowContact: 'rgba(20,70,110,0.12)' },
  A: { glassV2: 'rgba(40,32,74,0.72)', glassBarV2: 'rgba(30,24,58,0.62)', rimTop: 'rgba(255,255,255,0.42)', rimBottom: 'rgba(255,255,255,0.05)',
    sheenTop: 'rgba(255,255,255,0.07)', sheenBottom: 'rgba(255,255,255,0.00)', specular: 'rgba(255,255,255,0.40)',
    shadowDeep: 'rgba(0,0,0,0.45)', shadowContact: 'rgba(0,0,0,0.30)' },
  B: { glassV2: 'rgba(255,252,245,0.55)', glassBarV2: 'rgba(255,252,245,0.64)', rimTop: 'rgba(255,255,255,0.95)', rimBottom: 'rgba(255,255,255,0.25)',
    sheenTop: 'rgba(255,255,255,0.45)', sheenBottom: 'rgba(255,255,255,0.00)', specular: 'rgba(255,255,255,0.90)',
    shadowDeep: 'rgba(110,80,40,0.18)', shadowContact: 'rgba(110,80,40,0.10)' },
};

const themeBackgrounds: Record<ThemeId, number> = {
  A: require('../../assets/theme/bg-A.png'),
  B: require('../../assets/theme/bg-B.png'),
  C: require('../../assets/theme/bg-C.png'),
};

const MODES: { id: LabMode; label: string }[] = [
  { id: 'paint', label: '그린 유리' },
  { id: 'blur', label: '흐림' },
  { id: 'lens', label: '흐림+렌즈' },
];

// 레이아웃 (가짜 여행 카드 30개 + 맨 위 대표 카드)
const CARD_COUNT = 30;
const SIDE = 16;
const LIST_TOP = 200;
const HERO_H = 150;
const ROW_H = 68;
const GAP = 10;
const TAB_H = 64;
const TAB_SIDE = 14;
const TAB_BOTTOM = 18;
const LENS_EDGE = 12;

const FAKE_TRIPS = ['제주 먹방', '부산 바다', '강릉 커피', '여수 밤바다', '전주 한옥', '속초 설악', '경주 역사', '남해 드라이브', '통영 섬', '양양 서핑'];

// ── 배경: 테마 이미지 + 또렷한 무늬(§5: 큰 원 가장자리, 점선 경로, 옅은 등고선)를 Skia로 한 장 그려 둔다 ──
function drawLabBackground(theme: Theme, themeImage: SkImage | null, pattern: boolean, width: number, height: number, scale: number): SkImage | null {
  const surface = Skia.Surface.Make(Math.round(width * scale), Math.round(height * scale));
  if (!surface) return null;
  const canvas = surface.getCanvas();
  canvas.scale(scale, scale);
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(theme.pageBg));
  canvas.drawPaint(paint);
  if (themeImage) {
    // cover 맞춤
    const iw = themeImage.width();
    const ih = themeImage.height();
    const s = Math.max(width / iw, height / ih);
    const sw = width / s;
    const sh = height / s;
    canvas.drawImageRect(themeImage, Skia.XYWHRect((iw - sw) / 2, (ih - sh) / 2, sw, sh), Skia.XYWHRect(0, 0, width, height), paint);
  }
  if (pattern) {
    const [b0, b1, b2, b3] = theme.blobs;
    // (c) 옅은 지도 등고선
    const contour = Skia.Paint();
    contour.setAntiAlias(true);
    contour.setStyle(PaintStyle.Stroke);
    contour.setStrokeWidth(1.2);
    contour.setColor(Skia.Color(theme.line));
    for (let ring = 0; ring < 9; ring += 1) {
      const path = Skia.PathBuilder.Make();
      const cx = width * 0.72;
      const cy = height * 0.58;
      const r = 40 + ring * 34;
      for (let step = 0; step <= 48; step += 1) {
        const a = (step / 48) * Math.PI * 2;
        const wobble = 1 + 0.12 * Math.sin(a * 3 + ring) + 0.06 * Math.cos(a * 5 - ring * 0.7);
        const x = cx + Math.cos(a) * r * wobble * 1.25;
        const y = cy + Math.sin(a) * r * wobble;
        if (step === 0) path.moveTo(x, y); else path.lineTo(x, y);
      }
      path.close();
      canvas.drawPath(path.build(), contour);
    }
    // (a) 가장자리가 선명한 큰 원 3개 (흐림 없음)
    const circle = Skia.Paint();
    circle.setAntiAlias(true);
    const circles: [string, number, number, number][] = [
      [b0, width * 0.15, height * 0.22, width * 0.38],
      [b1, width * 0.92, height * 0.40, width * 0.34],
      [b2, width * 0.30, height * 0.84, width * 0.42],
    ];
    for (const [color, x, y, r] of circles) {
      circle.setColor(Skia.Color(color));
      circle.setAlphaf(theme.blobAlpha * 0.75);
      canvas.drawCircle(x, y, r, circle);
    }
    // (b) 굵은 점선 여행 경로 2줄 (로고 모티브)
    const route = Skia.Paint();
    route.setAntiAlias(true);
    route.setStyle(PaintStyle.Stroke);
    route.setStrokeCap(StrokeCap.Round);
    route.setStrokeWidth(7);
    route.setPathEffect(Skia.PathEffect.MakeDash([2, 16], 0));
    route.setColor(Skia.Color(b3));
    const routeA = Skia.PathBuilder.Make();
    routeA.moveTo(-10, height * 0.12);
    routeA.cubicTo(width * 0.5, height * 0.05, width * 0.2, height * 0.45, width * 0.65, height * 0.42);
    routeA.cubicTo(width * 1.0, height * 0.40, width * 0.75, height * 0.75, width + 10, height * 0.82);
    canvas.drawPath(routeA.build(), route);
    route.setStrokeWidth(4);
    route.setColor(Skia.Color(theme.accentTeal));
    const routeB = Skia.PathBuilder.Make();
    routeB.moveTo(width * 0.1, height + 10);
    routeB.cubicTo(width * 0.25, height * 0.7, width * 0.6, height * 0.95, width * 0.85, height * 0.6);
    canvas.drawPath(routeB.build(), route);
    // 경로 위 점(정류장)
    circle.setAlphaf(1);
    circle.setColor(Skia.Color(theme.accentRust));
    canvas.drawCircle(width * 0.65, height * 0.42, 9, circle);
    circle.setColor(Skia.Color(theme.knob));
    canvas.drawCircle(width * 0.65, height * 0.42, 4, circle);
  }
  surface.flush();
  return surface.makeImageSnapshot();
}

// ── 렌즈 셰이더: 둥근 사각 SDF, 가장자리 LENS_EDGE 안쪽에서 배경 좌표를 안쪽으로 당김 + 9탭 흐림 + 위 왼쪽 빛 반사 ──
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
  col += float3(light * k * 0.55 + k * k * 0.10);
  col = min(col, float3(1.0));
  float aa = clamp(-d, 0.0, 1.0);
  return half4(half3(col) * half(aa), half(aa));
}
`;
const LENS_EFFECT = Skia.RuntimeEffect.Make(LENS_SKSL);

function LensCanvas({ image, width, height, radius, originX, originY, ior, scale, tint }: {
  image: SkImage; width: number; height: number; radius: number;
  originX: SharedValue<number>; originY: SharedValue<number>; ior: number; scale: number; tint: string;
}) {
  const tintRgba = useMemo(() => Array.from(Skia.Color(tint)), [tint]);
  // 굴절률 1.2~1.5 → 가장자리 휨 4~10px (기본 1.3 = 6px, 디자인 권장 최대)
  const strength = (ior - 1) * 20;
  const uniforms = useDerivedValue(() => ({
    size: [width, height],
    origin: [originX.value, originY.value],
    radius,
    edge: LENS_EDGE,
    strength,
    scale,
    blur: 5,
    tint: tintRgba,
  }));
  if (!LENS_EFFECT) return null;
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill>
        <Shader source={LENS_EFFECT} uniforms={uniforms}>
          <ImageShader image={image} fit="none" tx="clamp" ty="clamp" />
        </Shader>
      </Fill>
    </Canvas>
  );
}

type LensSpec = { image: SkImage; originX: SharedValue<number>; originY: SharedValue<number>; ior: number; scale: number; width: number };

// ── 유리 판 하나: 바탕(그림/흐림/렌즈) + 광택 그라데이션 + 테두리 반사 + 깊이 그림자 2겹 ──
function GlassPane({ theme, v2, radius, height, width, blurTarget, lens, fill, children, style }: {
  theme: Theme; v2: V2Tokens; radius: number; height: number; width?: number;
  blurTarget: TargetRef | null; lens: LensSpec | null; fill: string;
  children?: ReactNode; style?: object;
}) {
  return (
    <View style={[{ height, width, borderRadius: radius, boxShadow: `0px 16px 40px ${v2.shadowDeep}, 0px 2px 6px ${v2.shadowContact}` }, style]}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden', backgroundColor: blurTarget || lens ? 'transparent' : fill }]}>
        {lens ? (
          <LensCanvas image={lens.image} width={lens.width} height={height} radius={radius} originX={lens.originX} originY={lens.originY} ior={lens.ior} scale={lens.scale} tint={theme.glassOnBlur} />
        ) : blurTarget ? (
          <>
            <BlurView
              tint={theme.blurTint}
              intensity={theme.blurIntensity}
              blurTarget={blurTarget}
              blurMethod="dimezisBlurViewSdk31Plus"
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.glassOnBlur }]} />
          </>
        ) : null}
        {/* 안쪽 광택: 위→아래, 55%에서 0 */}
        <LinearGradient colors={[v2.sheenTop, v2.sheenBottom]} locations={[0, 0.55]} dither={false} style={StyleSheet.absoluteFill} />
        {/* 위 가장자리 반사 선(가운데로 갈수록 옅게) */}
        <LinearGradient colors={[v2.rimTop, v2.sheenBottom, v2.rimTop]} locations={[0, 0.5, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} dither={false} style={{ position: 'absolute', top: 0, left: radius * 0.6, right: radius * 0.6, height: 1.2 }} />
      </View>
      {/* 테두리 반사: 위·왼쪽 밝게, 아래·오른쪽 약하게 + 위 안쪽 1px 하이라이트 (inset 그림자 = 모서리 곡선을 따라감) */}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, {
          borderRadius: radius,
          boxShadow: `inset 1.2px 1.2px 0px ${v2.rimTop}, inset -1px -1px 0px ${v2.rimBottom}, inset 0px 1px 0px ${v2.specular}`,
        }]}
      />
      {children}
    </View>
  );
}

// 화면 JS 프레임 수(requestAnimationFrame). UI 스레드 FPS는 개발 메뉴 Perf Monitor로 본다.
function useJsFps(resetKey: string) {
  const [fps, setFps] = useState(0);
  const [minFps, setMinFps] = useState(0);
  const minRef = useRef(Infinity);
  useEffect(() => {
    minRef.current = Infinity;
    setMinFps(0);
    let frames = 0;
    let last = 0;
    let warm = 0;
    let id = 0;
    const loop = (now: number) => {
      if (last === 0) last = now;
      frames += 1;
      if (now - last >= 500) {
        const value = Math.round((frames * 1000) / (now - last));
        setFps(value);
        warm += 1;
        // 모드 전환 직후 1초는 최저값에서 뺀다(다시 그리는 비용)
        if (warm > 2 && value < minRef.current) {
          minRef.current = value;
          setMinFps(value);
        }
        frames = 0;
        last = now;
      }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [resetKey]);
  return { fps, minFps };
}

function countVisibleCards(scrollTop: number, viewport: number) {
  const top = scrollTop;
  const bottom = scrollTop + viewport;
  let count = LIST_TOP + HERO_H > top && LIST_TOP < bottom ? 1 : 0;
  for (let i = 0; i < CARD_COUNT; i += 1) {
    const y = LIST_TOP + HERO_H + GAP + i * (ROW_H + GAP);
    if (y + ROW_H > top && y < bottom) count += 1;
  }
  return count;
}

export function GlassLab({ initialThemeId, onClose }: { initialThemeId: ThemeId; onClose: () => void }) {
  const windowSize = useWindowDimensions();
  // 렌즈 좌표 = 루트 좌표. 배경도 루트 크기로 그려야 셰이더와 화면이 맞는다
  const [rootSize, setRootSize] = useState({ width: windowSize.width, height: windowSize.height });
  const { width, height } = rootSize;
  const [themeId, setThemeId] = useState<ThemeId>(initialThemeId);
  const [mode, setMode] = useState<LabMode>('blur');
  const [pattern, setPattern] = useState(true);
  const [ior, setIor] = useState(1.3);
  const [tab, setTab] = useState(0);
  const [scrollBucket, setScrollBucket] = useState(0);
  const theme = themes[themeId];
  const v2 = V2[themeId];
  const topInset = Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 50;
  const bottomInset = Platform.OS === 'android' ? 24 : 20; // 내비게이션 바(투명) 위로

  // 배경 한 장: Skia로 그려 RN Image(흐림 대상)와 렌즈 셰이더가 같은 그림을 쓴다
  const scale = Math.min(PixelRatio.get(), 2);
  const themeImage = useImage(themeBackgrounds[themeId]);
  const [bg, setBg] = useState<{ image: SkImage; uri: string } | null>(null);
  useEffect(() => {
    if (!themeImage) return;
    const image = drawLabBackground(theme, themeImage, pattern, width, height, scale);
    if (!image) return;
    setBg({ image, uri: `data:image/jpeg;base64,${image.encodeToBase64(ImageFormat.JPEG, 92)}` });
  }, [theme, themeImage, pattern, width, height, scale]);

  const contentTarget = useRef<ComponentRef<typeof View>>(null);
  const bgTarget = useRef<ComponentRef<typeof View>>(null);

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  useAnimatedReaction(
    () => Math.floor(scrollY.value / 24),
    (bucket, previous) => {
      if (bucket !== previous) runOnJS(setScrollBucket)(bucket);
    },
  );
  const heroX = useSharedValue(SIDE);
  const heroY = useDerivedValue(() => LIST_TOP - scrollY.value);
  const tabX = useSharedValue(TAB_SIDE);
  const tabY = useSharedValue(windowSize.height - TAB_BOTTOM - TAB_H);

  const { fps, minFps } = useJsFps(`${mode}-${themeId}-${pattern}`);
  const visibleCards = countVisibleCards(scrollBucket * 24, height);
  const cardBlur = mode !== 'paint';
  const lensOn = mode === 'lens' && bg !== null && LENS_EFFECT !== null;
  const barBlurCount = mode === 'paint' ? 0 : mode === 'lens' ? 3 : 4;
  const visibleBlur = (cardBlur ? visibleCards - (lensOn && LIST_TOP + HERO_H > scrollBucket * 24 ? 1 : 0) : 0) + barBlurCount;
  const heroLens: LensSpec | null = lensOn && bg ? { image: bg.image, originX: heroX, originY: heroY, ior, scale, width: width - SIDE * 2 } : null;
  const tabLens: LensSpec | null = lensOn && bg ? { image: bg.image, originX: tabX, originY: tabY, ior, scale, width: width - TAB_SIDE * 2 } : null;
  const cardTarget = cardBlur ? bgTarget : null;
  const barTarget = mode === 'paint' ? null : contentTarget;
  const ink = { color: theme.ink };
  const muted = { color: theme.muted };

  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View
        style={[styles.root, { backgroundColor: theme.pageBg }]}
        onLayout={(event) => {
          const { width: w, height: h } = event.nativeEvent.layout;
          if (Math.abs(w - width) > 0.5 || Math.abs(h - height) > 0.5) setRootSize({ width: w, height: h });
        }}
      >
        <StatusBar barStyle={theme.isDark ? 'light-content' : 'dark-content'} />
        {/* 콘텐츠 대상(떠 있는 바가 흐림) 안에 배경 대상(카드가 흐림)을 둔다. Dimezis v3: 대상 안에 대상·BlurView 가능 */}
        <BlurTargetView ref={contentTarget} style={StyleSheet.absoluteFill}>
          <BlurTargetView ref={bgTarget} style={StyleSheet.absoluteFill}>
            {bg ? <Image source={{ uri: bg.uri }} style={StyleSheet.absoluteFill} fadeDuration={0} /> : null}
          </BlurTargetView>
          <Animated.ScrollView
            style={StyleSheet.absoluteFill}
            contentContainerStyle={{ paddingTop: LIST_TOP, paddingBottom: TAB_H + TAB_BOTTOM + bottomInset + 40, paddingHorizontal: SIDE, gap: GAP }}
            onScroll={onScroll}
            scrollEventThrottle={16}
          >
            <GlassPane theme={theme} v2={v2} radius={30} height={HERO_H} blurTarget={cardTarget} lens={heroLens} fill={v2.glassV2}>
              <View style={styles.heroBody}>
                <Text style={[styles.heroKicker, muted]}>대표 카드 {lensOn ? '· 렌즈' : ''}</Text>
                <Text style={[styles.heroTitle, ink]}>제주 3박 4일</Text>
                <Text style={[styles.rowSub, muted]}>친구 4명 · 총 1,284,000원</Text>
              </View>
            </GlassPane>
            {Array.from({ length: CARD_COUNT }, (_, index) => (
              <GlassPane key={index} theme={theme} v2={v2} radius={22} height={ROW_H} blurTarget={cardTarget} lens={null} fill={v2.glassV2}>
                <View style={styles.rowBody}>
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTitle, ink]} numberOfLines={1}>{FAKE_TRIPS[index % FAKE_TRIPS.length]} {index + 1}</Text>
                    <Text style={[styles.rowSub, muted]} numberOfLines={1}>12월 {(index % 28) + 1}일 · 친구 {(index % 5) + 2}명</Text>
                  </View>
                  <Text style={[styles.rowAmount, ink]}>{((index * 37_000) % 400_000 + 18_000).toLocaleString('ko-KR')}원</Text>
                </View>
              </GlassPane>
            ))}
          </Animated.ScrollView>
        </BlurTargetView>

        {/* 떠 있는 헤더: 뒤로 원 · 제목 알약 · 측정 표시 */}
        <View style={[styles.header, { top: topInset + 8 }]}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="유리 실험실 닫기">
            <GlassPane theme={theme} v2={v2} radius={22} height={44} width={44} blurTarget={barTarget} lens={null} fill={v2.glassBarV2}>
              <View style={styles.center}><Text style={[styles.backText, ink]}>‹</Text></View>
            </GlassPane>
          </Pressable>
          <GlassPane theme={theme} v2={v2} radius={22} height={44} blurTarget={barTarget} lens={null} fill={v2.glassBarV2} style={styles.titlePill}>
            <View style={styles.center}>
              <Text style={[styles.titleText, ink]} numberOfLines={1}>유리 실험실 · JS {fps}fps (최저 {minFps || '-'})</Text>
            </View>
          </GlassPane>
        </View>

        {/* 조작 바: 모드 · 테마 · 무늬 · 굴절률 + 표시 */}
        <GlassPane theme={theme} v2={v2} radius={24} height={118} blurTarget={barTarget} lens={null} fill={v2.glassBarV2} style={[styles.controls, { top: topInset + 60 }]}>
          <View style={styles.controlsBody}>
            <View style={styles.segment}>
              {MODES.map((item) => (
                <Chip key={item.id} label={item.label} selected={mode === item.id} theme={theme} onPress={() => setMode(item.id)} />
              ))}
            </View>
            <View style={styles.segment}>
              {THEME_ORDER.map((id) => (
                <Chip key={id} label={id} selected={themeId === id} theme={theme} onPress={() => setThemeId(id)} />
              ))}
              <Chip label={pattern ? '무늬 켬' : '무늬 끔'} selected={pattern} theme={theme} onPress={() => setPattern((value) => !value)} />
              <Chip label="−" selected={false} theme={theme} onPress={() => setIor((value) => Math.max(1.2, Math.round((value - 0.05) * 100) / 100))} />
              <Text style={[styles.iorText, ink]}>{ior.toFixed(2)}</Text>
              <Chip label="+" selected={false} theme={theme} onPress={() => setIor((value) => Math.min(1.5, Math.round((value + 0.05) * 100) / 100))} />
            </View>
            <Text style={[styles.statusText, muted]} numberOfLines={1}>
              보이는 BlurView {visibleBlur}개 · 모드 {MODES.find((item) => item.id === mode)?.label} · 렌즈 {lensOn ? `켬(굴절률 ${ior.toFixed(2)})` : '끔'}
            </Text>
          </View>
        </GlassPane>

        {/* 떠 있는 탭 알약 */}
        <View
          style={[styles.tabWrap, { bottom: TAB_BOTTOM + bottomInset }]}
          onLayout={(event) => {
            tabX.value = event.nativeEvent.layout.x;
            tabY.value = event.nativeEvent.layout.y;
          }}
        >
          <GlassPane theme={theme} v2={v2} radius={TAB_H / 2} height={TAB_H} blurTarget={tabLens ? null : barTarget} lens={tabLens} fill={v2.glassBarV2}>
            <View style={styles.tabRow}>
              {['홈', '여행', '지도', '내 계정'].map((label, index) => (
                <Pressable key={label} style={styles.tabItem} onPress={() => setTab(index)} accessibilityRole="tab" accessibilityState={{ selected: tab === index }}>
                  {tab === index ? (
                    <View pointerEvents="none" style={[styles.tabCapsule, { backgroundColor: theme.primaryPale, boxShadow: `inset 0px 1px 0px ${v2.specular}, inset 0px 0px 0px 1px ${v2.rimTop}` }]} />
                  ) : null}
                  <Text style={[styles.tabLabel, { color: tab === index ? theme.primaryPaleText : theme.navIcon }]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </GlassPane>
        </View>
      </View>
    </Modal>
  );
}

function Chip({ label, selected, theme, onPress }: { label: string; selected: boolean; theme: Theme; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, { backgroundColor: selected ? theme.primary : theme.secondaryBg }]}
    >
      <Text style={[styles.chipText, { color: selected ? theme.onPrimary : theme.secondaryText }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  heroBody: { flex: 1, padding: 20, justifyContent: 'flex-end', gap: 4 },
  heroKicker: { fontSize: 12, fontWeight: '700' },
  heroTitle: { fontSize: 22, fontWeight: '800' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowSub: { fontSize: 12, marginTop: 2 },
  rowAmount: { fontSize: 15, fontWeight: '800' },
  header: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', gap: 8 },
  titlePill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  backText: { fontSize: 28, fontWeight: '600', marginTop: -3 },
  titleText: { fontSize: 14, fontWeight: '800' },
  controls: { position: 'absolute', left: 14, right: 14 },
  controlsBody: { flex: 1, paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  segment: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'nowrap' },
  chip: { minHeight: 30, minWidth: 34, paddingHorizontal: 10, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 13, fontWeight: '700' },
  iorText: { fontSize: 13, fontWeight: '700', minWidth: 32, textAlign: 'center' },
  statusText: { fontSize: 11 },
  tabWrap: { position: 'absolute', left: TAB_SIDE, right: TAB_SIDE },
  tabRow: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 5 },
  tabItem: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center' },
  tabCapsule: { ...StyleSheet.absoluteFill, borderRadius: 27 },
  tabLabel: { fontSize: 12, fontWeight: '700' },
});
