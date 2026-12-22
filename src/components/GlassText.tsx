import { Children, createContext, useContext, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import { keepKoreanWords } from '../domain/bScreens';
import { useAppFontsReady } from '../theme/AppFonts';
import { luminance, withAlpha } from '../theme/color';
import { plexFontStyle } from '../theme/fonts';
import { useGlassPrefs } from '../theme/GlassPrefs';
import { useTheme } from '../theme/ThemeContext';

// 유리 위 글자. v4d(구성안 §11-3): 읽힘은 판 받침(glassBed)이 맡으므로 **후광 기본 끔**(variant 'none').
//  'light' = 약한 후광 1겹(반경 2, 70%) — 사진 위 맨 글자(로고, 머리줄 띠 위 제목)만.
//  'full' = v4c 2겹 후광(뒤 반경 9·60% + 앞 반경 2·95%, 같은 글자를 2번 겹쳐 그림). 지금은 쓰지 않음.
// 후광 색: 어두운 글자(휘도 < 0.3) → haloLight(C·B 흰색, A 연금색), 밝은 글자 → haloDark. 유리 효과 줄이기면 후광 없음.

export type GlassTextVariant = 'full' | 'light' | 'none';

/** GlassButton이 안쪽 글자에 알려 주는 값: 버튼 글자색·굵기 (B안: 긴 버튼 600, 작은 버튼 500/400) */
export type GlassButtonLabel = { glass: boolean; color?: string; weight?: TextStyle['fontWeight'] };
export const GlassButtonLabelContext = createContext<GlassButtonLabel | null>(null);

// 261222_52 B안 글꼴: 글자 안 글자(중첩)는 굵기를 따로 주지 않으면 부모 글꼴을 물려받게 둔다
const NestedTextContext = createContext(false);

const BACK = { radius: 9, alpha: 0.6 };
const FRONT = { radius: 2, alpha: 0.95 };
const LIGHT = { radius: 2, alpha: 0.7 };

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

// 261223_55 (점검 2): 한글 낱말 중간에서 줄이 바뀌지 않게(안드로이드 = 보이지 않는 이음표, iOS = hangul-word)
const wrapWords = (children: ReactNode): ReactNode => (Platform.OS === 'android'
  ? Children.map(children, (child) => (typeof child === 'string' ? keepKoreanWords(child) : child))
  : children);
const IOS_WORD_BREAK = Platform.OS === 'ios' ? { lineBreakStrategyIOS: 'hangul-word' as const } : {};

function isClear(color: string): boolean {
  const m = /^rgba\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*,\s*([\d.]+)\s*\)$/i.exec(color.trim());
  return m !== null && Number(m[1]) === 0;
}

export function GlassText({ variant = 'none', color: colorProp, style, children: rawChildren, ...rawTextProps }: GlassTextProps) {
  const children = wrapWords(rawChildren);
  const textProps = { ...IOS_WORD_BREAK, ...rawTextProps };
  const { theme } = useTheme();
  const { reduced } = useGlassPrefs();
  const button = useContext(GlassButtonLabelContext);
  const fontsReady = useAppFontsReady();
  const nested = useContext(NestedTextContext);
  const flat: TextStyle = StyleSheet.flatten(style) ?? {};

  const inGlassButton = button?.glass === true;
  // 색을 아무도 정하지 않았으면 부모 글자색을 물려받게 둔다(중첩 글자). 후광 색은 ink 기준
  const explicitColor = colorProp ?? (inGlassButton ? button?.color : undefined) ?? (typeof flat.color === 'string' ? flat.color : undefined);
  const color = explicitColor ?? theme.ink;
  const colored: TextStyle = inGlassButton
    ? { ...flat, color, fontWeight: button?.weight ?? '600' }
    : explicitColor ? { ...flat, color } : flat;
  // B안 글꼴: 굵기별 IBM Plex Sans KR. 글꼴을 직접 정한 글자(로고 등)·중첩 글자(굵기 없음)는 건드리지 않는다
  const useFont = fontsReady && colored.fontFamily === undefined && (!nested || colored.fontWeight !== undefined);
  const textStyle: TextStyle = useFont ? { ...colored, ...plexFontStyle(colored.fontWeight) } : colored;
  const body = <NestedTextContext.Provider value>{children}</NestedTextContext.Provider>;

  // B안 규격(유리·후광 없음): 테마 후광이 투명이면 그림자 겹을 만들지 않는다 (투명 → withAlpha가 검은 후광이 되지 않게)
  const halo = luminance(color) < 0.3 ? theme.haloLight : theme.haloDark;
  if (reduced || variant === 'none' || isClear(halo)) return <Text {...textProps} style={textStyle}>{body}</Text>;


  const shadow = (layer: { radius: number; alpha: number }): TextStyle => ({
    textShadowColor: withAlpha(halo, layer.alpha),
    textShadowRadius: layer.radius,
    textShadowOffset: { width: 0, height: 0 },
  });

  if (variant === 'light') return <Text {...textProps} style={[textStyle, shadow(LIGHT)]}>{body}</Text>;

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
      <Text {...textProps} style={[inner as TextStyle, shadow(BACK)]}>{body}</Text>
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
        {body}
      </Text>
    </View>
  );
}
