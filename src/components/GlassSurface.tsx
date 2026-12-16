import { BlurView } from 'expo-blur';
import { createContext, useContext, useEffect, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

// 흐림(expo-blur)은 이 부품 안에서만 쓴다. 문제가 생기면 이 값 하나로 앱 전체 흐림을 끈다(대체색으로 표시).
export const GLASS_BLUR_ENABLED = true;

// Android 흐림 대상: 루트 배경 이미지를 감싼 BlurTargetView의 ref. (BlurView가 대상 안에 들어가면 안 되므로 배경만 감싼다)
export const BlurTargetContext = createContext<RefObject<BlurTargetRef | null> | null>(null);
export type BlurTargetRef = ComponentRef<typeof View>;

// iOS: 진짜 흐림. Android: 12(API 31) 이상만 흐림, 11 이하는 대체색(옛 폰 성능 문제 회피).
const CORNER_KEYS = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'] as const;

const PLATFORM_SUPPORTS_BLUR = Platform.OS === 'ios' || (Platform.OS === 'android' && Number(Platform.Version) >= 31);

function useReduceTransparency() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then((enabled) => { if (active) setReduce(enabled); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

type GlassSurfaceProps = ViewProps & {
  /** 흐림은 하단 탭 바·로그인 카드·모달/시트 3곳만 켠다 */
  blur?: boolean;
  /** 흐림을 못 켤 때 바탕: card = glass, strong = glassStrong */
  variant?: 'card' | 'strong';
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

export function GlassSurface({ blur = false, variant = 'card', style, children, ...viewProps }: GlassSurfaceProps) {
  const { theme } = useTheme();
  const blurTarget = useContext(BlurTargetContext);
  const reduceTransparency = useReduceTransparency();
  const blurOn = blur
    && GLASS_BLUR_ENABLED
    && !reduceTransparency
    && PLATFORM_SUPPORTS_BLUR
    && (Platform.OS === 'ios' || blurTarget !== null);
  const flat = StyleSheet.flatten(style) ?? {};
  const radius = typeof flat.borderRadius === 'number' ? flat.borderRadius : theme.radius.card;
  // 시트처럼 위 모서리만 둥근 경우도 흐림 층이 같은 모양을 따르게 한다
  const radiusStyle: ViewStyle = {
    borderRadius: radius,
    ...Object.fromEntries(CORNER_KEYS.filter((key) => typeof flat[key] === 'number').map((key) => [key, flat[key]])),
  };
  const fallbackBg = variant === 'strong' ? theme.glassStrong : theme.glass;
  return (
    <View
      {...viewProps}
      style={[
        {
          borderRadius: radius,
          borderWidth: 1,
          borderColor: theme.glassEdge,
          backgroundColor: blurOn ? 'transparent' : fallbackBg,
          boxShadow: `0px 8px 24px ${theme.shadow}`,
        },
        style,
      ]}
    >
      {blurOn ? (
        <>
          <BlurView
            tint={theme.blurTint}
            intensity={theme.blurIntensity}
            blurTarget={blurTarget ?? undefined}
            blurMethod="dimezisBlurViewSdk31Plus"
            style={[StyleSheet.absoluteFill, radiusStyle, { overflow: 'hidden' }]}
            pointerEvents="none"
          />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, radiusStyle, { backgroundColor: theme.glassOnBlur }]} />
        </>
      ) : null}
      {children}
    </View>
  );
}
