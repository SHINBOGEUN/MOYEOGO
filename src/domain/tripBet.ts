// 여행 내기(룰렛·사다리·제비뽑기·달리기) 규칙. 화면과 분리된 순수 함수만 둔다.
// 설계: docs/01_설계/여행내기_룰렛사다리.md (끝의 사용자 결정 우선), 화면: docs/02_디자인/여행내기_구성안.md
// 공정성: "시작" 순간 당첨자(= 사는 사람)를 먼저 뽑고, 그림은 그 결과에 맞춰 멈춘다. 제비뽑기만 사는 제비 위치를 먼저 섞는다.
// 난수는 주입(rng)할 수 있고 기본은 Math.random. 서버·저장·지출과 연결하지 않는다.

export type BetRng = () => number;
export type BetGame = 'roulette' | 'ladder' | 'draw' | 'race';
export type BetMember = { id: string; name: string };
export type BetMemberStatus = 'pending' | 'active' | 'removed';

export const BET_GAMES: readonly BetGame[] = ['roulette', 'ladder', 'draw', 'race'];
export const BET_GAME_LABEL: Readonly<Record<BetGame, string>> = {
  roulette: '룰렛',
  ladder: '사다리',
  draw: '제비뽑기',
  race: '달리기',
};
/** 게임별 최대 참가 인원 */
export const BET_GAME_MAX: Readonly<Record<BetGame, number>> = { roulette: 20, ladder: 8, draw: 20, race: 8 };
export const BET_MIN_PARTICIPANTS = 2;
export const BET_MAX_PARTICIPANTS = 20;
export const BET_CUSTOM_ITEM_MAX = 20;

export type BetItemChoice = 'coffee' | 'lunch' | 'custom';
export const BET_ITEM_LABEL: Readonly<Record<Exclude<BetItemChoice, 'custom'>, string>> = { coffee: '커피', lunch: '점심' };

// ── 참가자 ──────────────────────────────────────────────

/**
 * 참가자 후보 = 모임 멤버 중 탈퇴·제외가 아닌 사람(이름만 적은 손님·초대 수락 전 포함). ID 기준으로 중복 제거.
 * 지출 참여자 고르기(getExpenseMemberChoices)는 공유 모임에서 수락 전 멤버를 빼므로 쓰지 않는다.
 */
export function getBetCandidates(
  members: readonly BetMember[],
  memberStatuses?: Readonly<Record<string, BetMemberStatus | undefined>>,
): BetMember[] {
  const seen = new Set<string>();
  const result: BetMember[] = [];
  for (const member of members) {
    if (!member.id || seen.has(member.id)) continue;
    if (memberStatuses?.[member.id] === 'removed') continue;
    seen.add(member.id);
    result.push({ id: member.id, name: member.name });
  }
  return result;
}

// ── 인원 ────────────────────────────────────────────────

/** 당첨(사는) 인원 범위. n<2 = 시작 불가(0~0), n=2 = 1 고정, 그 밖 1~n-1 */
export function getWinnerCountRange(participantCount: number): { min: number; max: number; fixed: boolean } {
  if (participantCount < BET_MIN_PARTICIPANTS) return { min: 0, max: 0, fixed: true };
  if (participantCount === 2) return { min: 1, max: 1, fixed: true };
  return { min: 1, max: participantCount - 1, fixed: false };
}

/** 참가자를 빼서 범위를 넘으면 자동으로 줄인다(늘어날 때는 그대로) */
export function clampWinnerCount(count: number, participantCount: number): number {
  const { min, max } = getWinnerCountRange(participantCount);
  if (max === 0) return 1;
  return Math.min(max, Math.max(min, Math.round(count)));
}

/** 시작을 막는 인원 문제(게임과 무관). 없으면 null */
export function getBetStartBlocker(participantCount: number): string | null {
  if (participantCount < BET_MIN_PARTICIPANTS) return '2명부터 할 수 있어요.';
  if (participantCount > BET_MAX_PARTICIPANTS) {
    return `한 번에 ${BET_MAX_PARTICIPANTS}명까지 할 수 있어요. ${participantCount - BET_MAX_PARTICIPANTS}명을 빼 주세요.`;
  }
  return null;
}

export function isBetGameAvailable(game: BetGame, participantCount: number): boolean {
  return participantCount <= BET_GAME_MAX[game];
}

