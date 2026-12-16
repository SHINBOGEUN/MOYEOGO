import { BlurTargetView } from 'expo-blur';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeId } from '../theme/themes';
import { useReduceMotion } from './GlassButton';
import { BackgroundBlurTargetContext, type BlurTargetRef } from './GlassSurface';

// 글래스 v4c 화면 배경 (구성안 §1·§7-1·§10): 표지 사진을 화면 전체에 깔고 그 위에 veil. 사진이 바뀌면 280ms 교차 페이드
// (움직임 줄이기 → 즉시). 루트 한 곳(GlassBackgroundProvider)이 그리고, 화면은 useGlassBackground로 "지금 사진"만 알려 준다.
// 이 배경이 Android 흐림 대상(BlurTargetView)이다. 유리 효과 줄이기 → v3 bg3 단색 바탕(assets/theme/bg-*.jpg).

export type GlassBackgroundPhoto = {
  /** 같은 사진이면 같은 열쇠 (예: 'cover-3', 'photo:<uri>') — 열쇠가 바뀔 때만 교차 페이드 */
  key: string;
  source: ImageSourcePropType;
};

const FADE_MS = 280;

const covers: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: require('../../assets/covers/cover-1.jpg'),
  2: require('../../assets/covers/cover-2.jpg'),
  3: require('../../assets/covers/cover-3.jpg'),
  4: require('../../assets/covers/cover-4.jpg'),
  5: require('../../assets/covers/cover-5.jpg'),
};

const reducedBackgrounds: Record<ThemeId, number> = {
  A: require('../../assets/theme/bg-A.jpg'),
  B: require('../../assets/theme/bg-B.jpg'),
  C: require('../../assets/theme/bg-C.jpg'),
};

/** 기본 표지(AI 그림 1~5, 모르는 값은 1번) */
export function coverBackground(option: number): GlassBackgroundPhoto {
  const n = (option in covers ? option : 1) as keyof typeof covers;
  return { key: `cover-${n}`, source: covers[n] };
}

/** 사용자 사진 표지 */
export function photoBackground(uri: string): GlassBackgroundPhoto {
  return { key: `photo:${uri}`, source: { uri } };
}

const DEFAULT_BACKGROUND = coverBackground(1);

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
  const [layers, setLayers] = useState<Layer[]>(() => [{ ...DEFAULT_BACKGROUND, opacity: new Animated.Value(1) }]);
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
        {reduced ? (
          <Image source={reducedBackgrounds[theme.id]} resizeMode="cover" style={styles.fill} fadeDuration={0} accessible={false} />
        ) : (
          <>
            {layers.map((layer) => (
              <Animated.Image
                key={layer.key}
                source={layer.source}
                resizeMode="cover"
                style={[styles.fill, { opacity: layer.opacity }]}
                fadeDuration={0}
                accessible={false}
              />
            ))}
            <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.veil }]} />
          </>
        )}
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
