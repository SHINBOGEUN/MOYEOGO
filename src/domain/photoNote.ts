// 사진 한마디·날짜의 검사·권한·저장 대기 상태 (작업지시 261223_59b, 설계 2절·3절 권한·5절 오프라인).
// 순수 함수만. React Native import 금지 — scripts/photo-notes-sync.test.mjs가 직접 읽는다.
import type { TripPhoto, TripPhotoNote, TripPhotoPendingNote } from './models';

/** localGroupPhotos.isTripPhotoDraft와 같은 판정(순환 import를 피하려고 여기 둔다): 서버에 아직 없는 이 폰 사진. */
function isTripPhotoDraft(photo: TripPhoto) {
  return photo.version === undefined && !photo.storageKey && Boolean(photo.uri);
}

export const PHOTO_CAPTION_MAX = 60;

/** 서버 char_length와 같은 셈(유니코드 코드포인트). 이모지 하나가 2 이상일 수 있다(ZWJ·피부색). */
export function photoCaptionLength(text: string): number {
  return [...text].length;
}

export type PhotoCaptionCheck =
  | { ok: true; caption: string; length: number }
  | { ok: false; reason: 'empty' | 'too_long'; caption: string; length: number };

/** 줄바꿈 → 빈칸, 앞뒤 빈칸 정리, 빈칸뿐이면 거절, 60자(코드포인트) 넘으면 거절. */
export function checkPhotoCaption(input: string): PhotoCaptionCheck {
  const caption = input.replace(/\r\n|[\r\n\u2028\u2029]/g, ' ').trim();
  const length = photoCaptionLength(caption);
  if (!length) return { ok: false, reason: 'empty', caption, length };
  if (length > PHOTO_CAPTION_MAX) return { ok: false, reason: 'too_long', caption, length };
  return { ok: true, caption, length };
}

// --- 보이는 값(저장 대기 포함) ---

/** 화면에 보일 한마디: 내 저장 대기 글 → 서버(또는 기기) 글. 지우기 대기면 undefined. */
export function effectivePhotoCaption(photo: TripPhoto): string | undefined {
  const pending = photo.pendingNote?.caption;
  if (pending) return pending.text ?? undefined;
  return photo.note?.caption || undefined;
}

/** 화면에 보일 찍은 날: 저장 대기 날짜 → 저장된 날짜 → (사람이 정한 적 없을 때) 보낼 파일 날짜. */
export function effectivePhotoTakenOn(photo: TripPhoto): string | undefined {
  const pending = photo.pendingNote?.date;
  if (pending) return pending.takenOn ?? undefined;
  if (photo.takenOn) return photo.takenOn;
  return photo.dateSetManually ? undefined : photo.pendingNote?.fileDate?.takenOn;
}

export function effectivePhotoTakenTime(photo: TripPhoto): string | undefined {
  return photo.takenTime ?? (photo.takenOn || photo.dateSetManually ? undefined : photo.pendingNote?.fileDate?.takenTime);
}

// --- 권한 ---

export type PhotoNoteContext = {
  /** 서버에 공유된 모임인가(isKnownSharedGroup). false = 이 폰에만 있는 모임. */
  groupShared: boolean;
  trip: { photoNotesSupported?: boolean; canEditPhotoDates?: boolean };
};

export type PhotoNoteAbilities = {
  /** device = 이 폰에만 있는 모임, shared = 새 서버, unsupported = 서버가 옛것(공유 사진 쓰기 숨김). */
  mode: 'device' | 'shared' | 'unsupported';
  /** 빈 한마디 쓰기 버튼. */
  canWriteCaption: boolean;
  /** 있는 한마디 고치기. */
  canEditCaption: boolean;
  /** 있는 한마디 지우기(모임장·사진 올린 사람은 고치기 없이 지우기만). */
  canClearCaption: boolean;
  /** 날짜 바꾸기(모임장·권한 받은 멤버, 기기 전용은 주인). */
  canEditDate: boolean;
  /** 쓴 사람 이름 줄(기기 전용 모임은 없음). */
  showAuthor: boolean;
  /** 날짜 모르는 사진에 "날짜는 모임장이나 권한을 받은 멤버가 정할 수 있어요" 안내. */
  showDateHint: boolean;
};