/** 인원 상한을 넘은 게임 안내(예: "사다리·달리기는 8명까지예요. 지금 11명이라 못 골라요."). 없으면 null */
export function getBetGameLimitNotice(participantCount: number): string | null {
  if (participantCount > BET_MAX_PARTICIPANTS) return null;
  const blocked = BET_GAMES.filter((game) => !isBetGameAvailable(game, participantCount));
  if (blocked.length === 0) return null;
  const limits = Array.from(new Set(blocked.map((game) => BET_GAME_MAX[game])));
  const names = blocked.map((game) => BET_GAME_LABEL[game]).join('·');
  const limitText = limits.length === 1 ? `${limits[0]}명까지예요` : '인원 제한이 있어요';
  return `${names}${topicParticle(names)} ${limitText}. 지금 ${participantCount}명이라 못 골라요.`;
}

/** 고른 게임이 상한을 넘게 되면 고를 수 있는 첫 게임으로 바꾼다 */
export function chooseAvailableBetGame(preferred: BetGame, participantCount: number): BetGame {
  if (isBetGameAvailable(preferred, participantCount)) return preferred;
  return BET_GAMES.find((game) => isBetGameAvailable(game, participantCount)) ?? preferred;
}

// ── 뽑기 ────────────────────────────────────────────────

function randomIndex(rng: BetRng, size: number): number {
  const value = rng();
  const index = Math.floor((Number.isFinite(value) ? value : 0) * size);
  return Math.min(size - 1, Math.max(0, index));
}

/** 피셔-예이츠로 고르게 섞은 새 배열 */
export function shuffleFair<T>(items: readonly T[], rng: BetRng = Math.random): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = randomIndex(rng, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** 당첨자(사는 사람) count명을 고르게 뽑는다. 누구나 확률 = count ÷ 참가자 수. 결과 순서 = 뽑힌 순서 */
export function pickWinners(ids: readonly string[], count: number, rng: BetRng = Math.random): string[] {
  const unique = Array.from(new Set(ids));
  const take = Math.max(0, Math.min(unique.length, Math.floor(count)));
  return shuffleFair(unique, rng).slice(0, take);
}

// ── 룰렛 ────────────────────────────────────────────────
// 원판 좌표: 0° = 12시, 시계 방향. 조각 i = [i·w, (i+1)·w), w = 360/m. 바늘은 12시 고정.
// 원판을 시계 방향으로 R° 돌리면 바늘 아래 원판 각도 = (−R) mod 360.

export const ROULETTE_STOP_MARGIN = 0.15; // 조각 안쪽 15~85% 에 멈춤(경계 피함)

export type RouletteSpin = {
  /** 이 바퀴의 원판에 남은 사람(원래 참가자 순서) */
  wheelIds: string[];
  winnerId: string;
  /** 당첨 조각 안 멈춤 지점(원판 각도, 0~360) */
  stopWheelAngle: number;
  /** 바늘이 그 지점을 가리키는 회전 각도(0~360, 시계 방향). 돌 바퀴 수는 연출에서 더한다 */
  stopRotation: number;
};
export type RoulettePlan = { game: 'roulette'; spins: RouletteSpin[] };

const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;

/** 회전 각도에서 바늘이 가리키는 조각 번호 */
export function rouletteSliceAtPointer(rotation: number, sliceCount: number): number {
  const wheelAngle = normalizeAngle(-rotation);
  return Math.min(sliceCount - 1, Math.floor(wheelAngle / (360 / sliceCount)));
}

export function createRoulettePlan(participantIds: readonly string[], winnerIds: readonly string[], rng: BetRng = Math.random): RoulettePlan {
  let wheel = participantIds.slice();
  const spins: RouletteSpin[] = [];
  for (const winnerId of winnerIds) {
    const index = wheel.indexOf(winnerId);
    if (index < 0) continue;
    const width = 360 / wheel.length;
    const fraction = ROULETTE_STOP_MARGIN + rng() * (1 - ROULETTE_STOP_MARGIN * 2);
    const stopWheelAngle = (index + fraction) * width;
    spins.push({ wheelIds: wheel, winnerId, stopWheelAngle, stopRotation: normalizeAngle(-stopWheelAngle) });
    wheel = wheel.filter((id) => id !== winnerId);
  }
  return { game: 'roulette', spins };
}

// ── 사다리 ──────────────────────────────────────────────

export type LadderPlan = {
  game: 'ladder';
  /** 위 출발 칸 순서 = 참가자 ID */
  columnIds: string[];
  /** rungs[층][c] = 기둥 c 와 c+1 사이 가로줄. 같은 층에서 이웃 가로줄은 맞닿지 않는다 */
  rungs: boolean[][];
  /** 출발 칸 → 도착 칸 */
  endColumnByStart: number[];
  /** 도착 칸별 "사요" 여부 */
  buyAtEnd: boolean[];
};

export function ladderRowCount(columnCount: number): number {
  return Math.max(8, columnCount + 5);
}

export function generateLadderRungs(columnCount: number, rng: BetRng = Math.random): boolean[][] {
  const pairs = Math.max(0, columnCount - 1);
  const rows: boolean[][] = [];
  for (let r = 0; r < ladderRowCount(columnCount); r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < pairs; c += 1) row.push(!row[c - 1] && rng() < 0.5);
    rows.push(row);
  }
  // 이웃 기둥마다 가로줄 최소 1개
  for (let c = 0; c < pairs; c += 1) {
    if (rows.some((row) => row[c])) continue;
    const free = rows.map((row, r) => (!row[c - 1] && !row[c + 1] ? r : -1)).filter((r) => r >= 0);
    if (free.length > 0) rows[free[randomIndex(rng, free.length)]][c] = true;
    else {
      const extra = new Array<boolean>(pairs).fill(false);
      extra[c] = true;
      rows.splice(randomIndex(rng, rows.length + 1), 0, extra);
    }
  }
  return rows;
}

