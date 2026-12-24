import assert from 'node:assert/strict';
import test from 'node:test';
import { compactDateRange, faceRowLabel, faceStack, groupTripRow, heroAccessibilityLabel, heroPhotoHeight, heroView, isPhotoReadable, orderGroupTrips } from '../src/domain/groupDetailView.ts';

// 작업지시 261224_62, 규격 B안_규격.md 4-4·8-7
const NOW = new Date(2026, 9, 20, 12); // 2026-10-20 (휴대폰 지역 시각)
const range = (a, b) => `${a}. - ${b ?? a}.`;
const trip = (id, dateRange, patch = {}) => ({ id, name: id, destination: '', detailAddress: '', dateRange, treasurerId: 'm1', expenses: [], photos: [], ...patch });
const photo = (id) => ({ id, uri: `file://${id}.jpg`, addedAt: '2026-10-01T00:00:00Z' });

test('겹친 얼굴: 최대를 넘으면 마지막 원이 +N', () => {
  const eight = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(faceStack(eight, 5).map((f) => f.kind === 'more' ? `+${f.count}` : f.member), [1, 2, 3, 4, '+4']);
  assert.deepEqual(faceStack([1, 2, 3, 4, 5], 5).map((f) => f.member), [1, 2, 3, 4, 5]);
  assert.deepEqual(faceStack([1], 3).map((f) => f.member), [1]);
  assert.deepEqual(faceStack([1, 2, 3, 4], 3).map((f) => f.kind === 'more' ? `+${f.count}` : f.member), [1, 2, '+2']);
  assert.equal(faceRowLabel(5, 0), '멤버 5명 보기');
  assert.equal(faceRowLabel(5, 1), '멤버 5명, 수락 대기 1명 보기');
});

test('큰 여행: 여행 중 > 예정(가까운) > 끝난(최근), 큰 여행은 목록에서 빠짐', () => {
  const ended1 = trip('ended-old', range('2025. 10. 24', '2025. 10. 26'), { endedAt: '2025-10-26' });
  const ended2 = trip('ended-new', range('2026. 08. 14', '2026. 08. 16'), { settledAt: '2026-08-20' });
  const plannedFar = trip('planned-far', range('2026. 12. 01', '2026. 12. 02'));
  const plannedNear = trip('planned-near', range('2026. 10. 24', '2026. 10. 25'));
  const plannedBad = trip('planned-bad', '날짜 미정');
  const now1 = trip('now-early', range('2026. 10. 18', '2026. 10. 22'));
  const now2 = trip('now-late', range('2026. 10. 19', '2026. 10. 21'));

  const all = orderGroupTrips([ended1, plannedBad, plannedFar, now1, ended2, plannedNear, now2], NOW);
  assert.equal(all.hero.id, 'now-late');
  assert.deepEqual(all.rest.map((t) => t.id), ['now-early', 'planned-near', 'planned-far', 'planned-bad', 'ended-new', 'ended-old']);
  assert.equal(all.restTitle, '다른 여행');

  const planned = orderGroupTrips([plannedFar, ended2, plannedNear], NOW);
  assert.equal(planned.hero.id, 'planned-near');

  const past = orderGroupTrips([ended1, ended2], NOW);
  assert.equal(past.hero.id, 'ended-new');
  assert.deepEqual(past.rest.map((t) => t.id), ['ended-old']);
  assert.equal(past.restTitle, '지난 여행');

  const single = orderGroupTrips([ended1], NOW);
  assert.deepEqual(single.rest, []);
  assert.equal(orderGroupTrips([], NOW).hero, null);

  // 시작일이 같으면 지금 목록 순서
  const a = trip('a', range('2026. 08. 14', '2026. 08. 16'), { endedAt: 'x' });
  const b = trip('b', range('2026. 08. 14', '2026. 08. 16'), { endedAt: 'x' });
  assert.equal(orderGroupTrips([a, b], NOW).hero.id, 'a');
});

