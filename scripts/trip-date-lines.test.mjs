import assert from 'node:assert/strict';
import test from 'node:test';
import { tripDateLine, tripPlaceLine, tripAlbumDateLine, tripAlbumPlaceLine } from '../src/domain/tripDateLines.ts';

const now = new Date(2026, 5, 1, 12);

test('날짜 줄: 같은 달·달 바뀜·당일치기', () => {
  assert.equal(tripDateLine('2026. 10. 24. - 2026. 10. 25.', now), '10월 24일 토 — 25일 일, 1박 2일');
  assert.equal(tripDateLine('2026. 10. 31. - 2026. 11. 1.', now), '10월 31일 토 — 11월 1일 일, 1박 2일');
  assert.equal(tripDateLine('2026. 11. 14. - 2026. 11. 14.', now), '11월 14일 토, 당일치기');
  assert.equal(tripDateLine('2026. 11. 14.', now), '11월 14일 토, 당일치기');
});

test('날짜 줄: 올해가 아니면 연도, 해가 바뀌면 끝에도', () => {
  assert.equal(tripDateLine('2025. 10. 24. - 2025. 10. 25.', now), '2025년 10월 24일 금 — 25일 토, 1박 2일');
  assert.equal(tripDateLine('2026. 12. 31. - 2027. 1. 2.', now), '12월 31일 목 — 2027년 1월 2일 토, 2박 3일');
  assert.equal(tripDateLine('날짜 미정', now), '날짜 미정');
});

test('장소 줄: 한 칸 띄고 잇기, 없으면 null', () => {
  assert.equal(tripPlaceLine('강릉', '경포해변 앞'), '강릉 경포해변 앞');
  assert.equal(tripPlaceLine('강릉', ''), '강릉');
  assert.equal(tripPlaceLine(' ', ' '), null);
  assert.equal(tripPlaceLine(undefined, undefined), null);
});

test('앨범 칸 날짜·장소', () => {
  assert.equal(tripAlbumDateLine('2026. 10. 24. - 2026. 10. 25.', now), '10. 24 — 10. 25');
  assert.equal(tripAlbumDateLine('2026. 11. 14. - 2026. 11. 14.', now), '11. 14');
  assert.equal(tripAlbumDateLine('2025. 10. 24. - 2025. 10. 25.', now), '2025. 10. 24 — 10. 25');
  assert.equal(tripAlbumDateLine('2026. 12. 31. - 2027. 1. 2.', now), '12. 31 — 2027. 1. 2');
  assert.equal(tripAlbumPlaceLine('강릉'), '강릉');
  assert.equal(tripAlbumPlaceLine(''), null);
});
