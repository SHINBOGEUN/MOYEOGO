import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BET_GAME_MAX,
  assignRemainingSlips,
  chooseAvailableBetGame,
  clampWinnerCount,
  createDrawPlan,
  createLadderPlan,
  createRacePlan,
  createRoulettePlan,
  getBetBuyerHeading,
  getBetCandidates,
  getBetGameLimitNotice,
  getBetItemName,
  getBetResultSentence,
  getBetStartBlocker,
  getWinnerCountRange,
  isBetGameAvailable,
  isValidCustomBetItem,
  ladderRowCount,
  objectParticle,
  pickWinners,
  resolveDrawWinners,
  rouletteSliceAtPointer,
  startBetRound,
  traceLadder,
} from '../src/domain/tripBet.ts';
import { TRIP_BET_TIMING } from '../src/domain/tripBetTiming.ts';

// 시드 고정 난수(mulberry32): 매번 같은 결과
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

test('참가자 후보: 탈퇴는 빠지고 손님·수락 전은 들어가며 ID로 중복 제거', () => {
  const members = [
    { id: 'a', name: '민준' },
    { id: 'b', name: '손님' },
    { id: 'c', name: '대기' },
    { id: 'd', name: '탈퇴' },
    { id: 'a', name: '민준(중복)' },
    { id: 'e', name: '민준' },
  ];
  const result = getBetCandidates(members, { a: 'active', c: 'pending', d: 'removed' });
  assert.deepEqual(result.map((m) => m.id), ['a', 'b', 'c', 'e']);
  assert.deepEqual(getBetCandidates(members).map((m) => m.id), ['a', 'b', 'c', 'd', 'e']);
});

test('인원 범위: 0·1명 시작 불가, 2명 1 고정, 그 밖 1~n-1, 빼면 자동 감소', () => {
  assert.equal(getBetStartBlocker(0), '2명부터 할 수 있어요.');
  assert.equal(getBetStartBlocker(1), '2명부터 할 수 있어요.');
  assert.equal(getBetStartBlocker(2), null);
  assert.equal(getBetStartBlocker(20), null);
  assert.equal(getBetStartBlocker(23), '한 번에 20명까지 할 수 있어요. 3명을 빼 주세요.');
  assert.deepEqual(getWinnerCountRange(2), { min: 1, max: 1, fixed: true });
  assert.deepEqual(getWinnerCountRange(5), { min: 1, max: 4, fixed: false });
  assert.equal(getWinnerCountRange(1).max, 0);
  assert.equal(clampWinnerCount(4, 5), 4);
  assert.equal(clampWinnerCount(4, 4), 3);
  assert.equal(clampWinnerCount(3, 2), 1);
  assert.equal(clampWinnerCount(0, 6), 1);
});

test('게임별 최대 인원과 안내 문구, 넘으면 첫 가능 게임으로', () => {
  assert.deepEqual(BET_GAME_MAX, { roulette: 20, ladder: 8, draw: 20, race: 8 });
  assert.equal(isBetGameAvailable('ladder', 8), true);
  assert.equal(isBetGameAvailable('ladder', 9), false);
  assert.equal(isBetGameAvailable('race', 9), false);
  assert.equal(isBetGameAvailable('roulette', 20), true);
  assert.equal(getBetGameLimitNotice(8), null);
  assert.equal(getBetGameLimitNotice(11), '사다리·달리기는 8명까지예요. 지금 11명이라 못 골라요.');
  assert.equal(chooseAvailableBetGame('ladder', 9), 'roulette');
  assert.equal(chooseAvailableBetGame('draw', 9), 'draw');
  assert.equal(chooseAvailableBetGame('race', 3), 'race');
});

test('pickWinners: 2~20명 모든 인원에서 수·중복 없음·참가자 안', () => {
  const rng = seeded(7);
  for (let n = 2; n <= 20; n += 1) {
    const all = ids(n);
    for (let k = 1; k <= n - 1; k += 1) {
      const winners = pickWinners(all, k, rng);
      assert.equal(winners.length, k);
      assert.equal(new Set(winners).size, k);
      for (const id of winners) assert.ok(all.includes(id));
    }
  }
});

