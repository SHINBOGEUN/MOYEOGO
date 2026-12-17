import { useState, type ComponentType } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { GlassText as Text } from './GlassText';
import { ensureExpenseReminderPermission, openPhoneNotificationSettings, resetExpenseReminderSync } from '../data/expenseReminder';
import {
  EXPENSE_REMINDER_HOURS,
  type ExpenseReminderAudience,
  type ExpenseReminderSettings as Settings,
} from '../domain/expenseReminder';

type ChipProps = { label: string; selected: boolean; onPress: () => void };

const AUDIENCE_CHOICES: { value: ExpenseReminderAudience; label: string }[] = [
  { value: 'treasurer', label: '내가 총무인 여행 (기본)' },
  { value: 'all', label: '모든 여행' },
  { value: 'off', label: '끄기' },
];

// 내 정보 › 앱 설정 카드, `알림 받기` 아래 (디자인 261217_결제_잊음방지 §4). 칩은 앱의 ChoiceChip을 받아 같은 모양으로.
export function ExpenseReminderSettings({ settings, notificationsEnabled, onChange, Chip }: {
  settings: Settings;
  notificationsEnabled: boolean;
  onChange: (next: Settings) => void;
  Chip: ComponentType<ChipProps>;
}) {
  const styles = useStyles();
  const [permissionDenied, setPermissionDenied] = useState(false);
  const disabled = !notificationsEnabled;
  const hourDisabled = disabled || settings.audience === 'off';

  const choose = async (next: Settings) => {
    if (disabled) return;
    if (next.audience === 'off') {
      setPermissionDenied(false);
      onChange(next);
      return;
    }
    onChange(next);
    const granted = await ensureExpenseReminderPermission().catch(() => false);
    setPermissionDenied(!granted);
    if (!granted) onChange({ ...next, audience: 'off' });
    else resetExpenseReminderSync();
  };

  return (
    <View>
      <View style={styles.divider} />
      <Text style={styles.title}>여행 중 저녁 결제 확인</Text>
      <Text style={styles.description}>여행 기간 매일 정한 시각에 알려요</Text>
      <View style={disabled ? styles.dimmed : undefined} pointerEvents={disabled ? 'none' : 'auto'}>
        <Text style={styles.label}>받을 여행</Text>
        <View style={styles.chipRow}>
          {AUDIENCE_CHOICES.map(({ value, label }) => (
            <Chip key={value} label={label} selected={settings.audience === value} onPress={() => { void choose({ ...settings, audience: value }); }} />
          ))}
        </View>
        <View style={hourDisabled && !disabled ? styles.dimmed : undefined} pointerEvents={hourDisabled ? 'none' : 'auto'}>
          <Text style={styles.label}>시각</Text>
          <View style={styles.chipRow}>
            {EXPENSE_REMINDER_HOURS.map((hour) => (
              <Chip key={hour} label={`${hour}시`} selected={settings.hour === hour} onPress={() => { void choose({ ...settings, hour }); }} />
            ))}
          </View>
        </View>
      </View>
      {disabled ? <Text style={styles.note}>위의 알림 받기를 켜야 받을 수 있어요.</Text> : null}
      {!disabled && permissionDenied ? (
        <View style={styles.permissionRow}>
          <Text style={styles.note}>휴대폰 알림 권한이 꺼져 있어요.</Text>
          <Pressable onPress={openPhoneNotificationSettings} hitSlop={8} style={styles.link} accessibilityRole="link">
            <Text style={styles.linkText}>휴대폰 설정 열기</Text>
          </Pressable>
        </View>
      ) : null}
      {Platform.OS === 'ios' ? (
        <View style={styles.iosRow}>
          <View style={styles.infoCircle}><Text style={styles.infoText}>i</Text></View>
          <Text style={styles.iosText}>아이폰에서는 결제 자동 감지가 지원되지 않아요. 결제 문자 붙여넣기와 저녁 알림을 써 주세요.</Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: t.line, marginTop: 8, marginBottom: 14 },
  title: { color: t.ink, fontSize: 15, fontWeight: '800' },
  description: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginTop: 4 },
  label: { color: t.ink, fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dimmed: { opacity: 0.45 },
  note: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginTop: 10 },
  permissionRow: { marginTop: 2 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { color: t.primary, fontSize: 13, fontWeight: '800' },
  iosRow: { flexDirection: 'row', gap: 8, marginTop: 14, alignItems: 'flex-start' },
  infoCircle: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: t.glassMuted, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  infoText: { color: t.glassMuted, fontSize: 11, fontWeight: '800' },
  iosText: { flex: 1, color: t.glassMuted, fontSize: 12, fontWeight: '700', lineHeight: 17 },
}));
