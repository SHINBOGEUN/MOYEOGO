import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';
import { parseColor, withAlpha } from '../theme/color';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { useGlassBlurAvailable } from './GlassSurface';
import { GlassButtonLabelContext, type GlassButtonLabel } from './GlassText';

// 유리 버튼 (글래스 v4c 구성안 §9 만드는 법 + §10 투명도). 아래에서 위로:
//  1 그림자: 주 = 색 그림자 0 10 26 + 접촉 그림자 0 2 4, 보조 = 0 8 20 — 모두 바깥 0.5px 흰 머리카락 선
//  2 흐림 30 (떠 있는 버튼만, floating) — 판 위 버튼은 판이 이미 흐리므로 흐림 없음(흐림 개수 ≤12)
//  3 몸통 채움(v4d §11-3): 주·정산 알약 = 가로 그라데이션 가장자리(primaryGlass·successGlass) → 글자 밑(…Core),
//    보조·원 버튼 = 가장자리(secondaryGlass 등) 위에 가운데 진한(…Core) 원형 그라데이션을 겹친 타원 3장으로 근사
//  4 아래 38% 안쪽 빛  5 위 초승달 반사광(좌우 9% 안쪽, 높이 6~36%)  6 1.5px 테두리(위 밝게·가운데 옅게·아래 중간)
// 눌림 = 1.04배 스프링 + 주 버튼 바깥 빛 번짐, 보조는 10% 밝게. 글자 밑은 밝히지 않는다. 움직임 줄이기면 크기 변화 없음.
// 글자는 GlassText로 넣으면 800 굵기·4% 크게·후광이 붙는다(GlassButtonLabelContext).
// 유리 효과 줄이기 → v3 단색 버튼(주 primary, 정산 success, 보조 surfaceAlt), 눌림 0.97배.

export type GlassButtonTone = 'primary' | 'success' | 'secondary';
export type GlassButtonShape = 'pill' | 'circle';

const PRESS_SCALE_GLASS = 1.04;
const PRESS_SCALE_SOLID = 0.97;
const PRESS_MS = 100;
const BUTTON_BLUR_INTENSITY = 30;
const GLOW_START = 0.62;
// 원형 그라데이션 근사: 가운데로 갈수록 작은 타원 3장(바깥 80% → 45%, 가운데가 55% 높이에 오게 위를 조금 더 띄움)
const RADIAL_INSETS: ViewStyle[] = [
  { left: '6%', right: '6%', top: '10%', bottom: '6%' },
  { left: '15%', right: '15%', top: '20%', bottom: '14%' },
  { left: '24%', right: '24%', top: '30%', bottom: '22%' },
];

/** 가장자리 채움(edge) 위에 core 색 타원 3장을 겹쳐 가운데 알파가 core가 되게 하는 각 장의 색 */
function radialSteps(edge: string, core: string): string[] {
  const edgeAlpha = parseColor(edge)[3];
  const coreAlpha = parseColor(core)[3];
  const remain = Math.min(1, Math.max(0, (1 - coreAlpha) / Math.max(0.0001, 1 - edgeAlpha)));
  const step = Math.round((1 - remain ** (1 / RADIAL_INSETS.length)) * 1000) / 1000;
  return RADIAL_INSETS.map(() => withAlpha(core, step));
}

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
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  children: ReactNode;
};

export function GlassButton({
  tone,
  onPress,
  disabled = false,
  showDisabled = disabled,
  shape = 'pill',
  floating = false,
  style,
  accessibilityLabel,
  accessibilityState,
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
    if (glass) Animated.spring(scale, { toValue: value, speed: 40, bounciness: 8, useNativeDriver: true }).start();
    else Animated.timing(scale, { toValue: value, duration: PRESS_MS, useNativeDriver: true }).start();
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
        if (!reduceMotion) pressTo(glass ? PRESS_SCALE_GLASS : PRESS_SCALE_SOLID);
      }}
      onPressOut={() => {
        setPressed(false);
        if (reduceMotion) scale.setValue(1);
        else pressTo(1);
      }}
      disabled={disabled}
      style={[
        styles.base,
        glass ? { boxShadow: glassShadow(theme, tone, pressed) } : solidStyle,
        style,
        { transform: [{ scale }] },
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState ?? { disabled }}
    >
      {glass ? (
        <GlassButtonLayers tone={tone} shape={shape} pressed={pressed} blur={blur && floating} target={target} />
      ) : null}
      <GlassButtonLabelContext.Provider value={label}>{children}</GlassButtonLabelContext.Provider>
    </AnimatedPressable>
  );
}

/**
 * 누르지 않는 보조 유리 알약·원 (v4d H3 머리줄: 제목 알약, 알림·내 정보 원의 바탕). 생김새는 떠 있는 보조 GlassButton과 같고
 * 누르기·접근성은 안쪽 children(Pressable 등)이 맡는다. 유리 효과 줄이기 → surfaceAlt 단색.
 */