export function traceLadder(rungs: readonly (readonly boolean[])[], start: number): number {
  let column = start;
  for (const row of rungs) {
    if (row[column]) column += 1;
    else if (column > 0 && row[column - 1]) column -= 1;
  }
  return column;
}

export function createLadderPlan(participantIds: readonly string[], winnerIds: readonly string[], rng: BetRng = Math.random): LadderPlan {
  const columnIds = participantIds.slice();
  const rungs = generateLadderRungs(columnIds.length, rng);
  const endColumnByStart = columnIds.map((_, start) => traceLadder(rungs, start));
  const buyAtEnd = columnIds.map(() => false);
  columnIds.forEach((id, start) => {
    if (winnerIds.includes(id)) buyAtEnd[endColumnByStart[start]] = true;
  });
  return { game: 'ladder', columnIds, rungs, endColumnByStart, buyAtEnd };
}

// ── 제비뽑기 ────────────────────────────────────────────

export type DrawPlan = {
  game: 'draw';
  slipCount: number;
  /** 사는 제비 위치(오름차순). 사람이 고른 제비로 사는 사람이 정해진다 */
  buySlips: number[];
};

export function createDrawPlan(slipCount: number, buyCount: number, rng: BetRng = Math.random): DrawPlan {
  const slips = Array.from({ length: slipCount }, (_, index) => index);
  const buySlips = shuffleFair(slips, rng).slice(0, Math.max(0, Math.min(slipCount, buyCount))).sort((a, b) => a - b);
  return { game: 'draw', slipCount, buySlips };
}

/** 아직 안 고른 사람에게 남은 제비를 무작위로 나눈다("바로 결과 보기"·마지막 한 장) */
export function assignRemainingSlips(
  plan: DrawPlan,
  picks: Readonly<Record<string, number>>,
  participantIds: readonly string[],
  rng: BetRng = Math.random,
): Record<string, number> {
  const next: Record<string, number> = { ...picks };
  const taken = new Set(Object.values(picks));
  const freeSlips = shuffleFair(Array.from({ length: plan.slipCount }, (_, i) => i).filter((slip) => !taken.has(slip)), rng);
  for (const id of participantIds) {
    if (next[id] !== undefined) continue;
    const slip = freeSlips.shift();
    if (slip === undefined) break;
    next[id] = slip;
  }
  return next;
}

/** 고른 제비에서 사는 사람(참가자 순서) */
export function resolveDrawWinners(plan: DrawPlan, picks: Readonly<Record<string, number>>, participantIds: readonly string[]): string[] {
  const buy = new Set(plan.buySlips);
  return participantIds.filter((id) => picks[id] !== undefined && buy.has(picks[id]));
}

