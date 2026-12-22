// 사다리 움직임(구성안 v2 §4-3). 가로줄·도착 칸은 tripBet.createLadderPlan이 이미 정했고, 여기서는 길 모양과 내려가는 순서만 만든다.
// 층(level): 0 = 위 이름표 아래, 가로줄 r = level r+1, 맨 아래 = rungs.length + 1.

import { shuffleFair, type BetRng, type LadderPlan } from './tripBet.ts';
import { TRIP_BET_TIMING } from './tripBetTiming.ts';

export type LadderPoint = { column: number; level: number };

/** 출발 칸에서 도착 칸까지 꺾이는 점(세로 → 가로 → 세로 …). 마지막 점의 column = 도착 칸 */
export function ladderPathPoints(rungs: readonly (readonly boolean[])[], start: number): LadderPoint[] {
  const points: LadderPoint[] = [{ column: start, level: 0 }];
  let column = start;
  rungs.forEach((row, r) => {
    const level = r + 1;
    let next = column;
    if (row[column]) next = column + 1;
    else if (column > 0 && row[column - 1]) next = column - 1;
    if (next !== column) {
      points.push({ column, level }, { column: next, level });
      column = next;
    }
  });
  points.push({ column, level: rungs.length + 1 });
  return points;
}

export type LadderSegment = {
  /** 화면 좌표(px) */
  x0: number; y0: number; x1: number; y1: number;
  length: number;
  /** 길 전체에서 이 선이 시작·끝나는 비율(0~1) */
  from: number; to: number;
};

/** 꺾이는 점 → 화면 선분(길이 비율 포함). columnX·levelY는 화면이 정한다 */
export function ladderSegments(points: readonly LadderPoint[], columnX: (column: number) => number, levelY: (level: number) => number): LadderSegment[] {
  const raw = [] as Omit<LadderSegment, 'from' | 'to'>[];
  for (let i = 1; i < points.length; i += 1) {
    const x0 = columnX(points[i - 1].column);
    const y0 = levelY(points[i - 1].level);
    const x1 = columnX(points[i].column);
    const y1 = levelY(points[i].level);
    const length = Math.abs(x1 - x0) + Math.abs(y1 - y0);
    if (length > 0) raw.push({ x0, y0, x1, y1, length });
  }
  const total = raw.reduce((sum, s) => sum + s.length, 0) || 1;
  let acc = 0;
  return raw.map((s) => {
    const from = acc / total;
    acc += s.length;
    return { ...s, from, to: acc / total };
  });
}

/** single = 한 명씩 / restPass = 남은 사람 모두 통과로 정해짐 / restBuy = 남은 사람 모두 사요로 정해짐 */
export type LadderStepKind = 'single' | 'restPass' | 'restBuy';
export type LadderStep = { kind: LadderStepKind; starts: number[]; durationMs: number };

/**
 * 내려가는 순서(무작위, rng). 남은 사요 칸이 0이거나 남은 사람 수와 같아지면 남은 사람을 한꺼번에.
 * 순서만 바꿀 뿐 누가 어디 도착하는지(plan)는 바꾸지 않는다.
 */
export function planLadderWalk(plan: LadderPlan, rng: BetRng = Math.random): LadderStep[] {
  const timing = TRIP_BET_TIMING.ladder;
  const walkMs = plan.columnIds.length >= timing.crowdedFrom ? timing.walkMsCrowded : timing.walkMs;
  const order = shuffleFair(plan.columnIds.map((_, start) => start), rng);
  const steps: LadderStep[] = [];
  let remaining = order;
  while (remaining.length > 0) {
    const buyLeft = remaining.filter((start) => plan.buyAtEnd[plan.endColumnByStart[start]]).length;
    if (buyLeft === 0) {
      steps.push({ kind: 'restPass', starts: remaining, durationMs: timing.restPassMs });
      break;
    }
    if (buyLeft === remaining.length) {
      steps.push({ kind: 'restBuy', starts: remaining, durationMs: timing.restBuyMs });
      break;
    }
    steps.push({ kind: 'single', starts: [remaining[0]], durationMs: walkMs });
    remaining = remaining.slice(1);
  }
  return steps;
}

/** 해설: "민준 내려가요 · 사요 칸 2개 남음" (남은 사람 2명 이하면 hot = 사요 색) */
export function ladderWalkTalk(name: string, buyLeft: number, peopleLeft: number): { text: string; hot: boolean } {
  return { text: `${name} 내려가요 · 사요 칸 ${buyLeft}개 남음`, hot: peopleLeft <= 2 };
}