/** 사진 한 장에서 할 수 있는 일. 서버가 준 값(canEditCaption 등)을 그대로 따르고, 앱이 권한을 새로 짐작하지 않는다. */
export function photoNoteAbilities(photo: TripPhoto, context: PhotoNoteContext): PhotoNoteAbilities {
  const hasCaption = Boolean(effectivePhotoCaption(photo));
  const unknownDate = !effectivePhotoTakenOn(photo);
  if (!context.groupShared) {
    return { mode: 'device', canWriteCaption: !hasCaption, canEditCaption: hasCaption, canClearCaption: hasCaption,
      canEditDate: true, showAuthor: false, showDateHint: false };
  }
  const supported = context.trip.photoNotesSupported === true;
  const dateEditor = supported && context.trip.canEditPhotoDates === true;
  const draft = isTripPhotoDraft(photo);
  // 공유 전 사진은 내 폰에만 있어 나만 쓴다(공유할 때 내 글로 올라감). 옛 서버여도 글은 폰에 남아 서버가 바뀐 뒤 보낸다.
  if (draft) {
    return { mode: supported ? 'shared' : 'unsupported', canWriteCaption: !hasCaption, canEditCaption: hasCaption,
      canClearCaption: hasCaption, canEditDate: dateEditor, showAuthor: true, showDateHint: unknownDate && !dateEditor };
  }
  if (!supported) {
    return { mode: 'unsupported', canWriteCaption: false, canEditCaption: false, canClearCaption: false,
      canEditDate: false, showAuthor: true, showDateHint: false };
  }
  const mine = Boolean(photo.pendingNote?.caption?.text);
  const serverHasCaption = Boolean(photo.note?.caption);
  return {
    mode: 'shared',
    canWriteCaption: !hasCaption && (serverHasCaption ? photo.note?.canClearCaption === true || photo.note?.canEditCaption === true : true),
    canEditCaption: hasCaption && (mine || photo.note?.canEditCaption === true),
    canClearCaption: hasCaption && (mine || photo.note?.canClearCaption === true || photo.note?.canEditCaption === true),
    canEditDate: dateEditor,
    showAuthor: true,
    showDateHint: unknownDate && !dateEditor,
  };
}

/** 모임 상세 멤버 줄의 "사진 날짜 고치기" 스위치: 공유 모임 + 새 서버 + 내가 모임장 + 상대가 참여한 계정 멤버. */
export function canManagePhotoDateEditor(args: {
  groupShared: boolean; serverSupported: boolean; isOwner: boolean; targetIsAccountMember: boolean; targetIsSelf: boolean;
}): boolean {
  return args.groupShared && args.serverSupported && args.isOwner && args.targetIsAccountMember && !args.targetIsSelf;
}

// --- 저장 대기 상태 ---

export type PhotoNoteSaveState = 'saved' | 'unsaved' | 'conflict';

/** "아직 모임에 저장 안 됨"·"다시 저장"(unsaved), 고르는 화면(conflict). */
export function photoNoteSaveState(photo: TripPhoto): { caption: PhotoNoteSaveState; date: PhotoNoteSaveState } {
  const pending = photo.pendingNote;
  const state = (entry?: { conflict?: true }): PhotoNoteSaveState => !entry ? 'saved' : entry.conflict ? 'conflict' : 'unsaved';
  return { caption: state(pending?.caption), date: state(pending?.date) };
}

export function hasPendingPhotoNote(photo: TripPhoto): boolean {
  const pending = photo.pendingNote;
  return Boolean(pending && (pending.caption || pending.date || pending.fileDate));
}