test('pickWinners 균등성: 5명 중 2명 6만 번', () => {
  const rng = seeded(20261222);
  const all = ids(5);
  const perPerson = Object.fromEntries(all.map((id) => [id, 0]));
  const perPair = {};
  const runs = 60000;
  for (let i = 0; i < runs; i += 1) {
    const winners = pickWinners(all, 2, rng);
    for (const id of winners) perPerson[id] += 1;
    const key = winners.slice().sort().join('+');
    perPair[key] = (perPair[key] ?? 0) + 1;
  }
  for (const id of all) assert.ok(Math.abs(perPerson[id] - 24000) <= 24000 * 0.03, `${id}: ${perPerson[id]}`);
  assert.equal(Object.keys(perPair).length, 10);
  for (const [key, count] of Object.entries(perPair)) assert.ok(Math.abs(count - 6000) <= 6000 * 0.05, `${key}: ${count}`);
});

test('룰렛: 바퀴마다 바늘이 미리 뽑은 사람 조각 안쪽(경계 피함)을 가리키고 뽑힌 사람은 빠진다', () => {
  const rng = seeded(3);
  for (let n = 2; n <= 20; n += 1) {
    const all = ids(n);
    for (let k = 1; k <= n - 1; k += 1) {
      const winners = pickWinners(all, k, rng);
      const plan = createRoulettePlan(all, winners, rng);
      assert.equal(plan.spins.length, k);
      plan.spins.forEach((spin, i) => {
        assert.equal(spin.winnerId, winners[i]);
        assert.equal(spin.wheelIds.length, n - i);
        const slice = rouletteSliceAtPointer(spin.stopRotation, spin.wheelIds.length);
        assert.equal(spin.wheelIds[slice], spin.winnerId);
        const width = 360 / spin.wheelIds.length;
        const inside = spin.stopWheelAngle / width - slice;
        assert.ok(inside >= 0.15 - 1e-9 && inside <= 0.85 + 1e-9, `inside ${inside}`);
        for (const prev of winners.slice(0, i)) assert.ok(!spin.wheelIds.includes(prev));
      });
    }
  }
});

test('사다리: 순열·맞닿지 않는 가로줄·이웃마다 1개 이상·사요 칸 = 당첨자 도착 칸', () => {
  const rng = seeded(11);
  for (let n = 2; n <= 8; n += 1) {
    const all = ids(n);
    for (let round = 0; round < 300; round += 1) {
      const k = 1 + (round % (n - 1));
      const winners = pickWinners(all, k, rng);
      const plan = createLadderPlan(all, winners, rng);
      assert.ok(plan.rungs.length >= ladderRowCount(n));
      for (const row of plan.rungs) {
        assert.equal(row.length, n - 1);
        for (let c = 1; c < row.length; c += 1) assert.ok(!(row[c] && row[c - 1]), 'touching rungs');
      }
      for (let c = 0; c < n - 1; c += 1) assert.ok(plan.rungs.some((row) => row[c]), `pair ${c} empty`);
      assert.equal(new Set(plan.endColumnByStart).size, n);
      plan.endColumnByStart.forEach((end, start) => assert.equal(traceLadder(plan.rungs, start), end));
      const buyers = all.filter((id, start) => plan.buyAtEnd[plan.endColumnByStart[start]]);
      assert.deepEqual(buyers.slice().sort(), winners.slice().sort());
      assert.equal(plan.buyAtEnd.filter(Boolean).length, k);
    }
  }
});

