import assert from 'node:assert/strict';
import test from 'node:test';
import { assignRemainingSlips, createDrawPlan, resolveDrawWinners } from '../src/domain/tripBet.ts';
import { planDrawReveal } from '../src/domain/tripBetDraw.ts';
import { TRIP_BET_TIMING } from '../src/domain/tripBetTiming.ts';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ids = (n) => Array.from({ length: n }, (_, i) => `m${i}`);

function revealCase(n, k, seed) {
  const rng = seeded(seed);
  const people = ids(n);
  const plan = createDrawPlan(n, k, rng);
  const picks = assignRemainingSlips(plan, {}, people, rng);
  return { plan, people, picks, reveal: planDrawReveal(plan, picks, people) };
}

test('제비: 공개로 드러나는 사요 주인 = 배정(resolveDrawWinners), 모든 제비를 한 번씩 연다', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const n = 2 + (seed % 19);
    const k = 1 + (seed % (n - 1));
    const { plan, people, picks, reveal } = revealCase(n, k, seed);
    const flipped = reveal.steps.filter((step) => step.type === 'flip').flatMap((step) => step.slips);
    assert.equal(flipped.length, n, `seed ${seed}`);
    assert.equal(new Set(flipped).size, n);
    const owner = new Map(Object.entries(picks).map(([id, slip]) => [slip, id]));
    const revealedBuyers = flipped.filter((slip) => plan.buySlips.includes(slip)).map((slip) => owner.get(slip));
    const expected = resolveDrawWinners(plan, picks, people);
    assert.deepEqual(new Set(revealedBuyers), new Set(expected));
    assert.deepEqual(reveal.winnerIds, expected);
    assert.equal(expected.length, k);
  }
});

test('제비: 공개 순서 = 고른 순서, 단계는 시간순이고 끝은 done', () => {
  const { reveal, picks, people } = revealCase(6, 2, 3);
  assert.deepEqual(reveal.order, people.map((id) => picks[id]));
  for (let i = 1; i < reveal.steps.length; i += 1) assert.ok(reveal.steps[i].atMs >= reveal.steps[i - 1].atMs);
  const last = reveal.steps[reveal.steps.length - 1];
  assert.equal(last.type, 'done');
  assert.equal(last.atMs, reveal.totalMs);
});

test('제비: 2명 1명 사요는 바로 마지막 두 장 대결', () => {
  const { reveal } = revealCase(2, 1, 9);
  const talk = reveal.steps.find((step) => step.type === 'talk');
  assert.equal(talk.talk.kind, 'duel');
  const flips = reveal.steps.filter((step) => step.type === 'flip');
  assert.equal(flips.length, 2);
  assert.equal(flips[0].durationMs, TRIP_BET_TIMING.draw.duelFirstFlipMs);
});

test('제비: 사요가 다 나오면 남은 건 한꺼번에 통과로 연다', () => {
  // 사요 제비를 첫 사람이 고르게 맞춘다
  const people = ids(5);
  const plan = { game: 'draw', slipCount: 5, buySlips: [3] };
  const picks = { m0: 3, m1: 0, m2: 1, m3: 2, m4: 4 };
  const reveal = planDrawReveal(plan, picks, people);
  const talks = reveal.steps.filter((step) => step.type === 'talk').map((step) => step.talk.kind);
  assert.deepEqual(talks, ['slip', 'allPass']);
  const lastFlip = reveal.steps.filter((step) => step.type === 'flip').at(-1);
  assert.deepEqual(lastFlip.slips, [0, 1, 2, 4]);
});

test('제비: 남은 게 모두 사요면 흔든 뒤 한꺼번에', () => {
  const people = ids(4);
  const plan = { game: 'draw', slipCount: 4, buySlips: [2, 3] };
  const picks = { m0: 0, m1: 1, m2: 2, m3: 3 };
  const reveal = planDrawReveal(plan, picks, people);
  const talks = reveal.steps.filter((step) => step.type === 'talk').map((step) => step.talk.kind);
  assert.deepEqual(talks, ['slip', 'slip', 'allBuy']);
  assert.deepEqual(reveal.winnerIds, ['m2', 'm3']);
});