// ── 달리기 ──────────────────────────────────────────────

export type RacePlan = {
  game: 'race';
  /** 도착 순서(1등 → 꼴찌). 맨 뒤 k명 = 미리 뽑은 사는 사람. 구간 속도·역전 연출은 이 순서를 입력으로 쓴다 */
  finishOrder: string[];
};

export function createRacePlan(participantIds: readonly string[], winnerIds: readonly string[], rng: BetRng = Math.random): RacePlan {
  const winners = new Set(winnerIds);
  const others = shuffleFair(participantIds.filter((id) => !winners.has(id)), rng);
  const last = shuffleFair(participantIds.filter((id) => winners.has(id)), rng);
  return { game: 'race', finishOrder: [...others, ...last] };
}

// ── 한 판 시작 ──────────────────────────────────────────

export type BetPlan = RoulettePlan | LadderPlan | DrawPlan | RacePlan;
export type BetRound = {
  game: BetGame;
  /** 시작 순간 고정된 참가자(도중에 멤버가 바뀌어도 이 판은 그대로) */
  participants: BetMember[];
  winnerCount: number;
  /** 미리 뽑은 사는 사람. 제비뽑기는 사람이 고른 제비로 정해지므로 빈 배열 */
  winnerIds: string[];
  plan: BetPlan;
};

export function startBetRound(
  game: BetGame,
  participants: readonly BetMember[],
  winnerCount: number,
  rng: BetRng = Math.random,
): BetRound {
  const fixed = participants.map(({ id, name }) => ({ id, name }));
  const ids = fixed.map(({ id }) => id);
  const count = clampWinnerCount(winnerCount, ids.length);
  if (game === 'draw') {
    return { game, participants: fixed, winnerCount: count, winnerIds: [], plan: createDrawPlan(ids.length, count, rng) };
  }
  const winnerIds = pickWinners(ids, count, rng);
  const plan = game === 'roulette'
    ? createRoulettePlan(ids, winnerIds, rng)
    : game === 'ladder'
      ? createLadderPlan(ids, winnerIds, rng)
      : createRacePlan(ids, winnerIds, rng);
  return { game, participants: fixed, winnerCount: count, winnerIds, plan };
}

// ── 문구 ────────────────────────────────────────────────

const DIGIT_HAS_FINAL = [true, true, false, true, false, false, true, true, true, false]; // 영일이삼사오육칠팔구

/** 마지막 글자에 받침이 있는지(한글·숫자. 그 밖 글자는 받침 없음으로 본다) */
export function hasFinalConsonant(word: string): boolean {
  const trimmed = word.trim();
  const last = trimmed.charCodeAt(trimmed.length - 1);
  if (Number.isNaN(last)) return false;
  if (last >= 0xac00 && last <= 0xd7a3) return (last - 0xac00) % 28 !== 0;
  if (last >= 48 && last <= 57) return DIGIT_HAS_FINAL[last - 48];
  return false;
}

export const objectParticle = (word: string) => (hasFinalConsonant(word) ? '을' : '를');
export const topicParticle = (word: string) => (hasFinalConsonant(word) ? '은' : '는');

export function countBetItemChars(text: string): number {
  return Array.from(text.trim()).length;
}

/** 직접 입력 검사: 1~20자 */
export function isValidCustomBetItem(text: string): boolean {
  const length = countBetItemChars(text);
  return length >= 1 && length <= BET_CUSTOM_ITEM_MAX;
}

export function getBetItemName(choice: BetItemChoice, customText: string): string {
  return choice === 'custom' ? customText.trim() : BET_ITEM_LABEL[choice];
}

/** 결과 머리 문구: "커피 살 사람" (당첨이라는 말은 쓰지 않는다, 구성안 §5·§8) */
export function getBetBuyerHeading(item: string): string {
  return `${item} 살 사람`;
}

/** 결과 설명: "민준님이 커피를 사요." / "이 2명이 점심을 사요." */
export function getBetResultSentence(item: string, winnerNames: readonly string[]): string {
  const subject = winnerNames.length === 1 ? `${winnerNames[0]}님이` : `이 ${winnerNames.length}명이`;
  return `${subject} ${item}${objectParticle(item)} 사요.`;
}
