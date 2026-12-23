import type { Group, Trip, TripPhoto } from './models';
import type { MigratedPhotoNote } from './photoNote';

export type OwnerChoice = { memberId: string } | { newName: string };
type MigrationPhoto = Pick<TripPhoto, 'id' | 'addedAt' | 'latitude' | 'longitude'>;
type MigrationTrip = Omit<Trip, 'photos'> & { photos: MigrationPhoto[] };
export type MigrationGroup = Omit<Group, 'trips'> & { ownerMemberId: string; trips: MigrationTrip[] };
export type PhotoProgress = Record<string, { status: 'uploaded'; storageKey: string } | { status: 'failed' }>;
export type LocalMigrationJob = {
  userId: string;
  requestId: string;
  includePhotos: boolean;
  includeLocation: boolean;
  groups: MigrationGroup[];
  photoProgress: PhotoProgress;
  complete: boolean;
  /** 261223_60b-5: 끝난 뒤 아직 못 보낸 사진 한마디·날짜. 여행 스냅샷을 받으면 새 사진의 저장 대기로 옮기고 여기서 뺀다 */
  unsentPhotoNotes?: MigratedPhotoNote[];
};

export function previewLocalMigration(groups: Group[]) {
  const trips = groups.flatMap((group) => group.trips);
  return {
    groups: groups.length,
    trips: trips.length,
    expenses: trips.reduce((total, trip) => total + trip.expenses.length, 0),
    photos: trips.reduce((total, trip) => total + (trip.photos?.length ?? 0), 0),
    ended: trips.filter((trip) => trip.endedAt || trip.settledAt).length,
    settled: trips.filter((trip) => trip.settledAt).length,
  };
}

const validId = /^[A-Za-z0-9_-]{1,128}$/;
function checkIds(items: { id: string }[]) {
  if (items.some(({ id }) => !validId.test(id)) || new Set(items.map(({ id }) => id)).size !== items.length) {
    throw new Error('기존 기록에 잘못되었거나 중복된 식별자가 있습니다.');
  }
}

function checkText(value: string, max: number) {
  if (!value.trim() || Array.from(value.trim()).length > max) {
    throw new Error('모임, 멤버 또는 지출 이름의 길이를 확인해 주세요.');
  }
}

function checkDate(value: string | undefined) {
  if (value !== undefined && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(value)
    || !Number.isFinite(Date.parse(value)))) {
    throw new Error('기존 기록의 날짜 형식이 올바르지 않습니다.');
  }
}

