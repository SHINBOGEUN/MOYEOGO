import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groupTripPhotosByDate, parseExifDateTime, photoDateLabel, photoDateTimeLabel, pickDayHighlights,
  readJpegExifTakenAt, takenAtFromExif, tripRangeDates,
} from '../src/domain/photoDate.ts';
import { ordinalDay } from '../src/domain/bScreens.ts';

const range = '2026. 10. 16. - 2026. 10. 18.';
const photo = (id, takenOn, takenTime, extra = {}) => ({
  id, uri: `file:///${id}.jpg`, addedAt: '2026-10-20T00:00:00.000Z',
  ...(takenOn ? { takenOn } : {}), ...(takenTime ? { takenTime } : {}), ...extra,
});
const titles = (groups) => groups.sections.map((section) => [section.title, section.subtitle ?? null, section.photos.map(({ id }) => id)]);

test('EXIF: Original first, then Digitized, never DateTime; 0000 and broken values are empty', () => {
  assert.deepEqual(takenAtFromExif({ DateTimeOriginal: '2026:10:16 17:09:30', DateTimeDigitized: '2026:10:15 00:00:00' }),
    { takenOn: '2026-10-16', takenTime: '17:09:30' });
  assert.deepEqual(takenAtFromExif({ DateTimeOriginal: '0000:00:00 00:00:00', DateTimeDigitized: '2026:10:17 08:00:01' }),
    { takenOn: '2026-10-17', takenTime: '08:00:01' });
  assert.equal(takenAtFromExif({ DateTime: '2026:10:16 10:00:00' }), undefined);
  assert.equal(takenAtFromExif({ DateTimeOriginal: '    :  :     :  :  ' }), undefined);
  assert.equal(takenAtFromExif({ DateTimeOriginal: '2026:02:30 10:00:00' }), undefined);
  assert.equal(takenAtFromExif(null), undefined);
  assert.deepEqual(takenAtFromExif({ '{Exif}': { DateTimeOriginal: '2026:10:16 09:00:00' } }), { takenOn: '2026-10-16', takenTime: '09:00:00' });
  // 시각이 잘못되면 날짜만, 시간대 꼬리는 버린다(변환 없음).
  assert.deepEqual(parseExifDateTime('2026:10:16 25:61:00'), { takenOn: '2026-10-16' });
  assert.deepEqual(parseExifDateTime('2026:10:16 23:59:59+09:00'), { takenOn: '2026-10-16', takenTime: '23:59:59' });
});

test('ordinal titles: 첫째 날 … 열째 날, then 11일째', () => {
  assert.equal(ordinalDay(1), '첫째 날');
  assert.equal(ordinalDay(10), '열째 날');
  assert.equal(ordinalDay(11), '11일째');
});

test('days: first and last day, missing middle day, 23:59 vs 00:01, unknown last', () => {
  const groups = groupTripPhotosByDate(range, [
    photo('last', '2026-10-18', '10:00:00'),
    photo('late', '2026-10-16', '23:59:00'),
    photo('after-midnight', '2026-10-17', '00:01:00'),
    photo('none'),
    photo('first', '2026-10-16', '09:00:00'),
  ].filter(({ id }) => id !== 'after-midnight'));
  assert.deepEqual(titles(groups), [
    ['첫째 날', '10월 16일 금요일', ['first', 'late']],
    ['셋째 날', '10월 18일 일요일', ['last']],
    ['날짜를 모르는 사진', null, ['none']],
  ]);
  assert.equal(groups.hideTitles, false);
  const midnight = groupTripPhotosByDate(range, [photo('a', '2026-10-16', '23:59:00'), photo('b', '2026-10-17', '00:01:00')]);
  assert.deepEqual(titles(midnight).map(([title]) => title), ['첫째 날', '둘째 날']);
});

