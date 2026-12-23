import type { SupabaseClient } from '@supabase/supabase-js';
import { File, Paths } from 'expo-file-system';
import {
  buildLocalMigration, localMigrationPhotos, migrationPhotoMimeType, prepareMigrationPhotoBytes, uploadMissingMigrationPhotos,
  type LocalMigrationJob, type OwnerChoice,
} from '../domain/localDataMigration';
import type { Group, TripPhoto } from '../domain/models';
import { saveLocalMigrationJob } from './groupStore';
import { createIdempotencyKey, uploadRemoteTripPhotoObject } from './remoteTripSync';
import { planMigratedPhotoNotes, sendMigratedPhotoNotes, type MigratedPhotoNote } from './photoNoteSync';

function legacyPhotoFile(photo: TripPhoto): File {
  if (photo.uri.startsWith('file://')) {
    const file = new File(photo.uri);
    if (file.exists) return file;
    // iOS can change the document directory's absolute path after an app update.
    const relative = photo.uri.match(/\/moyeogo-trip-photos\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_.-]+)$/);
    if (relative && relative[2] !== '.' && relative[2] !== '..') {
      return new File(Paths.document, 'moyeogo-trip-photos', relative[1], relative[2]);
    }
  }
  throw new Error('기기에 보존된 사진 파일을 찾을 수 없습니다.');
}

function photosBySource(groups: Group[]) {
  return new Map(groups.flatMap((group) => group.trips.flatMap((trip) =>
    (trip.photos ?? []).map((photo) => [[group.id, trip.id, photo.id].join('/'), photo] as const))));
}

export async function createLocalMigrationJob(
  userId: string, groups: Group[], choices: ReadonlyMap<string, OwnerChoice>, includePhotos: boolean, includeLocation: boolean,
): Promise<LocalMigrationJob> {
  const job: LocalMigrationJob = {
    userId, requestId: createIdempotencyKey(), includePhotos, includeLocation: includePhotos && includeLocation,
    groups: buildLocalMigration(groups, choices, includePhotos, includePhotos && includeLocation),
    photoProgress: {}, complete: false,
  };
  if (job.includePhotos) {
    for (const source of photosBySource(groups).values()) {
      let bytes: Uint8Array;
      try {
        const file = legacyPhotoFile(source);
        if (!file.exists) throw new Error('missing_photo');
        if (file.size > 20971520) {
          throw new Error('oversized_photo');
        }
        if (job.includeLocation) {
          const handle = file.open();
          try { bytes = handle.readBytesSync(Math.min(12, file.size)); }
          finally { handle.close(); }
        } else {
          bytes = await file.bytes();
        }
      } catch (error) {
        if (error instanceof Error && error.message === 'oversized_photo') {
          throw new Error('20 MiB를 넘는 사진이 있습니다. 사진을 기기에 보관하고 다른 기록을 먼저 이전할 수 있습니다.');
        }
        throw new Error('읽을 수 없는 원본 사진이 있습니다. 원본을 확인하거나 사진을 기기에 보관하고 이전해 주세요.');
      }
      const mimeType = migrationPhotoMimeType(bytes);
      if (!mimeType) throw new Error('지원하지 않는 형식의 사진이 있습니다. 사진을 기기에 보관하고 이전해 주세요.');
      if (!job.includeLocation) {
        if (mimeType === 'image/heic' || mimeType === 'image/heif') {
          throw new Error('위치 정보 없이 올릴 수 없는 사진이 있습니다. HEIC·HEIF 사진을 포함하려면 위치 정보 포함을 선택해 주세요. 사진을 기기에만 보관할 수도 있습니다.');
        }
        // Check the full conversion before saving the job with its fixed photo scope.
        try { prepareMigrationPhotoBytes(bytes, false); }
        catch { throw new Error('위치 정보를 제거할 수 없는 사진이 있습니다. 사진을 기기에 보관하고 이전해 주세요.'); }
      }
    }
  }
  return job;
}

