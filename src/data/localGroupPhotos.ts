import type { Group, Trip, TripPhoto } from '../domain/models';
import { reconcilePhotoNote } from '../domain/photoNote.ts';

export function isTripPhotoDraft(photo: TripPhoto) {
  return photo.version === undefined && !photo.storageKey && Boolean(photo.uri);
}

export function isSameSharedPhoto(local: TripPhoto, remote: Omit<TripPhoto, 'uri'>) {
  return Boolean(remote.storageKey && local.storageKey === remote.storageKey && local.version === remote.version);
}

export async function submitTripPhotoBatch<T>(photos: readonly T[], submit: (photo: T) => Promise<void>) {
  const failures: unknown[] = [];
  for (const photo of photos) {
    try {
      await submit(photo);
    } catch (error) {
      failures.push(error);
    }
  }
  return { shared: photos.length - failures.length, failures };
}

export function appendTripPhotos(current: TripPhoto[], added: TripPhoto[]) {
  return [...current, ...added];
}

export class TripPhotoBatchError extends Error {
  readonly cleanupFailures: number;

  constructor(cleanupFailures: number) {
    super('Trip photo batch copy failed');
    this.name = 'TripPhotoBatchError';
    this.cleanupFailures = cleanupFailures;
  }
}

export async function copyTripPhotoBatch<T>(
  items: readonly T[],
  copyItem: (item: T) => Promise<{ value: TripPhoto; uri: string }>,
  deleteFile: (uri: string) => void | Promise<void>,
): Promise<TripPhoto[]> {
  const createdUris: string[] = [];
  const copied: TripPhoto[] = [];

  try {
    for (const item of items) {
      const result = await copyItem(item);
      createdUris.push(result.uri);
      copied.push(result.value);
    }
    return copied;
  } catch (error) {
    const cleanup = await Promise.allSettled(createdUris.map(async (uri) => deleteFile(uri)));
    const partialFailure = error instanceof TripPhotoBatchError ? error.cleanupFailures : 0;
    throw new TripPhotoBatchError(partialFailure + cleanup.filter((result) => result.status === 'rejected').length);
  }
}

export function removeTripPhoto(current: TripPhoto[], photoId: string) {
  return current.filter((photo) => photo.id !== photoId);
}

/** Preserve device paths for matching photos and append unsent drafts. */
export function preserveLocalGroupPhotoUris(remoteGroups: Group[], localGroups: Group[]): Group[] {
  const localByGroupId = new Map(localGroups.map((group) => [group.id, group]));
  return remoteGroups.map((remoteGroup) => {
    const localGroup = localByGroupId.get(remoteGroup.id);
    if (!localGroup) return remoteGroup;
    const localTrips = new Map(localGroup.trips.map((trip) => [trip.id, trip]));
    return {
      ...remoteGroup,
      trips: remoteGroup.trips.map((remoteTrip) => preserveTripPhotoUris(remoteTrip, localTrips.get(remoteTrip.id))),
    };
  });
}

function preserveTripPhotoUris(remoteTrip: Trip, localTrip?: Trip): Trip {
  if (!localTrip || !localTrip.photos?.length) return remoteTrip;
  const localPhotos = new Map(localTrip.photos.map((photo) => [photo.id, photo]));
  const remotePhotos = remoteTrip.photos ?? [];
  const remotePhotoIds = new Set(remotePhotos.map((photo) => photo.id));
  const photos = [
    ...remotePhotos.map((photo) => {
      const localPhoto = localPhotos.get(photo.id);
      const withUri = localPhoto?.uri && (isSameSharedPhoto(localPhoto, photo) ||
        (!photo.storageKey && isTripPhotoDraft(localPhoto))) ? { ...photo, uri: localPhoto.uri } : photo;
      // 모임 전체 기록에는 한마디·날짜가 없다: 이 폰의 값과 저장 대기를 그대로 둔다(정규화 스냅샷이 나중에 맞춤).
      return localPhoto ? reconcilePhotoNote(withUri, localPhoto, false) : withUri;
    }),
    ...localTrip.photos.filter((photo) => isTripPhotoDraft(photo) && !remotePhotoIds.has(photo.id)),
  ];
  return { ...remoteTrip, photos, coverPhotoId: photos.some((photo) => photo.id === remoteTrip.coverPhotoId)
    ? remoteTrip.coverPhotoId : undefined };
}
