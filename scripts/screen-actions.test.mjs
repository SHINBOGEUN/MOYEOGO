import assert from 'node:assert/strict';
import test from 'node:test';
import { HEADER_ACTION_IDS, groupDetailActions, groupsListActions, headerButtons, homeActions, homeActiveTripIndex, settlementBarActions, tripDetailActions, wideColumnInset } from '../src/domain/screenActions.ts';

// 배경버튼_개편안.md §5 표 그대로 (작업지시 261222_45)
const ids = (items) => items.map((item) => (item.disabled ? `${item.id}(off)` : item.id));
const trip = (patch) => tripDetailActions({ phase: 'planned', settled: false, expenseCount: 3, canConfirmStart: false, canDeleteTrip: true, ...patch });

test('여행 상세: §5 상태별 주 버튼·빠른 메뉴·⋯ 시트', () => {
  const rows = [
    // [이름, 입력, 주, 빠른 메뉴, 시트, 제목 줄 +추가]
    ['예정', { phase: 'planned' }, 'addExpense', ['openSettlement', 'bet'], ['editTrip', 'deleteTrip'], false],
    ['예정 0건', { phase: 'planned', expenseCount: 0 }, 'addExpense', ['openSettlement(off)', 'bet'], ['editTrip', 'deleteTrip'], false],
    ['예정 + 시작 요청', { phase: 'planned', canConfirmStart: true }, 'startTrip', ['addExpense', 'openSettlement', 'bet'], ['editTrip', 'deleteTrip'], true],
    ['예정 + 시작 요청 0건', { phase: 'planned', canConfirmStart: true, expenseCount: 0 }, 'startTrip', ['addExpense', 'openSettlement(off)', 'bet'], ['editTrip', 'deleteTrip'], false],
    ['여행 중', { phase: 'inProgress' }, 'addExpense', ['openSettlement', 'bet', 'endTrip'], ['editTrip', 'deleteTrip'], false],
    ['여행 중 0건', { phase: 'inProgress', expenseCount: 0 }, 'addExpense', ['openSettlement(off)', 'bet', 'endTrip'], ['editTrip', 'deleteTrip'], false],
    ['끝남 n≥1', { phase: 'ended' }, 'openSettlement', ['bet'], ['editTrip', 'reopenTrip', 'deleteTrip'], true],
    ['끝남 n=0', { phase: 'ended', expenseCount: 0 }, 'addExpense', ['openSettlement(off)', 'bet'], ['editTrip', 'reopenTrip', 'deleteTrip'], false],
    ['정산 완료', { phase: 'ended', settled: true }, 'openSettlement', ['bet'], ['editTrip', 'deleteTrip'], false],
  ];
  for (const [name, input, primary, quick, sheet, listAdd] of rows) {
    const result = trip(input);
    assert.equal(result.primary.id, primary, `${name} 주`);
    assert.deepEqual(ids(result.quick), quick, `${name} 빠른 메뉴`);
    assert.deepEqual(result.sheet.map((item) => item.id), sheet, `${name} 시트`);
    assert.equal(result.showListAdd, listAdd, `${name} +추가`);
  }
});

test('여행 상세: 정산 완료 주 버튼은 초록, 그 밖은 기본', () => {
  assert.equal(trip({ phase: 'ended', settled: true }).primary.tone, 'success');
  assert.equal(trip({ phase: 'ended' }).primary.tone, 'primary');
});

test('여행 상세: 권한 없으면 삭제 숨김(비활성 아님), 위험 항목은 마지막', () => {
  assert.deepEqual(trip({ canDeleteTrip: false }).sheet.map((item) => item.id), ['editTrip']);
  const sheet = trip({ phase: 'ended' }).sheet;
  assert.equal(sheet.at(-1).id, 'deleteTrip');
  assert.equal(sheet.at(-1).danger, true);
  assert.ok(sheet.slice(0, -1).every((item) => !item.danger));
});