export function buildLocalMigration(
  groups: Group[], choices: ReadonlyMap<string, OwnerChoice>, includePhotos: boolean, includeLocation: boolean,
): MigrationGroup[] {
  checkIds(groups);
  return groups.map((group) => {
    checkText(group.name, 120);
    checkIds(group.members);
    checkIds(group.trips);
    const members = group.members.map(({ id, name }) => {
      checkText(name, 120);
      return { id, name };
    });
    const choice = choices.get(group.id);
    if (!choice) throw new Error('모임마다 본인 항목을 선택해 주세요.');
    let ownerMemberId: string;
    if ('memberId' in choice) {
      ownerMemberId = choice.memberId;
      if (!members.some(({ id }) => id === ownerMemberId)) throw new Error('선택한 본인 항목을 찾을 수 없습니다.');
    } else {
      const name = choice.newName.trim();
      checkText(name, 120);
      if (members.some((member) => member.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
        throw new Error('기존 멤버와 구분할 수 있는 새 본인 이름을 입력해 주세요.');
      }
      let suffix = 0;
      do { ownerMemberId = 'migration-owner-' + suffix++; } while (members.some((member) => member.id === ownerMemberId));
      members.push({ id: ownerMemberId, name });
    }

    const memberIds = new Set(group.members.map(({ id }) => id));
    const trips = group.trips.map((trip) => {
      if (!memberIds.has(trip.treasurerId)) throw new Error('기존 여행의 총무를 찾을 수 없습니다.');
      checkDate(trip.startedAt);
      checkDate(trip.endedAt);
      checkDate(trip.settledAt);
      checkIds(trip.expenses);
      checkIds(trip.photos ?? []);
      if (trip.coverPhotoId && !trip.photos?.some(({ id }) => id === trip.coverPhotoId)) {
        throw new Error('기존 여행의 대표 사진을 찾을 수 없습니다.');
      }
      const expenses = trip.expenses.map(({ id, title, amount, payerId, participantIds }) => {
        checkText(title, 160);
        if (!Number.isSafeInteger(amount) || amount < 1 || !memberIds.has(payerId) || participantIds.length === 0
          || participantIds.some((id) => !memberIds.has(id)) || new Set(participantIds).size !== participantIds.length) {
          throw new Error('기존 지출의 금액, 결제자 또는 분담자 정보를 확인할 수 없습니다.');
        }
        return { id, title, amount, payerId, participantIds };
      });
      const photos = includePhotos ? (trip.photos ?? []).map(({ id, addedAt, latitude, longitude }) => {
        checkDate(addedAt);
        const coordinates = includeLocation && latitude !== undefined && longitude !== undefined
          && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : {};
        return { id, addedAt, ...coordinates };
      }) : [];
      const { id, name, destination, detailAddress, dateRange, treasurerId, startedAt, endedAt, settledAt, coverPhotoId } = trip;
      return {
        id, name, destination, detailAddress, dateRange, treasurerId, startedAt, endedAt, settledAt, expenses, photos,
        ...(includePhotos && coverPhotoId ? { coverPhotoId } : {}),
      };
    });
    return { id: group.id, name: group.name, members, ownerMemberId, trips };
  });
}

export function localMigrationPhotos(job: LocalMigrationJob) {
  return job.groups.flatMap((group) => group.trips.flatMap((trip) => trip.photos.map((photo) => ({
    groupId: group.id, tripId: trip.id, photoId: photo.id, key: [group.id, trip.id, photo.id].join('/'),
  }))));
}

export async function uploadMissingMigrationPhotos(
  job: LocalMigrationJob, storagePaths: Record<string, string>, storedPaths: readonly string[],
  upload: (photo: ReturnType<typeof localMigrationPhotos>[number], path: string) => Promise<void>,
  persist: (job: LocalMigrationJob) => Promise<void>,
  assertActive: () => void,
): Promise<LocalMigrationJob> {
  const stored = new Set(storedPaths);
  for (const photo of localMigrationPhotos(job)) {
    assertActive();
    const storageKey = storagePaths[photo.key];
    if (!storageKey) throw new Error('서버의 사진 식별자 대응을 확인할 수 없습니다.');
    let status: PhotoProgress[string];
    try {
      if (!stored.has(storageKey)) await upload(photo, storageKey);
      status = { status: 'uploaded', storageKey };
    } catch {
      status = { status: 'failed' };
    }
    assertActive();
    job = { ...job, photoProgress: { ...job.photoProgress, [photo.key]: status } };
    await persist(job);
  }
  return job;
}

function invalidPhoto(): never {
  throw new Error('사진 형식을 확인할 수 없습니다.');
}

function joinBytes(parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let position = 0;
  for (const part of parts) {
    result.set(part, position);
    position += part.length;
  }
  return result;
}

function stripJpegMetadata(bytes: Uint8Array): Uint8Array {
  const parts = [bytes.subarray(0, 2)];
  let offset = 2;
  let scan = false;
  while (offset < bytes.length) {
    const start = offset;
    if (scan) {
      while (offset + 1 < bytes.length) {
        if (bytes[offset++] !== 0xff) continue;
        const marker = bytes[offset];
        if (marker === 0 || (marker >= 0xd0 && marker <= 0xd7)) { offset++; continue; }
        offset--;
        break;
      }
      parts.push(bytes.subarray(start, offset));
      scan = false;
      continue;
    }
    if (bytes[offset++] !== 0xff) invalidPhoto();
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xd9) return joinBytes([...parts, bytes.subarray(start, offset)]);
    if (marker < 0xc0 || marker === 0xd8 || offset + 2 > bytes.length) invalidPhoto();
    const length = bytes[offset] * 256 + bytes[offset + 1];
    const end = offset + length;
    if (length < 2 || end > bytes.length) invalidPhoto();
    if (!(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe) parts.push(bytes.subarray(start, end));
    scan = marker === 0xda;
    offset = end;
  }
  return invalidPhoto();
}

function fourCC(bytes: Uint8Array, position: number): string {
  return String.fromCharCode(...bytes.subarray(position, position + 4));
}

function stripPngMetadata(bytes: Uint8Array): Uint8Array {
  const parts = [bytes.subarray(0, 8)];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'acTL', 'fcTL', 'fdAT']);
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const type = fourCC(bytes, offset + 4);
    const end = offset + 12 + view.getUint32(offset);
    if (end > bytes.length) invalidPhoto();
    if (kept.has(type)) parts.push(bytes.subarray(offset, end));
    if (type === 'IEND') return joinBytes(parts);
    offset = end;
  }
  return invalidPhoto();
}

