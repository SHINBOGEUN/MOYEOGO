import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { STATE, typeStyle } from '../theme/typography';
import { GlassText } from './GlassText';

// 짧은 알림 1줄. 2.6초 보인 뒤 .25초 페이드로 사라지고 onHide를 부른다. 위치는 부르는 쪽이 style로 정한다(탭바·버튼 줄 위 16).
// B안 규격 4-11 (261222_54c): ink 바탕 알약(모서리 26)에 bg 글자 15, 그림자 0 8 28. 수치는 typography STATE
export function Toast({ message, onHide, style }: { message: string; onHide: () => void; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const opacity = useRef(new Animated.Value(1)).current;
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;

  useEffect(() => {
    opacity.setValue(1);
    // Android는 accessibilityLiveRegion이 읽어 준다. iOS만 직접 알린다.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: STATE.toastFadeMs, useNativeDriver: true }).start(() => onHideRef.current());
    }, STATE.toastMs);
    return () => clearTimeout(timer);
  }, [message, opacity]);

  return (
    <Animated.View pointerEvents="none" style={[styles0.wrap, style, { opacity }]}>
      <View style={styles.surface} accessibilityLiveRegion="polite" accessibilityRole="alert">
        <GlassText style={styles.text} numberOfLines={1}>{message}</GlassText>
      </View>
    </Animated.View>
  );
}

const styles0 = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  surface: { minHeight: STATE.toastHeight, paddingHorizontal: STATE.toastPadX, borderRadius: STATE.toastRadius, alignItems: 'center', justifyContent: 'center', backgroundColor: t.ink, boxShadow: `0px 8px 28px ${t.glassShadow}` },
  text: { ...typeStyle('meta', t.isDark), color: t.bg },
}));
