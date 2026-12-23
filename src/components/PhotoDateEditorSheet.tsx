import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import { listRemotePhotoDateEditors, PhotoNoteError, setRemotePhotoDateEditor } from '../data/remoteTripSync';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { PHOTO, ROW, SPACE, typeStyle } from '../theme/typography';
import { BSheet, BSwitchRow } from './BForm';
import { BSkeleton, InlineBand } from './BParts';
import { GlassText } from './GlassText';
import { SmallAction } from './ScreenActions';

// 261223_59d 모임 상세 멤버 줄 → 사진 날짜 권한 시트 (구성안 6절). 모임장만, 기기 전용 모임·옛 서버(함수 없음)는 숨김.

export type PhotoDateEditorsStatus = 'off' | 'loading' | 'ready' | 'error' | 'unsupported';

/**
 * 이 모임에서 날짜 권한을 받은 계정 목록. enabled(공유 모임 + 내가 모임장)일 때만 읽는다.
 * scopeKey(계정·모임)가 바뀌면 지난 응답을 버린다. 옛 서버 = 'unsupported' → 화면은 모두 숨김.
 */
export function usePhotoDateEditors(client: SupabaseClient | null | undefined, groupDbId: string | undefined, enabled: boolean, scopeKey: string) {
  const [status, setStatus] = useState<PhotoDateEditorsStatus>('off');
  const [userIds, setUserIds] = useState<ReadonlySet<string>>(new Set());
  const request = useRef(0);

  const reload = useCallback(async () => {
    const id = ++request.current;
    if (!client || !groupDbId || !enabled) { setStatus('off'); setUserIds(new Set()); return; }
    setStatus('loading');
    try {
      const rows = await listRemotePhotoDateEditors(client, groupDbId);
      if (id !== request.current) return;
      setUserIds(new Set(rows.map((row) => row.userId)));
      setStatus('ready');
    } catch (error) {
      if (id !== request.current) return;
      setStatus(error instanceof PhotoNoteError && error.code === 'unsupported' ? 'unsupported' : 'error');
    }
  }, [client, groupDbId, enabled]);

  useEffect(() => { void reload(); }, [reload, scopeKey]);

  /** 켜기·끄기. 성공 true. 옛 서버면 화면을 숨긴다. */
  const setEditor = useCallback(async (userId: string, on: boolean) => {
    if (!client || !groupDbId) return false;
    const id = request.current;
    try {
      await setRemotePhotoDateEditor(client, groupDbId, userId, on);
      if (id !== request.current) return false;
      setUserIds((current) => {
        const next = new Set(current);
        if (on) next.add(userId); else next.delete(userId);
        return next;
      });
      return true;
    } catch (error) {
      if (id === request.current && error instanceof PhotoNoteError && error.code === 'unsupported') setStatus('unsupported');
      return false;
    }
  }, [client, groupDbId]);

  return { status, userIds, reload, setEditor };
}

export function PhotoDateEditorSheet({ memberName, status, enabled, onToggle, onRetry, onClose }: {
  /** 비면 닫힘 */
  memberName?: string;
  status: PhotoDateEditorsStatus;
  enabled: boolean;
  /** 바꾼 값으로 저장. 성공 true(부르는 쪽이 시트를 닫고 토스트). */
  onToggle: (next: boolean) => Promise<boolean>;
  onRetry: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const [saving, setSaving] = useState(false);
  const [shown, setShown] = useState(enabled);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setShown(enabled); setFailed(false); setSaving(false); }, [memberName, enabled]);

  const toggle = async () => {
    if (saving || status !== 'ready') return;
    const next = !shown;
    setShown(next);
    setSaving(true);
    setFailed(false);
    const ok = await onToggle(next).catch(() => false);
    setSaving(false);
    if (!ok) { setShown(!next); setFailed(true); }
  };

  return (
    <BSheet visible={Boolean(memberName)} title={memberName ?? ''} onClose={onClose} closeDisabled={saving}>
      {status === 'error' ? (
        <View style={styles.band}>
          <InlineBand tone="danger" text="권한 상태를 확인하지 못했어요." action={<SmallAction label="다시 시도" accent floating={false} onPress={onRetry} />} />
        </View>
      ) : null}
      {failed ? (
        <View style={styles.band}><InlineBand tone="danger" text="바꾸지 못했어요. 인터넷 연결을 확인해 주세요." /></View>
      ) : null}
      {status === 'ready' ? (
        <BSwitchRow label="사진 날짜 고치기" checked={shown} disabled={saving} onPress={() => { void toggle(); }} />
      ) : status === 'loading' ? (
        <View style={styles.row}>
          <GlassText style={styles.label}>사진 날짜 고치기</GlassText>
          <BSkeleton style={styles.switchWait} accessibilityLabel="권한 상태를 불러오는 중" />
        </View>
      ) : null}
      <GlassText style={styles.note}>이 모임의 모든 여행에서 사진 날짜를 바꿀 수 있어요. 사진 삭제나 정산 권한은 그대로예요.</GlassText>
    </BSheet>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  band: { marginBottom: SPACE.smallGap },
  row: { minHeight: ROW.min, paddingVertical: ROW.padY, paddingHorizontal: SPACE.side, flexDirection: 'row', alignItems: 'center', gap: 16 },
  label: { ...typeStyle('body', t.isDark), color: t.ink, flex: 1, minWidth: 0 },
  switchWait: { width: PHOTO.switchWaitWidth, height: PHOTO.switchWaitHeight, borderRadius: PHOTO.switchWaitHeight / 2 },
  note: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.smallGap, paddingHorizontal: SPACE.side },
}));
