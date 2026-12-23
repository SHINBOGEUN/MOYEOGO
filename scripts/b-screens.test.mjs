import assert from 'node:assert/strict';
import test from 'node:test';
import {
  expenseSplitLine, homeHeadline, memberPaidUsed, perPersonLine, settledOnLine, settlementNoteLine,
  remainderLine, transferProgressLine, tripBarSlots, tripPeopleLine, tripPlanLine, withSubject,
  tripCountLine, tripStatusWord, migrationProgress, statusBarStyleFor, keepKoreanWords,
} from '../src/domain/bScreens.ts';
import { calculateBalances } from '../src/domain/settlement.ts';
import { tripDetailActions } from '../src/domain/screenActions.ts';
import { typeStyle } from '../src/theme/typography.ts';

// 서울 정오 (UTC 03:00)
const at = (y, m, d) => new Date(Date.UTC(y, m - 1, d, 3));
const range = '2026. 10. 16. - 2026. 10. 18.';

test('홈 제목: 예정·당일·여행 중·마지막 날·끝 (규격 8-1)', () => {
  assert.equal(homeHeadline({ name: '여수', dateRange: range }, 0, 0, at(2026, 9, 6)).title, '여수까지 40일');
  assert.equal(homeHeadline({ name: '여수', dateRange: range }, 0, 0, at(2026, 9, 6)).meta, '10월 16일 금요일, 2박 3일');
  assert.equal(homeHeadline({ name: '여수', dateRange: range }, 0, 0, at(2026, 10, 16)).title, '여수, 첫째 날');
  assert.equal(homeHeadline({ name: '여수', dateRange: range, startedAt: 'x' }, 3, 1301600, at(2026, 10, 17)).title, '여수, 둘째 날');
  assert.equal(homeHeadline({ name: '여수', dateRange: range, startedAt: 'x' }, 3, 1301600, at(2026, 10, 18)).title, '여수, 마지막 날');
  assert.equal(homeHeadline({ name: '여수', dateRange: range, startedAt: 'x' }, 3, 1301600, at(2026, 10, 18)).meta, '사진 3장, 1,301,600원');
  assert.equal(homeHeadline({ name: '여수', dateRange: range, endedAt: 'x' }, 0, 0, at(2026, 10, 17)).title, '여수');
  assert.equal(homeHeadline({ name: '당일', dateRange: '2026. 10. 16. - 2026. 10. 16.' }, 0, 0, at(2026, 10, 16)).title, '당일');
  assert.equal(homeHeadline({ name: '강릉', dateRange: '2026. 11. 27. - 2026. 11. 27.' }, 0, 0, at(2026, 11, 27)).title, '강릉');
  assert.equal(tripPlanLine('2026. 11. 27. - 2026. 11. 27.'), '11월 27일 금요일, 당일치기');
});

test('여행 상세·지출 줄 문구', () => {
  assert.equal(tripPeopleLine(['민지', '도윤', '서아'], '민지'), '총무 민지, 도윤 서아');
  assert.equal(tripPeopleLine(['a', 'b', 'c', 'd', 'e', 'f'], 'a'), '총무 a, b c d 외 2명');
  const all = ['민지', '도윤', '서아', '하린'];
  assert.equal(expenseSplitLine('민지', all, all), '민지 냄, 모두 함께');
  assert.equal(expenseSplitLine('민지', ['민지', '도윤', '서아'], all), '민지 냄, 하린 빼고');
  assert.equal(expenseSplitLine('서아', ['서아'], all), '서아 냄, 서아 혼자 몫');
  assert.equal(expenseSplitLine('민지', ['민지', '도윤'], all), '민지 냄, 민지, 도윤');
  assert.equal(withSubject('하린'), '하린이');
  assert.equal(withSubject('서아'), '서아가');
});

test('지출 입력·정산 문구', () => {
  assert.equal(perPersonLine(9000, 3), '한 사람 3,000원');
  assert.equal(perPersonLine(10000, 3), '한 사람 약 3,333원');
  assert.equal(perPersonLine(0, 3), null);
  assert.equal(settlementNoteLine(3, '여수', 1301600), '세 번만 보내면 여수에서 쓴 1,301,600원이 모두 정리돼요');
  assert.equal(transferProgressLine(2, 3), '세 번 중 두 번 확인됐어요');
  assert.equal(transferProgressLine(3, 3), '세 번 모두 확인됐어요');
  const mem = [{ id: 'a', name: '민지' }, { id: 'b', name: '도윤' }, { id: 'c', name: '서아' }];
  assert.equal(remainderLine(10002, ['a', 'b', 'c'], mem), null);
  assert.equal(remainderLine(10001, ['a', 'b', 'c'], mem), '남는 2원은 민지, 도윤이 1원씩 더 내요');
  assert.equal(settledOnLine('2026-10-20T01:00:00.000Z'), '10월 20일 정산을 마쳤어요');
});

