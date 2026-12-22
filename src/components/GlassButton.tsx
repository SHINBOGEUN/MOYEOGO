import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View, type AccessibilityState, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { GlassButtonLabelContext, type GlassButtonLabel } from './GlassText';

// B안 버튼 (작업지시 261222_52, 시안 docs/02_디자인/방향_시안4 .B .long·.sm·.ib). 이름·props는 화면 코드 호환으로 유지.
// 정본 docs/02_디자인/B안_규격.md 4-1.
//  primary·success = 긴 버튼: 높이 54(ACTION), 바탕 primary, 글자 onPrimary 17/600, 눌림 primaryPressed, 못 씀 disabledBg+disabledText.
//                    채운 초록 버튼 없음(규격 11) → success도 같은 primary 모양
//  secondary       = 작은 글자 버튼·아이콘 버튼: 바탕·테두리 없음, 글자 ink 15(낮·노을 500, 밤 400), 눌림 soft(surfaceAlt) 바탕,
//                    못 씀 = 바탕 없이 disabledText. floating(사진 위)은 photoSecondaryGlass(B안 투명)
// 흐림·반사광·테두리 빛 없음(옛 유리 규칙 폐지). 눌림 = 0.97배 90ms 직선, 움직임 줄이기면 크기 변화 없음.
// 글자는 GlassText로 넣으면 버튼 글자색·굵기가 붙는다(GlassButtonLabelContext).

export type GlassButtonTone = 'primary' | 'success' | 'secondary';
export type GlassButtonShape = 'pill' | 'circle';

const PRESS_SCALE = 0.97;
const PRESS_MS = 90;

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

/** 이 버튼 안 글자·스피너 색 */
export function useGlassButtonTextColor(tone: GlassButtonTone): string {
  const { theme } = useTheme();
  return tone === 'secondary' ? theme.onSecondaryGlass : theme.onPrimary;
}

/** 버튼 글자 굵기: 긴 버튼 600, 작은 버튼 낮·노을 500 / 밤 400 */
function buttonWeight(theme: Theme, tone: GlassButtonTone): TextStyle['fontWeight'] {
  if (tone !== 'secondary') return '600';
  return theme.isDark ? '400' : '500';
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type GlassButtonProps = {
  tone: GlassButtonTone;
  onPress: () => void;
  disabled?: boolean;
  /** 비활성 바탕(disabledBg)을 보일지. 진행 중(busy)처럼 눌림만 막고 바탕은 유지할 때 false */
  showDisabled?: boolean;
  /** 원 버튼(+ 60·뒤로 등). 크기는 style의 width·height */
  shape?: GlassButtonShape;
  /** 사진 위에 바로 놓인 보조 버튼이면 받침(photoSecondaryGlass)을 깐다. 그 밖은 false(기본) */
  floating?: boolean;
  /** 261222_45: 둥근 네모(빠른 메뉴 칸 20 등). 없으면 알약·원(999) */
  radius?: number;
  /** 261222_45: 그림자 없앰(비활성 빠른 메뉴 칸) */
  flat?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: AccessibilityState;
  /** 261222_46: 보이는 크기는 두고 누름 영역만 넓힘(작은 버튼 44 → 48) */
  hitSlop?: number;
  children: ReactNode;
};

export function GlassButton({
  tone,
  onPress,
  disabled = false,
  showDisabled = disabled,
  shape = 'pill',
  floating = false,
  radius,
  flat = false,
  style,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  hitSlop,
  children,
}: GlassButtonProps) {
  const styles = useGlassButtonStyles();
  const { theme } = useTheme();
  const reduceMotion = useReduceMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const textColor = useGlassButtonTextColor(tone);
  const weight = buttonWeight(theme, tone);
  const label = useMemo<GlassButtonLabel>(
    () => ({ glass: true, color: showDisabled ? theme.disabledText : textColor, weight }),
    [showDisabled, textColor, weight, theme.disabledText],
  );
  void shape;
  void flat;

  const pressTo = (value: number) => {
    Animated.timing(scale, { toValue: value, duration: PRESS_MS, easing: Easing.linear, useNativeDriver: true }).start();
  };

  const toneStyle = tone === 'secondary'
    ? [floating ? styles.secondaryFloating : null, pressed && !showDisabled && styles.secondaryPressed]
    : showDisabled ? styles.disabled : [styles.primary, pressed && styles.primaryPressed];

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => {
        setPressed(true);
        if (!reduceMotion) pressTo(PRESS_SCALE);
      }}
      onPressOut={() => {
        setPressed(false);
        if (reduceMotion) scale.setValue(1);
        else pressTo(1);
      }}
      disabled={disabled}
      hitSlop={hitSlop}
      style={[
        styles.base,
        toneStyle,
        radius !== undefined ? { borderRadius: radius } : null,
        style,
        { transform: [{ scale }] },
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState ?? { disabled }}
    >
      <GlassButtonLabelContext.Provider value={label}>{children}</GlassButtonLabelContext.Provider>
    </AnimatedPressable>
  );
}

/**
 * 누르지 않는 알약·원 (머리줄 제목, 알림·내 정보 원의 자리). B안은 바탕 없이 자리만 잡는다(.top .ib).
 * 누르기·접근성은 안쪽 children(Pressable 등)이 맡는다. 옛 props(floating·blurOff·flat)는 호환용으로 받기만 한다.
 */
export function GlassPill({ shape = 'pill', floating = true, blurOff = false, radius, flat = false, style, children }: {
  shape?: GlassButtonShape;
  floating?: boolean;
  blurOff?: boolean;
  radius?: number;
  flat?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const styles = useGlassButtonStyles();
  const { theme } = useTheme();
  const textColor = useGlassButtonTextColor('secondary');
  const weight = buttonWeight(theme, 'secondary');
  const label = useMemo<GlassButtonLabel>(() => ({ glass: true, color: textColor, weight }), [textColor, weight]);
  void shape;
  void floating;
  void blurOff;
  void flat;
  return (
    <View style={[styles.base, radius !== undefined ? { borderRadius: radius } : null, style]}>
      <GlassButtonLabelContext.Provider value={label}>{children}</GlassButtonLabelContext.Provider>
    </View>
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
  base: { borderRadius: 999, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  primary: { backgroundColor: t.primary },
  primaryPressed: { backgroundColor: t.primaryPressed },
  secondaryFloating: { backgroundColor: t.photoSecondaryGlass },
  secondaryPressed: { backgroundColor: t.buttonPressLift },
  disabled: { backgroundColor: t.disabledBg },
  track: { width: 52, height: 32, borderRadius: 16, backgroundColor: t.toggleOff, paddingHorizontal: 3, justifyContent: 'center' },
  trackOn: { backgroundColor: t.toggleOn },
  trackDisabled: { opacity: 0.5 },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.knob },
  knobOn: { alignSelf: 'flex-end' },
}));
