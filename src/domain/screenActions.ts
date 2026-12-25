// 화면별 "어떤 버튼을 어디에 보일지" 규칙 (작업지시 261222_45, 정본 docs/02_디자인/배경버튼_개편안.md §4·§5).
// 조건은 지금 앱 코드의 조건을 그대로 받는다(권한·정산 계산은 여기서 바꾸지 않음). 여기서는 자리만 정한다:
//   primary = 폭 전체 주 버튼 1개, quick = 빠른 메뉴 칸(2~4, 1개면 작은 버튼), sheet = 머리줄 ⋯ 시트 항목.
// 권한이 없으면 목록에서 빠짐(숨김), 상태 때문에 잠시 못 쓰면 disabled: true (진짜 비활성, 토스트 없음).

export type ActionItem<Id extends string> = { id: Id; disabled?: boolean };
export type SheetItem<Id extends string> = { id: Id; danger?: boolean };

// ── 여행 상세 ──
export type TripPhase = 'planned' | 'inProgress' | 'ended';
export type TripActionId = 'addExpense' | 'startTrip' | 'openSettlement' | 'bet' | 'endTrip';
export type TripSheetId = 'editTrip' | 'reopenTrip' | 'deleteTrip';

export type TripActionInput = {
  phase: TripPhase;
  settled: boolean;
  expenseCount: number;
  /** 예정 + 시작 요청 알림이 있는 참여 중 회원 (지금 "여행 시작 확인" 조건) */
  canConfirmStart: boolean;
  /** 지금 "여행 삭제" 버튼이 보이는 조건(서버 모임·모임장·참여 중·최신 확인) */
  canDeleteTrip: boolean;
  /** 261223_58: 저장 상태와 상관없이 휴대폰 오늘 날짜로 여행 중(isTripInProgressOn). planned일 때만 '여행 종료'에 쓴다 */
  dateInProgress?: boolean;
};

export type TripActions = {
  primary: ActionItem<TripActionId> & { tone: 'primary' | 'success' };
  quick: ActionItem<TripActionId>[];
  sheet: SheetItem<TripSheetId>[];
  /** 지출 내역 제목 줄 "＋ 추가" (원칙 8 예외 + pm 보충: 주 버튼이 지출 추가면 숨김) */
  showListAdd: boolean;
  /** 지출 줄 수정·삭제 버튼 (261222_46: 정산 완료면 숨김. 앱·서버 막는 코드는 그대로) */
  showExpenseRowActions: boolean;
  /**
   * 261225_66a "누가 쏠까?" 입구 모양 (quick에 'bet'이 있을 때만 의미). 보일지 조건은 quick 그대로.
   * 'row' = 버튼 줄 아래 설명 있는 한 줄(예정·시작 대기·여행 중), 'text' = 버튼 줄 글자 버튼(종료·정산 완료)
   */
  betEntry: TripBetEntry;
};

export type TripBetEntry = 'row' | 'text';
/** 261225_66a: 종료·정산 완료 = 글자 버튼(지난 여행은 사진이 먼저), 그 밖 = 한 줄 */
export function tripBetEntry(phase: TripPhase, settled: boolean): TripBetEntry {
  return settled || phase === 'ended' ? 'text' : 'row';
}

