import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateBalances, calculateMinimumTransfers } from '../src/domain/settlement.ts';
import { memberPaidUsed, expenseSplitLine } from '../src/domain/bScreens.ts';
import { displayActiveMemberIds, settlementTableMemberIds, splitBaseMembers, tripAverageLine, tripSharerIds } from '../src/domain/tripSharers.ts';

// 261224_65 M1: a·b·c 참여 중, d 나감(지출 있음), e 초대 대기(지출 없음), f 나감(지출 없음)
const members = [
  { id: 'a', name: '민지' }, { id: 'b', name: '준호' }, { id: 'c', name: '서연' },
  { id: 'd', name: '도윤' }, { id: 'e', name: '하늘' }, { id: 'f', name: '지우' },
];
const active = new Set(['a', 'b', 'c']);
const expenses = [
  { id: 'x1', title: '숙소', amount: 240000, payerId: 'a', participantIds: ['a', 'b', 'c', 'd'] },
  { id: 'x2', title: '저녁', amount: 90000, payerId: 'd', participantIds: ['a', 'b', 'c'] },
  { id: 'x3', title: '커피', amount: 54000, payerId: 'b', participantIds: ['a', 'b', 'c'] },
];
const money = (value) => `${new Intl.NumberFormat('ko-KR').format(value)}원`;

test('평균은 지출 참여자를 합친 서로 다른 사람 수로 나눈다(나간 사람 포함, 지출 없는 대기·나간 사람 제외)', () => {
  assert.deepEqual(tripSharerIds(expenses), ['a', 'b', 'c', 'd']);
  assert.equal(tripAverageLine(expenses, money), '4명 평균 96,000원');
  // 지출 0건이면 지금처럼
  assert.equal(tripAverageLine([], money), '한 사람 평균 0원');
  // 안 나누어떨어지면 반올림
  assert.equal(tripAverageLine([{ amount: 100, participantIds: ['a', 'b', 'c'] }], money), '3명 평균 33원');
});

test('지출 줄 둘째 줄 기준은 참여 중 멤버 + 그 지출에 든 사람', () => {
  const names = (ids) => splitBaseMembers(members, active, ids).map((m) => m.name);
  // 대기·나간 사람이 있어도 참여 중 모두면 "모두 함께"
  assert.equal(expenseSplitLine('도윤', ['민지', '준호', '서연'], names(['a', 'b', 'c'])), '도윤 냄, 모두 함께');
  // 나간 사람이 든 지출도 모두 함께
  assert.equal(expenseSplitLine('민지', ['민지', '준호', '서연', '도윤'], names(['a', 'b', 'c', 'd'])), '민지 냄, 모두 함께');
  // 참여 중 한 명 빠지면 "○○ 빼고" (대기자 때문에 이름 나열로 바뀌지 않음)
  assert.equal(expenseSplitLine('민지', ['민지', '준호'], names(['a', 'b'])), '민지 냄, 서연 빼고');
  // 예전(전체 멤버 기준)은 모두 함께가 아니었다
  assert.notEqual(expenseSplitLine('도윤', ['민지', '준호', '서연'], members.map((m) => m.name)), '도윤 냄, 모두 함께');
});

test('정산 표는 지출에 한 번도 안 나온 대기·나간 사람 줄만 뺀다', () => {
  const ids = settlementTableMemberIds(members, active, expenses);
  const rows = memberPaidUsed(members, expenses).filter((row) => ids.has(row.id));
  assert.deepEqual(rows.map((row) => row.id), ['a', 'b', 'c', 'd']);
  // 지출에 들어간 대기자는 숨기지 않음
  const withPending = [...expenses, { id: 'x4', title: '간식', amount: 6000, payerId: 'a', participantIds: ['a', 'e'] }];
  assert.ok(settlementTableMemberIds(members, active, withPending).has('e'));
  assert.ok(!settlementTableMemberIds(members, active, withPending).has('f'));
  // 참여 중 멤버는 지출이 없어도 보인다
  assert.ok(settlementTableMemberIds(members, active, []).has('c'));
});

test('실제 정산·송금 결과는 대기자·나간 사람이 있어도 이전과 같다', () => {
  const balances = calculateBalances(members, expenses);
  assert.deepEqual(balances, { a: 132000, b: -54000, c: -108000, d: 30000, e: 0, f: 0 });
  const transfers = calculateMinimumTransfers(members, balances);
  assert.deepEqual(transfers, [
    { fromMemberId: 'b', toMemberId: 'a', amount: 54000 },
    { fromMemberId: 'c', toMemberId: 'a', amount: 78000 },
    { fromMemberId: 'c', toMemberId: 'd', amount: 30000 },
  ]);
  // 대기·나간(지출 없음) 사람을 빼고 계산해도 같은 송금
  const core = members.filter((m) => m.id !== 'e' && m.id !== 'f');
  assert.deepEqual(calculateMinimumTransfers(core, calculateBalances(core, expenses)), transfers);
});

test('재점검 A1: 멤버 상태를 모르면 모두 참여 중으로 보고 "모두 함께"를 거짓으로 띄우지 않는다', () => {
  const three = members.slice(0, 3);
  const twoOfThree = ['a', 'b'];
  const statuses = undefined;
  // 로그인했는데 상태 모름(불러오는 중·첫 불러오기 실패·서버에 없는 모임)
  const unknown = displayActiveMemberIds(three, statuses, true);
  assert.deepEqual([...unknown], ['a', 'b', 'c']);
  const names = splitBaseMembers(three, unknown, twoOfThree).map((m) => m.name);
  assert.equal(expenseSplitLine('민지', ['민지', '준호'], names), '민지 냄, 서연 빼고');
  assert.notEqual(expenseSplitLine('민지', ['민지', '준호'], names), '민지 냄, 모두 함께');
  // 정산 표는 모두 보인다
  assert.deepEqual([...settlementTableMemberIds(members, displayActiveMemberIds(members, statuses, true), [])], members.map((m) => m.id));
  // 예전 방식(빈 집합)은 거짓 "모두 함께"였다
  const emptyNames = splitBaseMembers(three, new Set(), twoOfThree).map((m) => m.name);
  assert.equal(expenseSplitLine('민지', ['민지', '준호'], emptyNames), '민지 냄, 모두 함께');
  // 로그인 안 함 = 모두 참여 중
  assert.deepEqual([...displayActiveMemberIds(members, { a: 'active' }, false)], members.map((m) => m.id));
});

test('재점검 A1: 멤버 상태를 알면 active만 참여 중', () => {
  const statuses = { a: 'active', b: 'active', c: 'active', d: 'removed', e: 'pending', f: 'removed' };
  const known = displayActiveMemberIds(members, statuses, true);
  assert.deepEqual([...known], ['a', 'b', 'c']);
  const names = (ids) => splitBaseMembers(members, known, ids).map((m) => m.name);
  assert.equal(expenseSplitLine('도윤', ['민지', '준호', '서연'], names(['a', 'b', 'c'])), '도윤 냄, 모두 함께');
  assert.equal(expenseSplitLine('민지', ['민지', '준호'], names(['a', 'b'])), '민지 냄, 서연 빼고');
  assert.deepEqual([...settlementTableMemberIds(members, known, expenses)], ['a', 'b', 'c', 'd']);
  // 상태 목록에 없는 멤버는 참여 중이 아님
  assert.ok(!displayActiveMemberIds(members, { a: 'active' }, true).has('b'));
});
