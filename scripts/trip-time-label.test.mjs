import assert from 'node:assert/strict';
import test from 'node:test';
import { tripTimeLabel, tripNameA11y } from '../src/domain/tripTimeLabel.ts';

const day = (y, m, d, h = 12) => new Date(y, m - 1, d, h);
const range = '2026. 10. 16. - 2026. 10. 18.';
const oneDay = '2026. 11. 14. - 2026. 11. 14.';
const t = (extra = {}, dateRange = range) => ({ dateRange, ...extra });
const text = (trip, now, opt) => tripTimeLabel(trip, now, opt)?.text ?? null;

test('1~3 비움: 정산 완료·종료 누름(일찍 끝냄 포함)·종료일 지남', () => {
  assert.equal(tripTimeLabel(t({ settledAt: 'x' }), day(2026, 10, 17)), null);
  assert.equal(tripTimeLabel(t({ endedAt: 'x' }), day(2026, 10, 17)), null);
  assert.equal(tripTimeLabel(t({ endedAt: 'x' }), day(2026, 10, 10)), null, '시작일 전 종료');
  assert.equal(tripTimeLabel(t(), day(2026, 10, 19)), null);
  assert.equal(tripTimeLabel(t({ startedAt: 'x' }), day(2026, 10, 19)), null);
});

test('4 일찍 시작 = 여행 중', () => {
  assert.deepEqual(tripTimeLabel(t({ startedAt: 'x' }), day(2026, 10, 10)), { text: '여행 중', a11y: '여행 중' });
});

test('5 시작일 당일(안 누름) = 첫째 날, 당일치기 = 여행 중', () => {
  assert.deepEqual(tripTimeLabel(t(), day(2026, 10, 16, 0)), { text: '첫째 날', a11y: '여행 첫째 날' });
  assert.equal(text(t({ startedAt: 'x' }), day(2026, 10, 16)), '첫째 날');
  assert.deepEqual(tripTimeLabel(t({}, oneDay), day(2026, 11, 14)), { text: '여행 중', a11y: '여행 중' });
});

test('6 당일치기 시작 누름 = 여행 중', () => {
  assert.equal(text(t({ startedAt: 'x' }, oneDay), day(2026, 11, 14)), '여행 중');
});

test('7·8 마지막 날·둘째 날·11일째', () => {
  assert.deepEqual(tripTimeLabel(t(), day(2026, 10, 18, 23)), { text: '마지막 날', a11y: '여행 마지막 날' });
  assert.deepEqual(tripTimeLabel(t(), day(2026, 10, 17)), { text: '둘째 날', a11y: '여행 둘째 날' });
  assert.equal(text(t({}, '2026. 10. 1. - 2026. 10. 20.'), day(2026, 10, 11)), '11일째');
});

test('9 시작 전 D-N (자정 경계, 휴대폰 날짜)', () => {
  assert.deepEqual(tripTimeLabel(t(), day(2026, 10, 10)), { text: 'D-6', a11y: '6일 남음' });
  assert.equal(text(t(), day(2026, 10, 15, 23)), 'D-1');
  assert.equal(text(t(), day(2026, 10, 15, 0)), 'D-1');
  assert.equal(text(t(), day(2025, 10, 16)), 'D-365');
});

test('10 날짜 못 읽음: 시작 눌렀으면 여행 중, 아니면 예정', () => {
  assert.equal(text(t({}, '날짜 미정'), day(2026, 10, 16)), '예정');
  assert.equal(text(t({ startedAt: 'x' }, '날짜 미정'), day(2026, 10, 16)), '여행 중');
  assert.equal(tripTimeLabel(t({ endedAt: 'x' }, '날짜 미정'), day(2026, 10, 16)), null);
});

test('모임 앨범은 며칠째를 여행 중으로 줄임, D-N은 그대로', () => {
  const album = { album: true };
  assert.equal(text(t(), day(2026, 10, 16), album), '여행 중');
  assert.equal(text(t(), day(2026, 10, 17), album), '여행 중');
  assert.equal(text(t(), day(2026, 10, 18), album), '여행 중');
  assert.equal(text(t(), day(2026, 10, 10), album), 'D-6');
});

test('D-Day·D+N은 쓰지 않음', () => {
  for (let d = 1; d <= 31; d += 1) {
    const value = text(t(), day(2026, 10, d)) ?? '';
    assert.ok(!/D-Day|D\+|D-0/.test(value), value);
  }
});

test('읽어 주기: 이름 바로 뒤', () => {
  assert.equal(tripNameA11y('북한산 산행', tripTimeLabel(t(), day(2026, 10, 10))), '북한산 산행, 6일 남음');
  assert.equal(tripNameA11y('북한산 산행', null), '북한산 산행');
});
