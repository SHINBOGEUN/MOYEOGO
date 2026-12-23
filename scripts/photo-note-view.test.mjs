import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captionCountLabel, captionView, clearCaptionMessage, composePhotoHeight, dayMoreLabel, nameWithSubject,
  photoAccessibilityLabel, photoStatusText, viewerPhotoSize,
} from '../src/domain/photoNoteView.ts';

const shared = (extra = {}) => ({ id: 'p', uri: 'file:///p.jpg', addedAt: '2026-10-20T00:00:00.000Z', storageKey: 'g/t/p', version: 1, ...extra });

test('caption view: author name, left member, unsaved mine, device group has no name line', () => {
  const saved = shared({ note: { caption: '바다', captionMemberName: '민지', captionMemberActive: true, captionVersion: 1, dateVersion: 0 } });
  assert.deepEqual(captionView(saved, true, '나'), { text: '바다', unsaved: false, speaker: '민지', author: '민지' });
  const left = shared({ note: { caption: '바다', captionMemberName: '민지', captionMemberActive: false, captionVersion: 1, dateVersion: 0 } });
  assert.equal(captionView(left, true).author, '민지 · 나간 멤버');
  const pending = shared({ pendingNote: { caption: { text: '노을', baseVersion: 0, updatedAt: 'x' } } });
  assert.deepEqual(captionView(pending, true, '하린'), { text: '노을', unsaved: true, speaker: '하린', author: '하린' });
  const device = { id: 'd', uri: 'file:///d.jpg', addedAt: 'x', note: { caption: '혼자', captionVersion: 0, dateVersion: 0 } };
  assert.deepEqual(captionView(device, false, '나'), { text: '혼자', unsaved: false });
  assert.deepEqual(captionView(shared(), true), { unsaved: false });
  // 지우기 대기 = 글 없음
  assert.equal(captionView(shared({ note: { caption: '바다', captionVersion: 1, dateVersion: 0 }, pendingNote: { caption: { text: null, baseVersion: 1, updatedAt: 'x' } } }), true).text, undefined);
});

test('clear message and subject particle', () => {
  assert.equal(nameWithSubject('민지'), '민지가');
  assert.equal(nameWithSubject('하린'), '하린이');
  const other = shared({ note: { caption: '바다', captionMemberId: 'm2', captionMemberName: '민지', captionVersion: 1, dateVersion: 0 } });
  assert.equal(clearCaptionMessage(other, true, 'm1'), '민지가 쓴 글이에요. 지우면 되돌릴 수 없어요.');
  assert.equal(clearCaptionMessage(other, true, 'm2'), '지우면 모임의 누구나 새로 쓸 수 있어요.');
  assert.equal(clearCaptionMessage(other, false), '지우면 모임의 누구나 새로 쓸 수 있어요.');
});

test('accessibility label and status line (no coordinates, no addedAt)', () => {
  assert.equal(photoAccessibilityLabel('첫째 날', { text: '바다', speaker: '민지', unsaved: false }), '첫째 날 사진, 민지의 한마디, 바다');
  assert.equal(photoAccessibilityLabel(undefined, { unsaved: false }), '사진, 한마디 없음');
  const photo = shared({ takenOn: '2026-10-16', takenTime: '17:09:00', latitude: 37.1234, longitude: 127.5 });
  assert.equal(photoStatusText(photo, true), '10월 16일 금요일 오후 5:09 · 위치 있음');
  const draft = { id: 'd', uri: 'file:///d.jpg', addedAt: '2026-10-20T00:00:00.000Z', takenOn: '2026-10-16' };
  assert.equal(photoStatusText(draft, true), '10월 16일 금요일 · 나만 보기');
  assert.equal(photoStatusText({ id: 'x', uri: 'u', addedAt: '2026-10-20T00:00:00.000Z' }, false), '날짜 모름');
});

test('count label from 40, over 60 blocks', () => {
  assert.equal(captionCountLabel(39), undefined);
  assert.deepEqual(captionCountLabel(48), { text: '48/60', over: false });
  assert.deepEqual(captionCountLabel(63), { text: '63/60 · 60자까지 쓸 수 있어요', over: true });
});

test('day more label shortens', () => {
  assert.equal(dayMoreLabel('day', '첫째 날', 14, false), '첫째 날 사진 14장 모두 보기');
  assert.equal(dayMoreLabel('day', '첫째 날', 14, true), '14장 모두 보기');
  assert.equal(dayMoreLabel('unknown', '날짜를 모르는 사진', 5, false), '날짜 모르는 사진 5장 모두 보기');
});

test('viewer photo size: landscape keeps natural height, portrait capped at 66% and min 40%', () => {
  // 폴드8 접음 411×914, 남은 높이 914-72-100=742
  assert.deepEqual(viewerPhotoSize({ width: 411, screenHeight: 914, available: 742, textHeight: 60, ratio: 0.75 }), { width: 411, height: 308 });
  assert.deepEqual(viewerPhotoSize({ width: 411, screenHeight: 914, available: 742, textHeight: 60, ratio: 4 / 3 }), { width: 411, height: 548 });
  const tall = viewerPhotoSize({ width: 411, screenHeight: 914, available: 742, textHeight: 139, ratio: 2 });
  assert.equal(tall.height, 603);
  const crowded = viewerPhotoSize({ width: 411, screenHeight: 914, available: 742, textHeight: 600, ratio: 2 });
  assert.equal(crowded.height, Math.round(914 * 0.4));
  // 펼침: 폭을 줄여 가운데
  const wide = viewerPhotoSize({ width: 690, screenHeight: 829, available: 650, textHeight: 80, ratio: 1.5 });
  assert.equal(wide.height, Math.round(829 * 0.66));
  assert.ok(wide.width < 690);
  assert.deepEqual(viewerPhotoSize({ width: 411, screenHeight: 914, available: 742, textHeight: 60 }), { width: 411, height: 603 });
});

test('compose photo hides under 120', () => {
  assert.equal(composePhotoHeight({ width: 411, available: 140, ratio: 1 }), 0);
  assert.equal(composePhotoHeight({ width: 411, available: 400, ratio: 0.5 }), 206);
  assert.equal(composePhotoHeight({ width: 411, available: 400, ratio: 2 }), 368);
});

test('compose keyboard pad: root bottom minus keyboard top (60b-1)', async () => {
  const { composeKeyboardPad } = await import('../src/domain/photoNoteView.ts');
  // 창이 화면 전체(내비 줄 뒤까지), 키보드 위 끝 500 → 키보드+내비 높이만큼
  assert.equal(composeKeyboardPad({ keyboardTop: 500, rootTop: 0, rootHeight: 900 }), 400);
  // 창이 키보드만큼 줄었으면 0
  assert.equal(composeKeyboardPad({ keyboardTop: 500, rootTop: 0, rootHeight: 500 }), 0);
  assert.equal(composeKeyboardPad({ keyboardTop: undefined, rootTop: 0, rootHeight: 900 }), 0);
  assert.equal(composeKeyboardPad({ keyboardTop: 500, rootTop: 0, rootHeight: 0 }), 0);
});
