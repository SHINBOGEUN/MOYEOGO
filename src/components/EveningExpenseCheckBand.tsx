import { StyleSheet, View } from 'react-native';
import { ordinalDay } from '../domain/bScreens';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { SPACE, typeStyle } from '../theme/typography';
import { GlassText as Text } from './GlassText';
import { SmallAction } from './ScreenActions';

// 저녁 확인 알림으로 지출 추가 화면에 들어왔을 때만 맨 위에 뜨는 줄 (디자인 261217_결제_잊음방지 §2). 저장 없음.
// 261222_53 B안 규격 8-8: 바탕 없이 meta "저녁 확인 · 셋째 날" + 글자 버튼 "다 적었어요"
export function EveningExpenseCheckBand({ dayNumber, onDone }: { dayNumber: number | null; onDone: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.band}>
      <Text style={styles.title}>{dayNumber ? `저녁 확인 · ${ordinalDay(dayNumber)}` : '저녁 확인'}</Text>
      <SmallAction label="다 적었어요" accent floating={false} onPress={onDone} />
    </View>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  band: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', paddingHorizontal: SPACE.side },
  title: { ...typeStyle('meta', t.isDark), color: t.muted },
}));