test('여행 상세: 정산 완료 뒤 지출 추가 자리 없음, 진행 중이면 여행 종료는 남김(지금 코드 유지)', () => {
  for (const phase of ['planned', 'inProgress', 'ended']) {
    const result = trip({ phase, settled: true, canConfirmStart: true });
    assert.notEqual(result.primary.id, 'addExpense');
    assert.ok(!result.quick.some((item) => item.id === 'addExpense'));
    assert.equal(result.showListAdd, false);
  }
  assert.deepEqual(ids(trip({ phase: 'inProgress', settled: true }).quick), ['bet', 'endTrip']);
});

test('261223_58 여행 상세: 저장은 시작 전 + 날짜로 여행 중 → 여행 종료만 더함', () => {
  const dated = trip({ dateInProgress: true });
  const plain = trip({ dateInProgress: false });
  assert.ok(dated.quick.some((item) => item.id === 'endTrip'));
  assert.ok(!plain.quick.some((item) => item.id === 'endTrip'));
  assert.ok(!trip({}).quick.some((item) => item.id === 'endTrip'));
  // 종료 말고는 같음 (주 버튼·지출 추가·정산·시트)
  assert.deepEqual(dated.primary, plain.primary);
  assert.deepEqual(dated.quick.filter((item) => item.id !== 'endTrip'), plain.quick);
  assert.deepEqual(dated.sheet, plain.sheet);
  assert.equal(dated.showListAdd, plain.showListAdd);
  // 시작 확인 알림이 있어도 startTrip은 그대로, 종료는 날짜로 추가
  const confirm = trip({ canConfirmStart: true, dateInProgress: true });
  assert.equal(confirm.primary.id, 'startTrip');
  assert.ok(confirm.quick.some((item) => item.id === 'endTrip'));
  // 이미 종료된 여행은 날짜와 상관없이 종료 없음
  assert.ok(!trip({ phase: 'ended', dateInProgress: true }).quick.some((item) => item.id === 'endTrip'));
});

test('모임 상세: 모임장·총무 아님·일반·비회원', () => {
  const base = { canEditGroup: true, isGroupOwner: true, isServerGroup: true, isAccountMember: true, inviteOpen: false };
  const owner = groupDetailActions(base);
  assert.equal(owner.primary, 'createTrip');
  // 261224_62: 초대 링크 → 얼굴 줄, 모임 수정 → ⋯ 맨 위
  assert.deepEqual(owner.quick, []);
  assert.equal(owner.faceRowInvite, true);
  assert.deepEqual(owner.sheet, [{ id: 'editGroup' }, { id: 'deleteGroup', danger: true }]);

  const inviting = groupDetailActions({ ...base, inviteOpen: true });
  assert.equal(inviting.primary, 'issueInvite');
  assert.equal(inviting.createTripSmall, true);

  const member = groupDetailActions({ ...base, isGroupOwner: false, canEditGroup: false, inviteOpen: true });
  assert.equal(member.primary, 'createTrip');
  assert.deepEqual(member.quick, []);
  assert.equal(member.faceRowInvite, false);
  assert.deepEqual(member.sheet, [{ id: 'leaveGroup', danger: true }]);

  const guest = groupDetailActions({ ...base, isGroupOwner: false, canEditGroup: false, isAccountMember: false });
  assert.deepEqual(guest.quick, []);
  assert.deepEqual(guest.sheet, []);
  assert.equal(guest.faceRowInvite, false);

  const localOwner = groupDetailActions({ ...base, isServerGroup: false });
  assert.equal(localOwner.faceRowInvite, false);
  assert.deepEqual(localOwner.sheet, [{ id: 'editGroup' }, { id: 'deleteGroup', danger: true }]);
});

test('홈: 모임 0·1·2개, 표지 사진 추가 조건', () => {
  assert.deepEqual(homeActions({ groupCount: 0, hasHomeTrip: false, hasCover: false }), { primary: 'createFirstGroup', tripIndex: -1, createTripTarget: 'none', showCoverAdd: false, createTripDisabled: false, addExpenseDisabled: false, small: [], whoPays: null });
  assert.equal(homeActions({ groupCount: 1, hasHomeTrip: true, hasCover: false }).createTripTarget, 'pick'); // 261224_62: 1개여도 시트
  assert.equal(homeActions({ groupCount: 1, hasHomeTrip: true, hasCover: false }).showCoverAdd, true);
  assert.equal(homeActions({ groupCount: 3, hasHomeTrip: true, hasCover: true }).createTripTarget, 'pick');
  assert.equal(homeActions({ groupCount: 3, hasHomeTrip: true, hasCover: true }).showCoverAdd, false);
});