test('제비뽑기: 사는 제비 k장 균등 배정, 남은 제비 나누기, 고른 제비로 사는 사람', () => {
  const rng = seeded(5);
  const counts = new Array(5).fill(0);
  for (let i = 0; i < 20000; i += 1) {
    const plan = createDrawPlan(5, 2, rng);
    assert.equal(plan.buySlips.length, 2);
    assert.equal(new Set(plan.buySlips).size, 2);
    for (const slip of plan.buySlips) counts[slip] += 1;
  }
  for (const c of counts) assert.ok(Math.abs(c - 8000) <= 8000 * 0.04, `slip ${c}`);

  const all = ids(4);
  const plan = { game: 'draw', slipCount: 4, buySlips: [1, 3] };
  const picks = assignRemainingSlips(plan, { m0: 3 }, all, rng);
  assert.equal(picks.m0, 3);
  assert.deepEqual(Object.keys(picks).sort(), all);
  assert.equal(new Set(Object.values(picks)).size, 4);
  const winners = resolveDrawWinners(plan, picks, all);
  assert.equal(winners.length, 2);
  assert.ok(winners.includes('m0'));
});

test('달리기: 마지막 k명 = 미리 뽑은 사람, 순서는 참가자 순열', () => {
  const rng = seeded(9);
  for (let n = 2; n <= 8; n += 1) {
    const all = ids(n);
    for (let k = 1; k <= n - 1; k += 1) {
      const winners = pickWinners(all, k, rng);
      const { finishOrder } = createRacePlan(all, winners, rng);
      assert.deepEqual(finishOrder.slice().sort(), all.slice().sort());
      assert.deepEqual(finishOrder.slice(n - k).sort(), winners.slice().sort());
    }
  }
});

test('한 판 시작: 같은 시드면 같은 결과, 참가자 고정, 제비는 사람이 고를 때 정해짐', () => {
  const people = ids(6).map((id) => ({ id, name: id }));
  const a = startBetRound('ladder', people, 2, seeded(42));
  const b = startBetRound('ladder', people, 2, seeded(42));
  assert.deepEqual(a, b);
  assert.equal(a.winnerIds.length, 2);
  people[0].name = '바뀜';
  assert.equal(a.participants[0].name, 'm0');
  const draw = startBetRound('draw', people, 9, seeded(1));
  assert.equal(draw.winnerIds.length, 0);
  assert.equal(draw.winnerCount, 5);
  assert.equal(draw.plan.buySlips.length, 5);
});

test('문구: 받침에 맞는 조사, 당첨 대신 살 사람', () => {
  assert.equal(objectParticle('커피'), '를');
  assert.equal(objectParticle('점심'), '을');
  assert.equal(getBetResultSentence('커피', ['민준']), '민준님, 커피 부탁해요!');
  assert.equal(getBetResultSentence('점심', ['서연', '지호']), '서연·지호님, 점심 부탁해요!');
  assert.ok(!getBetResultSentence('점심', ['a']).includes('당첨'));
  assert.equal(getBetBuyerHeading(getBetItemName('lunch', '')), '점심 살 사람');
  assert.equal(getBetItemName('custom', '  빙수  '), '빙수');
  assert.equal(isValidCustomBetItem('   '), false);
  assert.equal(isValidCustomBetItem('가'.repeat(20)), true);
  assert.equal(isValidCustomBetItem('가'.repeat(21)), false);
});

test('연출 시간표는 한 곳에 설계 값', () => {
  const first = TRIP_BET_TIMING.roulette.first;
  assert.equal(first.windupMs + first.accelMs + first.cruiseMs + first.decelMs, 10400);
  assert.equal(TRIP_BET_TIMING.ladder.walkMs, 2200);
  assert.equal(TRIP_BET_TIMING.race.slowFromSec, 10.0);
  assert.equal(TRIP_BET_TIMING.race.finalSlowRate, 0.2);
  assert.equal(TRIP_BET_TIMING.draw.flipMs, 350);
  // 움직임 줄이기(§6): 끝 상태 → 0.3~0.7초 → 결과. 네 게임 모두 common 한 값
  const reduced = TRIP_BET_TIMING.common.reducedMotionResultDelayMs;
  assert.ok(reduced >= 300 && reduced <= 700);
});
