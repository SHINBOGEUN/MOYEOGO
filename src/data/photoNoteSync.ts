// 사진 한마디·날짜 저장 대기 보내기 (작업지시 261223_59b, 설계 5절 오프라인과 동시 수정).
// 사진을 다시 올리지 않고 set_group_trip_photo_note만 부른다. expo import 금지 — scripts/photo-notes-sync.test.mjs가 직접 읽는다.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Group, TripPhoto, TripPhotoPendingNote } from '../domain/models';
import { migrationPendingNote, photoFieldsFromRemoteNote, withServerNoteFields, type RemotePhotoNote } from '../domain/photoNote.ts';
import { PhotoNoteError, setRemotePhotoNote, type PhotoNoteErrorCode } from './remoteTripSync.ts';

/**
 * 보내고 난 결과. issues가 비면 모두 저장됨.
 * conflict = 버전이 달라 막힘 → 부르는 쪽이 스냅샷을 다시 읽어 merge(reconcilePhotoNote)하면 고르는 화면 상태가 된다.
 * dateForbidden = "날짜를 고칠 권한이 없어졌어요"(대기 날짜는 버리고 서버 날짜로 돌아감).
 * stopped = network/unsupported/auth: 대기를 그대로 두고 나중에 "다시 저장".
 */
export type PhotoNoteSendResult = {
  photo: TripPhoto;
  issues: Array<'conflict' | 'dateForbidden' | 'captionForbidden' | 'notFound' | 'invalid' | 'stopped'>;
  stoppedBy?: PhotoNoteErrorCode;
};

const STOP_CODES = new Set<PhotoNoteErrorCode>(['network', 'unsupported', 'authentication_required']);

function applyNote(photo: TripPhoto, note: RemotePhotoNote, pending: TripPhotoPendingNote): TripPhoto {
  const next = withServerNoteFields(photo, photoFieldsFromRemoteNote(note));
  if (pending.caption || pending.date || pending.fileDate) return { ...next, pendingNote: pending };
  const { pendingNote: _drop, ...rest } = next;
  return rest;
}

/**
 * 공유된 사진 한 장의 저장 대기를 순서대로 보낸다: 파일 날짜(date.file) → 날짜 정하기(date.set) → 한마디(caption.set/clear).
 * 사진이 서버에 없으면(공유 전) 아무것도 하지 않는다.
 */