test('홈 긴 버튼(261223 §10-1): 여행 중이면 그 여행의 지출 추가 + 정산·사진 넣기 (261225_66a: 누가 쏠까는 한 줄로 빠짐)', () => {
  const planned = { phase: 'planned', settled: false, expenseCount: 0 };
  const ended = { phase: 'ended', settled: false, expenseCount: 2 };
  const live = (expenseCount) => ({ phase: 'inProgress', settled: false, expenseCount });
  const base = { groupCount: 2, hasHomeTrip: true, hasCover: true };
  const smallIds = (result) => result.small.map((item) => item.id);

  // 여행 중 없음: 지금 그대로(새 여행 만들기, 첫째 여행), 작은 버튼 없음
  const none = homeActions({ ...base, trips: [ended, planned] });
  assert.equal(none.primary, 'createTrip');
  assert.equal(none.tripIndex, 0);
  assert.deepEqual(none.small, []);

  // 예정만: 그대로
  const plannedOnly = homeActions({ ...base, trips: [planned, planned] });
  assert.equal(plannedOnly.primary, 'createTrip');
  assert.equal(plannedOnly.tripIndex, 0);

  // 하나: 그 여행이 홈 큰 여행이고 지출 추가. 지출 0개면 정산은 비활성(여행 상세와 같음)
  const one = homeActions({ ...base, trips: [planned, live(0), ended] });
  assert.equal(one.primary, 'addExpense');
  assert.equal(one.tripIndex, 1);
  assert.deepEqual(smallIds(one), ['openSettlement', 'addPhotos']);
  assert.equal(one.small[0].disabled, true);
  assert.equal(homeActions({ ...base, trips: [live(3)] }).small[0].disabled, false);

  // 둘 이상: 순서상 첫째
  assert.equal(homeActions({ ...base, trips: [ended, live(1), live(5)] }).tripIndex, 1);
  assert.equal(homeActiveTripIndex([live(1), live(5)]), 0);

  // 이미 정산된 여행은 여행 중으로 보지 않음
  const settled = homeActions({ ...base, trips: [{ phase: 'inProgress', settled: true, expenseCount: 3 }, ended] });
  assert.equal(settled.primary, 'createTrip');
  assert.equal(settled.tripIndex, 0);
  assert.deepEqual(settled.small, []);

  // 지출 추가를 못 하는 상태(초안 처리 중)면 비활성, 여행 중이 아니면 관계없음
  assert.equal(homeActions({ ...base, trips: [live(1)], addExpenseBlocked: true }).addExpenseDisabled, true);
  assert.equal(homeActions({ ...base, trips: [live(1)] }).addExpenseDisabled, false);
  assert.equal(homeActions({ ...base, trips: [ended], addExpenseBlocked: true }).addExpenseDisabled, false);

  // 모임 0개는 그대로 첫 모임 만들기
  assert.equal(homeActions({ groupCount: 0, hasHomeTrip: false, hasCover: false, trips: [] }).primary, 'createFirstGroup');
});

test('모임 목록: 초대 입력 칸을 열면 초대 확인이 주', () => {
  assert.deepEqual(groupsListActions({ invitePasteOpen: false }), { primary: 'createGroup', createGroupSmall: false });
  assert.deepEqual(groupsListActions({ invitePasteOpen: true }), { primary: 'confirmInvite', createGroupSmall: true });
});

