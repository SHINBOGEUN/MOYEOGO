// 여행 내기 제비뽑기 공개 순서(구성안 v2 §4-4). 화면과 분리된 순수 함수만 둔다.
// 사는 사람은 사람이 고른 제비(picks)로 이미 정해져 있다(resolveDrawWinners). 여기서는 여는 순서·시간만 만든다.
import { resolveDrawWinners, type DrawPlan } from './tripBet.ts';
import { TRIP_BET_TIMING } from './tripBetTiming.ts';

const T = TRIP_BET_TIMING.draw;

export type DrawTalk =
  | { kind: 'slip'; ownerId: string; buyLeft: number; tense: boolean }
  | { kind: 'duel'; ownerIds: [string, string] }
  | { kind: 'allPass' }
  | { kind: 'allBuy' };

export type DrawRevealStep =
  | { atMs: number; type: 'talk'; talk: DrawTalk }
  | { atMs: number; type: 'lift'; slips: number[] }
  | { atMs: number; type: 'shake'; slips: number[]; periodMs: number }
  | { atMs: number; type: 'flip'; slips: number[]; durationMs: number }
  | { atMs: number; type: 'dim'; slips: number[] }
  | { atMs: number; type: 'done' };

export type DrawReveal = { steps: DrawRevealStep[]; winnerIds: string[]; order: number[]; totalMs: number };

/**
 * 공개 순서 = 고른 순서(participantIds 순서). 사요가 다 나오면 남은 건 한꺼번에(모두 통과),
 * 남은 게 모두 사요면 흔든 뒤 한꺼번에, 마지막 두 장은 대결.
 */
export function planDrawReveal(plan: DrawPlan, picks: Readonly<Record<string, number>>, participantIds: readonly string[]): DrawReveal {
  const buy = new Set(plan.buySlips);
  const ownerOf = new Map<number, string>();
  for (const id of participantIds) if (picks[id] !== undefined) ownerOf.set(picks[id], id);
  const order = participantIds.filter((id) => picks[id] !== undefined).map((id) => picks[id]);
  const winnerIds = resolveDrawWinners(plan, picks, participantIds);
  const buyTotal = order.filter((slip) => buy.has(slip)).length;

  const steps: DrawRevealStep[] = [];
  let t = 0;
  let found = 0;
  const left = [...order];
  while (left.length > 0) {
    const need = buyTotal - found;
    if (need === 0) {
      steps.push({ atMs: t, type: 'talk', talk: { kind: 'allPass' } });
      steps.push({ atMs: t, type: 'flip', slips: [...left], durationMs: T.flipMs });
      t += T.flipMs;
      break;
    }
    if (need === left.length) {
      steps.push({ atMs: t, type: 'talk', talk: { kind: 'allBuy' } });
      steps.push({ atMs: t, type: 'lift', slips: [...left] });
      steps.push({ atMs: t, type: 'shake', slips: [...left], periodMs: T.shakePeriodMs });
      t += T.allBuyShakeMs;
      steps.push({ atMs: t, type: 'flip', slips: [...left], durationMs: T.flipMs });
      t += T.flipMs;
      break;
    }
    if (left.length === 2) {
      const [a, b] = left;
      steps.push({ atMs: t, type: 'talk', talk: { kind: 'duel', ownerIds: [ownerOf.get(a) ?? '', ownerOf.get(b) ?? ''] } });
      steps.push({ atMs: t, type: 'dim', slips: order.filter((slip) => slip !== a && slip !== b) });
      steps.push({ atMs: t, type: 'lift', slips: [a, b] });
      steps.push({ atMs: t, type: 'shake', slips: [a, b], periodMs: T.shakePeriodMs });
      t += T.duelShakeMs;
      steps.push({ atMs: t, type: 'shake', slips: [a, b], periodMs: T.fastShakePeriodMs });
      t += T.duelFastShakeMs;
      steps.push({ atMs: t, type: 'flip', slips: [a], durationMs: T.duelFirstFlipMs });
      t += T.duelFirstFlipMs + T.duelGapMs;
      steps.push({ atMs: t, type: 'flip', slips: [b], durationMs: T.flipMs });
      t += T.flipMs;
      break;
    }
    const slip = left.shift() as number;
    const tense = left.length <= 2;
    steps.push({ atMs: t, type: 'talk', talk: { kind: 'slip', ownerId: ownerOf.get(slip) ?? '', buyLeft: need, tense } });
    steps.push({ atMs: t, type: 'lift', slips: [slip] });
    t += T.liftMs;
    steps.push({ atMs: t, type: 'shake', slips: [slip], periodMs: T.shakePeriodMs });
    t += tense ? T.tenseShakeMs : T.shakeMs;
    steps.push({ atMs: t, type: 'flip', slips: [slip], durationMs: T.flipMs });
    t += T.flipMs;
    if (buy.has(slip)) {
      found += 1;
      t += T.buyRestMs;
    } else t += T.passRestMs;
  }
  t += T.endDelayMs;
  steps.push({ atMs: t, type: 'done' });
  return { steps, winnerIds, order, totalMs: t };
}