test('days: before/after the trip keep their own date, untimed photos go to the end in added order', () => {
  const groups = groupTripPhotosByDate(range, [
    photo('after2', '2026-10-20'), photo('before', '2026-10-15', '12:00:00'),
    photo('untimed1', '2026-10-17'), photo('timed', '2026-10-17', '08:00:00'), photo('untimed2', '2026-10-17'),
    photo('after1', '2026-10-19'),
  ]);
  assert.deepEqual(titles(groups), [
    ['여행 전', '10월 15일 목요일', ['before']],
    ['둘째 날', '10월 17일 토요일', ['timed', 'untimed1', 'untimed2']],
    ['여행 뒤', '10월 19일 월요일', ['after1']],
    ['여행 뒤', '10월 20일 화요일', ['after2']],
  ]);
});

test('days: a trip across the new year counts days on, a different year shows the year', () => {
  const groups = groupTripPhotosByDate('2026. 12. 31. - 2027. 1. 2.', [
    photo('a', '2026-12-31'), photo('b', '2027-01-01'), photo('old', '2025-05-05'),
  ]);
  assert.deepEqual(titles(groups), [
    ['여행 전', '2025년 5월 5일 월요일', ['old']],
    ['첫째 날', '12월 31일 목요일', ['a']],
    ['둘째 날', '2027년 1월 1일 금요일', ['b']],
  ]);
  const eleven = groupTripPhotosByDate('2026. 10. 1. - 2026. 10. 20.', [photo('x', '2026-10-11')]);
  assert.equal(eleven.sections[0].title, '11일째');
});

test('days: unreadable trip range shows only dates; all-unknown hides titles', () => {
  const groups = groupTripPhotosByDate('날짜 미정', [photo('a', '2026-10-16'), photo('b')]);
  assert.deepEqual(titles(groups), [['10월 16일 금요일', null, ['a']], ['날짜를 모르는 사진', null, ['b']]]);
  assert.equal(groups.sections[0].kind, 'date');
  const unknown = groupTripPhotosByDate(range, [photo('a'), photo('b')]);
  assert.equal(unknown.hideTitles, true);
  assert.deepEqual(unknown.sections.map(({ key }) => key), ['unknown']);
  assert.equal(groupTripPhotosByDate(range, []).hideTitles, false);
});

test('days: a pending date or file date decides the day before the server confirms', () => {
  const groups = groupTripPhotosByDate(range, [
    photo('moved', '2026-10-16', '10:00:00', { pendingNote: { date: { takenOn: '2026-10-18', baseVersion: 1 } } }),
    photo('cleared', '2026-10-16', undefined, { pendingNote: { date: { takenOn: null, baseVersion: 1 } } }),
    photo('file', undefined, undefined, { pendingNote: { fileDate: { takenOn: '2026-10-17', takenTime: '07:00:00' } } }),
  ]);
  assert.deepEqual(titles(groups), [['둘째 날', '10월 17일 토요일', ['file']], ['셋째 날', '10월 18일 일요일', ['moved']], ['날짜를 모르는 사진', null, ['cleared']]]);
});

test('same photos land on the same day whatever the phone time zone is', () => {
  const photos = [photo('a', '2026-10-16', '23:59:00'), photo('b', '2026-10-17', '00:01:00')];
  const original = process.env.TZ;
  const results = [];
  try {
    for (const zone of ['Asia/Seoul', 'America/Los_Angeles', 'Pacific/Kiritimati', 'UTC']) {
      process.env.TZ = zone;
      results.push(JSON.stringify(titles(groupTripPhotosByDate(range, photos))));
    }
  } finally {
    if (original === undefined) delete process.env.TZ; else process.env.TZ = original;
  }
  assert.equal(new Set(results).size, 1);
});

