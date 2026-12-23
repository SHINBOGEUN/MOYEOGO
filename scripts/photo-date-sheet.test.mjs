import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initialPhotoDateChoice, isSamePhotoDate, photoDateChoiceName, photoDateConflictTitle, photoDateEditorToast,
  photoDateFailureBand, photoDateMovedToast, photoDateRangeRows, photoDateServerName, photoDateSheetTitle,
  photoGridBadge, photoSelectTitle,
} from '../src/domain/photoDateSheet.ts';

const range = '2026. 10. 16. - 2026. 10. 18.';
const photo = (id, takenOn, extra = {}) => ({ id, uri: `file:///${id}.jpg`, addedAt: '2026-10-20T00:00:00.000Z', ...(takenOn ? { takenOn } : {}), ...extra });

test('range rows: 첫째 날 + date, names inside and outside the range', () => {
  assert.deepEqual(photoDateRangeRows(range)[0], { takenOn: '2026-10-16', label: '첫째 날', sub: '10월 16일 금요일' });
  assert.equal(photoDateRangeRows(range).length, 3);
  assert.equal(photoDateChoiceName(range, '2026-10-17'), '둘째 날');
  assert.equal(photoDateChoiceName(range, '2026-10-20'), '10월 20일 화요일');
  assert.equal(photoDateChoiceName(range, null), '날짜를 모르는 사진');
});

test('initial choice: same date checked, mixed none, all unknown = 날짜 모름; pending date wins', () => {
  assert.deepEqual(initialPhotoDateChoice([photo('a', '2026-10-16'), photo('b', '2026-10-16')]), { takenOn: '2026-10-16' });
  assert.equal(initialPhotoDateChoice([photo('a', '2026-10-16'), photo('b', '2026-10-17')]), undefined);
  assert.deepEqual(initialPhotoDateChoice([photo('a'), photo('b')]), { takenOn: null });
  assert.deepEqual(initialPhotoDateChoice([photo('a', '2026-10-16', { pendingNote: { date: { takenOn: '2026-10-18', baseVersion: 1 } } })]), { takenOn: '2026-10-18' });
});

test('same date disables the button', () => {
  assert.equal(isSamePhotoDate([photo('a', '2026-10-16')], { takenOn: '2026-10-16' }), true);
  assert.equal(isSamePhotoDate([photo('a', '2026-10-16'), photo('b')], { takenOn: '2026-10-16' }), false);
  assert.equal(isSamePhotoDate([photo('a')], undefined), true);
  assert.equal(isSamePhotoDate([photo('a')], { takenOn: null }), true);
});

test('sheet titles, toasts and bands follow 구성안 4절', () => {
  assert.equal(photoDateSheetTitle(1), '언제 찍은 사진인가요?');
  assert.equal(photoDateSheetTitle(6), '사진 6장의 날짜를 정해요');
  assert.equal(photoDateMovedToast(1, range, '2026-10-17'), '둘째 날로 옮겼어요');
  assert.equal(photoDateMovedToast(6, range, '2026-10-17'), '사진 6장을 둘째 날로 옮겼어요');
  assert.equal(photoDateMovedToast(1, range, null), '날짜를 모르는 사진으로 옮겼어요');
  assert.equal(photoDateFailureBand(4, 2), '4장은 옮겼고 2장은 옮기지 못했어요');
  assert.equal(photoDateFailureBand(0, 2), '날짜를 바꾸지 못했어요. 인터넷 연결을 확인해 주세요');
  assert.equal(photoDateConflictTitle('서아'), '서아가 먼저 날짜를 바꿨어요');
  assert.equal(photoDateConflictTitle(), '다른 멤버가 먼저 날짜를 바꿨어요');
  assert.equal(photoDateServerName(range, [photo('a', '2026-10-17')]), '둘째 날');
  assert.equal(photoDateServerName(range, [photo('a', '2026-10-17'), photo('b')]), '사진마다 달라요');
});

test('grid badge, select title, editor toasts', () => {
  assert.equal(photoGridBadge(true, true), '대표 · 나만 보기');
  assert.equal(photoGridBadge(false, true), '나만 보기');
  assert.equal(photoGridBadge(false, false), undefined);
  assert.equal(photoSelectTitle(0), '사진을 골라 주세요');
  assert.equal(photoSelectTitle(6), '6장 골랐어요');
  assert.equal(photoDateEditorToast('하린', true), '하린에게 사진 날짜 고치기를 맡겼어요');
  assert.equal(photoDateEditorToast('하린', false), '하린의 사진 날짜 고치기를 껐어요');
});