type MigrationStatus = {
  requestId: string;
  userId: string;
  verified: boolean;
  photoPaths: Record<string, string>;
  storedPaths: string[];
  groups?: Array<{
    sourceId: string;
    groupId: string;
    ownerMemberId: string;
    members: Array<{ sourceId: string; memberId: string; memberDbId: string }>;
    trips: Array<{
      sourceId: string; tripId: string; startedAt: string | null; endedAt: string | null; settledAt: string | null;
      expenses: Array<{ sourceId: string; expenseId: string }>;
      photos: Record<string, string>;
    }>;
  }>;
};

function verifyReceipt(job: LocalMigrationJob, status: MigrationStatus) {
  const invalid = () => { throw new Error('서버에서 이전한 기록을 검증하지 못했습니다. 기기의 원본은 보관되어 있습니다.'); };
  const isUuid = (value: string) => /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
  const storedPaths = new Set(status.storedPaths);
  if (!status.verified || !status.groups || status.groups.length !== job.groups.length
    || new Set(status.groups.map(({ groupId }) => groupId)).size !== job.groups.length
    || storedPaths.size !== localMigrationPhotos(job).length) return invalid();
  for (const group of job.groups) {
    const saved = status.groups.find(({ sourceId }) => sourceId === group.id);
    if (!saved || !isUuid(saved.groupId) || saved.ownerMemberId !== group.ownerMemberId
      || saved.members.length !== group.members.length || saved.trips.length !== group.trips.length) return invalid();
    for (const [index, member] of group.members.entries()) {
      const mapped = saved.members[index];
      if (mapped.sourceId !== member.id || mapped.memberId !== member.id || !isUuid(mapped.memberDbId)) return invalid();
    }
    for (const trip of group.trips) {
      const mapped = saved.trips.find(({ sourceId }) => sourceId === trip.id);
      if (!mapped || mapped.tripId !== trip.id || mapped.startedAt !== (trip.startedAt ?? null)
        || mapped.endedAt !== (trip.endedAt ?? null) || mapped.settledAt !== (trip.settledAt ?? null)
        || mapped.expenses.length !== trip.expenses.length || Object.keys(mapped.photos).length !== trip.photos.length) return invalid();
      for (const expense of trip.expenses) {
        if (!mapped.expenses.some(({ sourceId, expenseId }) => sourceId === expense.id && expenseId === expense.id)) return invalid();
      }
      for (const photo of trip.photos) {
        const path = [saved.groupId, trip.id, photo.id].join('/');
        if (mapped.photos[photo.id] !== path || status.photoPaths[[group.id, trip.id, photo.id].join('/')] !== path
          || !storedPaths.has(path)) return invalid();
      }
    }
  }
}

