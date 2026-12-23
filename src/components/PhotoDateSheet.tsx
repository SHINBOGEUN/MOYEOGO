import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import type { TripPhoto } from '../domain/models';
import {
  initialPhotoDateChoice, isSamePhotoDate, photoDateChoiceName, photoDateConflictTitle, photoDateFailureBand,
  photoDateMovedToast, photoDateRangeRows, photoDateServerName, photoDateSheetTitle, type PhotoDateChoice,
} from '../domain/photoDateSheet';
import { photoDateLabel } from '../domain/photoDate';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { ROW, SPACE, typeStyle } from '../theme/typography';
import { BCheckRow, BIconButton, BListRow, BSheet } from './BForm';
import { InlineBand } from './BParts';
import { DayCalendar } from './DateRangePicker';
import { GlassText } from './GlassText';
import { PrimaryAction, SmallAction } from './ScreenActions';

// 261223_59d 날짜 바꾸기 시트 (구성안 4절). 모두 보기 "날짜 고르기"와 크게 보기 ⋯ "날짜 바꾸기"가 같이 쓴다.
// 저장은 부르는 쪽(onSave: App이 기기 저장 + 서버 date.set). 시트는 고르기·실패 띠·동시 수정 화면만 맡는다.

/**
 * 한 번 저장한 결과. moved = 옮겨짐(기기 전용·공유 전 사진은 폰에 저장된 것), failed = 못 옮김(연결·사진 없음),
 * conflicts = 다른 멤버가 먼저 바꿈(부르는 쪽이 이미 서버 값을 다시 읽음), forbidden = 날짜 권한이 없어짐(서버 날짜로 되돌림).
 */
export type PhotoDateSaveResult = { moved: string[]; failed: string[]; conflicts: string[]; forbidden: boolean };
export type PhotoDateSave = (photoIds: string[], takenOn: string | null) => Promise<PhotoDateSaveResult>;

