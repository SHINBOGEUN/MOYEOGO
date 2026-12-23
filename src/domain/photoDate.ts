// 사진 찍은 날 읽기·날짜별 묶기·하루 3장 고르기 (작업지시 261223_59b, 설계 사진한마디_날짜별보기 3절, 구성 1절).
// 순수 함수만. React Native import 금지 — scripts/photo-date.test.mjs가 직접 읽는다.
// 시간대 변환을 하지 않는다: EXIF 글자 그대로 날짜·시각을 쓰고, 날짜 계산은 모두 UTC 달력 숫자로 한다.
import type { TripPhoto } from './models';
import { ordinalDay, parseTripDays } from './bScreens.ts';
import { effectivePhotoCaption, effectivePhotoTakenOn, effectivePhotoTakenTime } from './photoNote.ts';

export type PhotoTakenAt = { takenOn: string; takenTime?: string };

const WEEKDAY = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
const DAY_MS = 86_400_000;

/** 'YYYY-MM-DD'가 실제 달력 날짜면 UTC 밀리초, 아니면 undefined. */
export function photoDateUtc(value: string | undefined | null): number | undefined {
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1) return undefined;
  const utc = Date.UTC(year, month - 1, day);
  return new Date(utc).getUTCDate() === day ? utc : undefined;
}

export function isPhotoDate(value: unknown): value is string {
  return typeof value === 'string' && photoDateUtc(value) !== undefined;
}

export function isPhotoTime(value: unknown): value is string {
  const match = typeof value === 'string' ? /^(\d{2}):(\d{2}):(\d{2})$/.exec(value) : null;
  return Boolean(match && Number(match[1]) <= 23 && Number(match[2]) <= 59 && Number(match[3]) <= 59);
}

/**
 * EXIF 'YYYY:MM:DD HH:MM:SS'(초 뒤 소수·시간대 꼬리는 버림) → 날짜·시각. 0000 등 달력에 없는 값은 undefined.
 * 시각이 잘못되면 날짜만 쓴다.
 */
export function parseExifDateTime(value: unknown): PhotoTakenAt | undefined {
  if (typeof value !== 'string') return undefined;
  const match = /^\s*(\d{4})[:\-](\d{2})[:\-](\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?/.exec(value);
  if (!match) return undefined;
  const takenOn = `${match[1]}-${match[2]}-${match[3]}`;
  if (!isPhotoDate(takenOn)) return undefined;
  const takenTime = match[4] ? `${match[4]}:${match[5]}:${match[6]}` : undefined;
  return isPhotoTime(takenTime) ? { takenOn, takenTime } : { takenOn };
}

/**
 * expo-image-picker asset.exif → 찍은 날. DateTimeOriginal → 없으면(또는 잘못되면) DateTimeDigitized.
 * DateTime(파일 고친 날)은 쓰지 않는다. iOS는 같은 키가 맨 위에, 혹시 '{Exif}' 안에 있으면 그것도 본다.
 */
export function takenAtFromExif(exif: Record<string, unknown> | null | undefined): PhotoTakenAt | undefined {
  if (!exif || typeof exif !== 'object') return undefined;
  const nested = exif['{Exif}'];
  const inner = nested && typeof nested === 'object' && !Array.isArray(nested) ? nested as Record<string, unknown> : {};
  for (const key of ['DateTimeOriginal', 'DateTimeDigitized']) {
    const found = parseExifDateTime(exif[key]) ?? parseExifDateTime(inner[key]);
    if (found) return found;
  }
  return undefined;
}

// --- JPEG 파일 안 EXIF (4단계: 이미 앱 폴더에 있는 사진 다시 읽기) ---

const TAG_EXIF_IFD = 0x8769;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_DATETIME_DIGITIZED = 0x9004;

/**
 * JPEG 앞부분 바이트에서 찍은 날을 읽는다(새 패키지 없이). JPEG가 아니거나 EXIF가 없으면 undefined.
 * 앞 64KiB 정도면 APP1(EXIF)이 들어 있다(EXIF APP1은 최대 64KiB).
 */
export function readJpegExifTakenAt(bytes: Uint8Array): PhotoTakenAt | undefined {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined;
  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return undefined;
    const marker = bytes[offset + 1];
    if (marker === 0xff) { offset += 1; continue; }
    if (marker === 0xd9 || marker === 0xda) return undefined; // 끝 또는 영상 시작: EXIF 없음
    if (marker >= 0xd0 && marker <= 0xd7) { offset += 2; continue; }
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2) return undefined;
    const start = offset + 4;
    if (marker === 0xe1 && start + 6 <= bytes.length && bytes[start] === 0x45 && bytes[start + 1] === 0x78 &&
        bytes[start + 2] === 0x69 && bytes[start + 3] === 0x66 && bytes[start + 4] === 0 && bytes[start + 5] === 0) {
      const found = readTiffTakenAt(bytes, start + 6, Math.min(bytes.length, offset + 2 + length));
      if (found) return found;
    }
    offset += 2 + length;
  }
  return undefined;
}