export function GlassPill({ shape = 'pill', floating = true, style, children }: {
  shape?: GlassButtonShape;
  floating?: boolean;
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
    <View style={[styles.base, glass ? { boxShadow: glassShadow(theme, 'secondary', false) } : styles.secondary, style]}>
      {glass ? <GlassButtonLayers tone="secondary" shape={shape} pressed={false} blur={blur && floating} target={target} /> : null}
      <GlassButtonLabelContext.Provider value={label}>{children}</GlassButtonLabelContext.Provider>
    </View>
  );
}

function glassShadow(theme: Theme, tone: GlassButtonTone, pressed: boolean): string {
  const hair = `0px 0px 0px 0.5px ${theme.buttonHairline}`;
  if (tone === 'secondary') return `0px 8px 20px ${theme.buttonShadow}, ${hair}`;
  const color = tone === 'success' ? theme.successGlassShadow : theme.primaryGlassShadow;
  return pressed
    ? `0px 14px 32px ${color}, 0px 2px 4px ${theme.buttonContactShadow}, 0px 0px 18px ${theme.buttonPressGlow}, ${hair}`
    : `0px 10px 26px ${color}, 0px 2px 4px ${theme.buttonContactShadow}, ${hair}`;
}

function GlassButtonLayers({ tone, shape, pressed, blur, target }: {
  tone: GlassButtonTone;
  shape: GlassButtonShape;
  pressed: boolean;
  blur: boolean;
  target: ReturnType<typeof useGlassBlurAvailable>['target'];
}) {
  const styles = useGlassButtonStyles();
  const { theme } = useTheme();
  const fill = tone === 'primary' ? theme.primaryGlass : tone === 'success' ? theme.successGlass : theme.secondaryGlass;
  const core = tone === 'primary' ? theme.primaryGlassCore : tone === 'success' ? theme.successGlassCore : theme.secondaryGlassCore;
  const glow = tone === 'secondary' ? theme.secondaryGlow : theme.primaryGlow;
  const circle = shape === 'circle';
  // v4d §11-3: 주·정산 알약 = 가로 그라데이션(가장자리 → 글자 밑 진하게), 보조·원 = 가운데 진한 원형(겹친 타원으로 근사, Skia 없음)
  const radial = circle || tone === 'secondary';
  return (
    <View pointerEvents="none" style={styles.layers}>
      {blur ? (
        <BlurView
          tint={theme.chromeTint}
          intensity={BUTTON_BLUR_INTENSITY}
          blurTarget={target ?? undefined}
          blurMethod="dimezisBlurViewSdk31Plus"
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {radial ? (
        <>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
          {radialSteps(fill, core).map((color, index) => (
            <View key={index} style={[styles.radialStep, RADIAL_INSETS[index], { backgroundColor: color }]} />
          ))}
        </>
      ) : (
        <LinearGradient
          colors={[fill, core, core, fill]}
          locations={[0, 0.26, 0.74, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      )}
      <LinearGradient colors={[withAlpha(glow, 0), glow]} locations={[GLOW_START, 1]} style={StyleSheet.absoluteFill} />
      {pressed && tone === 'secondary' ? <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.buttonPressLift }]} /> : null}
      <View style={[styles.specular, circle && styles.specularCircle]}>
        <LinearGradient colors={[theme.buttonSpecular, withAlpha(theme.buttonSpecular, 0)]} style={StyleSheet.absoluteFill} />
      </View>
      <View style={styles.rim} />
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
  radialStep: { position: 'absolute', borderRadius: 999 },
  // 위 초승달: 좌우 9% 안쪽, 높이 6% → 36%
  specular: {
    position: 'absolute',
    left: '9%',
    right: '9%',
    top: '6%',
    height: '30%',
    borderTopLeftRadius: 999,
    borderTopRightRadius: 999,
    borderBottomLeftRadius: 999,
    borderBottomRightRadius: 999,
    overflow: 'hidden',
  },
  specularCircle: { left: '18%', right: '18%' },
  // 1.5px 테두리: 위 밝게 · 옆(가운데) 옅게 · 아래 중간
  rim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    borderWidth: 1.5,
    borderTopColor: t.buttonRimTop,
    borderLeftColor: t.buttonRimMid,
    borderRightColor: t.buttonRimMid,
    borderBottomColor: t.buttonRimBottom,
  },
  track: { width: 52, height: 32, borderRadius: 16, backgroundColor: t.toggleOff, paddingHorizontal: 3, justifyContent: 'center' },
  trackOn: { backgroundColor: t.toggleOn },
  trackDisabled: { opacity: 0.5 },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.knob },
  knobOn: { alignSelf: 'flex-end' },
}));