export function tripDetailActions(input: TripActionInput): TripActions {
  const { phase, settled, expenseCount, canConfirmStart, canDeleteTrip, dateInProgress = false } = input;
  const noExpense = expenseCount === 0;
  const settlement: ActionItem<TripActionId> = { id: 'openSettlement', disabled: noExpense };
  const bet: ActionItem<TripActionId> = { id: 'bet' };

  let primary: TripActions['primary'];
  let quick: ActionItem<TripActionId>[];
  if (settled) {
    primary = { id: 'openSettlement', tone: 'success', disabled: noExpense };
    quick = [bet];
  } else if (phase === 'planned' && canConfirmStart) {
    primary = { id: 'startTrip', tone: 'primary' };
    quick = [{ id: 'addExpense' }, settlement, bet];
  } else if (phase === 'ended' && !noExpense) {
    primary = { id: 'openSettlement', tone: 'primary' };
    quick = [bet];
  } else {
    primary = { id: 'addExpense', tone: 'primary' };
    quick = [settlement, bet];
  }
  // "여행 종료"는 진행 중일 때 빠른 메뉴에만. 지금 코드는 정산 완료여도 진행 중이면 여행 종료를 보여 주므로 남긴다
  // 261223_58: 시작 전으로 저장돼 있어도 날짜로 여행 중이면 종료할 수 있게 (다른 버튼 조건은 그대로)
  if (phase === 'inProgress' || (phase === 'planned' && dateInProgress)) quick.push({ id: 'endTrip' });

  const sheet: SheetItem<TripSheetId>[] = [{ id: 'editTrip' }];
  if (phase === 'ended' && !settled) sheet.push({ id: 'reopenTrip' });
  if (canDeleteTrip) sheet.push({ id: 'deleteTrip', danger: true });

  const showListAdd = expenseCount > 0 && !settled && primary.id !== 'addExpense';
  return { primary, quick, sheet, showListAdd, showExpenseRowActions: !settled, betEntry: tripBetEntry(phase, settled) };
}

/**
 * 261224_64 규격 8-2: 여행 상세 6번 줄(작은 글자 버튼) 순서 — 지출 추가, 정산 보기, 사진 넣기, 누가 쏠까?, 여행 종료.
 * 261225_66a: '누가 쏠까?'는 betEntry가 'text'일 때만 이 줄에(한 줄 입구일 땐 빠짐 → 같은 입구 둘 금지).
 * 조건은 tripDetailActions 그대로: quick 항목 + 옛 "목록 제목 아래 지출 추가"(showListAdd)가 이 줄로 옮겨 옴. 사진 넣기는 늘.
 * 쓴 돈 옆 채운 버튼(primary)과 같은 동작은 이 줄에 다시 넣지 않는다.
 */
export type TripRowId = 'addExpense' | 'openSettlement' | 'addPhotos' | 'bet' | 'endTrip';
export function tripDetailRow(actions: Pick<TripActions, 'primary' | 'quick' | 'showListAdd'> & { betEntry?: TripBetEntry }): ActionItem<TripRowId>[] {
  const quick = (id: TripActionId) => actions.quick.find((item) => item.id === id);
  const row: ActionItem<TripRowId>[] = [];
  const add = quick('addExpense');
  if (add) row.push(add as ActionItem<TripRowId>);
  else if (actions.showListAdd && actions.primary.id !== 'addExpense') row.push({ id: 'addExpense' });
  const settlement = quick('openSettlement');
  if (settlement && actions.primary.id !== 'openSettlement') row.push(settlement as ActionItem<TripRowId>);
  row.push({ id: 'addPhotos' });
  if (quick('bet') && actions.betEntry !== 'row') row.push({ id: 'bet' });
  if (quick('endTrip')) row.push({ id: 'endTrip' });
  return row;
}

// ── 모임 상세 ──
export type GroupActionId = 'createTrip' | 'issueInvite' | 'inviteLink' | 'editGroup';
export type GroupSheetId = 'editGroup' | 'deleteGroup' | 'leaveGroup';

export type GroupActionInput = {
  canEditGroup: boolean;
  isGroupOwner: boolean;
  /** 서버에 있는 모임(remoteGroupDbIds) */
  isServerGroup: boolean;
  isAccountMember: boolean;
  /** 초대 이름 입력 칸이 열려 있음 */
  inviteOpen: boolean;
};

