import Storage from 'expo-sqlite/kv-store';
import type { Expense, Member } from '../domain/settlement';
import type { Group, Trip, TripExpenseDraft, TripPhoto, TripPhotoNote, TripPhotoPendingNote } from '../domain/models';
import type { LocalMigrationJob } from '../domain/localDataMigration';

const LEGACY_STORAGE_KEY = 'moyeogo:groups:snapshot:v1';
const LEGACY_BACKUP_KEY = `${LEGACY_STORAGE_KEY}:migration-backup`;
const LEGACY_MIGRATION_KEY = 'moyeogo:groups:local-migration:v1';
const ACCOUNT_STORAGE_KEY_PREFIX = 'moyeogo:groups:user:';
const SCHEMA_VERSION = 1;

export interface GroupStore {
  loadAll(): Promise<Group[]>;
  saveAll(groups: Group[]): Promise<void>;
  loadDeletedGroupIds(): Promise<string[]>;
  saveDeletedGroupIds(ids: string[]): Promise<void>;
}

type StoredSnapshot = {
  schemaVersion: number;
  groups: Group[];
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMember(value: unknown): value is Member {
  return isObject(value) && typeof value.id === 'string' && typeof value.name === 'string';
}

function isExpense(value: unknown): value is Expense {
  return isObject(value)
    && typeof value.id === 'string'
    && typeof value.title === 'string'
    && typeof value.amount === 'number'
    && Number.isSafeInteger(value.amount)
    && typeof value.payerId === 'string'
    && Array.isArray(value.participantIds)
    && value.participantIds.every((id) => typeof id === 'string');
}

function isTripPhoto(value: unknown): value is TripPhoto {
  return isObject(value)
    && typeof value.id === 'string'
    && typeof value.uri === 'string'
    && typeof value.addedAt === 'string'
    && (value.latitude === undefined || (typeof value.latitude === 'number' && Number.isFinite(value.latitude)))
    && (value.longitude === undefined || (typeof value.longitude === 'number' && Number.isFinite(value.longitude)))
    && (value.takenOn === undefined || isPhotoDate(value.takenOn))
    && (value.takenTime === undefined || isPhotoTime(value.takenTime))
    && (value.dateSetManually === undefined || typeof value.dateSetManually === 'boolean')
    && (value.fileDateRead === undefined || value.fileDateRead === true)
    && (value.note === undefined || isTripPhotoNote(value.note))
    && (value.pendingNote === undefined || isTripPhotoPendingNote(value.pendingNote));
}

// photoDate.isPhotoDate/isPhotoTime와 같은 모양 검사(이 파일은 다른 런타임 import 없이 시험에서 읽힌다).
const isPhotoDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
const isPhotoTime = (value: unknown) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(value);
const isOptionalString = (value: unknown) => value === undefined || typeof value === 'string';
const isOptionalBoolean = (value: unknown) => value === undefined || typeof value === 'boolean';
const isVersion = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function isTripPhotoNote(value: unknown): value is TripPhotoNote {
  return isObject(value)
    && isVersion(value.captionVersion) && isVersion(value.dateVersion)
    && isOptionalString(value.caption) && isOptionalString(value.captionMemberId) && isOptionalString(value.captionMemberName)
    && isOptionalBoolean(value.captionMemberActive) && isOptionalBoolean(value.canEditCaption) && isOptionalBoolean(value.canClearCaption);
}

function isTripPhotoPendingNote(value: unknown): value is TripPhotoPendingNote {
  if (!isObject(value)) return false;
  const { caption, date, fileDate } = value;
  return (caption === undefined || (isObject(caption) && (caption.text === null || typeof caption.text === 'string')
      && isVersion(caption.baseVersion) && typeof caption.updatedAt === 'string' && (caption.conflict === undefined || caption.conflict === true)))
    && (date === undefined || (isObject(date) && (date.takenOn === null || isPhotoDate(date.takenOn))
      && isVersion(date.baseVersion) && (date.conflict === undefined || date.conflict === true)))
    && (fileDate === undefined || (isObject(fileDate) && isPhotoDate(fileDate.takenOn)
      && (fileDate.takenTime === undefined || isPhotoTime(fileDate.takenTime))));
}

function isExpenseDraft(value: unknown): value is TripExpenseDraft {
  return isObject(value) && isExpense(value.expense)
    && (value.legacy === undefined || value.legacy === true)
    && (value.submission === undefined || (isObject(value.submission)
      && typeof value.submission.commandId === 'string' && typeof value.submission.safeToResend === 'boolean'));
}

function isTrip(value: unknown): value is Trip {
  return isObject(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && typeof value.destination === 'string'
    && typeof value.detailAddress === 'string'
    && typeof value.dateRange === 'string'
    && typeof value.treasurerId === 'string'
    && (value.startedAt === undefined || typeof value.startedAt === 'string')
    && (value.endedAt === undefined || typeof value.endedAt === 'string')
    && (value.photos === undefined || (Array.isArray(value.photos) && value.photos.every(isTripPhoto)))
    && (value.coverPhotoId === undefined || typeof value.coverPhotoId === 'string')
    && (value.settledAt === undefined || typeof value.settledAt === 'string')
    && (value.photoNotesSupported === undefined || typeof value.photoNotesSupported === 'boolean')
    && (value.canEditPhotoDates === undefined || typeof value.canEditPhotoDates === 'boolean')
    && (value.expenseDrafts === undefined || (Array.isArray(value.expenseDrafts) && value.expenseDrafts.every(isExpenseDraft)))
    && Array.isArray(value.expenses)
    && value.expenses.every(isExpense);
}

function isGroup(value: unknown): value is Group {
  return isObject(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && (value.sharedDbId === undefined || typeof value.sharedDbId === 'string')
    && (value.ownerMemberId === undefined || typeof value.ownerMemberId === 'string')
    && Array.isArray(value.members)
    && value.members.every(isMember)
    && Array.isArray(value.trips)
    && value.trips.every(isTrip);
}

function parseSnapshot(raw: string): Group[] {
  const parsed: unknown = JSON.parse(raw);
  if (!isObject(parsed) || parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.groups) || !parsed.groups.every(isGroup)) {
    throw new Error('저장 데이터의 형식이 올바르지 않습니다.');
  }
  return parsed.groups;
}

let pendingWrite: Promise<void> = Promise.resolve();

function createGroupStore(storageKey: string): GroupStore {
  const deletedGroupIdsKey = `${storageKey}:deleted-ids:v1`;
  return {
    async loadAll() {
      const raw = await Storage.getItem(storageKey);
      if (raw === null) return [];
      return parseSnapshot(raw);
    },

    saveAll(groups) {
      const snapshot: StoredSnapshot = { schemaVersion: SCHEMA_VERSION, groups };
      const serialized = JSON.stringify(snapshot);
      const nextWrite = pendingWrite.catch(() => undefined).then(() => Storage.setItem(storageKey, serialized));
      pendingWrite = nextWrite;
      return nextWrite;
    },

    async loadDeletedGroupIds() {
      const raw = await Storage.getItem(deletedGroupIdsKey);
      if (raw === null) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.every((id) => typeof id === 'string')) {
        throw new Error('삭제한 모임 목록을 읽을 수 없습니다.');
      }
      return parsed;
    },

    async saveDeletedGroupIds(ids) {
      await Storage.setItem(deletedGroupIdsKey, JSON.stringify([...new Set(ids)]));
    },
  };
}

/** Pre-account data is kept intact and is never implicitly assigned to a newly signed-in user. */
export const localGroupStore: GroupStore = createGroupStore(LEGACY_STORAGE_KEY);

/** Serialize backup creation with legacy saves and keep the original bytes, even if parsing fails. */
export async function loadLegacyMigrationSnapshot(): Promise<Group[]> {
  const read = pendingWrite.catch(() => undefined).then(async () => {
    const backup = await Storage.getItem(LEGACY_BACKUP_KEY);
    if (backup !== null) return parseSnapshot(backup);
    const raw = await Storage.getItem(LEGACY_STORAGE_KEY);
    if (raw === null) return [];
    await Storage.setItem(LEGACY_BACKUP_KEY, raw);
    return parseSnapshot(raw);
  });
  pendingWrite = read.then(() => undefined, () => undefined);
  return read;
}

export async function loadLocalMigrationJob(): Promise<LocalMigrationJob | null> {
  const raw = await Storage.getItem(LEGACY_MIGRATION_KEY);
  if (raw === null) return null;
  const job: unknown = JSON.parse(raw);
  if (!isObject(job) || typeof job.userId !== 'string' || typeof job.requestId !== 'string'
    || !Array.isArray(job.groups) || !isObject(job.photoProgress)
    || !job.groups.every((group) => isObject(group) && typeof group.id === 'string'
      && typeof group.name === 'string' && typeof group.ownerMemberId === 'string'
      && Array.isArray(group.members) && group.members.every(isMember)
      && Array.isArray(group.trips) && group.trips.every((trip: unknown) => isObject(trip)
        && Array.isArray(trip.photos) && trip.photos.every((photo: unknown) => isObject(photo) && typeof photo.id === 'string')))
    || !Object.values(job.photoProgress).every((photo) => isObject(photo)
      && (photo.status === 'failed' || (photo.status === 'uploaded' && typeof photo.storageKey === 'string')))
    || typeof job.includePhotos !== 'boolean' || typeof job.includeLocation !== 'boolean'
    || typeof job.complete !== 'boolean') {
    throw new Error('기기에 저장된 이전 상태를 읽을 수 없습니다.');
  }
  // 60b-5: 못 보낸 사진 한마디·날짜 목록은 모양이 틀린 항목만 버린다(이전 상태 자체는 그대로 읽음)
  if ('unsentPhotoNotes' in job) {
    const notes = Array.isArray(job.unsentPhotoNotes) ? job.unsentPhotoNotes.filter((entry: unknown) => isObject(entry)
      && typeof entry.groupDbId === 'string' && typeof entry.tripId === 'string' && typeof entry.photoId === 'string' && isObject(entry.pendingNote)) : [];
    if (notes.length) job.unsentPhotoNotes = notes; else delete job.unsentPhotoNotes;
  }
  return job as LocalMigrationJob;
}

/** One explicit owner account claims this device's preserved snapshot. */
export function saveLocalMigrationJob(job: LocalMigrationJob): Promise<void> {
  const write = pendingWrite.catch(() => undefined).then(async () => {
    const previous = await loadLocalMigrationJob();
    if (previous && (previous.userId !== job.userId || previous.requestId !== job.requestId)) {
      throw new Error('이 기기 기록에는 이미 시작한 이전 작업이 있습니다.');
    }
    if (previous && (previous.includePhotos !== job.includePhotos || previous.includeLocation !== job.includeLocation
      || JSON.stringify(previous.groups) !== JSON.stringify(job.groups) || (previous.complete && !job.complete))) {
      throw new Error('이미 시작한 이전의 범위나 완료 상태를 변경할 수 없습니다.');
    }
    await Storage.setItem(LEGACY_MIGRATION_KEY, JSON.stringify(job));
  });
  pendingWrite = write;
  return write;
}

/** Each Supabase user gets a separate local dataset on this device. */
export function createAccountGroupStore(userId: string): GroupStore {
  const normalizedUserId = userId.trim();
  if (!normalizedUserId) throw new Error('로그인한 계정 ID가 필요합니다.');
  return createGroupStore(`${ACCOUNT_STORAGE_KEY_PREFIX}${encodeURIComponent(normalizedUserId)}:snapshot:v1`);
}
