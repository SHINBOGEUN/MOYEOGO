import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';

// 유리 알약 버튼·토글 (구성안 §6, 작업지시 261216_10). 바탕은 색 유리(흐림 없음)라 흐림 예산에 들지 않는다.
// 유리 효과 줄이기 켬 → 단색(primary/success/secondaryBg), 광택·inset 없음.

export type GlassButtonTone = 'primary' | 'success' | 'secondary';

const PRESS_SCALE = 1.03;
const PRESS_MS = 120;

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
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  const reduceMotion = useReduceMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const glass = !reduced && !showDisabled;

  const toneStyle = showDisabled
    ? styles.disabled
    : reduced
      ? (tone === 'primary' ? [styles.primaryFlat, pressed && styles.primaryFlatPressed]
        : tone === 'success' ? [styles.successFlat, pressed && styles.successFlatPressed]
          : [styles.secondaryFlat, pressed && styles.secondaryFlatPressed])
      : (tone === 'primary' ? styles.primaryGlass : tone === 'success' ? styles.successGlass : styles.secondaryGlass);

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => {
        setPressed(true);
        if (!reduceMotion) scale.value = withTiming(PRESS_SCALE, { duration: PRESS_MS });
      }}
      onPressOut={() => {
        setPressed(false);
        scale.value = withTiming(1, { duration: PRESS_MS });
      }}
      disabled={disabled}
      style={[styles.base, toneStyle, style, animatedStyle]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState ?? { disabled }}
    >
      {glass ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.gloss]}>
          {/* 버튼 광택: 위 0~55%에서 0 (글자 줄 위에 진하게 걸리지 않게). 눌림 = 한 겹 더 */}
          <LinearGradient colors={[theme.buttonSheen, theme.sheenBottom]} locations={[0, 0.55]} dither={false} style={StyleSheet.absoluteFill} />
          {pressed ? <LinearGradient colors={[theme.buttonSheen, theme.sheenBottom]} locations={[0, 0.55]} dither={false} style={StyleSheet.absoluteFill} /> : null}
        </View>
      ) : null}
      {glass ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.gloss, tone === 'secondary' ? styles.secondaryRim : styles.colorRim]} /> : null}
      {children}
    </AnimatedPressable>
  );
}

/** 토글 모양(트랙 58×34 + 가로로 긴 유리 손잡이 40×28). 누르기·switch 역할은 행(Pressable)이 맡는다 */
export function GlassToggle({ checked, disabled = false }: { checked: boolean; disabled?: boolean }) {
  const styles = useGlassButtonStyles();
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  return (
    <View style={[styles.track, checked && styles.trackOn, disabled && styles.trackDisabled]} accessible={false}>
      <View style={[styles.knob, checked && styles.knobOn, !reduced && styles.knobGlass]}>
        {reduced ? null : (
          <LinearGradient
            colors={[theme.sheenBottom, theme.shadowContact]}
            locations={[0.45, 1]}
            dither={false}
            style={[StyleSheet.absoluteFill, styles.knobShade]}
            pointerEvents="none"
          />
        )}
      </View>
    </View>
  );
}

const useGlassButtonStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  base: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  gloss: { borderRadius: 999, overflow: 'hidden' },
  primaryGlass: { backgroundColor: t.primaryGlass, boxShadow: `0px 8px 20px ${t.shadowDeep}` },
  successGlass: { backgroundColor: t.successGlass, boxShadow: `0px 8px 20px ${t.shadowDeep}` },
  secondaryGlass: { backgroundColor: t.secondaryGlass, boxShadow: `0px 2px 6px ${t.shadowContact}` },
  // 위 안쪽 흰 선 + 아래 안쪽 어둠
  colorRim: { boxShadow: `inset 0px 1px 0px ${t.specular}, inset 0px -1px 0px ${t.shadowContact}` },
  secondaryRim: { boxShadow: `inset 1px 1px 0px ${t.rimTop}, inset -1px -1px 0px ${t.rimBottom}, inset 0px 1px 0px ${t.specular}` },
  primaryFlat: { backgroundColor: t.primary },
  primaryFlatPressed: { backgroundColor: t.primaryPressed },
  successFlat: { backgroundColor: t.success },
  successFlatPressed: { backgroundColor: t.successPressed },
  secondaryFlat: { backgroundColor: t.secondaryBg, borderWidth: 1, borderColor: t.secondaryEdge },
  secondaryFlatPressed: { backgroundColor: t.secondaryPressed },
  disabled: { backgroundColor: t.disabledBg, borderWidth: 0, boxShadow: 'none' },
  track: { width: 58, height: 34, borderRadius: 17, backgroundColor: t.toggleOff, paddingHorizontal: 3, justifyContent: 'center' },
  trackOn: { backgroundColor: t.toggleOn },
  trackDisabled: { opacity: 0.5 },
  knob: { width: 40, height: 28, borderRadius: 14, backgroundColor: t.knob, boxShadow: `0px 1px 3px ${t.shadowDeep}` },
  knobOn: { alignSelf: 'flex-end' },
  knobGlass: { boxShadow: `0px 2px 6px ${t.shadowDeep}, 0px 1px 2px ${t.shadowContact}, inset 0px 1px 0px ${t.specular}` },
  knobShade: { borderRadius: 14 },
}));
