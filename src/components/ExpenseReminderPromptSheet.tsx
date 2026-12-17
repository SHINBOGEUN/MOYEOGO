import { Modal, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GlassText } from './GlassText';
import { GlassButton } from './GlassButton';
import { GLASS_SHEET_RADIUS, GlassSurface, ModalGlassScope } from './GlassSurface';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { expenseReminderHourLabel, type ExpenseReminderHour } from '../domain/expenseReminder';

// 저녁 결제 확인 알림 권한 먼저 묻기 (작업지시 261217_25). 결제 문자 시트와 같은 떠 있는 유리 시트 틀.
export function ExpenseReminderPromptSheet({ visible, hour, onAccept, onLater }: {
  visible: boolean;
  hour: ExpenseReminderHour;
  /** [좋아요] → 호출하는 쪽이 OS 권한을 요청 */
  onAccept: () => void;
  /** [나중에]·바깥 누름·뒤로 → 다시 묻지 않음 */
  onLater: () => void;
}) {
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width <= 360 && fontScale >= 1.3;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onLater}>
      <ModalGlassScope>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onLater} accessibilityLabel="나중에" />
          <GlassSurface kind="strong" radius={GLASS_SHEET_RADIUS} style={styles.sheet}>
            <View style={styles.handle} />
            <GlassText style={styles.title}>여행 중 {expenseReminderHourLabel(hour)}에 결제 기록을 알려 드릴까요?</GlassText>
            <GlassText style={styles.description}>총무가 깜빡한 결제를 그날 바로 적을 수 있어요. 내 정보에서 언제든 바꿀 수 있어요.</GlassText>
            <View style={[styles.actions, stacked && styles.actionsStacked]}>
              <GlassButton tone="secondary" onPress={onLater} style={stacked ? styles.stackedButton : styles.secondaryButton}>
                <GlassText style={styles.secondaryButtonText}>나중에</GlassText>
              </GlassButton>
              <GlassButton tone="primary" onPress={onAccept} style={stacked ? styles.stackedButton : styles.primaryButton}>
                <GlassText style={styles.primaryButtonText}>좋아요</GlassText>
              </GlassButton>
            </View>
          </GlassSurface>
        </View>
      </ModalGlassScope>
    </Modal>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim, paddingHorizontal: 8, paddingBottom: 8 },
  sheet: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 22 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.glassMuted, opacity: 0.4, marginBottom: 14 },
  title: { color: t.ink, fontSize: 17, fontWeight: '800', lineHeight: 24 },
  description: { color: t.glassMuted, fontSize: 13, fontWeight: '700', lineHeight: 19, marginTop: 8 },
  actions: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 },
  actionsStacked: { flexDirection: 'column-reverse', gap: 9 },
  secondaryButton: { minHeight: 48, width: '38%' },
  primaryButton: { minHeight: 48, width: '58%' },
  stackedButton: { minHeight: 48, alignSelf: 'stretch' },
  secondaryButtonText: { color: t.secondaryText, fontSize: 13, fontWeight: '700' },
  primaryButtonText: { color: t.onPrimary, fontSize: 13, fontWeight: '800' },
}));