test('정산 결과: 단계 × 총무 여부', () => {
  const base = { loading: false, loadFailed: false, busy: false, statusSyncOk: true, canSync: true, hasRequest: false, settled: false, isTreasurer: true, transferCount: 2 };
  const bar = (patch) => settlementBarActions({ ...base, ...patch });
  assert.deepEqual(bar({}), { primary: { id: 'sendRequest', disabled: false }, small: 'markComplete' });
  assert.deepEqual(bar({ isTreasurer: false }), { primary: { id: 'markComplete' }, small: null });
  assert.deepEqual(bar({ hasRequest: true }), { primary: null, small: null });
  assert.deepEqual(bar({ hasRequest: true, settled: true }), { primary: null, small: 'reopen' });
  assert.deepEqual(bar({ settled: true }), { primary: null, small: 'reopen' });
  // 요청 중: 주 버튼은 남고(요청 중…), 정산 완료 처리는 숨김 — 지금 조건 그대로
  assert.deepEqual(bar({ busy: true }), { primary: { id: 'sendRequest', disabled: true }, small: null });
  // 송금 0건 총무 → 정산 완료 처리가 주
  assert.deepEqual(bar({ transferCount: 0 }), { primary: { id: 'markComplete' }, small: null });
  // 로딩·실패면 버튼 줄 없음
  assert.deepEqual(bar({ loading: true }), { primary: null, small: null });
  assert.deepEqual(bar({ loadFailed: true }), { primary: null, small: null });
  // 동기화 불가: 송금 요청 비활성, 상태 버튼 숨김
  assert.deepEqual(bar({ canSync: false, statusSyncOk: false }), { primary: { id: 'sendRequest', disabled: true }, small: null, statusHiddenReason: 'noServer' });
  // 261223_55: 서버 연결만 없어 숨으면 이유 한 줄(버튼 조건은 그대로)
  assert.deepEqual(bar({ isTreasurer: false, statusSyncOk: false, canSync: false }), { primary: null, small: null, statusHiddenReason: 'noServer' });
  assert.deepEqual(bar({ settled: true, statusSyncOk: false, canSync: false }), { primary: null, small: null, statusHiddenReason: 'noServer' });
  assert.deepEqual(bar({ loading: true, statusSyncOk: false }), { primary: null, small: null });
  assert.deepEqual(bar({ hasRequest: true, statusSyncOk: false }), { primary: null, small: null });
});

test('261222_46: 정산 완료면 지출 줄 수정·삭제 숨김, 그 밖은 보임', () => {
  for (const phase of ['planned', 'inProgress', 'ended']) {
    assert.equal(trip({ phase, settled: true }).showExpenseRowActions, false, `${phase} 정산 완료`);
    assert.equal(trip({ phase }).showExpenseRowActions, true, phase);
  }
});

test('261222_46: 홈 새 여행 만들기는 모임 상세와 같은 조건으로 비활성', () => {
  assert.equal(homeActions({ groupCount: 2, hasHomeTrip: true, hasCover: true, createTripBlocked: true }).createTripDisabled, true);
  assert.equal(homeActions({ groupCount: 2, hasHomeTrip: true, hasCover: true, createTripBlocked: false }).createTripDisabled, false);
  assert.equal(homeActions({ groupCount: 0, hasHomeTrip: false, hasCover: false, createTripBlocked: true }).createTripDisabled, false);
});

test('261222_46: 펼침(600 이상)만 540 가운데 열', () => {
  assert.equal(wideColumnInset(390, 600, 540), 0);
  assert.equal(wideColumnInset(599, 600, 540), 0);
  assert.equal(wideColumnInset(600, 600, 540), 30);
  assert.equal(wideColumnInset(884, 600, 540), 172);
});

