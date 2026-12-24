import assert from 'node:assert/strict';
import test from 'node:test';
import { friendTogetherLine } from '../src/domain/friendTogether.ts';

const now = new Date(2026, 9, 17, 12);
const past = (id) => ({ id, dateRange: '2026. 9. 1. - 2026. 9. 2.' });
const going = (id) => ({ id, dateRange: '2026. 10. 16. - 2026. 10. 18.' });
const later = (id) => ({ id, dateRange: '2026. 12. 1. - 2026. 12. 2.' });
const groups = [
  { id: 'g1', trips: [past('t1'), going('t2'), later('t3')] },
  { id: 'g2', trips: [past('t1')] },
  { id: 'g3', trips: [past('x')] },
];
const memberAccounts = { g1: { m1: 'u-friend', m2: 'u-me' }, g2: { m5: 'u-friend' }, g3: { m9: 'u-friend' } };
const memberStatuses = { g1: { m1: 'active', m2: 'active' }, g2: { m5: 'active' }, g3: { m9: 'removed' } };
const base = { friendUserId: 'u-friend', groups, memberAccounts, memberStatuses, membersReady: true, now };

test('참여 중 모임의 떠난 여행만, 모임마다 따로 센다', () => {
  assert.deepEqual(friendTogetherLine(base), { text: '함께 3번', a11y: '함께한 여행 3번' });
});

test('초대 대기·탈퇴 모임은 세지 않음, 계정으로만 맞춤', () => {
  assert.equal(friendTogetherLine({ ...base, memberStatuses: { ...memberStatuses, g1: { m1: 'pending' }, g2: { m5: 'removed' } } }), null);
  assert.equal(friendTogetherLine({ ...base, friendUserId: 'u-other' }), null);
});

test('예정만 있는 같은 모임 = "같은 모임", 출발 당일부터 셈', () => {
  const only = { ...base, groups: [{ id: 'g1', trips: [later('t3')] }] };
  assert.deepEqual(friendTogetherLine(only), { text: '같은 모임', a11y: '같은 모임' });
  const today = { ...base, groups: [{ id: 'g1', trips: [{ id: 't4', dateRange: '2026. 10. 17. - 2026. 10. 17.' }] }] };
  assert.equal(friendTogetherLine(today)?.text, '함께 1번');
});

test('멤버 정보 확인 중·실패면 비움', () => {
  assert.equal(friendTogetherLine({ ...base, membersReady: false }), null);
});
