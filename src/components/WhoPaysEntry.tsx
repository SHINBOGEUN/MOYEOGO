import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { WHO_PAYS_A11Y, WHO_PAYS_NAME } from '../domain/screenActions';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import { BET_PLATE, type Theme } from '../theme/themes';
import { BET, WHO_PAYS, typeStyle } from '../theme/typography';
import { GlassText as Text } from './GlassText';
import { TripBetGameArt } from './tripBet/TripBetGameArt';

// 261225_66a "누가 쏠까?" 입구 한 줄 (구성안 261225_내기입구_시안 1·2절 "가"). 여행 상세·홈이 같은 부품을 쓴다.
// 룰렛 그림은 준비 화면 카드 그림(TripBetGameArt)을 66%로 줄여 쓰기만 한다. 줄 전체가 버튼 하나.
// 규격 4-4 예외: 다른 화면으로 가는 줄이라 오른쪽 꺾쇠를 둔다.

const ART = Math.round(BET.cardArt * WHO_PAYS.artScale);

// 261225_66c L5: 홈은 모임 이름·수가 든 읽어 주기를 넘긴다. 없으면 기본 문구
export function WhoPaysEntry({ description, onPress, style, accessibilityLabel }: { description: string; onPress: () => void; style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const { theme } = useTheme();
  const styles = useStyles();
  const art = (
    <View style={styles.artBox}>
      <View style={styles.artScale}><TripBetGameArt game="roulette" /></View>
    </View>
  );
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, style]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? WHO_PAYS_A11Y}
    >
      {theme.isDark ? <View style={styles.plate}>{art}</View> : art}
      <View style={styles.text}>
        <Text style={styles.name} numberOfLines={2}>{WHO_PAYS_NAME}</Text>
        <Text style={styles.desc} numberOfLines={3}>{description}</Text>
      </View>
      <Svg width={WHO_PAYS.chevron} height={WHO_PAYS.chevron} viewBox="0 0 24 24" accessible={false}>
        <Path d="M9 6l6 6-6 6" stroke={theme.muted} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
    </Pressable>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: WHO_PAYS.gap,
    minHeight: WHO_PAYS.minHeight,
    borderRadius: WHO_PAYS.radius,
    backgroundColor: t.selected,
    paddingLeft: WHO_PAYS.padLeft,
    paddingRight: WHO_PAYS.padRight,
    paddingVertical: WHO_PAYS.padY,
  },
  pressed: { opacity: 0.8 },
  artBox: { width: ART, height: ART, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  artScale: { transform: [{ scale: WHO_PAYS.artScale }] },
  plate: { backgroundColor: BET_PLATE, borderRadius: BET.plateRadius, flexShrink: 0 },
  text: { flex: 1, minWidth: 0 },
  name: { ...typeStyle('body', t.isDark), color: t.ink },
  desc: { ...typeStyle('small', t.isDark), color: t.muted },
}));