export type GroupActions = {
  primary: GroupActionId;
  /** 주 버튼이 초대 발급이면 "새 여행 만들기"는 작은 버튼 */
  createTripSmall: boolean;
  /** 261224_62 규격 8-7: "초대 링크"는 얼굴 줄 오른쪽 끝 글자 버튼(모임장 + 서버 모임) */
  faceRowInvite: boolean;
  /** 261224_62: 작은 버튼 줄은 없어짐(초대 링크 → 얼굴 줄, 모임 수정 → ⋯) */
  quick: ActionItem<GroupActionId>[];
  /** ⋯: 맨 위 "모임 수정"(canEditGroup), 선 아래 삭제(모임장)·탈퇴(계정 멤버) */
  sheet: SheetItem<GroupSheetId>[];
};

export function groupDetailActions(input: GroupActionInput): GroupActions {
  const canInvite = input.isGroupOwner && input.isServerGroup;
  const inviteOpen = canInvite && input.inviteOpen;
  const sheet: SheetItem<GroupSheetId>[] = input.canEditGroup ? [{ id: 'editGroup' }] : [];
  if (input.isGroupOwner) sheet.push({ id: 'deleteGroup', danger: true });
  else if (input.isAccountMember) sheet.push({ id: 'leaveGroup', danger: true });
  return { primary: inviteOpen ? 'issueInvite' : 'createTrip', createTripSmall: inviteOpen, faceRowInvite: canInvite, quick: [], sheet };
}

// ── 홈 ──
/** 홈이 보는 여행 하나의 상태 (getTripRecords 순서 그대로 받는다) */
export type HomeTripState = { phase: TripPhase; settled: boolean; expenseCount: number };
export type HomeSmallId = 'openSettlement' | 'addPhotos';

export type HomeActions = {
  /** 261223 사용자 결정(B안 규격 §10-1): 여행 중인 여행이 있으면 "지출 추가" */
  primary: 'createFirstGroup' | 'createTrip' | 'addExpense';
  /** 홈 큰 여행 = trips[tripIndex] (없으면 -1). 여행 중이 있으면 그 여행(여러 개면 순서상 첫째), 없으면 지금처럼 첫째 */
  tripIndex: number;
  /** 새 여행 만들기 대상: 261224_62 사용자 결정 — 모임이 1개여도 늘 모임 고르기 시트(맨 아래 "새 모임 만들기") */
  createTripTarget: 'none' | 'pick';
  showCoverAdd: boolean;
  /** 새 여행 만들기 비활성(261222_46: 모임 상세 "새 여행 만들기"와 같은 조건) */
  createTripDisabled: boolean;
  /** 지출 추가 비활성(여행 상세 "지출 추가"와 같은 조건) */
  addExpenseDisabled: boolean;
  /** 긴 버튼 아래 작은 글자 버튼 (여행 중일 때만): 정산·사진 넣기. 보일지·비활성은 tripDetailActions 그대로 */
  small: ActionItem<HomeSmallId>[];
  /**
   * 261225_66a "누가 쏠까?" 한 줄: 홈 큰 여행이 있고 그 모임 게임 참가자 후보(getBetCandidates, 준비 화면과 같은 수) 2명 이상이면
   * 여행 전·중·다녀온 뒤 모두 같은 자리. 'afterLong' = 긴 버튼 아래, 'afterSmall' = 작은 버튼 줄 아래, null = 숨김
   */
  whoPays: 'afterLong' | 'afterSmall' | null;
};

/** 여행 상세가 "여행 중"이라고 보여 주는 여행 중 순서상 첫째 (없으면 -1) */
export function homeActiveTripIndex(trips: readonly HomeTripState[]): number {
  return trips.findIndex((item) => item.phase === 'inProgress' && !item.settled);
}