export async function runLocalMigration(
  client: SupabaseClient, job: LocalMigrationJob, originals: Group[], isActive: () => boolean,
  onProgress: (job: LocalMigrationJob) => void, refreshGroups: () => Promise<boolean>,
): Promise<{ unsentPhotoNotes: MigratedPhotoNote[] }> {
  const assertActive = () => {
    if (!isActive()) throw new Error('이전을 시작한 계정으로 다시 로그인해 주세요.');
  };
  const persist = async (updated: LocalMigrationJob) => {
    assertActive();
    await saveLocalMigrationJob(updated);
    assertActive();
    onProgress(updated);
  };
  const rpc = async (name: string, extra?: Record<string, unknown>): Promise<MigrationStatus> => {
    assertActive();
    const { data, error } = await client.rpc(name, {
      expected_user_id: job.userId, requested_id: job.requestId, ...extra,
    });
    assertActive();
    if (error?.message === 'migration_source_conflict') throw new Error('이 계정에서 이미 이전을 시작한 모임이 있습니다. 기기 원본은 보관되어 있습니다.');
    if (error || !data || data.userId !== job.userId || data.requestId !== job.requestId
      || typeof data.verified !== 'boolean' || !data.photoPaths || !Array.isArray(data.storedPaths)) {
      throw new Error('서버의 이전 상태를 확인하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.');
    }
    return data;
  };

  await persist(job);
  let status = await rpc('prepare_local_data_migration', {
    requested_groups: job.groups, include_photos: job.includePhotos, include_location: job.includeLocation,
  });
  if (!status.verified) {
    const originalsByKey = photosBySource(originals);
    job = await uploadMissingMigrationPhotos(job, status.photoPaths, status.storedPaths, async (photo, path) => {
      const original = originalsByKey.get(photo.key);
      if (!original) throw new Error('보존본에서 사진 기록을 찾을 수 없습니다.');
      const [groupDbId, tripId, photoId] = path.split('/');
      if (tripId !== photo.tripId || photoId !== photo.photoId
        || !/^[a-f0-9-]{36}$/.test(groupDbId)) throw new Error('서버의 사진 저장 경로가 올바르지 않습니다.');
      const file = legacyPhotoFile(original);
      if (!file.exists || file.size > 20971520) throw new Error('원본 파일이 없거나 파일 크기가 20 MiB를 넘습니다.');
      const { mimeType, bytes } = prepareMigrationPhotoBytes(await file.bytes(), job.includeLocation);
      assertActive();
      await uploadRemoteTripPhotoObject(client, groupDbId, tripId, { id: photoId, mimeType, bytes, sizeBytes: bytes.byteLength }, false);
    }, persist, assertActive);

    // Recover a successful Storage write even if the device missed its response.
    status = await rpc('get_local_data_migration');
    const stored = new Set(status.storedPaths);
    if (!status.verified && Object.values(status.photoPaths).some((path) => !stored.has(path))) {
      throw new Error('일부 사진을 올리지 못했습니다. 원본 파일과 연결을 확인한 뒤 다시 시도해 주세요.');
    }
    if (!status.verified) await rpc('finish_local_data_migration');
  }
  status = await rpc('get_local_data_migration');
  verifyReceipt(job, status);
  const photoProgress = Object.fromEntries(Object.entries(status.photoPaths)
    .map(([key, storageKey]) => [key, { status: 'uploaded' as const, storageKey }]));
  if (!await refreshGroups()) {
    throw new Error('서버 검증을 마쳤지만 모임 목록을 불러오지 못했습니다. 다시 시도해 주세요.');
  }
  // 이전 형식(prepare_local_data_migration)은 그대로 두고, 끝난 뒤 사진 한마디·날짜를 새 함수로 보낸다(261223_59b).
  // 이전한 사람이 새 모임의 모임장이라 모두 저장할 수 있다. 실패해도 이전은 끝난 것으로 둔다.
  // 261223_60b-5: 보낼 것을 완료와 함께 먼저 기기에 적어 두고(앱이 꺼져도 남음), 보낸 뒤 남은 것만 다시 적는다.
  // 남은 것은 여행 스냅샷을 받을 때 새 사진의 저장 대기(pendingNote)로 옮겨 다시 보낸다.
  const targets = new Map((status.groups ?? []).map(({ sourceId, groupId }) => [sourceId, groupId]));
  const planned = job.includePhotos ? planMigratedPhotoNotes(originals, targets) : [];
  const done: LocalMigrationJob = { ...job, photoProgress, complete: true, ...(planned.length ? { unsentPhotoNotes: planned } : {}) };
  await persist(done);
  if (!planned.length || !isActive()) return { unsentPhotoNotes: planned };
  const result = await sendMigratedPhotoNotes(client, planned).catch(() => undefined);
  const unsent = result?.unsent ?? planned;
  if (isActive()) await persist({ ...done, unsentPhotoNotes: unsent.length ? unsent : undefined }).catch(() => undefined);
  return { unsentPhotoNotes: unsent };
}