test('three a day: cover, then captioned, then earliest; shown in taken order', () => {
  const day = [
    photo('p1', '2026-10-16', '08:00:00'), photo('p2', '2026-10-16', '09:00:00'),
    photo('p3', '2026-10-16', '10:00:00', { note: { caption: '바다', captionVersion: 1, dateVersion: 0 } }),
    photo('p4', '2026-10-16', '11:00:00'), photo('p5', '2026-10-16', '12:00:00'),
  ];
  assert.deepEqual(pickDayHighlights(day, 'p5').photos.map(({ id }) => id), ['p1', 'p3', 'p5']);
  assert.equal(pickDayHighlights(day, 'p5').moreCount, 2);
  assert.deepEqual(pickDayHighlights(day).photos.map(({ id }) => id), ['p1', 'p2', 'p3']);
  const pendingCaption = day.map((item) => item.id === 'p4' ? { ...item, pendingNote: { caption: { text: '내 글', baseVersion: 0, updatedAt: 'x' } } } : item);
  assert.deepEqual(pickDayHighlights(pendingCaption, 'p5').photos.map(({ id }) => id), ['p3', 'p4', 'p5']);
  assert.deepEqual(pickDayHighlights(day.slice(0, 2)).photos.map(({ id }) => id), ['p1', 'p2']);
});

test('labels for the big photo status line and the date sheet', () => {
  assert.equal(photoDateLabel('2026-10-16'), '10월 16일 금요일');
  assert.equal(photoDateTimeLabel('2026-10-16', '17:09:00'), '10월 16일 금요일 오후 5:09');
  assert.equal(photoDateTimeLabel('2026-10-16', '00:01:00'), '10월 16일 금요일 오전 12:01');
  assert.equal(photoDateTimeLabel('2026-10-16'), '10월 16일 금요일');
  assert.equal(photoDateTimeLabel(undefined), '날짜 모름');
  assert.deepEqual(tripRangeDates('2026. 12. 31. - 2027. 1. 1.'), ['2026-12-31', '2027-01-01']);
  assert.deepEqual(tripRangeDates('미정'), []);
});

function jpegWithExif({ little = true, original, digitized }) {
  const entries = [];
  if (original) entries.push([0x9003, original]);
  if (digitized) entries.push([0x9004, digitized]);
  const tiff = [];
  const u16 = (value) => little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff];
  const u32 = (value) => little ? [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, value >>> 24]
    : [value >>> 24, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  // IFD0: one entry (ExifIFD pointer), next IFD 0
  const exifIfdOffset = 8 + 2 + 12 + 4;
  tiff.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(exifIfdOffset), ...u32(0));
  const valuesOffset = exifIfdOffset + 2 + entries.length * 12 + 4;
  const values = [];
  tiff.push(...u16(entries.length));
  for (const [tag, text] of entries) {
    const bytes = [...Buffer.from(text, 'ascii'), 0];
    tiff.push(...u16(tag), ...u16(2), ...u32(bytes.length), ...u32(valuesOffset + values.length));
    values.push(...bytes);
  }
  tiff.push(...u32(0), ...values);
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const length = app1.length + 2;
  const app0 = [0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  return new Uint8Array([0xff, 0xd8, ...app0, 0xff, 0xe1, length >> 8, length & 0xff, ...app1, 0xff, 0xda, 0, 2, 0xff, 0xd9]);
}

test('JPEG EXIF parser reads DateTimeOriginal (both byte orders) and skips 0000', () => {
  assert.deepEqual(readJpegExifTakenAt(jpegWithExif({ original: '2026:10:16 17:09:30' })), { takenOn: '2026-10-16', takenTime: '17:09:30' });
  assert.deepEqual(readJpegExifTakenAt(jpegWithExif({ little: false, original: '2026:10:17 06:00:00' })), { takenOn: '2026-10-17', takenTime: '06:00:00' });
  assert.deepEqual(readJpegExifTakenAt(jpegWithExif({ original: '0000:00:00 00:00:00', digitized: '2026:10:18 12:00:00' })),
    { takenOn: '2026-10-18', takenTime: '12:00:00' });
  assert.equal(readJpegExifTakenAt(jpegWithExif({})), undefined);
  assert.equal(readJpegExifTakenAt(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), undefined);
  const truncated = jpegWithExif({ original: '2026:10:16 17:09:30' }).slice(0, 40);
  assert.equal(readJpegExifTakenAt(truncated), undefined);
});