export function homeActions(input: {
  groupCount: number;
  hasHomeTrip: boolean;
  hasCover: boolean;
  createTripBlocked?: boolean;
  trips?: readonly HomeTripState[];
  addExpenseBlocked?: boolean;
  /** 261225_66c 홈 큰 여행 모임의 게임 참가자 후보 수 = getBetCandidates(...).length (준비 화면과 같은 기준, 기기에만 있는 모임 포함). 없음 = 0 */
  homeBetCandidateCount?: number;
}): HomeActions {
  const { groupCount } = input;
  const trips = input.trips ?? [];
  const active = homeActiveTripIndex(trips);
  const small: ActionItem<HomeSmallId>[] = [];
  if (active >= 0) {
    const detail = tripDetailActions({ phase: 'inProgress', settled: false, expenseCount: trips[active].expenseCount, canConfirmStart: false, canDeleteTrip: false });
    const settlement = detail.quick.find((item) => item.id === 'openSettlement');
    if (settlement) small.push({ id: 'openSettlement', disabled: settlement.disabled });
    small.push({ id: 'addPhotos' });
  }
  const whoPays = input.hasHomeTrip && (input.homeBetCandidateCount ?? 0) >= 2 ? (small.length > 0 ? 'afterSmall' : 'afterLong') : null;
  return {
    primary: groupCount === 0 ? 'createFirstGroup' : active >= 0 ? 'addExpense' : 'createTrip',
    tripIndex: active >= 0 ? active : trips.length > 0 || input.hasHomeTrip ? 0 : -1,
    createTripTarget: groupCount === 0 ? 'none' : 'pick',
    showCoverAdd: input.hasHomeTrip && !input.hasCover,
    createTripDisabled: groupCount > 0 && Boolean(input.createTripBlocked),
    addExpenseDisabled: active >= 0 && Boolean(input.addExpenseBlocked),
    small,
    whoPays,
  };
}

// ── 261225_66a "누가 쏠까?" 입구 글 (구성안 261225_내기입구_시안 1·2절) ──
export const WHO_PAYS_NAME = '누가 쏠까?';
export const WHO_PAYS_A11Y = '누가 쏠까, 게임으로 커피 살 사람 뽑기';
/** 설명 한 줄. 여행 상세: 접음 "룰렛, 사다리로 …" / 펼침 "… 뽑는 게임". 홈: "<모임> N명 중 …", 수 모르면 "… 뽑는 게임" */
export function whoPaysDescription(input: { place: 'trip' | 'home'; wide?: boolean; groupName?: string; memberCount?: number | null }): string {
  const generic = '커피 살 사람 뽑는 게임';
  if (input.place === 'trip') return input.wide ? generic : '룰렛, 사다리로 커피 살 사람 뽑기';
  const count = input.memberCount ?? null;
  return count !== null && input.groupName ? `${input.groupName} ${count}명 중 커피 살 사람 뽑기` : generic;
}

/**
 * 261225_66c 홈 "누가 쏠까?" 입구 글·읽어 주기. candidateCount = getBetCandidates(...).length(준비 화면 "누가 N명"과 같은 수),
 * shownMemberCount = 위 줄 "멤버 N명"(null = 수를 안 보여 줌). 두 수가 다르면(초대 대기자 포함 등) 수를 빼고 "<모임>에서 …".
 */
export function homeWhoPaysText(input: { groupName: string; candidateCount: number; shownMemberCount: number | null }): { description: string; accessibilityLabel: string } {
  const description = input.shownMemberCount === input.candidateCount
    ? `${input.groupName} ${input.candidateCount}명 중 커피 살 사람 뽑기`
    : `${input.groupName}에서 커피 살 사람 뽑기`;
  return { description, accessibilityLabel: `누가 쏠까, ${description}` };
}

// ── 폴드 펼침 가운데 열 (원칙 12): 폭 wideMinWidth 이상이면 최대 wideMaxWidth 가운데, 양옆 여백을 돌려준다 ──
export function wideColumnInset(windowWidth: number, minWidth: number, maxWidth: number): number {
  if (windowWidth < minWidth) return 0;
  return Math.max(0, Math.floor((windowWidth - maxWidth) / 2));
}