function readTiffTakenAt(bytes: Uint8Array, tiff: number, end: number): PhotoTakenAt | undefined {
  if (tiff + 8 > end) return undefined;
  const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
  if (!little && !(bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d)) return undefined;
  const u16 = (at: number) => at + 2 > end ? -1 : little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1];
  const u32 = (at: number) => at + 4 > end ? -1 : little
    ? (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16)) + bytes[at + 3] * 0x1000000
    : bytes[at] * 0x1000000 + ((bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]);
  if (u16(tiff + 2) !== 42) return undefined;
  const readIfd = (ifdOffset: number) => {
    const tags = new Map<number, number>();
    const at = tiff + ifdOffset;
    const count = u16(at);
    if (ifdOffset < 8 || count < 0 || count > 1000) return tags;
    for (let index = 0; index < count; index += 1) {
      const entry = at + 2 + index * 12;
      if (entry + 12 > end) break;
      tags.set(u16(entry), entry);
    }
    return tags;
  };
  const ascii = (entry: number) => {
    const type = u16(entry + 2);
    const count = u32(entry + 4);
    if (type !== 2 || count < 1 || count > 64) return undefined;
    const valueAt = count <= 4 ? entry + 8 : tiff + u32(entry + 8);
    if (valueAt < tiff || valueAt + count > end) return undefined;
    let text = '';
    for (let index = 0; index < count && bytes[valueAt + index] !== 0; index += 1) text += String.fromCharCode(bytes[valueAt + index]);
    return text;
  };
  const ifd0 = readIfd(u32(tiff + 4));
  const exifPointer = ifd0.get(TAG_EXIF_IFD);
  if (exifPointer === undefined) return undefined;
  const exifIfd = readIfd(u32(exifPointer + 8));
  for (const tag of [TAG_DATETIME_ORIGINAL, TAG_DATETIME_DIGITIZED]) {
    const entry = exifIfd.get(tag);
    const found = entry === undefined ? undefined : parseExifDateTime(ascii(entry));
    if (found) return found;
  }
  return undefined;
}

// --- 날짜 글자 ---

/** '2026-10-16' → '10월 16일 금요일' (withYear면 '2025년 12월 31일 수요일'). */
export function photoDateLabel(takenOn: string, withYear = false): string {
  const utc = photoDateUtc(takenOn);
  if (utc === undefined) return '날짜 모름';
  const date = new Date(utc);
  const text = `${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일 ${WEEKDAY[date.getUTCDay()]}`;
  return withYear ? `${date.getUTCFullYear()}년 ${text}` : text;
}

/** 크게 보기 상태 줄용: '10월 16일 금요일 오후 5:09'. 시각 모르면 날짜만, 날짜 모르면 '날짜 모름'. */
export function photoDateTimeLabel(takenOn: string | undefined, takenTime?: string): string {
  if (!takenOn || !isPhotoDate(takenOn)) return '날짜 모름';
  const day = photoDateLabel(takenOn);
  if (!isPhotoTime(takenTime)) return day;
  const hour = Number(takenTime.slice(0, 2));
  const minute = takenTime.slice(3, 5);
  return `${day} ${hour < 12 ? '오전' : '오후'} ${hour % 12 === 0 ? 12 : hour % 12}:${minute}`;
}

// --- 날짜별 묶기 ---

export type PhotoDaySectionKind = 'day' | 'before' | 'after' | 'date' | 'unknown';

export type PhotoDaySection = {
  /** 안정된 키: 날짜 'YYYY-MM-DD' 또는 'unknown'. */
  key: string;
  kind: PhotoDaySectionKind;
  /** 날짜 모르는 묶음은 undefined. */
  takenOn?: string;
  /** 'day'일 때 1부터. */
  dayNumber?: number;
  /** section 글자: '첫째 날' · '여행 전' · '10월 16일 금요일'(기간 없음) · '날짜를 모르는 사진'. */
  title: string;
  /** small 글자(제목 아래): 날짜. 기간 없는 여행·날짜 모름은 undefined. */
  subtitle?: string;
  photos: TripPhoto[];
};

export type PhotoDayGroups = {
  sections: PhotoDaySection[];
  /** 모든 사진이 날짜를 모를 때 true → 제목을 숨기고 지금 화면처럼 사진만. */
  hideTitles: boolean;
};

