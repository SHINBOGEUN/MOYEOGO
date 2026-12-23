// 4단계(261223_59b): 앱 폴더에 남은 사진 파일 앞부분에서 찍은 날 다시 읽기. 새 패키지 없이 JPEG EXIF만.
// HEIC·PNG 등은 읽지 않는다(날짜 모름 그대로, 사람이 정함).
import { File } from 'expo-file-system';
import type { TripPhoto } from '../domain/models';
import { readJpegExifTakenAt, type PhotoTakenAt } from '../domain/photoDate';
import { needsFileDateRead, withReadFileDate } from '../domain/photoNote';

const EXIF_HEAD_BYTES = 128 * 1024;

export function readStoredPhotoTakenAt(uri: string): PhotoTakenAt | undefined {
  try {
    const file = new File(uri);
    if (!file.exists || file.size < 4) return undefined;
    const handle = file.open();
    try {
      return readJpegExifTakenAt(handle.readBytesSync(Math.min(EXIF_HEAD_BYTES, file.size)));
    } finally {
      handle.close();
    }
  } catch {
    return undefined;
  }
}

/** 여행 사진 목록에서 읽을 것만 읽어 바뀐 목록을 돌려준다(바뀐 게 없으면 같은 배열). */
export function backfillPhotoTakenDates(photos: TripPhoto[], groupShared: boolean, limit = 50): TripPhoto[] {
  let changed = false;
  let budget = limit;
  const next = photos.map((photo) => {
    if (budget <= 0 || !needsFileDateRead(photo)) return photo;
    budget -= 1;
    changed = true;
    return withReadFileDate(photo, readStoredPhotoTakenAt(photo.uri), groupShared);
  });
  return changed ? next : photos;
}
