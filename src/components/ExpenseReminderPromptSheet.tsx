import { StyleSheet } from 'react-native';
import { GlassText } from './GlassText';
import { BSheet } from './BForm';
import { PrimaryAction, SmallAction } from './ScreenActions';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { SPACE, typeStyle } from '../theme/typography';
import { expenseReminderHourLabel, type ExpenseReminderHour } from '../domain/expenseReminder';

// 저녁 결제 확인 알림 권한 먼저 묻기 (작업지시 261217_25).
// 261222_54c B안 규격 8-14 저녁 알림 권유 시트: BSheet(제목 section) → small 안내 → 긴 버튼 "좋아요" → 작은 글자 버튼 "나중에".
// 시각은 제목 문구 안(시각 알약은 고르기 기능이 새로 생기는 일이라 넣지 않음). 동작(onAccept·onLater)은 그대로.
export function ExpenseReminderPromptSheet({ visible, hour, onAccept, onLater }: {
  visible: boolean;
  hour: ExpenseReminderHour;
  /** [좋아요] → 호출하는 쪽이 OS 권한을 요청 */
  onAccept: () => void;
  /** [나중에]·바깥 누름·뒤로 → 다시 묻지 않음 */
  onLater: () => void;
}) {
  const styles = useStyles();
  return (
    <BSheet
      visible={visible}
      title={`여행 중 ${expenseReminderHourLabel(hour)}에 결제 기록을 알려 드릴까요?`}
      onClose={onLater}
      footer={<>
        <PrimaryAction label="좋아요" onPress={onAccept} />
        <SmallAction label="나중에" floating={false} onPress={onLater} style={styles.later} />
      </>}
    >
      <GlassText style={styles.description}>총무가 깜빡한 결제를 그날 바로 적을 수 있어요. 내 정보에서 언제든 바꿀 수 있어요.</GlassText>
    </BSheet>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  description: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center' },
  later: { alignSelf: 'center', marginTop: SPACE.smallGap },
}));
