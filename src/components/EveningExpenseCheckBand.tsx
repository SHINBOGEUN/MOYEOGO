import { Pressable, StyleSheet, View } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { GlassSurface } from './GlassSurface';
import { GlassText as Text } from './GlassText';

// 저녁 확인 알림으로 지출 추가 화면에 들어왔을 때만 맨 위에 뜨는 띠 (디자인 261217_결제_잊음방지 §2). 저장 없음.
export function EveningExpenseCheckBand({ dayNumber, onDone }: { dayNumber: number | null; onDone: () => void }) {
  const styles = useStyles();
  return (
    <GlassSurface kind="panel" style={styles.band}>
      <Text style={styles.title}>{dayNumber ? `저녁 확인 · ${dayNumber}일째` : '저녁 확인'}</Text>
      <Text style={styles.body}>오늘 결제한 것 중 빠진 게 있으면 적어 주세요.</Text>
      <View style={styles.footer}>
        <Pressable onPress={onDone} hitSlop={8} style={styles.link} accessibilityRole="button">
          <Text style={styles.linkText}>다 적었어요 ›</Text>
        </Pressable>
      </View>
    </GlassSurface>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  band: { paddingVertical: 14, paddingHorizontal: 18, marginBottom: 14 },
  title: { color: t.ink, fontSize: 15, fontWeight: '800' },
  body: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginTop: 4 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end' },
  link: { minHeight: 44, justifyContent: 'center', paddingLeft: 12 },
  linkText: { color: t.primary, fontSize: 13, fontWeight: '800' },
}));