/**
 * 여행 사진을 찍은 날로 묶는다. 몇째 날은 여행 기간(dateRange) 시작일 기준(startedAt 아님).
 * 사진 없는 날은 만들지 않는다. 기간 밖은 '여행 전'/'여행 뒤' + 날짜(날짜마다 묶음).
 * 여행과 해가 다르면 날짜에 연도. 날짜 모름은 맨 아래. 하루 안은 찍은 시각 순, 시각 없으면 그날 맨 뒤(넣은 순).
 */
export function groupTripPhotosByDate(dateRange: string, photos: readonly TripPhoto[]): PhotoDayGroups {
  const range = parseTripDays(dateRange);
  const byDate = new Map<string, TripPhoto[]>();
  const unknown: TripPhoto[] = [];
  for (const photo of photos) {
    const takenOn = effectivePhotoTakenOn(photo);
    if (takenOn) (byDate.get(takenOn) ?? byDate.set(takenOn, []).get(takenOn)!).push(photo);
    else unknown.push(photo);
  }
  const dates = [...byDate.keys()].sort();
  const years = new Set(dates.map((date) => date.slice(0, 4)));
  const baseYear = range ? String(range.start.year) : years.size === 1 ? [...years][0] : undefined;
  const sections: PhotoDaySection[] = dates.map((takenOn) => {
    const utc = photoDateUtc(takenOn)!;
    const withYear = baseYear === undefined || takenOn.slice(0, 4) !== baseYear;
    const dateText = photoDateLabel(takenOn, withYear);
    const sorted = sortPhotosInDay(byDate.get(takenOn)!);
    if (!range) return { key: takenOn, kind: 'date', takenOn, title: dateText, photos: sorted };
    if (utc < range.start.utc) return { key: takenOn, kind: 'before', takenOn, title: '여행 전', subtitle: dateText, photos: sorted };
    if (utc > range.end.utc) return { key: takenOn, kind: 'after', takenOn, title: '여행 뒤', subtitle: dateText, photos: sorted };
    const dayNumber = Math.round((utc - range.start.utc) / DAY_MS) + 1;
    return { key: takenOn, kind: 'day', takenOn, dayNumber, title: ordinalDay(dayNumber), subtitle: dateText, photos: sorted };
  });
  if (unknown.length) sections.push({ key: 'unknown', kind: 'unknown', title: '날짜를 모르는 사진', photos: [...unknown] });
  return { sections, hideTitles: photos.length > 0 && unknown.length === photos.length };
}

/** 하루 안 순서: 찍은 시각 오름차순, 시각 없는 사진은 뒤에 원래(넣은) 순서. */
export function sortPhotosInDay(photos: readonly TripPhoto[]): TripPhoto[] {
  const timed = photos.map((photo, index) => {
    const time = effectivePhotoTakenTime(photo);
    return { photo, index, time: isPhotoTime(time) ? time : undefined };
  });
  return timed.sort((a, b) => {
    if (a.time && b.time) return a.time < b.time ? -1 : a.time > b.time ? 1 : a.index - b.index;
    if (a.time) return -1;
    if (b.time) return 1;
    return a.index - b.index;
  }).map(({ photo }) => photo);
}

/**
 * 여행 화면 하루 3장: 고르는 순서 대표 사진 → 한마디 있는 사진 → 먼저 찍은 사진. 놓는 순서는 찍은 순(묶음 순서).
 * dayPhotos는 groupTripPhotosByDate 묶음의 photos(이미 찍은 순).
 */
export function pickDayHighlights(dayPhotos: readonly TripPhoto[], coverPhotoId?: string, limit = 3): { photos: TripPhoto[]; moreCount: number } {
  const chosen = new Set<string>();
  const add = (photo: TripPhoto) => { if (chosen.size < limit) chosen.add(photo.id); };
  for (const photo of dayPhotos) if (photo.id === coverPhotoId) add(photo);
  for (const photo of dayPhotos) if (!chosen.has(photo.id) && effectivePhotoCaption(photo)) add(photo);
  for (const photo of dayPhotos) if (!chosen.has(photo.id)) add(photo);
  const photos = dayPhotos.filter((photo) => chosen.has(photo.id));
  return { photos, moreCount: dayPhotos.length - photos.length };
}

/** 여행 기간 날짜 목록(날짜 바꾸기 시트에서 먼저 보여 줄 날). 기간을 못 읽으면 빈 배열. 최대 60일. */
export function tripRangeDates(dateRange: string): string[] {
  const range = parseTripDays(dateRange);
  if (!range) return [];
  const dates: string[] = [];
  for (let utc = range.start.utc; utc <= range.end.utc && dates.length < 60; utc += DAY_MS) {
    dates.push(new Date(utc).toISOString().slice(0, 10));
  }
  return dates;
}