export type CaptionConflict = {
  /** other = 다른 사람이 먼저 씀("민지가 먼저 썼어요"), same-member = 같은 사람이 다른 폰에서 고침, cleared = 서버에서 지워짐. */
  kind: 'other' | 'same-member' | 'cleared';
  mine: string | null;
  server?: string;
  serverMemberName?: string;
};

/** 동시 수정으로 저장이 막힌 한마디. myMemberId = 이 모임에서 내 멤버 행 ID. */
export function captionConflict(photo: TripPhoto, myMemberId?: string): CaptionConflict | undefined {
  const pending = photo.pendingNote?.caption;
  if (!pending?.conflict) return undefined;
  const server = photo.note?.caption || undefined;
  if (!server) return { kind: 'cleared', mine: pending.text };
  const kind = myMemberId && photo.note?.captionMemberId === myMemberId ? 'same-member' : 'other';
  return { kind, mine: pending.text, server, serverMemberName: photo.note?.captionMemberName };
}

function withPending(photo: TripPhoto, pending: TripPhotoPendingNote): TripPhoto {
  const next = { ...photo };
  if (pending.caption || pending.date || pending.fileDate) next.pendingNote = pending;
  else delete next.pendingNote;
  return next;
}

function emptyNote(note?: TripPhotoNote): TripPhotoNote {
  return note ?? { captionVersion: 0, dateVersion: 0 };
}

/**
 * 한마디 쓰기·고치기(text) 또는 지우기(null). 검사(checkPhotoCaption)는 부르는 쪽에서 먼저.
 * 기기 전용 모임은 바로 note에 저장. 공유 모임은 pendingNote.caption에 두고 서버 저장을 기다린다.
 */
export function withPhotoCaption(photo: TripPhoto, text: string | null, groupShared: boolean, now = new Date().toISOString()): TripPhoto {
  if (!groupShared) {
    const note = { ...emptyNote(photo.note) };
    if (text) note.caption = text; else delete note.caption;
    return { ...photo, note };
  }
  const server = photo.note?.caption || null;
  const pending = { ...photo.pendingNote };
  if ((text || null) === server && !isTripPhotoDraft(photo)) delete pending.caption;
  else pending.caption = { text: text || null, baseVersion: photo.note?.captionVersion ?? 0, updatedAt: now };
  return withPending(photo, pending);
}

/** 날짜 정하기(여러 장 가능). null = 날짜 모름. 시각은 그대로. 기기 전용은 바로, 공유는 저장 대기. */
export function withPhotoTakenOn(photo: TripPhoto, takenOn: string | null, groupShared: boolean): TripPhoto {
  if (!groupShared) {
    const next: TripPhoto = { ...photo, dateSetManually: true };
    if (takenOn) next.takenOn = takenOn; else delete next.takenOn;
    return next;
  }
  const pending = { ...photo.pendingNote };
  const same = photo.dateSetManually === true && (photo.takenOn ?? null) === takenOn;
  if (same && !isTripPhotoDraft(photo)) delete pending.date;
  else pending.date = { takenOn, baseVersion: photo.note?.dateVersion ?? 0 };
  return withPending(photo, pending);
}

/**
 * 파일에서 읽은 찍은 날 넣기(고를 때·4단계 다시 읽기). 사람이 정한 날짜·이미 있는 날짜는 건드리지 않는다.
 * 공유 모임이면 올린 사람 폰에서 date.file로 보낼 fileDate도 둔다.
 */
export function withFileTakenAt(photo: TripPhoto, takenAt: { takenOn: string; takenTime?: string } | undefined, groupShared: boolean): TripPhoto {
  if (!takenAt || photo.dateSetManually || photo.takenOn) return photo;
  const next: TripPhoto = { ...photo, takenOn: takenAt.takenOn };
  if (takenAt.takenTime) next.takenTime = takenAt.takenTime;
  if (!groupShared) return next;
  const fileDate = takenAt.takenTime ? { takenOn: takenAt.takenOn, takenTime: takenAt.takenTime } : { takenOn: takenAt.takenOn };
  return withPending(next, { ...photo.pendingNote, fileDate });
}