test('머리줄: 접음·펼침의 화면 동작 버튼(⋯·문자에서 읽기)이 같다 (261223_55 기능 점검 높음 1)', () => {
  const actions = (plan) => plan.trailing.filter((id) => HEADER_ACTION_IDS.includes(id));
  // [화면, 탭 뿌리, 펼치면 모임 두 칸, B안, ⋯ 있음, 문자에서 읽기]
  const screens = [
    ['모임 상세(소유자·멤버)', false, true, true, true, false],
    ['모임 상세(⋯ 없음)', false, true, true, false, false],
    ['모임 목록', true, true, true, false, false],
    ['홈', true, false, true, false, false],
    ['여행 상세', false, false, true, true, false],
    ['지출 추가', false, false, true, false, true],
    ['지출 수정', false, false, true, false, false],
  ];
  for (const [name, primaryTab, groupsWideWhenOpen, bScreen, hasMore, readPayment] of screens) {
    const base = { primaryTab, bScreen, hasMore, readPayment, accountTrailing: false };
    const folded = headerButtons({ ...base, groupsWide: false });
    const unfolded = headerButtons({ ...base, groupsWide: groupsWideWhenOpen });
    assert.deepEqual(actions(unfolded), actions(folded), name);
    if (hasMore) assert.ok(unfolded.trailing.includes('more'), `${name}: 펼침에도 ⋯`);
  }
  // 펼친 모임 상세 = 탭 뿌리 머리줄(⋯ → 종 → 계정), 접으면 뒤로 + ⋯만
  assert.deepEqual(headerButtons({ primaryTab: false, groupsWide: true, bScreen: true, hasMore: true, readPayment: false, accountTrailing: true }).trailing, ['more', 'bell', 'account']);
  assert.deepEqual(headerButtons({ primaryTab: false, groupsWide: false, bScreen: true, hasMore: true, readPayment: false, accountTrailing: true }), { root: false, trailing: ['more'] });
});

// 261224_64 규격 8-2 상태별 버튼 표: 6번 줄 순서·조건 (쓴 돈 옆 채운 버튼은 primary 그대로)
test('여행 상세 6번 줄: 상태별 작은 글자 버튼', async () => {
  const { tripDetailRow } = await import('../src/domain/screenActions.ts');
  const rows = [
    // 261225_66a: 예정·시작 대기·여행 중은 '누가 쏠까?'가 버튼 줄 아래 한 줄로 빠짐(betEntry 'row')
    ['예정', { phase: 'planned' }, 'addExpense', ['openSettlement', 'addPhotos']],
    ['예정 시작 뜸', { phase: 'planned', canConfirmStart: true }, 'startTrip', ['addExpense', 'openSettlement', 'addPhotos']],
    ['예정 시작 뜸 + 날짜로 여행 중', { phase: 'planned', canConfirmStart: true, dateInProgress: true }, 'startTrip', ['addExpense', 'openSettlement', 'addPhotos', 'endTrip']],
    ['여행 중', { phase: 'inProgress' }, 'addExpense', ['openSettlement', 'addPhotos', 'endTrip']],
    ['날짜로 여행 중(시작 안 누름)', { phase: 'planned', dateInProgress: true }, 'addExpense', ['openSettlement', 'addPhotos', 'endTrip']],
    ['종료 지출 있음', { phase: 'ended' }, 'openSettlement', ['addExpense', 'addPhotos', 'bet']],
    ['종료 0건', { phase: 'ended', expenseCount: 0 }, 'addExpense', ['openSettlement(off)', 'addPhotos', 'bet']],
    ['정산 완료', { phase: 'ended', settled: true }, 'openSettlement', ['addPhotos', 'bet']],
    ['정산 완료 0건', { phase: 'ended', settled: true, expenseCount: 0 }, 'openSettlement', ['addPhotos', 'bet']],
  ];
  for (const [name, input, primary, row] of rows) {
    const actions = trip(input);
    assert.equal(actions.primary.id, primary, `${name} 채운 버튼`);
    assert.deepEqual(ids(tripDetailRow(actions)), row, `${name} 6번 줄`);
    assert.ok(!tripDetailRow(actions).some((item) => item.id === actions.primary.id), `${name} 채운 버튼과 겹침 없음`);
  }
});

