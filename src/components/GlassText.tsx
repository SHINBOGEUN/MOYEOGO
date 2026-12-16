import { createContext, useContext } from 'react';
import { StyleSheet, Text, View, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { luminance, withAlpha } from '../theme/color';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';

// 글자 후광 (글래스 v4c 구성안 §10 "읽힘 = 글자 후광"). RN textShadow는 1겹만 되므로 같은 글자를 2번 겹쳐 그린다:
//  뒤 = 넓은 번짐(반경 9, 60%), 앞 = 좁은 테(반경 2, 95%). variant 'light' = 앞 1겹(반경 3)만 — 긴 목록용. 'none' = 후광 없음(C 칩 등).
// 후광 색: 어두운 글자(휘도 < 0.3) → haloLight(C·B 흰색, A 연금색), 밝은 글자 → haloDark. 유리 효과 줄이기면 후광 없음.

export type GlassTextVariant = 'full' | 'light' | 'none';

/** GlassButton이 안쪽 글자에 알려 주는 값: 유리 버튼이면 글자색·800 굵기·4% 크게 */
export type GlassButtonLabel = { glass: boolean; color?: string };
export const GlassButtonLabelContext = createContext<GlassButtonLabel | null>(null);

const BACK = { radius: 9, alpha: 0.6 };
const FRONT = { radius: 2, alpha: 0.95 };
const LIGHT = { radius: 3, alpha: 0.9 };
const BUTTON_TEXT_SCALE = 1.04;

// 바깥 상자(줄 배치)가 맡을 스타일. 나머지(글꼴·색·정렬·안쪽 여백)는 두 겹 글자에 똑같이 준다
const LAYOUT_KEYS = [
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'marginStart', 'marginEnd',
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf', 'width', 'minWidth', 'maxWidth',
  'position', 'top', 'bottom', 'left', 'right', 'zIndex',
] as const;

type GlassTextProps = TextProps & {
  variant?: GlassTextVariant;
  /** 글자색 강제 (버튼 글자색보다 우선, 예: 위험 버튼 dangerText) */
  color?: string;
};

export function GlassText({ variant = 'full', color: colorProp, style, children, ...textProps }: GlassTextProps) {
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  const button = useContext(GlassButtonLabelContext);
  const flat: TextStyle = StyleSheet.flatten(style) ?? {};

  const inGlassButton = button?.glass === true && !reduced;
  // 색을 아무도 정하지 않았으면 부모 글자색을 물려받게 둔다(중첩 글자). 후광 색은 ink 기준
  const explicitColor = colorProp ?? (inGlassButton ? button?.color : undefined) ?? (typeof flat.color === 'string' ? flat.color : undefined);
  const color = explicitColor ?? theme.ink;
  const textStyle: TextStyle = inGlassButton
    ? {
      ...flat,
      color,
      fontWeight: '800',
      ...(typeof flat.fontSize === 'number' ? { fontSize: flat.fontSize * BUTTON_TEXT_SCALE } : null),
      ...(typeof flat.lineHeight === 'number' ? { lineHeight: flat.lineHeight * BUTTON_TEXT_SCALE } : null),
    }
    : explicitColor ? { ...flat, color } : flat;

  if (reduced || variant === 'none') return <Text {...textProps} style={textStyle}>{children}</Text>;

  const halo = luminance(color) < 0.3 ? theme.haloLight : theme.haloDark;
  const shadow = (layer: { radius: number; alpha: number }): TextStyle => ({
    textShadowColor: withAlpha(halo, layer.alpha),
    textShadowRadius: layer.radius,
    textShadowOffset: { width: 0, height: 0 },
  });

  if (variant === 'light') return <Text {...textProps} style={[textStyle, shadow(LIGHT)]}>{children}</Text>;

  const outer: Record<string, unknown> = {};
  const inner: Record<string, unknown> = { ...textStyle };
  for (const key of LAYOUT_KEYS) {
    if (key in inner) {
      outer[key] = inner[key];
      delete inner[key];
    }
  }
  return (
    <View style={outer as ViewStyle}>
      <Text {...textProps} style={[inner as TextStyle, shadow(BACK)]}>{children}</Text>
      <Text
        numberOfLines={textProps.numberOfLines}
        ellipsizeMode={textProps.ellipsizeMode}
        allowFontScaling={textProps.allowFontScaling}
        maxFontSizeMultiplier={textProps.maxFontSizeMultiplier}
        style={[inner as TextStyle, shadow(FRONT), StyleSheet.absoluteFill]}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {children}
      </Text>
    </View>
  );
}
