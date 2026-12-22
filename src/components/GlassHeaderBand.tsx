import { useCallback } from 'react';
import { StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import { useReduceMotion } from './GlassButton';

// 머리줄 바탕 띠 (261222_52 B안). 쉴 때는 띠 없음(하늘 위 머리줄 글자·아이콘만, 시안 .top).
// 스크롤 0→24px에서 띠 투명도 0→1 — 띠 = bg 한 색(chromeSolid, 규격 4-5). 흐림·마스크·선 없음(옛 유리 띠 폐지).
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
export function GlassHeaderBand({ scrollY, topInset, fadeStart = 0 }: { scrollY: SharedValue<number>; topInset: number; fadeStart?: number }) {
  const { theme } = useTheme();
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
        { top: -topInset, height: topInset + BAND_EXTRA, backgroundColor: theme.chromeSolid },
        bandStyle,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', left: 0, right: 0 },
});