test('멤버별 낸 돈·쓴 돈의 차이 = 정산 잔액 (계산 규칙 그대로)', () => {
  const members = [{ id: 'a', name: '민지' }, { id: 'b', name: '도윤' }, { id: 'c', name: '서아' }];
  const expenses = [
    { id: '1', title: 'x', amount: 10000, payerId: 'a', participantIds: ['a', 'b', 'c'] },
    { id: '2', title: 'y', amount: 7001, payerId: 'c', participantIds: ['b', 'c'] },
  ];
  const rows = memberPaidUsed(members, expenses);
  const balances = calculateBalances(members, expenses);
  for (const row of rows) assert.equal(row.diff, balances[row.id] ?? 0);
  assert.equal(rows.reduce((sum, row) => sum + row.used, 0), 17001);
});

test('여행 상세 아래 버튼 줄 자리 (조건은 tripDetailActions 그대로)', () => {
  const base = { phase: 'planned', settled: false, expenseCount: 3, canConfirmStart: false, canDeleteTrip: false };
  const slot = (patch) => {
    const result = tripBarSlots(tripDetailActions({ ...base, ...patch }));
    return [result.left?.id ?? null, result.rest.map((item) => item.id)];
  };
  assert.deepEqual(slot({}), ['openSettlement', ['bet']]);
  assert.deepEqual(slot({ phase: 'inProgress' }), ['openSettlement', ['bet', 'endTrip']]);
  assert.deepEqual(slot({ canConfirmStart: true }), ['openSettlement', ['addExpense', 'bet']]);
  assert.deepEqual(slot({ phase: 'ended' }), ['bet', []]);
  assert.deepEqual(slot({ phase: 'ended', settled: true }), ['bet', []]);
});

test('글자 규격 §2: 밤은 얇게, 낮·노을은 한 단계 굵게', () => {
  assert.deepEqual(typeStyle('title', true), { fontSize: 30, lineHeight: 40, letterSpacing: -0.9, fontWeight: '300' });
  assert.equal(typeStyle('title', false).fontWeight, '400');
  assert.equal(typeStyle('metaStrong', false).fontWeight, '600');
});

test('여행 탭·이전 문구 (261222_54a 규격 8-4·8-14)', () => {
  assert.equal(tripCountLine(4, 3092100), '네 번의 여행, 3,092,100원');
  assert.equal(tripCountLine(1, 0), '한 번의 여행, 0원');
  assert.equal(tripCountLine(10, 1000), '10번의 여행, 1,000원');
  assert.equal(tripCountLine(12, 1000), '12번의 여행, 1,000원');
  assert.equal(tripStatusWord('정산완료'), '정산 완료');
  assert.equal(tripStatusWord('진행중'), '여행 중');
  assert.equal(tripStatusWord('여행 예정'), '여행 예정');
  assert.deepEqual(migrationProgress(11, 24), { line: '사진 24장 중 11장', ratio: 11 / 24 });
  assert.deepEqual(migrationProgress(5, 0), { line: '사진 0장 중 0장', ratio: 0 });
  assert.equal(migrationProgress(30, 24).ratio, 1);
});

test('상태바 글자색: 사진이 상태바 밑 전체면 밝게, 아니면 테마 (1단계 캡처 피드백 3)', () => {
  assert.equal(statusBarStyleFor('dark', 'full'), 'light');
  assert.equal(statusBarStyleFor('light', 'full'), 'light');
  assert.equal(statusBarStyleFor('dark', 'none'), 'dark');
  assert.equal(statusBarStyleFor('light', 'none'), 'light');
  assert.equal(statusBarStyleFor('dark', 'left'), 'dark');
});

test('한글 낱말 안에서는 줄이 바뀌지 않게 이음표, 띄어쓰기는 그대로 (261223_55)', () => {
  const J = '\u2060';
  assert.equal(keepKoreanWords('6자리 번호'), `6${J}자${J}리 번${J}호`);
  assert.equal(keepKoreanWords('정리돼요.'), `정${J}리${J}돼${J}요${J}.`);
  assert.equal(keepKoreanWords('abc 123'), 'abc 123');
  assert.equal(keepKoreanWords(keepKoreanWords('여러 명')), keepKoreanWords('여러 명'));
  assert.equal(keepKoreanWords('여러 명').replaceAll(J, ''), '여러 명');
});
