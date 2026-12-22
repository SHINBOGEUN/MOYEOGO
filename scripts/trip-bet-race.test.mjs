import assert from 'node:assert/strict';
import test from 'node:test';
import { createRacePlan, pickWinners } from '../src/domain/tripBet.ts';
import {
  createRaceScript,
  monotoneCurve,
  raceEvents,
  raceProgressAt,
  raceSecFromReal,
  realSecFromRace,
  sampleRaceFrames,
} from '../src/domain/tripBetRace.ts';
import { TRIP_BET_TIMING } from '../src/domain/tripBetTiming.ts';
import { createBetTimerBag } from '../src/domain/tripBetTimers.ts';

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

function makeRace(n, k, seed) {
  const rng = seeded(seed);
  const people = ids(n);
  const winners = pickWinners(people, k, rng);
  const plan = createRacePlan(people, winners, rng);
  return { winners, plan, script: createRaceScript(plan.finishOrder, k, rng) };
}

/** 결승(진행률 1)을 넘는 실제 순서를 곡선 표본으로 다시 잰다 */
function crossingOrder(script) {
  const cross = script.finishOrder.map((id) => {
    for (let t = 0; t <= script.endAt + 0.01; t += 0.002) if (raceProgressAt(script.tracks[id], t) >= 1 - 1e-9) return { id, t };
    return { id, t: Infinity };
  });
  return cross.sort((a, b) => a.t - b.t).map(({ id }) => id);
}

test('달리기: 실제 도착 순서 = finishOrder, 꼴찌 k명 = 뽑힌 사람', () => {
  for (let seed = 1; seed <= 120; seed += 1) {
    const n = 2 + (seed % 7);
    const k = 1 + (seed % (n - 1));
    const { winners, plan, script } = makeRace(n, k, seed);
    assert.deepEqual(crossingOrder(script), plan.finishOrder, `seed ${seed}`);
    assert.deepEqual(new Set(plan.finishOrder.slice(n - k)), new Set(winners));
    const finishes = raceEvents(script).filter((event) => event.type === 'finish');
    assert.deepEqual(finishes.map((event) => event.id), plan.finishOrder);
    assert.deepEqual(new Set(finishes.filter((event) => event.buyer).map((event) => event.id)), new Set(winners));
  }
});

test('달리기: 말은 뒤로 가지 않는다(단조), 출발 0 · 끝 1.05', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const { script } = makeRace(8, 2, seed);
    const frames = sampleRaceFrames(script);
    for (const id of script.finishOrder) {
      const values = frames.progress[id];
      assert.equal(values[0], 0);
      assert.ok(Math.abs(values[values.length - 1] - 1.05) < 1e-9);
      for (let i = 1; i < values.length; i += 1) assert.ok(values[i] >= values[i - 1] - 1e-9, `seed ${seed} ${id} frame ${i}`);
    }
    for (let i = 1; i < frames.realTimes.length; i += 1) assert.ok(frames.realTimes[i] > frames.realTimes[i - 1]);
  }
});

test('달리기: 역전(선두 바뀜)이 2명부터 항상 1번 이상', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const n = 2 + (seed % 7);
    const { script } = makeRace(n, 1, seed);
    const leads = raceEvents(script).filter((event) => event.type === 'lead');
    assert.equal(leads[0].initial, true);
    assert.ok(leads.filter((event) => !event.initial).length >= 1, `seed ${seed} n ${n}`);
  }
});

test('달리기: 꼴찌 싸움 무리 = 사는 사람 k + 1명, 시간표 약 17초(8명·2명 사요)', () => {
  const { script, winners } = makeRace(8, 2, 7);
  assert.equal(script.bottomIds.length, 3);
  for (const id of winners) assert.ok(script.bottomIds.includes(id));
  const events = raceEvents(script);
  const lastFinish = Math.max(...events.filter((event) => event.type === 'finish').map((event) => event.atMs));
  assert.ok(Math.abs(lastFinish - 13680) <= 1, `${lastFinish}`);
  const done = events[events.length - 1];
  assert.equal(done.type, 'done');
  assert.equal(done.atMs, lastFinish + TRIP_BET_TIMING.race.resultDelayMs);
  const countdown = 3 * TRIP_BET_TIMING.race.countdownStepMs + TRIP_BET_TIMING.race.countdownGoMs;
  assert.ok(countdown + done.atMs > 15000 && countdown + done.atMs < 18000);
});

test('달리기: 슬로모션 시간 변환은 서로 역함수', () => {
  for (const sec of [0, 5, 10.2, 11, 12.4]) assert.ok(Math.abs(raceSecFromReal(realSecFromRace(sec)) - sec) < 1e-9);
  assert.equal(realSecFromRace(11.2), 12.2);
});

test('단조 곡선: 지점을 지나고 사이에서 넘치지 않음', () => {
  const curve = monotoneCurve([0, 1, 2, 3], [0, 0.5, 0.52, 1]);
  assert.equal(curve(1), 0.5);
  let prev = -1;
  for (let x = 0; x <= 3; x += 0.01) {
    const value = curve(x);
    assert.ok(value >= prev - 1e-12);
    prev = value;
  }
});

test('타이머 묶음: clearAll 하면 남은 단계가 실행되지 않고 새로 걸어도 무시', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const bag = createBetTimerBag();
  const fired = [];
  bag.after(100, () => fired.push('a'));
  bag.after(500, () => fired.push('b'));
  assert.equal(bag.pending, 2);
  t.mock.timers.tick(150);
  assert.deepEqual(fired, ['a']);
  assert.equal(bag.pending, 1);
  bag.clearAll();
  assert.equal(bag.pending, 0);
  bag.after(10, () => fired.push('c'));
  t.mock.timers.tick(1000);
  assert.deepEqual(fired, ['a']);
  assert.equal(bag.stopped, true);
});