test('큰 여행 글: 상태·사진 수별', () => {
  const amount = [{ id: 'e', amount: 318000 }];
  const going = heroView(trip('강릉 바다', range('2026. 10. 19', '2026. 10. 21'), { expenses: amount, photos: ['p1', 'p2', 'p3', 'p4', 'p5'].map(photo), coverPhotoId: 'p2' }), NOW);
  assert.equal(going.phase, 'inProgress');
  assert.equal(going.title, '강릉 바다, 여행 둘째 날');
  assert.equal(`${going.lead}${going.amount}`, '사진 5장, 318,000원');
  assert.equal(going.cover.id, 'p2');
  assert.deepEqual(going.thumbs.map((p) => p.id), ['p5', 'p4', 'p3']);

  const three = heroView(trip('t', range('2026. 08. 14', '2026. 08. 16'), { endedAt: 'x', photos: ['p1', 'p2', 'p3'].map(photo) }), NOW);
  assert.equal(three.thumbs.length, 2);
  assert.equal(three.dateLine, '2026. 08. 14 — 08. 16');
  const two = heroView(trip('t', range('2026. 08. 14', '2026. 08. 16'), { endedAt: 'x', photos: ['p1', 'p2'].map(photo) }), NOW);
  assert.equal(two.thumbs.length, 0);
  assert.equal(two.lead, '사진 2장, ');

  const plannedNoPhoto = heroView(trip('북한산 산행', range('2026. 10. 27', '2026. 10. 28'), { destination: '서울', detailAddress: '강북구' }), NOW);
  assert.equal(plannedNoPhoto.title, '북한산 산행, 7일 남음');
  assert.equal(plannedNoPhoto.lead, '10월 27일 화요일, 1박 2일 · 서울 강북구');
  assert.equal(plannedNoPhoto.amount, undefined);
  assert.equal(plannedNoPhoto.cover, undefined);

  const emptyEnded = heroView(trip('t', range('2026. 08. 14', '2026. 08. 16'), { endedAt: 'x' }), NOW);
  assert.equal(emptyEnded.lead, '아직 사진과 지출이 없어요');
  const amountOnly = heroView(trip('t', range('2026. 08. 14', '2026. 08. 16'), { endedAt: 'x', expenses: amount }), NOW);
  assert.equal(amountOnly.lead, '');
  assert.equal(amountOnly.amount, '318,000원');

  assert.equal(heroAccessibilityLabel(going), '강릉 바다, 여행 둘째 날, 사진 5장, 318,000원, 여행 열기');
  assert.equal(heroAccessibilityLabel(going, { speaker: '서아', text: '파도' }), '강릉 바다, 여행 둘째 날, 사진 5장, 318,000원, 여행 열기. 서아의 한마디, 파도');
});

test('지난 여행 줄·날짜·큰 사진 높이', () => {
  assert.equal(compactDateRange(range('2026. 08. 14', '2026. 08. 16')), '2026. 08. 14 — 08. 16');
  assert.equal(compactDateRange(range('2026. 12. 31', '2027. 01. 01')), '2026. 12. 31 — 2027. 01. 01');
  assert.equal(compactDateRange(range('2026. 08. 14')), '2026. 08. 14');
  const settled = groupTripRow(trip('s', range('2026. 08. 14', '2026. 08. 16'), { settledAt: 'x', expenses: [{ amount: 1000 }] }), NOW);
  assert.deepEqual(settled, { date: '2026. 08. 14 — 08. 16', amount: '1,000원', status: '정산 완료', tone: 'success' });
  const planned = groupTripRow(trip('p', range('2026. 10. 27', '2026. 10. 28')), NOW);
  assert.deepEqual(planned, { date: '2026. 10. 27 — 10. 28', amount: undefined, status: 'D-7', tone: 'muted' });
  assert.equal(groupTripRow(trip('p', range('2026. 10. 27', '2026. 10. 28')), NOW, true).date, '2026. 10. 27');
  assert.equal(groupTripRow(trip('n', range('2026. 10. 19', '2026. 10. 21')), NOW).tone, 'accent');

  assert.equal(heroPhotoHeight(900, false, 1), 423);
  assert.equal(heroPhotoHeight(1200, false, 1), 430);
  assert.equal(heroPhotoHeight(400, false, 1), 240);
  assert.equal(heroPhotoHeight(800, true, 1), 312);
  assert.equal(heroPhotoHeight(900, false, 1.3), 360);
});

test('사진 파일이 없거나 읽지 못하면 읽을 수 있는 다른 사진이 대표, 없으면 하늘 + 안내 (261224_63)', () => {
  const ended = { endedAt: '2026-10-10' };
  const missing = { ...photo('p1'), uri: '' };
  const one = heroView(trip('t', range('2026. 10. 08', '2026. 10. 10'), { ...ended, photos: [missing, photo('p2')], coverPhotoId: 'p1' }), NOW);
  assert.equal(one.cover?.id, 'p2');
  assert.equal(one.photosUnreadable, false);
  assert.equal(one.lead, '사진 2장, ');

  const failed = new Set(['file://p2.jpg']);
  const none = heroView(trip('t', range('2026. 10. 08', '2026. 10. 10'), { ...ended, photos: [missing, photo('p2')], coverPhotoId: 'p1' }), NOW, failed);
  assert.equal(none.cover, undefined);
  assert.equal(none.photosUnreadable, true);
  assert.deepEqual(none.thumbs, []);

  const four = heroView(trip('t', range('2026. 10. 08', '2026. 10. 10'), { ...ended, photos: [photo('a'), photo('b'), photo('c'), photo('d')], coverPhotoId: 'a' }), NOW, new Set(['file://a.jpg']));
  assert.equal(four.cover?.id, 'b');
  assert.deepEqual(four.thumbs.map((item) => item.id), ['d', 'c']);

  assert.equal(heroView(trip('t', range('2026. 10. 08', '2026. 10. 10'), ended), NOW).photosUnreadable, false);
  assert.equal(isPhotoReadable({ uri: '' }), false);
  assert.equal(isPhotoReadable({ uri: 'file://x.jpg' }, new Set(['file://x.jpg'])), false);
  assert.equal(isPhotoReadable({ uri: 'file://x.jpg' }), true);
});
