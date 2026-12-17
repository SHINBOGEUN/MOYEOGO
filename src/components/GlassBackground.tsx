import { BlurTargetView } from 'expo-blur';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';
import { useReduceMotion } from './GlassButton';
import { BackgroundBlurTargetContext, type BlurTargetRef } from './GlassSurface';

// 글래스 v4c 화면 배경 (구성안 §1·§7-1·§10): 사용자 표지 사진을 화면 전체에 깔고 그 위에 veil. 사진이 바뀌면 280ms 교차 페이드
// (움직임 줄이기 → 즉시). 루트 한 곳(GlassBackgroundProvider)이 그리고, 화면은 useGlassBackground로 "지금 사진"만 알려 준다.
// 이 배경이 Android 흐림 대상(BlurTargetView)이다. 사진이 없으면 테마 바탕색(theme.bg)만 — 기본 그림 배경은 쓰지 않는다(261217_22).
// 유리 효과 줄이기 → 사진 없이 테마 바탕색만.

export type GlassBackgroundPhoto = {
  /** 같은 사진이면 같은 열쇠 (예: 'photo:<uri>', 'plain') — 열쇠가 바뀔 때만 교차 페이드 */
  key: string;
  /** 없으면 사진 없음(테마 바탕색) */
  source?: ImageSourcePropType;
};

const FADE_MS = 280;

/** 사용자 사진 표지 */
export function photoBackground(uri: string): GlassBackgroundPhoto {
  return { key: `photo:${uri}`, source: { uri } };
}

/** 사진 없음 = 테마 바탕색만 */
export const PLAIN_BACKGROUND: GlassBackgroundPhoto = { key: 'plain' };

const SetBackgroundContext = createContext<(photo: GlassBackgroundPhoto) => void>(() => undefined);

/** 화면이 지금 배경 사진을 알려 준다. 열쇠가 바뀔 때만 다시 알린다 */
export function useGlassBackground(photo: GlassBackgroundPhoto) {
  const setBackground = useContext(SetBackgroundContext);
  const latest = useRef(photo);
  latest.current = photo;
  useEffect(() => {
    setBackground(latest.current);
  }, [photo.key, setBackground]);
}

type Layer = GlassBackgroundPhoto & { opacity: Animated.Value };

export function GlassBackgroundProvider({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  const reduceMotion = useReduceMotion();
  const target = useRef<BlurTargetRef>(null);
  const [layers, setLayers] = useState<Layer[]>(() => [{ ...PLAIN_BACKGROUND, opacity: new Animated.Value(1) }]);
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  const [setBackground] = useState(() => (photo: GlassBackgroundPhoto) => {
    setLayers((current) => {
      const top = current[current.length - 1];
      if (top && top.key === photo.key) return current;
      if (reduceMotionRef.current) return [{ ...photo, opacity: new Animated.Value(1) }];
      // 페이드 중에 또 바뀌면 지금 위 사진을 다 보인 채로 아래에 둔다
      if (top) {
        top.opacity.stopAnimation();
        top.opacity.setValue(1);
      }
      const opacity = new Animated.Value(0);
      // 바로 아래 한 장만 남기고 새 사진을 위에 겹친다
      return [...(top ? [top] : []), { ...photo, opacity }];
    });
  });

  const top = layers[layers.length - 1];
  useEffect(() => {
    if (layers.length < 2 || !top) return;
    const animation = Animated.timing(top.opacity, { toValue: 1, duration: FADE_MS, useNativeDriver: true });
    animation.start(({ finished }) => {
      if (finished) setLayers((current) => (current[current.length - 1] === top ? [top] : current));
    });
    return () => animation.stop();
  }, [top, layers.length]);

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <BlurTargetView ref={target} style={StyleSheet.absoluteFill}>
        {reduced
          ? null
          : layers.map((layer) => (
              // 층마다 바탕색을 깔아 사진 → 사진 없음으로 바뀔 때도 교차 페이드. veil은 사진 위에만
              <Animated.View key={layer.key} style={[StyleSheet.absoluteFill, { backgroundColor: theme.bg, opacity: layer.opacity }]}>
                {layer.source ? (
                  <>
                    <Image source={layer.source} resizeMode="cover" style={styles.fill} fadeDuration={0} accessible={false} />
                    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.veil }]} />
                  </>
                ) : null}
              </Animated.View>
            ))}
      </BlurTargetView>
      <BackgroundBlurTargetContext.Provider value={reduced ? null : target}>
        <SetBackgroundContext.Provider value={setBackground}>{children}</SetBackgroundContext.Provider>
      </BackgroundBlurTargetContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { ...StyleSheet.absoluteFill, width: undefined, height: undefined },
});