/** 고르는 화면의 선택: mine = 내 글로 다시 저장(서버 버전 기준), server = 서버 글 받기(내 대기 글 버림). */
export function resolvePhotoNoteConflict(photo: TripPhoto, part: 'caption' | 'date', choice: 'mine' | 'server'): TripPhoto {
  const pending = { ...photo.pendingNote };
  if (choice === 'server') delete pending[part];
  else if (part === 'caption' && pending.caption) pending.caption = { text: pending.caption.text, baseVersion: photo.note?.captionVersion ?? 0, updatedAt: pending.caption.updatedAt };
  else if (part === 'date' && pending.date) pending.date = { takenOn: pending.date.takenOn, baseVersion: photo.note?.dateVersion ?? 0 };
  return withPending(photo, pending);
}

// --- 서버 값 반영 ---

/** 서버 PhotoNote JSON(계약). */
export type RemotePhotoNote = {
  caption: string | null;
  captionMemberId: string | null;
  captionMemberName: string | null;
  captionMemberActive: boolean;
  takenOn: string | null;
  takenTime: string | null;
  dateSetManually: boolean;
  captionVersion: number;
  dateVersion: number;
  canEditCaption: boolean;
  canClearCaption: boolean;
};

/** 서버 PhotoNote → TripPhoto 필드(없는 값은 키를 만들지 않음). null note = 빈 메모. */
export function photoFieldsFromRemoteNote(note: RemotePhotoNote | null | undefined):
  Pick<TripPhoto, 'takenOn' | 'takenTime' | 'dateSetManually' | 'note'> {
  if (!note) return {};
  const fields: Pick<TripPhoto, 'takenOn' | 'takenTime' | 'dateSetManually' | 'note'> = {};
  if (note.takenOn) fields.takenOn = note.takenOn;
  if (note.takenTime) fields.takenTime = note.takenTime;
  if (note.dateSetManually) fields.dateSetManually = true;
  const mapped: TripPhotoNote = { captionVersion: note.captionVersion, dateVersion: note.dateVersion,
    canEditCaption: note.canEditCaption, canClearCaption: note.canClearCaption };
  if (note.caption) {
    mapped.caption = note.caption;
    if (note.captionMemberId) mapped.captionMemberId = note.captionMemberId;
    if (note.captionMemberName) mapped.captionMemberName = note.captionMemberName;
    mapped.captionMemberActive = note.captionMemberActive;
  }
  fields.note = mapped;
  return fields;
}

const NOTE_FIELDS = ['takenOn', 'takenTime', 'dateSetManually', 'note'] as const;

/** 서버 사진 기록에 메모 값을 덮는다(서버가 옛것이면 이 폰에 있던 값 유지). */
export function withServerNoteFields(photo: TripPhoto, fields: Pick<TripPhoto, 'takenOn' | 'takenTime' | 'dateSetManually' | 'note'>): TripPhoto {
  const next = { ...photo };
  for (const key of NOTE_FIELDS) delete next[key];
  return { ...next, ...fields };
}

/**
 * 서버 새로 읽기와 내 저장 대기 맞추기(mergeRemoteTripSyncSnapshot·공유 직후 덮어쓰기).
 * remote = 서버 값이 든 사진, local = 이 폰 사진. supported=false(옛 서버)면 이 폰의 메모 값을 그대로 둔다.
 * 서버가 이미 내 글/날짜와 같으면 대기를 지우고(응답을 못 받은 재전송 = 성공), 버전이 바뀌었으면 conflict로 표시.
 */
