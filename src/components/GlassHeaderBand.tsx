import { useCallback } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import { useReduceMotion } from './GlassButton';

// 머리줄 바탕 띠 (261222_52 B안). 쉴 때는 띠 없음(하늘 위 머리줄 글자·아이콘만, 시안 .top).
// 스크롤 0→24px에서 띠 투명도 0→1. 흐림·마스크·선 없음(옛 유리 띠 폐지).
// 261223_55 (점검 1-2): 띠 = 화면 바탕 그라데이션(bgGradient, 화면 전체 높이)의 맨 윗부분 — 본문과 색 경계가 생기지 않게.
// 펼친 홈·여행 상세(점검 1-1)는 왼쪽 사진이 고정이라 띠를 오른쪽 칸에만(left).
// 움직임 줄이기 → 스크롤하면 바로 1. Reanimated 공유값이라 JS 리렌더 없음.

const BAND_EXTRA = 64;
const FADE_DISTANCE = 24;

/** 내용 스크롤 값(공유값)과 ScrollView onScroll. 리렌더 없이 띠 투명도만 바뀐다 */
export function useHeaderBandScroll() {
  const scrollY = useSharedValue(0);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.value = event.nativeEvent.contentOffset.y;
  }, [scrollY]);
  return { scrollY, onScroll };
}

/** fadeStart: 사진 위에서 시작하는 화면은 사진이 머리줄 밑을 지나간 스크롤 값부터 띠가 나타난다 (규격 4-5, 261222_53) */
export function GlassHeaderBand({ scrollY, topInset, fadeStart = 0, left = 0, width }: { scrollY: SharedValue<number>; topInset: number; fadeStart?: number; left?: number; /** 펼친 모임 왼쪽 띠처럼 폭을 정할 때(60b-3). 없으면 오른쪽 끝까지 */ width?: number }) {
  const { theme } = useTheme();
  const { height: screenHeight } = useWindowDimensions();
  const reduceMotion = useReduceMotion();

  const bandStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? (scrollY.value > fadeStart ? 1 : 0)
      : interpolate(scrollY.value, [fadeStart, fadeStart + FADE_DISTANCE], [0, 1], Extrapolation.CLAMP),
  }), [reduceMotion, fadeStart]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.band,
        { top: -topInset, height: topInset + BAND_EXTRA, left },
        width !== undefined && { width, right: undefined },
        bandStyle,
      ]}
    >
      <LinearGradient
        colors={theme.bgGradient.colors as unknown as readonly [string, string, ...string[]]}
        locations={theme.bgGradient.locations as unknown as readonly [number, number, ...number[]]}
        style={[styles.gradient, { height: Math.max(screenHeight, topInset + BAND_EXTRA) }]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', right: 0, overflow: 'hidden' },
  gradient: { position: 'absolute', top: 0, left: 0, right: 0 },
});
