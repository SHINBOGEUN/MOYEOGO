import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';
import { withAlpha } from '../theme/color';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { blurIntensityProps, useGlassBlurAvailable } from './GlassSurface';
import { GlassButtonLabelContext, type GlassButtonLabel } from './GlassText';

// 유리 버튼 (글래스 v4 구성안 §12 v4e "한 덩어리"). 아래에서 위로 층은 몸통·반사광·테두리 3장뿐:
//  0 그림자 하나 0 6 16 (buttonShadow, 주·보조 공통)
//  1 흐림 30 (떠 있는 버튼만, floating) — 판 위 버튼은 판이 이미 흐리므로 흐림 없음(흐림 개수 ≤12)
//  2 몸통: 알약 = 가로 그라데이션 하나(가장자리 → 26~74% 글자 밑 진하게 → 가장자리, tone 무관), 원 = 가운데 값(core) 한 색
//  3 반사광: 버튼 전체 위→아래 그라데이션(buttonSpecular → 높이 45%에서 0)  4 1px 테두리 한 색(buttonRim)
// 261222_42: 보조(secondary)가 floating(사진 위)이면 몸통을 photoSecondaryGlass(가장자리)·photoSecondaryGlassCore(글자 밑)로 올린다.
// 눌림 = 0.97배 90ms 직선(튐 없음), 보조는 몸통 위 흰 .10 한 겹. 움직임 줄이기면 크기 변화 없음.
// 글자는 GlassText로 넣으면 800 굵기·4% 크게가 붙는다(GlassButtonLabelContext).
// 유리 효과 줄이기 → v3 단색 버튼(주 primary, 정산 success, 보조 surfaceAlt), 눌림 0.97배.

export type GlassButtonTone = 'primary' | 'success' | 'secondary';
export type GlassButtonShape = 'pill' | 'circle';

const PRESS_SCALE = 0.97;
const PRESS_MS_GLASS = 90;
const PRESS_MS = 100;
const BUTTON_BLUR_INTENSITY = 30;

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

/** 이 버튼 안 글자·스피너 색 (유리면 onPrimaryGlass/onSecondaryGlass, 줄이기면 v3 글자색) */
export function useGlassButtonTextColor(tone: GlassButtonTone): string {
  const { theme } = useTheme();
  const { reduced } = useGlassBlurAvailable();
  if (tone === 'secondary') return reduced ? theme.secondaryText : theme.onSecondaryGlass;
  if (reduced) return tone === 'success' ? theme.onSuccess : theme.onPrimary;
  return theme.onPrimaryGlass;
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
  /** 사진 위에 떠 있는 버튼이면 흐림 30을 쓴다. 판 위 버튼은 false(기본) */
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
  const { reduced, blur, target } = useGlassBlurAvailable();
  const reduceMotion = useReduceMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const glass = !reduced && !showDisabled;
  const textColor = useGlassButtonTextColor(tone);
  const label = useMemo<GlassButtonLabel>(() => ({ glass, color: glass ? textColor : undefined }), [glass, textColor]);

  const pressTo = (value: number) => {
    Animated.timing(scale, { toValue: value, duration: glass ? PRESS_MS_GLASS : PRESS_MS, easing: Easing.linear, useNativeDriver: true }).start();
  };

  const solidStyle = showDisabled
    ? styles.disabled
    : tone === 'primary' ? [styles.primary, pressed && styles.primaryPressed]
      : tone === 'success' ? [styles.success, pressed && styles.successPressed]
        : styles.secondary;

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
        glass ? (flat ? null : { boxShadow: glassShadow(theme) }) : solidStyle,
        radius !== undefined ? { borderRadius: radius } : null,
        style,
        { transform: [{ scale }] },
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState ?? { disabled }}
    >
      {glass ? (
        <GlassButtonLayers tone={tone} shape={shape} pressed={pressed} blur={blur && floating} floating={floating} target={target} radius={radius} />
      ) : null}
      <GlassButtonLabelContext.Provider value={label}>{children}</GlassButtonLabelContext.Provider>
    </AnimatedPressable>
  );
}

/**
 * 누르지 않는 보조 유리 알약·원 (v4d H3 머리줄: 제목 알약, 알림·내 정보 원의 바탕). 생김새는 떠 있는 보조 GlassButton과 같고
 * 누르기·접근성은 안쪽 children(Pressable 등)이 맡는다. 유리 효과 줄이기 → surfaceAlt 단색.
 */