export function reconcilePhotoNote(remote: TripPhoto, local: TripPhoto | undefined, supported: boolean): TripPhoto {
  if (!local) return remote;
  let next = remote;
  if (!supported) {
    next = { ...remote };
    for (const key of NOTE_FIELDS) {
      if (local[key] !== undefined) (next as Record<string, unknown>)[key] = local[key];
      else delete next[key];
    }
  }
  if (local.fileDateRead) next = { ...next, fileDateRead: true };
  const pending = local.pendingNote;
  if (!pending) {
    if (!next.pendingNote) return next;
    const { pendingNote: _drop, ...rest } = next;
    return rest;
  }
  if (!supported) return withPending(next, pending);
  const kept: TripPhotoPendingNote = {};
  if (pending.caption) {
    const serverText = next.note?.caption || null;
    const serverVersion = next.note?.captionVersion ?? 0;
    if (serverText !== pending.caption.text) {
      kept.caption = serverVersion === pending.caption.baseVersion
        ? { text: pending.caption.text, baseVersion: pending.caption.baseVersion, updatedAt: pending.caption.updatedAt }
        : { ...pending.caption, conflict: true };
    }
  }
  if (pending.date) {
    const serverSame = next.dateSetManually === true && (next.takenOn ?? null) === pending.date.takenOn;
    if (!serverSame) {
      kept.date = (next.note?.dateVersion ?? 0) === pending.date.baseVersion
        ? { takenOn: pending.date.takenOn, baseVersion: pending.date.baseVersion }
        : { ...pending.date, conflict: true };
    }
  }
  if (pending.fileDate && !next.takenOn && !next.dateSetManually) kept.fileDate = pending.fileDate;
  return withPending(next, kept);
}

/**
 * 공유 직후 덮어쓰기: 서버가 돌려준 사진 기록(entity)에 이 폰의 날짜·한마디를 남긴다.
 * 공유 전 사진의 날짜·글은 저장 대기로 넘겨 사진을 다시 올리지 않고 따로 보낸다.
 */
export function withSharedPhotoEntity(local: TripPhoto, entity: Omit<TripPhoto, 'uri'>, uri: string): TripPhoto {
  const base: TripPhoto = { ...entity, uri };
  for (const key of NOTE_FIELDS) if (local[key] !== undefined) (base as Record<string, unknown>)[key] = local[key];
  if (local.fileDateRead) base.fileDateRead = true;
  const pending: TripPhotoPendingNote = { ...local.pendingNote };
  if (isTripPhotoDraft(local)) {
    // 기기에서 정한 날짜: 파일 날짜가 따로 없으면 사람이 정한 날짜로 보낸다.
    if (local.dateSetManually && !pending.date) pending.date = { takenOn: local.takenOn ?? null, baseVersion: 0 };
    if (!local.dateSetManually && local.takenOn && !pending.fileDate) {
      pending.fileDate = local.takenTime ? { takenOn: local.takenOn, takenTime: local.takenTime } : { takenOn: local.takenOn };
    }
    const caption = local.note?.caption;
    if (caption && !pending.caption) pending.caption = { text: caption, baseVersion: 0, updatedAt: new Date().toISOString() };
  }
  return withPending(base, pending);
}

/** 기기 전용 모임 사진(이전 대상)의 한마디·날짜를 이전 뒤 보낼 저장 대기로 바꾼다. */
export function migrationPendingNote(photo: TripPhoto): TripPhotoPendingNote | undefined {
  const pending: TripPhotoPendingNote = {};
  if (photo.dateSetManually) pending.date = { takenOn: photo.takenOn ?? null, baseVersion: 0 };
  else if (photo.takenOn) pending.fileDate = photo.takenTime ? { takenOn: photo.takenOn, takenTime: photo.takenTime } : { takenOn: photo.takenOn };
  if (photo.note?.caption) pending.caption = { text: photo.note.caption, baseVersion: 0, updatedAt: photo.addedAt };
  return pending.caption || pending.date || pending.fileDate ? pending : undefined;
}

