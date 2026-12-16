import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';

// 단색 알약 버튼·토글 (글래스 v3 구성안 §4, 작업지시 261216_15). 유리·광택 없음 → 유리 효과 줄이기와 무관하게 같은 모양.
// 주 = primary 단색(높이 52, 글자 17/700), 보조 = surfaceAlt(48, 글자 ink 700), 정산 완료 = success 단색.
// 눌림 = pressed 색 + 0.97배 100ms (움직임 줄이기면 크기 변화 없음).

export type GlassButtonTone = 'primary' | 'success' | 'secondary';

const PRESS_SCALE = 0.97;
const PRESS_MS = 100;

/** 시스템 "움직임 줄이기" */
export function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => { if (active) setReduce(enabled); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type GlassButtonProps = {
  tone: GlassButtonTone;
  onPress: () => void;
  disabled?: boolean;
  /** 비활성 바탕(disabledBg)을 보일지. 진행 중(busy)처럼 눌림만 막고 바탕은 유지할 때 false */
  showDisabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  children: ReactNode;
};

export function GlassButton({ tone, onPress, disabled = false, showDisabled = disabled, style, accessibilityLabel, accessibilityState, children }: GlassButtonProps) {
  const styles = useGlassButtonStyles();
  const reduceMotion = useReduceMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const animateTo = (value: number) => {
    Animated.timing(scale, { toValue: value, duration: PRESS_MS, useNativeDriver: true }).start();
  };

  const toneStyle = showDisabled
    ? styles.disabled
    : tone === 'primary' ? [styles.primary, pressed && styles.primaryPressed]
      : tone === 'success' ? [styles.success, pressed && styles.successPressed]
        : styles.secondary;

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => {
        setPressed(true);
        if (!reduceMotion) animateTo(PRESS_SCALE);
      }}
      onPressOut={() => {
        setPressed(false);
        if (reduceMotion) scale.setValue(1);
        else animateTo(1);
      }}
      disabled={disabled}
      style={[styles.base, toneStyle, style, { transform: [{ scale }] }]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState ?? { disabled }}
    >
      {children}
    </AnimatedPressable>
  );
}

/** 토글 모양: 단순 트랙(toggleOff/toggleOn) + 흰 손잡이. 누르기·switch 역할은 행(Pressable)이 맡는다 */
export function GlassToggle({ checked, disabled = false }: { checked: boolean; disabled?: boolean }) {
  const styles = useGlassButtonStyles();
  return (
    <View style={[styles.track, checked && styles.trackOn, disabled && styles.trackDisabled]} accessible={false}>
      <View style={[styles.knob, checked && styles.knobOn]} />
    </View>
  );
}

const useGlassButtonStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  base: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: t.primary },
  primaryPressed: { backgroundColor: t.primaryPressed },
  success: { backgroundColor: t.success },
  successPressed: { backgroundColor: t.successPressed },
  secondary: { backgroundColor: t.secondaryBg },
  disabled: { backgroundColor: t.disabledBg },
  track: { width: 52, height: 32, borderRadius: 16, backgroundColor: t.toggleOff, paddingHorizontal: 3, justifyContent: 'center' },
  trackOn: { backgroundColor: t.toggleOn },
  trackDisabled: { opacity: 0.5 },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.knob },
  knobOn: { alignSelf: 'flex-end' },
}));