// ── 머리줄 버튼 (261223_55 기능 점검 높음 1) ──
// 접음·펼침 머리줄을 한 목록에서 그린다. 펼친 모임(왼쪽 목록 + 오른쪽 상세)은 탭 뿌리 머리줄(로고·종·계정)을 쓰지만
// 화면 동작(⋯ = 모임 삭제·탈퇴 등)은 접었을 때와 같아야 한다.
export type HeaderButtonId = 'readPayment' | 'more' | 'bell' | 'account';
/** 화면 동작 버튼(접음·펼침에서 같아야 함). 종·계정은 탭 뿌리 길잡이라 따로 */
export const HEADER_ACTION_IDS: readonly HeaderButtonId[] = ['readPayment', 'more'];
export type HeaderButtonsInput = {
  /** 탭 뿌리 화면(홈·모임·여행·친구…) */
  primaryTab: boolean;
  /** 펼친 모임 두 칸(왼쪽 모임 목록) */
  groupsWide: boolean;
  /** B안 화면(2단계 머리줄 = 뒤로·⋯만) */
  bScreen: boolean;
  /** ⋯ 시트에 항목이 있음 */
  hasMore: boolean;
  /** 지출 추가: 머리줄 오른쪽 "문자에서 읽기" */
  readPayment: boolean;
  /** 옛 화면의 오른쪽 내 계정 원 */
  accountTrailing: boolean;
};
export type HeaderButtons = { root: boolean; trailing: HeaderButtonId[] };
export function headerButtons(input: HeaderButtonsInput): HeaderButtons {
  const actions: HeaderButtonId[] = [...(input.readPayment ? ['readPayment' as const] : []), ...(input.hasMore ? ['more' as const] : [])];
  if (input.primaryTab || input.groupsWide) return { root: true, trailing: [...actions, 'bell', 'account'] };
  return { root: false, trailing: [...actions, ...(input.accountTrailing && !input.bScreen ? ['account' as const] : [])] };
}

// ── 모임 목록 ──
export function groupsListActions(input: { invitePasteOpen: boolean }) {
  return input.invitePasteOpen
    ? { primary: 'confirmInvite' as const, createGroupSmall: true }
    : { primary: 'createGroup' as const, createGroupSmall: false };
}

// ── 정산 결과 아래 버튼 줄 ──
export type SettlementBarInput = {
  loading: boolean;
  loadFailed: boolean;
  busy: boolean;
  /** 정산 상태 버튼 조건 (!공유 모임 || 동기화 가능) */
  statusSyncOk: boolean;
  /** 송금 요청 보내기 활성 조건 (canSyncSelectedTrip) */
  canSync: boolean;
  hasRequest: boolean;
  settled: boolean;
  isTreasurer: boolean;
  transferCount: number;
};

export type SettlementBar = {
  primary: null | { id: 'sendRequest' | 'markComplete'; disabled?: boolean };
  small: null | 'markComplete' | 'reopen';
  /** 261223_55 (기능 점검 낮음 1): 공유 모임인데 서버 연결이 없어 완료·다시 열기가 숨은 경우, 그 자리에 이유 한 줄 */
  statusHiddenReason?: 'noServer';
};

export function settlementBarActions(input: SettlementBarInput): SettlementBar {
  const { loading, loadFailed, busy, statusSyncOk, canSync, hasRequest, settled, isTreasurer, transferCount } = input;
  // 지금 코드 조건 그대로: 상태 버튼(정산 완료 처리/다시 열기), 송금 요청 보내기
  const statusVisible = !loading && !loadFailed && !busy && statusSyncOk && (!hasRequest || settled);
  const sendVisible = !loading && !loadFailed && !hasRequest && transferCount > 0 && !settled && isTreasurer;
  // 다른 조건은 다 되는데 서버 연결(statusSyncOk)만 없어서 숨은 경우
  const noServer = !loading && !loadFailed && !busy && !statusSyncOk && (!hasRequest || settled);
  const reason = noServer ? { statusHiddenReason: 'noServer' as const } : {};
  if (sendVisible) {
    return { primary: { id: 'sendRequest', disabled: busy || !canSync }, small: statusVisible ? 'markComplete' : null, ...reason };
  }
  if (!statusVisible) return { primary: null, small: null, ...reason };
  return settled ? { primary: null, small: 'reopen' } : { primary: { id: 'markComplete' }, small: null };
}
