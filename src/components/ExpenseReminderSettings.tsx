import { useState, type ComponentType } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { GlassText as Text } from './GlassText';
import { BCheckRow } from './BForm';
import { InlineBand, Pill } from './BParts';
import { SPACE, typeStyle } from '../theme/typography';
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

// 내 정보 › 알림, `알림 받기` 아래 (디자인 261217_결제_잊음방지 §4, B안 규격 8-14 ⑤).
export function ExpenseReminderSettings({ settings, notificationsEnabled, onChange, Chip }: {
  settings: Settings;
  notificationsEnabled: boolean;
  onChange: (next: Settings) => void;
  /** 옛 호출 호환. 없으면 B안 알약(Pill) */
  Chip?: ComponentType<ChipProps>;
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

  // 261222_54a B안 규격 8-14 ⑤: 받을 여행 = 하나만 고르는 목록(체크), 시각 = 알약. 권한 꺼짐 = warnPale 띠 + "휴대폰 설정 열기"
  return (
    <View>
      <Text style={styles.title}>여행 중 저녁 결제 확인</Text>
      <Text style={styles.description}>여행 기간 매일 정한 시각에 알려요</Text>
      <View pointerEvents={disabled ? 'none' : 'auto'} accessibilityRole="radiogroup">
        {AUDIENCE_CHOICES.map(({ value, label }) => (
          <BCheckRow key={value} label={label} checked={settings.audience === value} disabled={disabled} onPress={() => { void choose({ ...settings, audience: value }); }} />
        ))}
      </View>
      <View pointerEvents={hourDisabled ? 'none' : 'auto'} style={hourDisabled ? styles.dimmed : undefined} accessibilityState={{ disabled: hourDisabled }}>
        <Text style={styles.label}>시각</Text>
        <View style={styles.chipRow}>
          {EXPENSE_REMINDER_HOURS.map((hour) => (
            Chip
              ? <Chip key={hour} label={`${hour}시`} selected={settings.hour === hour} onPress={() => { void choose({ ...settings, hour }); }} />
              : <Pill key={hour} label={`${hour}시`} selected={settings.hour === hour} onPress={() => { void choose({ ...settings, hour }); }} />
          ))}
        </View>
      </View>
      {disabled ? <Text style={styles.note}>위의 알림 받기를 켜야 받을 수 있어요.</Text> : null}
      {!disabled && permissionDenied ? (
        <View style={styles.band}>
          <InlineBand tone="warn" text="휴대폰 알림 권한이 꺼져 있어요." action={(
            <Pressable onPress={openPhoneNotificationSettings} hitSlop={8} style={styles.link} accessibilityRole="link">
              <Text style={styles.linkText}>휴대폰 설정 열기</Text>
            </Pressable>
          )} />
        </View>
      ) : null}
      {Platform.OS === 'ios' ? (
        <Text style={styles.note}>아이폰에서는 결제 자동 감지가 지원되지 않아요. 결제 문자 붙여넣기와 저녁 알림을 써 주세요.</Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  title: { ...typeStyle('body', t.isDark), color: t.ink, paddingHorizontal: SPACE.side, marginTop: SPACE.smallGap },
  description: { ...typeStyle('meta', t.isDark), color: t.muted, paddingHorizontal: SPACE.side },
  label: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.smallGap * 2, marginBottom: SPACE.smallGap },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.smallGap, paddingHorizontal: SPACE.side },
  note: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', paddingHorizontal: SPACE.side, marginTop: SPACE.smallGap },
  dimmed: { opacity: 0.5 },
  band: { paddingHorizontal: SPACE.side, marginTop: SPACE.smallGap * 2 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { ...typeStyle('buttonSm', t.isDark), color: t.accent },
}));
