import MaskedViewNative from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, type ComponentType, type ReactElement } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { withAlpha } from '../theme/color';
import { useTheme } from '../theme/ThemeContext';
import { useReduceMotion } from './GlassButton';
import { useGlassBlurAvailable } from './GlassSurface';

// 머리줄 H3 흐림 띠 (글래스 v4d 구성안 docs/02_디자인/글래스_v4_구성안.md §11-2).
// 쉴 때는 띠 없음(사진 + 떠 있는 유리 알약만). 스크롤 0→24px에서 띠 투명도 0→1 — Reanimated 공유값이라 JS 리렌더 없음.
// 띠 = 배경 사진 흐림(intensity 40) + 위 55% 불투명 → 아래 0 마스크 + 색 그라데이션(70% → 60% 지점 38% → 0). 아래 경계선·위 흰 선 없음.
// 상태바 위에는 아주 옅은 그라데이션(30% → 0)을 늘 깐다(사진 위 상태바 글자 읽힘).
// 흐림 불가 → 색 그라데이션만. 유리 효과 줄이기 → 불투명 chromeSolid 띠 + 아래 1px line. 움직임 줄이기 → 스크롤하면 바로 1.

// masked-view 0.3 타입이 React 19 JSX 타입과 맞지 않아 함수 부품 타입으로 본다 (동작은 같음)
const MaskedView = MaskedViewNative as unknown as ComponentType<ViewProps & { maskElement: ReactElement; androidRenderingMode?: 'software' | 'hardware' }>;

const BAND_EXTRA = 88;
const BAND_BLUR_INTENSITY = 40;
const FADE_DISTANCE = 24;
const REDUCED_BAND_EXTRA = 64;

/** 내용 스크롤 값(공유값)과 ScrollView onScroll. 리렌더 없이 띠 투명도만 바뀐다 */
export function useHeaderBandScroll() {
  const scrollY = useSharedValue(0);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.value = event.nativeEvent.contentOffset.y;
  }, [scrollY]);
  return { scrollY, onScroll };
}

export function GlassHeaderBand({ scrollY, topInset }: { scrollY: SharedValue<number>; topInset: number }) {
  const { theme } = useTheme();
  const { reduced, blur, target } = useGlassBlurAvailable();
  const reduceMotion = useReduceMotion();
  const fade = theme.glassBandFade;

  const bandStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? (scrollY.value > 0 ? 1 : 0)
      : interpolate(scrollY.value, [0, FADE_DISTANCE], [0, 1], Extrapolation.CLAMP),
  }), [reduceMotion]);

  if (reduced) {
    return (
      <Animated.View
        pointerEvents="none"
        style={[styles.band, { top: -topInset, height: topInset + REDUCED_BAND_EXTRA, backgroundColor: theme.chromeSolid, borderBottomWidth: 1, borderBottomColor: theme.line }, bandStyle]}
      />
    );
  }

  const height = topInset + BAND_EXTRA;
  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.band, { top: -topInset, height }, bandStyle]}>
        {blur ? (
          <MaskedView
            style={StyleSheet.absoluteFill}
            androidRenderingMode="hardware" /* software면 BlurView가 그려지지 않는다 */
            maskElement={<LinearGradient colors={['black', 'black', 'transparent']} locations={[0, 0.55, 1]} style={StyleSheet.absoluteFill} />}
          >
            <BlurView
              tint={theme.chromeTint}
              intensity={BAND_BLUR_INTENSITY}
              blurTarget={target ?? undefined}
              blurMethod="dimezisBlurViewSdk31Plus"
              style={StyleSheet.absoluteFill}
            />
          </MaskedView>
        ) : null}
        <LinearGradient
          colors={[withAlpha(fade, 0.7), withAlpha(fade, 0.38), withAlpha(fade, 0)]}
          locations={[0, 0.6, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      {topInset > 0 ? (
        <View pointerEvents="none" style={[styles.band, { top: -topInset, height: topInset }]}>
          <LinearGradient colors={[withAlpha(fade, 0.3), withAlpha(fade, 0)]} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', left: 0, right: 0 },
});
