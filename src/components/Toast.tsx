import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { GlassSurface } from './GlassSurface';
import { GlassText } from './GlassText';

const TOAST_VISIBLE_MS = 2500;
const TOAST_FADE_MS = 200;

// 짧은 알림 1줄. 2.5초 보인 뒤 0.2초 페이드로 사라지고 onHide를 부른다. 위치는 부르는 쪽이 style로 정한다(하단 탭 위 12).
export function Toast({ message, onHide, style }: { message: string; onHide: () => void; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  const opacity = useRef(new Animated.Value(1)).current;
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;

  useEffect(() => {
    opacity.setValue(1);
    // Android는 accessibilityLiveRegion이 읽어 준다. iOS만 직접 알린다.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
    const timer = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: TOAST_FADE_MS, useNativeDriver: true }).start(() => onHideRef.current());
    }, TOAST_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [message, opacity]);

  return (
    <Animated.View pointerEvents="none" style={[styles.wrap, style, { opacity }]}>
      {/* 떠 있는 유리 판 (v4c 구성안 §2) */}
      <GlassSurface kind="panel" radius={24} style={styles.surface} accessibilityLiveRegion="polite" accessibilityRole="alert">
        <GlassText style={[styles.text, { color: theme.ink }]} numberOfLines={1}>{message}</GlassText>
      </GlassSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  surface: { height: 48, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 14, fontWeight: '700' },
});