export async function sendPendingPhotoNote(
  client: SupabaseClient, groupDbId: string, tripId: string, photo: TripPhoto,
): Promise<PhotoNoteSendResult> {
  let current = photo;
  const issues: PhotoNoteSendResult['issues'] = [];
  if (!photo.storageKey || photo.version === undefined || !photo.pendingNote) return { photo, issues };
  const pending: TripPhotoPendingNote = { ...photo.pendingNote };
  const send = async (request: Parameters<typeof setRemotePhotoNote>[4]) => {
    try {
      return { note: await setRemotePhotoNote(client, groupDbId, tripId, photo.id, request) };
    } catch (error) {
      return { code: error instanceof PhotoNoteError ? error.code : 'network' as PhotoNoteErrorCode };
    }
  };
  const stop = (code: PhotoNoteErrorCode) => {
    issues.push('stopped');
    return { photo: { ...current, pendingNote: pending }, issues, stoppedBy: code };
  };
  const gone = () => {
    issues.push('notFound');
    const { pendingNote: _drop, ...rest } = current;
    return { photo: rest, issues };
  };

  if (pending.fileDate) {
    const startVersion = current.note?.dateVersion ?? 0;
    const result = await send({ action: 'date.file', takenOn: pending.fileDate.takenOn, takenTime: pending.fileDate.takenTime ?? null });
    if (result.code && STOP_CODES.has(result.code)) return stop(result.code);
    if (result.code === 'photo_note_not_found') return gone();
    delete pending.fileDate; // 성공·거절(올린 사람 아님·이미 정해짐) 모두 다시 보내지 않는다.
    if (result.note) {
      // 공유 전에 정한 날짜(기준 버전 = 보내기 전)는 방금 내가 만든 버전 위에 얹는다.
      if (pending.date && pending.date.baseVersion === startVersion) pending.date = { ...pending.date, baseVersion: result.note.dateVersion };
      current = applyNote(current, result.note, pending);
    }
  }

  if (pending.date) {
    const result = await send({ action: 'date.set', takenOn: pending.date.takenOn, expectedVersion: pending.date.baseVersion });
    if (result.code && STOP_CODES.has(result.code)) return stop(result.code);
    if (result.code === 'photo_note_not_found') return gone();
    if (result.code === 'photo_note_conflict') {
      pending.date = { ...pending.date, conflict: true };
      issues.push('conflict');
    } else {
      if (result.code === 'photo_date_forbidden' || result.code === 'photo_note_forbidden') issues.push('dateForbidden');
      else if (result.code) issues.push('invalid');
      delete pending.date;
    }
    current = result.note ? applyNote(current, result.note, pending) : { ...current, pendingNote: pending };
  }

  if (pending.caption) {
    const { text, baseVersion } = pending.caption;
    const result = await send(text
      ? { action: 'caption.set', caption: text, expectedVersion: baseVersion }
      : { action: 'caption.clear', expectedVersion: baseVersion });
    if (result.code && STOP_CODES.has(result.code)) return stop(result.code);
    if (result.code === 'photo_note_not_found') return gone();
    if (result.code === 'photo_note_conflict') {
      pending.caption = { ...pending.caption, conflict: true };
      issues.push('conflict');
    } else if (result.code === 'photo_note_forbidden') {
      // 권한이 바뀐 경우에도 글은 지우지 않고 고르는 화면(복사·버리기)으로 보낸다.
      pending.caption = { ...pending.caption, conflict: true };
      issues.push('captionForbidden');
    } else {
      if (result.code) issues.push('invalid');
      delete pending.caption;
    }
    current = result.note ? applyNote(current, result.note, pending) : { ...current, pendingNote: pending };
  }

  if (!pending.caption && !pending.date && !pending.fileDate && current.pendingNote) {
    const { pendingNote: _drop, ...rest } = current;
    current = rest;
  }
  return { photo: current, issues };
}

/** 여러 장(여행 하나)을 차례로. 서버가 옛것·연결 끊김이면 거기서 멈춘다(남은 사진도 대기 유지). */
export async function sendPendingPhotoNotes(
  client: SupabaseClient, groupDbId: string, tripId: string, photos: readonly TripPhoto[],
): Promise<{ photos: Map<string, TripPhoto>; issues: PhotoNoteSendResult['issues']; stoppedBy?: PhotoNoteErrorCode }> {
  const updated = new Map<string, TripPhoto>();
  const issues: PhotoNoteSendResult['issues'] = [];
  for (const photo of photos) {
    if (!photo.pendingNote || !photo.storageKey || photo.version === undefined) continue;
    const result = await sendPendingPhotoNote(client, groupDbId, tripId, photo);
    updated.set(photo.id, result.photo);
    issues.push(...result.issues);
    if (result.stoppedBy) return { photos: updated, issues, stoppedBy: result.stoppedBy };
  }
  return { photos: updated, issues };
}

/**
 * 휴대폰 기록 이전 뒤: 이전한 모임 사진의 한마디·날짜를 새 함수로 보낸다(이전 형식은 그대로).
 * targets = (원래 모임 ID → 서버 모임 ID). 실패는 개수만 돌려준다(이전 자체는 이미 끝남).
 */
export async function sendMigratedPhotoNotes(
  client: SupabaseClient, originals: readonly Group[], targets: ReadonlyMap<string, string>,
): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  for (const group of originals) {
    const groupDbId = targets.get(group.id);
    if (!groupDbId) continue;
    for (const trip of group.trips) {
      for (const photo of trip.photos ?? []) {
        const pendingNote = migrationPendingNote(photo);
        if (!pendingNote) continue;
        const result = await sendPendingPhotoNote(client, groupDbId, trip.id, {
          ...photo, storageKey: `${groupDbId}/${trip.id}/${photo.id}`, version: 0, note: undefined, pendingNote,
        });
        if (result.issues.length) failed += 1; else sent += 1;
        if (result.stoppedBy === 'unsupported') return { sent, failed };
      }
    }
  }
  return { sent, failed };
}