export function GlassPill({ shape = 'pill', floating = true, blurOff = false, radius, flat = false, style, children }: {
  shape?: GlassButtonShape;
  floating?: boolean;
  /** 261222_42: 사진 위 받침(photoSecondaryGlass)은 두고 흐림만 끈다 — 화면당 흐림 12 넘을 때 소제목 알약부터 */
  blurOff?: boolean;
  /** 261222_45: 둥근 네모(빠른 메뉴 칸). 없으면 999 */
  radius?: number;
  /** 261222_45: 그림자 없앰(비활성 칸) */
  flat?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const styles = useGlassButtonStyles();
  const { theme } = useTheme();
  const { reduced, blur, target } = useGlassBlurAvailable();
  const textColor = useGlassButtonTextColor('secondary');
  const glass = !reduced;
  const label = useMemo<GlassButtonLabel>(() => ({ glass, color: glass ? textColor : undefined }), [glass, textColor]);
  return (
    <View style={[styles.base, glass ? (flat ? null : { boxShadow: glassShadow(theme) }) : styles.secondary, radius !== undefined ? { borderRadius: radius } : null, style]}>
      {glass ? <GlassButtonLayers tone="secondary" shape={shape} pressed={false} blur={blur && floating && !blurOff} floating={floating} target={target} radius={radius} /> : null}
      <GlassButtonLabelContext.Provider value={label}>{children}</GlassButtonLabelContext.Provider>
    </View>
  );
}

function glassShadow(theme: Theme): string {
  return `0px 6px 16px ${theme.buttonShadow}`;
}

function GlassButtonLayers({ tone, shape, pressed, blur, floating, target, radius }: {
  tone: GlassButtonTone;
  shape: GlassButtonShape;
  pressed: boolean;
  blur: boolean;
  /** 사진 위에 바로 놓인 버튼·알약 (흐림 가능 여부와 무관하게 받침을 올린다) */
  floating: boolean;
  target: ReturnType<typeof useGlassBlurAvailable>['target'];
  radius?: number;
}) {
  const styles = useGlassButtonStyles();
  const { theme } = useTheme();
  const radiusStyle = radius !== undefined ? { borderRadius: radius } : null;
  // 261222_42: 사진 위(floating) 보조는 받침을 올린 photoSecondaryGlass*, 판 안 보조는 기존 secondaryGlass*
  const secondaryFill = floating ? theme.photoSecondaryGlass : theme.secondaryGlass;
  const secondaryCore = floating ? theme.photoSecondaryGlassCore : theme.secondaryGlassCore;
  const fill = tone === 'primary' ? theme.primaryGlass : tone === 'success' ? theme.successGlass : secondaryFill;
  const core = tone === 'primary' ? theme.primaryGlassCore : tone === 'success' ? theme.successGlassCore : secondaryCore;
  return (
    <View pointerEvents="none" style={[styles.layers, radiusStyle]}>
      {blur ? (
        <BlurView
          tint={theme.chromeTint}
          {...blurIntensityProps(BUTTON_BLUR_INTENSITY)}
          blurTarget={target ?? undefined}
          blurMethod="dimezisBlurViewSdk31Plus"
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {shape === 'circle' ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: core }]} />
      ) : (
        <LinearGradient
          colors={[fill, core, core, fill]}
          locations={[0, 0.26, 0.74, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      {pressed && tone === 'secondary' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.buttonPressLift }]} /> : null}
      <LinearGradient
        colors={[theme.buttonSpecular, withAlpha(theme.buttonSpecular, 0)]}
        locations={[0, 0.45]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.rim, radiusStyle]} />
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
  base: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: t.primary },
  primaryPressed: { backgroundColor: t.primaryPressed },
  success: { backgroundColor: t.success },
  successPressed: { backgroundColor: t.successPressed },
  secondary: { backgroundColor: t.secondaryBg },
  disabled: { backgroundColor: t.disabledBg },
  layers: { ...StyleSheet.absoluteFill, borderRadius: 999, overflow: 'hidden' },
  // 1px 테두리 한 색
  rim: { ...StyleSheet.absoluteFill, borderRadius: 999, borderWidth: 1, borderColor: t.buttonRim },
  track: { width: 52, height: 32, borderRadius: 16, backgroundColor: t.toggleOff, paddingHorizontal: 3, justifyContent: 'center' },
  trackOn: { backgroundColor: t.toggleOn },
  trackDisabled: { opacity: 0.5 },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.knob },
  knobOn: { alignSelf: 'flex-end' },
}));