export function PhotoDateSheet({ photoIds, photos, dateRange, onSave, onKeepServer, onDone }: {
  /** 바꿀 사진. 비면 시트가 닫혀 있다. */
  photoIds: string[];
  /** 여행 사진 전체(최신). 지금 날짜·서버 날짜를 여기서 읽는다. */
  photos: readonly TripPhoto[];
  dateRange: string;
  onSave: PhotoDateSave;
  /** 동시 수정 화면에서 저장하지 않고 닫을 때: 이 사진들의 내 대기 날짜를 버리고 모임에 저장된 날짜로. */
  onKeepServer?: (photoIds: string[]) => void;
  /** 닫힘. toast = 성공 문구, remaining = 아직 못 옮긴 사진(모두 보기에서 고른 상태로 남김). */
  onDone: (outcome: { toast?: string; remaining: string[] }) => void;
}) {
  const styles = useStyles();
  const visible = photoIds.length > 0;
  const [targets, setTargets] = useState<string[]>(photoIds);
  const [choice, setChoice] = useState<PhotoDateChoice | undefined>();
  const [mode, setMode] = useState<'list' | 'calendar' | 'conflict'>('list');
  const [saving, setSaving] = useState(false);
  const [band, setBand] = useState<string | null>(null);
  const movedSoFar = useRef(0);
  const openKey = photoIds.join('|');

  useEffect(() => {
    if (!visible) return;
    const chosen = photos.filter((photo) => photoIds.includes(photo.id));
    setTargets(photoIds);
    setChoice(initialPhotoDateChoice(chosen));
    setMode('list');
    setBand(null);
    setSaving(false);
    movedSoFar.current = 0;
    // 열 때 한 번만(사진 목록이 바뀌어도 고른 날짜는 유지)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openKey]);

  const targetPhotos = photos.filter((photo) => targets.includes(photo.id));
  const rangeRows = photoDateRangeRows(dateRange);
  const inRange = (takenOn: string | null) => takenOn !== null && rangeRows.some((row) => row.takenOn === takenOn);
  const otherDate = choice?.takenOn && !inRange(choice.takenOn) ? choice.takenOn : null;

  const finish = (outcome: { toast?: string; remaining: string[] }) => onDone(outcome);
  const close = () => {
    if (saving) return;
    if (mode === 'conflict') onKeepServer?.(targets);
    finish({ remaining: mode === 'conflict' ? [] : band ? targets : [] });
  };

  const save = async () => {
    if (!choice || saving) return;
    setSaving(true);
    setBand(null);
    let result: PhotoDateSaveResult;
    try {
      result = await onSave(targets, choice.takenOn);
    } catch {
      result = { moved: [], failed: targets, conflicts: [], forbidden: false };
    }
    setSaving(false);
    movedSoFar.current += result.moved.length;
    if (result.forbidden) {
      Alert.alert('날짜를 고칠 권한이 없어졌어요', '모임에 저장된 날짜로 되돌렸어요', [{ text: '확인' }]);
      finish({ remaining: [] });
      return;
    }
    if (result.conflicts.length) {
      setTargets(result.conflicts);
      setMode('conflict');
      return;
    }
    if (result.failed.length) {
      setTargets(result.failed);
      setMode('list');
      setBand(photoDateFailureBand(movedSoFar.current, result.failed.length));
      return;
    }
    finish({ toast: photoDateMovedToast(movedSoFar.current || targets.length, dateRange, choice.takenOn), remaining: [] });
  };

  const disabled = saving || !choice || (mode !== 'conflict' && isSamePhotoDate(targetPhotos, choice));
  const footer = mode === 'calendar' ? null : (
    <PrimaryAction label={mode === 'conflict' ? '이 날짜로 저장' : '이 날짜로 바꾸기'} busy={saving} disabled={disabled} onPress={() => { void save(); }} />
  );
  const title = mode === 'conflict' ? photoDateConflictTitle() : photoDateSheetTitle(targets.length);

  return (
    <BSheet visible={visible} title={title} onClose={close} closeDisabled={saving} footer={footer}>
      {mode === 'calendar' ? (
        <View>
          <View style={styles.calendarBack}>
            <BIconButton icon="back" label="날짜 목록으로" onPress={() => setMode('list')} />
          </View>
          <DayCalendar value={otherDate} onPick={(takenOn) => { setChoice({ takenOn }); setMode('list'); }} />
        </View>
      ) : mode === 'conflict' ? (
        <View>
          <BListRow title="모임에 저장된 날짜" right={<GlassText style={styles.value}>{photoDateServerName(dateRange, targetPhotos)}</GlassText>} />
          <BListRow title="내가 고른 날짜" right={<GlassText style={styles.value}>{choice ? photoDateChoiceName(dateRange, choice.takenOn) : ''}</GlassText>} />
        </View>
      ) : (
        <View>
          {band ? (
            <View style={styles.band}>
              <InlineBand tone="danger" text={band} action={<SmallAction label="다시 시도" accent floating={false} disabled={saving || !choice} onPress={() => { void save(); }} />} />
            </View>
          ) : null}
          {rangeRows.map((row) => (
            <BCheckRow key={row.takenOn} label={row.label} sub={row.sub} checked={choice?.takenOn === row.takenOn} disabled={saving}
              onPress={() => setChoice({ takenOn: row.takenOn })} />
          ))}
          <BCheckRow label="다른 날짜" sub={otherDate ? photoDateLabel(otherDate) : undefined} checked={Boolean(otherDate)} disabled={saving}
            onPress={() => setMode('calendar')} />
          <BCheckRow label="날짜 모름" checked={choice?.takenOn === null} disabled={saving} onPress={() => setChoice({ takenOn: null })} />
          <GlassText style={styles.note}>날짜만 바뀌고 찍은 시각은 그대로예요</GlassText>
        </View>
      )}
    </BSheet>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  calendarBack: { flexDirection: 'row', minHeight: ROW.iconButton, marginLeft: -SPACE.smallGap },
  value: { ...typeStyle('body', t.isDark), color: t.ink },
  note: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.smallGap, paddingHorizontal: SPACE.side },
  band: { marginBottom: SPACE.smallGap },
}));