// 261225_66a "누가 쏠까?" 입구 (구성안 261225_내기입구_시안 1·2절)
test('누가 쏠까 입구: 여행 상태별 한 줄 / 글자 버튼', async () => {
  const { tripBetEntry, tripDetailRow } = await import('../src/domain/screenActions.ts');
  assert.equal(tripBetEntry('planned', false), 'row');
  assert.equal(tripBetEntry('inProgress', false), 'row');
  assert.equal(tripBetEntry('ended', false), 'text');
  assert.equal(tripBetEntry('ended', true), 'text');
  assert.equal(tripBetEntry('inProgress', true), 'text');
  const rows = [
    [{ phase: 'planned' }, 'row'],
    [{ phase: 'planned', canConfirmStart: true }, 'row'],
    [{ phase: 'inProgress' }, 'row'],
    [{ phase: 'ended' }, 'text'],
    [{ phase: 'ended', settled: true }, 'text'],
  ];
  for (const [input, entry] of rows) {
    const actions = trip(input);
    assert.equal(actions.betEntry, entry, JSON.stringify(input));
    // 보일지는 그대로(quick에 bet), 같은 입구가 둘이 되지 않음: 한 줄이면 버튼 줄에 없고 글자 버튼이면 버튼 줄에 있음
    assert.ok(actions.quick.some((item) => item.id === 'bet'));
    assert.equal(tripDetailRow(actions).some((item) => item.id === 'bet'), entry === 'text');
  }
});

test('누가 쏠까 입구: 홈은 큰 여행 + 게임 참가자 후보 2명 이상이면 여행 전·중·뒤 같은 자리', () => {
  const base = { groupCount: 1, hasHomeTrip: true, hasCover: true };
  const planned = { phase: 'planned', settled: false, expenseCount: 0 };
  const live = { phase: 'inProgress', settled: false, expenseCount: 2 };
  const ended = { phase: 'ended', settled: true, expenseCount: 2 };
  assert.equal(homeActions({ ...base, trips: [planned], homeBetCandidateCount: 3 }).whoPays, 'afterLong');
  assert.equal(homeActions({ ...base, trips: [ended], homeBetCandidateCount: 2 }).whoPays, 'afterLong');
  // 여행 중: 정산/사진 넣기 줄 아래
  assert.equal(homeActions({ ...base, trips: [live], homeBetCandidateCount: 5 }).whoPays, 'afterSmall');
  // 1명·0명·수 없음·여행 없음이면 숨김
  assert.equal(homeActions({ ...base, trips: [planned] }).whoPays, null);
  assert.equal(homeActions({ ...base, trips: [live], homeBetCandidateCount: 1 }).whoPays, null);
  assert.equal(homeActions({ ...base, trips: [planned], homeBetCandidateCount: 0 }).whoPays, null);
  assert.equal(homeActions({ groupCount: 1, hasHomeTrip: false, hasCover: false, homeBetCandidateCount: 4 }).whoPays, null);
  assert.equal(homeActions({ groupCount: 0, hasHomeTrip: false, hasCover: false }).whoPays, null);
  // 작은 버튼 줄에는 더 이상 없음
  assert.ok(!homeActions({ ...base, trips: [live], homeBetCandidateCount: 5 }).small.some((item) => item.id === 'bet'));
});

