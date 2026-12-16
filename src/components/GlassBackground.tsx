// 테마 배경 한 장 (리퀴드 글래스 v2, 구성안 §3·§3a). POC(유리 실험실, 261216_10에서 삭제) `drawLabBackground`를 옮김.
// Skia로 테마 이미지(이미지 v2 — 가장자리·경로가 그림에 이미 있음)를 SkImage 한 장으로 그려
//  ① RN Image(Android 흐림 대상 BlurTargetView 안)와 ② 렌즈 셰이더가 같은 그림을 쓴다.
// 테마 변경·화면 크기 변경(폴드 접힘↔펼침·회전) 때만 다시 그리고, 그 사이에는 이전 그림을 유지한다.
// 그리기 실패·준비 전에는 assets/theme/bg-*.jpg를 그대로 깐다(빈 배경 없음).
import { ImageFormat, PaintStyle, Skia, StrokeCap, useImage, type SkImage } from '@shopify/react-native-skia';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Image, PixelRatio, StyleSheet } from 'react-native';
import { lens, type Theme, type ThemeId } from '../theme/themes';
import { useTheme } from '../theme/ThemeContext';

export const themeBackgroundAssets: Record<ThemeId, number> = {
  A: require('../../assets/theme/bg-A.jpg'),
  B: require('../../assets/theme/bg-B.jpg'),
  C: require('../../assets/theme/bg-C.jpg'),
};

/** Skia 덧그림 무늬(등고선·원·경로). 이미지 v2 배경에 이미 들어 있어 끔 (261216_11) */
const DRAW_BG_PATTERN = false;

export type GlassBackgroundValue = {
  /** 렌즈 셰이더가 읽는 배경 그림 (scale 배 해상도, 루트 좌표 기준) */
  image: SkImage | null;
  scale: number;
  /** image가 그려진 루트 크기 */
  width: number;
  height: number;
  /** 지금 루트 크기·테마와 다른 이전 그림(다시 그리는 중) → 렌즈 대신 흐림 */
  stale: boolean;
};

export const GlassBackgroundContext = createContext<GlassBackgroundValue>({ image: null, scale: 1, width: 0, height: 0, stale: true });

export function useGlassBackground(): GlassBackgroundValue {
  return useContext(GlassBackgroundContext);
}

type Drawn = { image: SkImage; uri: string; width: number; height: number; themeId: ThemeId };

const LayerUriContext = createContext<{ uri: string | null; themeId: ThemeId }>({ uri: null, themeId: 'C' });

export function drawThemeBackground(theme: Theme, themeImage: SkImage | null, pattern: boolean, width: number, height: number, scale: number): SkImage | null {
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
    // (a) 가장자리가 선명한 큰 원 3개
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

/** 루트 크기(width·height)를 받아 배경 그림을 만들고 Context로 나눠 준다. 그림 자체는 GlassBackgroundLayer가 깐다. */
export function GlassBackgroundProvider({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const { theme } = useTheme();
  const scale = Math.min(PixelRatio.get(), lens.maxScale);
  // 세 테마 이미지를 미리 읽어 둔다 → 테마를 바꿔도 옛 테마 이미지로 그리지 않음
  const images: Record<ThemeId, SkImage | null> = {
    A: useImage(themeBackgroundAssets.A),
    B: useImage(themeBackgroundAssets.B),
    C: useImage(themeBackgroundAssets.C),
  };
  const themeImage = images[theme.id];
  const [drawn, setDrawn] = useState<Drawn | null>(null);

  useEffect(() => {
    if (!themeImage || width < 1 || height < 1) return;
    try {
      const image = drawThemeBackground(theme, themeImage, DRAW_BG_PATTERN, width, height, scale);
      if (!image) {
        setDrawn(null);
        return;
      }
      setDrawn({ image, uri: `data:image/jpeg;base64,${image.encodeToBase64(ImageFormat.JPEG, 92)}`, width, height, themeId: theme.id });
    } catch {
      // 그리기 실패 → 테마 JPG 배경으로 (렌즈는 흐림으로 내려감)
      setDrawn(null);
    }
  }, [theme, themeImage, width, height, scale]);

  const value = useMemo<GlassBackgroundValue>(() => ({
    image: drawn?.image ?? null,
    scale,
    width: drawn?.width ?? 0,
    height: drawn?.height ?? 0,
    stale: !drawn || drawn.themeId !== theme.id || Math.abs(drawn.width - width) > 0.5 || Math.abs(drawn.height - height) > 0.5,
  }), [drawn, scale, theme.id, width, height]);

  // 다시 그리는 동안(크기 변경) 이전 그림 유지. 테마가 다른 옛 그림은 쓰지 않고 새 테마 JPG로.
  const layer = useMemo(() => ({ uri: drawn && drawn.themeId === theme.id ? drawn.uri : null, themeId: theme.id }), [drawn, theme.id]);

  return (
    <GlassBackgroundContext.Provider value={value}>
      <LayerUriContext.Provider value={layer}>{children}</LayerUriContext.Provider>
    </GlassBackgroundContext.Provider>
  );
}

/** 루트 배경 층. Android 흐림 대상(BlurTargetView) 안에 넣는다. 그린 그림이 없으면 테마 JPG. */
export function GlassBackgroundLayer() {
  const { uri, themeId } = useContext(LayerUriContext);
  if (uri) return <Image source={{ uri }} style={styles.fill} fadeDuration={0} />;
  return <Image source={themeBackgroundAssets[themeId]} resizeMode="cover" style={styles.fill} fadeDuration={0} />;
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, width: undefined, height: undefined },
});