function stripWebpMetadata(bytes: Uint8Array): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts: Uint8Array[] = [bytes.slice(0, 12)];
  const limit = view.getUint32(4, true) + 8;
  if (limit > bytes.length || limit < 20) invalidPhoto();
  const kept = new Set(['ALPH', 'VP8 ', 'VP8L', 'ANIM']);
  const readChunk = (offset: number, end: number) => {
    if (offset + 8 > end) return invalidPhoto();
    const size = view.getUint32(offset + 4, true);
    const next = offset + 8 + size + (size % 2);
    if (next > end) invalidPhoto();
    return { name: fourCC(bytes, offset), size, next };
  };
  for (let offset = 12; offset < limit;) {
    const { name, size, next } = readChunk(offset, limit);
    if (kept.has(name)) parts.push(bytes.subarray(offset, next));
    if (name === 'ANMF') {
      if (size < 16) invalidPhoto();
      const end = offset + 8 + size;
      for (let frameOffset = offset + 24; frameOffset < end;) {
        const frame = readChunk(frameOffset, end);
        if (!['ALPH', 'VP8 ', 'VP8L'].includes(frame.name)) invalidPhoto();
        frameOffset = frame.next;
      }
      parts.push(bytes.subarray(offset, next));
    }
    if (name === 'VP8X') {
      if (size !== 10) invalidPhoto();
      const header = bytes.slice(offset, next);
      header[8] &= ~(0x20 | 0x08 | 0x04);
      parts.push(header);
    }
    offset = next;
  }
  if (parts.length < 2) invalidPhoto();
  const result = joinBytes(parts);
  new DataView(result.buffer).setUint32(4, result.length - 8, true);
  return result;
}

export function migrationPhotoMimeType(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value)) return 'image/png';
  if (fourCC(bytes, 0) === 'RIFF' && fourCC(bytes, 8) === 'WEBP') return 'image/webp';
  if (fourCC(bytes, 4) === 'ftyp') {
    const brand = fourCC(bytes, 8);
    if (['heic', 'heix', 'hevc', 'hevx'].includes(brand)) return 'image/heic';
    if (['mif1', 'msf1'].includes(brand)) return 'image/heif';
  }
  return null;
}

export function prepareMigrationPhotoBytes(bytes: Uint8Array, includeLocation: boolean) {
  const mimeType = migrationPhotoMimeType(bytes);
  if (!mimeType) return invalidPhoto();
  if (includeLocation) return { mimeType, bytes };
  if (mimeType === 'image/jpeg') return { mimeType, bytes: stripJpegMetadata(bytes) };
  if (mimeType === 'image/png') return { mimeType, bytes: stripPngMetadata(bytes) };
  if (mimeType === 'image/webp') return { mimeType, bytes: stripWebpMetadata(bytes) };
  throw new Error('HEIC·HEIF 사진은 위치 정보 포함을 선택해야 업로드할 수 있습니다.');
}