test('누가 쏠까 홈 입구(66c M1·L5): 준비 화면과 같은 수(getBetCandidates), 위 "멤버 N명"과 다르면 수 없이', async () => {
  const { getBetCandidates } = await import('../src/domain/tripBet.ts');
  const { isMemberActiveForDisplay } = await import('../src/domain/remoteGroupRefresh.ts');
  const { homeWhoPaysText } = await import('../src/domain/screenActions.ts');
  const base = { groupCount: 1, hasHomeTrip: true, hasCover: true, trips: [{ phase: 'planned', settled: false, expenseCount: 0 }] };
  const members = (n) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, name: `친구${i}` }));
  // App과 같은 계산: 후보 = getBetCandidates, 위 줄 수 = 참여 중(로그인 + 상태 확인됨일 때만)
  const view = (list, statuses, loggedIn) => {
    const candidateCount = getBetCandidates(list, statuses).length;
    const shownMemberCount = list.filter((m) => isMemberActiveForDisplay(m.id, statuses?.[m.id], loggedIn)).length;
    return { whoPays: homeActions({ ...base, homeBetCandidateCount: candidateCount }).whoPays, candidateCount, ...homeWhoPaysText({ groupName: '대학 동기', candidateCount, shownMemberCount }) };
  };
  // 참여 5 + 초대 대기 1: 준비 화면 6명 → 홈도 6명 기준, 위 줄 5명과 달라 수 없이
  const six = members(6);
  const r1 = view(six, { m0: 'active', m1: 'active', m2: 'active', m3: 'active', m4: 'active', m5: 'pending' }, true);
  assert.equal(r1.candidateCount, 6);
  assert.equal(r1.whoPays, 'afterLong');
  assert.equal(r1.description, '대학 동기에서 커피 살 사람 뽑기');
  assert.equal(r1.accessibilityLabel, '누가 쏠까, 대학 동기에서 커피 살 사람 뽑기');
  // 참여 1 + 초대 대기 1: 여행 상세처럼 2명이라 홈에도 보임
  const r2 = view(members(2), { m0: 'active', m1: 'pending' }, true);
  assert.equal(r2.candidateCount, 2);
  assert.equal(r2.whoPays, 'afterLong');
  assert.equal(r2.description, '대학 동기에서 커피 살 사람 뽑기');
  // 로그인 사용자의 기기에만 있는 모임(서버 상태 없음): 후보 3명 → 보임, 위 줄 수(0)와 달라 수 없이
  const r3 = view(members(3), undefined, true);
  assert.equal(r3.candidateCount, 3);
  assert.equal(r3.whoPays, 'afterLong');
  assert.equal(r3.description, '대학 동기에서 커피 살 사람 뽑기');
  // 모두 참여 중이면 수가 같아 "N명 중", 읽어 주기에 모임·수
  const r4 = view(members(5), { m0: 'active', m1: 'active', m2: 'active', m3: 'active', m4: 'active' }, true);
  assert.equal(r4.description, '대학 동기 5명 중 커피 살 사람 뽑기');
  assert.equal(r4.accessibilityLabel, '누가 쏠까, 대학 동기 5명 중 커피 살 사람 뽑기');
  // 비로그인: 모두 참여 중 → 수 같음
  assert.equal(view(members(4), undefined, false).description, '대학 동기 4명 중 커피 살 사람 뽑기');
  // 위 줄이 수를 안 보여 주면(확인 중) 수 없이
  assert.equal(homeWhoPaysText({ groupName: '대학 동기', candidateCount: 4, shownMemberCount: null }).description, '대학 동기에서 커피 살 사람 뽑기');
  // 탈퇴한 사람은 빠져 1명 → 숨김
  assert.equal(view(members(2), { m0: 'active', m1: 'removed' }, true).whoPays, null);
});

test('누가 쏠까 입구: 이름·설명·읽어 주기 글', async () => {
  const { WHO_PAYS_NAME, WHO_PAYS_A11Y, whoPaysDescription } = await import('../src/domain/screenActions.ts');
  assert.equal(WHO_PAYS_NAME, '누가 쏠까?');
  assert.equal(WHO_PAYS_A11Y, '누가 쏠까, 게임으로 커피 살 사람 뽑기');
  assert.equal(whoPaysDescription({ place: 'trip' }), '룰렛, 사다리로 커피 살 사람 뽑기');
  assert.equal(whoPaysDescription({ place: 'trip', wide: true }), '커피 살 사람 뽑는 게임');
  assert.equal(whoPaysDescription({ place: 'home', groupName: '대학 동기', memberCount: 5 }), '대학 동기 5명 중 커피 살 사람 뽑기');
  assert.equal(whoPaysDescription({ place: 'home', groupName: '대학 동기', memberCount: null }), '커피 살 사람 뽑는 게임');
});

test('누가 쏠까 입구: App.tsx에 보이는 "내기" 글자·읽어 주기가 남지 않음', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  assert.ok(!/label="내기"|'내기 하기'|"내기 하기"|label: '내기'|bet: '내기/.test(app));
  assert.match(app, /<WhoPaysEntry/);
  assert.match(app, /openTripBet\('home'\)/);
});