/** 기록 이전 뒤 못 보낸 한마디·날짜 한 장(새 모임 = 서버 ID). 이전 작업(LocalMigrationJob)에 보관한다(261223_60b-5) */
export type MigratedPhotoNote = { groupDbId: string; tripId: string; photoId: string; pendingNote: TripPhotoPendingNote };

/**
 * 여행 스냅샷을 받은 순간, 보관한 것 중 이 여행 것을 새 사진의 저장 대기(pendingNote)로 옮긴다.
 * 사진에 이미 대기가 있으면 겹치지 않는 칸(한마디 / 날짜)만 합치고, 겹치는 칸은 덮지 않고 rest에 남긴다
 * → 그 대기가 끝난 뒤 다음 스냅샷 때 다시 옮겨 보낸다(버리지 않음). 사진이 아직 없어도 rest에 남긴다.
 */
export function attachMigratedPhotoNotes(
  photos: readonly TripPhoto[], entries: readonly MigratedPhotoNote[], groupDbId: string, tripId: string,
): { photos: TripPhoto[]; attached: number; rest: MigratedPhotoNote[] } {
  const byId = new Map(photos.map((photo) => [photo.id, photo]));
  const pendingById = new Map<string, TripPhotoPendingNote | undefined>();
  const touched = new Set<string>();
  const rest: MigratedPhotoNote[] = [];
  for (const entry of entries) {
    const photo = entry.groupDbId === groupDbId && entry.tripId === tripId ? byId.get(entry.photoId) : undefined;
    if (!photo?.storageKey) { rest.push(entry); continue; }
    const current = pendingById.has(photo.id) ? pendingById.get(photo.id) : photo.pendingNote;
    const merged: TripPhotoPendingNote = { ...current };
    const left: TripPhotoPendingNote = {};
    const incoming = entry.pendingNote;
    if (incoming.caption) {
      if (merged.caption) left.caption = incoming.caption; else merged.caption = incoming.caption;
    }
    // 날짜는 사람이 정한 날짜(date)와 파일 날짜(fileDate)가 한 칸이다.
    const dateTaken = Boolean(merged.date || merged.fileDate);
    if (incoming.date) { if (dateTaken) left.date = incoming.date; else merged.date = incoming.date; }
    if (incoming.fileDate) { if (dateTaken) left.fileDate = incoming.fileDate; else merged.fileDate = incoming.fileDate; }
    if (left.caption || left.date || left.fileDate) rest.push({ ...entry, pendingNote: left });
    if (merged.caption !== current?.caption || merged.date !== current?.date || merged.fileDate !== current?.fileDate) {
      pendingById.set(photo.id, merged);
      touched.add(photo.id);
    }
  }
  const next = photos.map((photo) => touched.has(photo.id) ? { ...photo, pendingNote: pendingById.get(photo.id) } : photo);
  return { photos: next, attached: touched.size, rest };
}

// --- 4단계: 이미 있는 사진의 찍은 날 다시 읽기 ---

/** 앱 폴더 파일에서 찍은 날을 다시 읽어 볼 사진: 파일이 있고, 아직 안 읽었고, 날짜·사람이 정한 날짜·대기가 없는 것. */
export function needsFileDateRead(photo: TripPhoto): boolean {
  return Boolean(photo.uri) && !photo.fileDateRead && !photo.dateSetManually && !photo.takenOn
    && !photo.pendingNote?.date && !photo.pendingNote?.fileDate;
}

/**
 * 다시 읽은 결과 넣기. 읽기 실패·날짜 없음도 fileDateRead로 표시해 다시 읽지 않는다.
 * 공유 사진은 fileDate 대기가 생기고 sendPendingPhotoNote가 date.file로 보낸다(올린 사람이 아니면 서버가 거절 → 버림).
 */
export function withReadFileDate(photo: TripPhoto, takenAt: { takenOn: string; takenTime?: string } | undefined, groupShared: boolean): TripPhoto {
  if (!needsFileDateRead(photo)) return photo;
  return { ...withFileTakenAt(photo, takenAt, groupShared), fileDateRead: true };
}
