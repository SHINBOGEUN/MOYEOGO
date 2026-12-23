import { useEffect, useMemo, useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GlassText } from './GlassText';
import { GLASS_SHEET_RADIUS, ModalGlassScope } from './GlassSurface';
import { BIconButton } from './BForm';
import { PrimaryAction } from './ScreenActions';
import { SHEET_MODAL_PROPS, useSheetBottomInset } from './sheetInsets';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { LAYOUT, PICKER, ROW, SPACE, typeStyle } from '../theme/typography';

// 261222_54c B안 규격 8-5 날짜 고르기: 누르는 칸(4-2 입력칸 모양: 이름 small, 값 body, 아래 선. 261223_55 꺾쇠 없음) → 시트(4-8).
// 시트: 단계 안내 제목 → "2026년 11월"과 양옆 44 화살표 → 요일 small → 7칸(칸 46, 숫자 body). 시작·끝 = 42 원 primary,
// 사이 날 = 이어진 띠 selected 42, 오늘 = 숫자 아래 4 점 accent → 아래 고정 긴 버튼 "이 기간으로 선택", 위 오른쪽 닫기. 고르는 규칙은 그대로.

function dayNumber(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function formatDate(date: Date | null) {
  if (!date) return '날짜 선택';
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`;
}

export function formatDateRange(startDate: Date, endDate: Date) {
  const format = (date: Date) => `${date.getFullYear()}. ${String(date.getMonth() + 1).padStart(2, '0')}. ${String(date.getDate()).padStart(2, '0')}.`;
  return `${format(startDate)} - ${format(endDate)}`;
}

export function DateRangePicker({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
}: {
  startDate: Date | null;
  endDate: Date | null;
  onStartDateChange: (date: Date) => void;
  onEndDateChange: (date: Date) => void;
}) {
  const styles = useDateRangeStyles();
  const [visible, setVisible] = useState(false);

  const openCalendar = () => {
    Keyboard.dismiss();
    setVisible(true);
  };

  const confirmRange = (start: Date, end: Date) => {
    onStartDateChange(start);
    onEndDateChange(end);
    setVisible(false);
  };

  return (
    <View style={styles.field}>
      <GlassText style={styles.label}>여행 날짜</GlassText>
      <Pressable
        onPress={openCalendar}
        style={({ pressed }) => [styles.dateRangeButton, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={startDate && endDate ? `여행 날짜 ${formatDate(startDate)}부터 ${formatDate(endDate)}` : '여행 날짜 범위 선택'}
      >
        <GlassText style={[styles.dateRangeValue, !(startDate && endDate) && styles.placeholder]}>
          {startDate && endDate ? `${formatDate(startDate)}  -  ${formatDate(endDate)}` : '시작일과 종료일을 한 번에 선택'}
        </GlassText>
      </Pressable>
      <CalendarRangeModal
        visible={visible}
        startDate={startDate}
        endDate={endDate}
        onCancel={() => setVisible(false)}
        onConfirm={confirmRange}
      />
    </View>
  );
}

function CalendarRangeModal({
  visible,
  startDate,
  endDate,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  startDate: Date | null;
  endDate: Date | null;
  onCancel: () => void;
  onConfirm: (start: Date, end: Date) => void;
}) {
  const styles = useDateRangeStyles();
  const { height: windowHeight } = useWindowDimensions();
  const bottomInset = useSheetBottomInset();
  const [month, setMonth] = useState(() => {
    const initial = startDate ?? new Date();
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  const [draftStart, setDraftStart] = useState<Date | null>(startDate);
  const [draftEnd, setDraftEnd] = useState<Date | null>(endDate);

  useEffect(() => {
    if (!visible) return;
    const initial = startDate ?? new Date();
    setMonth(new Date(initial.getFullYear(), initial.getMonth(), 1));
    setDraftStart(startDate);
    setDraftEnd(endDate);
  }, [visible, startDate, endDate]);

  const cells = useMemo(() => {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();
    const all: Array<Date | null> = Array.from({ length: new Date(year, monthIndex, 1).getDay() }, () => null);
    for (let day = 1; day <= totalDays; day += 1) all.push(new Date(year, monthIndex, day));
    while (all.length % 7 !== 0) all.push(null);
    return all;
  }, [month]);

  const monthLabel = `${month.getFullYear()}년 ${month.getMonth() + 1}월`;
  const hint = !draftStart ? '여행 시작일을 선택해 주세요' : !draftEnd ? '여행 종료일을 선택해 주세요' : '선택한 날짜 범위를 확인해 주세요';

  const selectDate = (date: Date) => {
    if (!draftStart || draftEnd) {
      setDraftStart(date);
      setDraftEnd(null);
      return;
    }
    if (dayNumber(date) < dayNumber(draftStart)) {
      setDraftEnd(draftStart);
      setDraftStart(date);
      return;
    }
    setDraftEnd(date);
  };

  const previousMonth = () => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1));
  const nextMonth = () => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1));
  const confirm = () => {
    if (draftStart && draftEnd) onConfirm(draftStart, draftEnd);
  };

  const todayNumber = dayNumber(new Date());
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel} {...SHEET_MODAL_PROPS}>
      <ModalGlassScope>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} importantForAccessibility="no" accessibilityElementsHidden />
        <View style={[styles.calendarSheet, { maxHeight: Math.round(windowHeight * 0.88), paddingBottom: SPACE.side + SPACE.smallGap + bottomInset }]} accessibilityViewIsModal>
          <View style={styles.calendarHeader}>
            <View style={styles.headerSide} />
            <GlassText style={styles.calendarTitle} accessibilityRole="header">{hint}</GlassText>
            <BIconButton icon="close" label="닫기" onPress={onCancel} />
          </View>

          <View style={styles.monthHeader}>
            <BIconButton icon="back" label="이전 달" onPress={previousMonth} />
            <GlassText style={styles.monthLabel}>{monthLabel}</GlassText>
            <BIconButton icon="forward" label="다음 달" onPress={nextMonth} />
          </View>

          <View style={styles.weekdays}>
            {['일', '월', '화', '수', '목', '금', '토'].map((weekday) => (
              <GlassText key={weekday} style={styles.weekday}>{weekday}</GlassText>
            ))}
          </View>

          <ScrollView contentContainerStyle={styles.calendarScroll} showsVerticalScrollIndicator={false}>
            <View style={styles.daysGrid}>
              {cells.map((date, index) => {
                if (!date) return <View key={`blank-${index}`} style={styles.dayCell} />;
                const day = dayNumber(date);
                const startSelected = draftStart !== null && dayNumber(draftStart) === day;
                const endSelected = draftEnd !== null && dayNumber(draftEnd) === day;
                const rangeStart = draftStart && draftEnd ? Math.min(dayNumber(draftStart), dayNumber(draftEnd)) : null;
                const rangeEnd = draftStart && draftEnd ? Math.max(dayNumber(draftStart), dayNumber(draftEnd)) : null;
                const inRange = rangeStart !== null && rangeEnd !== null && day >= rangeStart && day <= rangeEnd;
                const rangeStartCell = inRange && day === rangeStart;
                const rangeEndCell = inRange && day === rangeEnd;
                const selected = startSelected || endSelected;
                const selectedLabel = startSelected ? '시작일' : endSelected ? '종료일' : '';
                return (
                  <View key={date.toISOString()} style={styles.dayCell}>
                    {inRange && rangeStart !== rangeEnd ? (
                      <View style={[styles.rangeBand, rangeStartCell && styles.rangeBandStart, rangeEndCell && styles.rangeBandEnd]} />
                    ) : null}
                    <Pressable
                      onPress={() => selectDate(date)}
                      style={[styles.dayButton, selected && styles.selectedDayButton]}
                      accessibilityRole="button"
                      accessibilityLabel={`${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일${day === todayNumber ? ', 오늘' : ''}${selectedLabel ? `, ${selectedLabel}` : ''}`}
                      accessibilityState={{ selected }}
                    >
                      <GlassText style={[styles.dayText, selected && styles.selectedDayText]}>{date.getDate()}</GlassText>
                      {day === todayNumber && !selected ? <View style={styles.todayDot} /> : null}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          <GlassText style={styles.rangeSummary}>
            {draftStart ? formatDate(draftStart) : '시작일'}  -  {draftEnd ? formatDate(draftEnd) : '종료일'}
          </GlassText>
          <PrimaryAction label="이 기간으로 선택" onPress={confirm} disabled={!draftStart || !draftEnd} style={styles.confirmButton} />
        </View>
      </View>
      </ModalGlassScope>
    </Modal>
  );
}

const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/**
 * 하루만 고르는 달력 (261223_59d 사진 날짜 바꾸기 "다른 날짜", 구성안 4절). 위 달 고르기·요일·7칸은 기간 달력과 같은 모양, 고른 날 = 42 원 primary.
 * value·onPick은 'YYYY-MM-DD'. 시트 안에 그대로 넣는다(Modal 없음).
 */
export function DayCalendar({ value, onPick }: { value: string | null; onPick: (takenOn: string) => void }) {
  const styles = useDateRangeStyles();
  const [month, setMonth] = useState(() => {
    const initial = value ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, 1) : new Date();
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });
  const cells = useMemo(() => {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const totalDays = new Date(year, monthIndex + 1, 0).getDate();
    const all: Array<Date | null> = Array.from({ length: new Date(year, monthIndex, 1).getDay() }, () => null);
    for (let day = 1; day <= totalDays; day += 1) all.push(new Date(year, monthIndex, day));
    while (all.length % 7 !== 0) all.push(null);
    return all;
  }, [month]);
  const today = isoDay(new Date());
  return (
    <View>
      <View style={styles.monthHeader}>
        <BIconButton icon="back" label="이전 달" onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} />
        <GlassText style={styles.monthLabel}>{`${month.getFullYear()}년 ${month.getMonth() + 1}월`}</GlassText>
        <BIconButton icon="forward" label="다음 달" onPress={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} />
      </View>
      <View style={styles.weekdays}>
        {['일', '월', '화', '수', '목', '금', '토'].map((weekday) => <GlassText key={weekday} style={styles.weekday}>{weekday}</GlassText>)}
      </View>
      <View style={styles.daysGrid}>
        {cells.map((date, index) => {
          if (!date) return <View key={`blank-${index}`} style={styles.dayCell} />;
          const key = isoDay(date);
          const selected = key === value;
          return (
            <View key={key} style={styles.dayCell}>
              <Pressable
                onPress={() => onPick(key)}
                style={[styles.dayButton, selected && styles.selectedDayButton]}
                accessibilityRole="button"
                accessibilityLabel={`${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일${key === today ? ', 오늘' : ''}`}
                accessibilityState={{ selected }}
              >
                <GlassText style={[styles.dayText, selected && styles.selectedDayText]}>{date.getDate()}</GlassText>
                {key === today && !selected ? <View style={styles.todayDot} /> : null}
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const useDateRangeStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  field: { marginBottom: ROW.fieldGap },
  label: { ...typeStyle('small', t.isDark), color: t.muted },
  dateRangeButton: { minHeight: ROW.fieldHeight, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: t.fieldEdge },
  pressed: { backgroundColor: t.surfaceAlt },
  dateRangeValue: { ...typeStyle('body', t.isDark), color: t.ink, flex: 1 },
  placeholder: { color: t.placeholder },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim },
  calendarSheet: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', backgroundColor: t.surface, borderTopLeftRadius: GLASS_SHEET_RADIUS, borderTopRightRadius: GLASS_SHEET_RADIUS, boxShadow: `0px 8px 28px ${t.glassShadow}`, paddingHorizontal: SPACE.side, paddingTop: SPACE.smallGap * 2, paddingBottom: SPACE.side + SPACE.smallGap },
  calendarHeader: { flexDirection: 'row', alignItems: 'center' },
  headerSide: { width: ROW.iconButton },
  calendarTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', flex: 1 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.smallGap * 2, marginBottom: SPACE.smallGap },
  monthLabel: { ...typeStyle('body', t.isDark), color: t.ink },
  weekdays: { flexDirection: 'row' },
  weekday: { ...typeStyle('small', t.isDark), width: `${100 / 7}%`, color: t.muted, textAlign: 'center', paddingVertical: SPACE.smallGap },
  calendarScroll: { paddingBottom: 4 },
  daysGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: `${100 / 7}%`, height: PICKER.dayCell, alignItems: 'center', justifyContent: 'center' },
  rangeBand: { position: 'absolute', left: 0, right: 0, height: PICKER.dayMark, backgroundColor: t.selected },
  rangeBandStart: { left: '50%' },
  rangeBandEnd: { right: '50%' },
  dayButton: { width: PICKER.dayMark, height: PICKER.dayMark, borderRadius: PICKER.dayMark / 2, alignItems: 'center', justifyContent: 'center' },
  selectedDayButton: { backgroundColor: t.primary },
  dayText: { ...typeStyle('body', t.isDark), color: t.ink },
  selectedDayText: { color: t.onPrimary },
  todayDot: { position: 'absolute', bottom: 3, width: PICKER.todayDot, height: PICKER.todayDot, borderRadius: PICKER.todayDot / 2, backgroundColor: t.accent },
  rangeSummary: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.smallGap },
  confirmButton: { marginTop: SPACE.smallGap * 2 },
}));
