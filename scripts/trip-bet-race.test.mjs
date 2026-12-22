import assert from 'node:assert/strict';
import test from 'node:test';
import { createRacePlan, pickWinners } from '../src/domain/tripBet.ts';
import {
  buildRaceView,
  createRaceScript,
  createRaceWarp,
  monotoneCurve,
  raceEvents,
  sampleRaceFrames,
} from '../src/domain/tripBetRace.ts';
import { duelTagLeft, duelZoom } from '../src/domain/tripBetRaceZoom.ts';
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
    const curve = monotoneCurve(script.tracks[id].times, script.tracks[id].values);
    for (let t = 0; t <= script.endAt + 0.01; t += 0.002) if (curve(t) >= 1 - 1e-9) return { id, t };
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

test('달리기 v3: 총 시간 약 19.6초(8명·2명 사요, 카운트다운·확정·발표 포함), 두 명 = 경계(n−k등·n−k+1등), 끝맺음 해설 뒤 결과', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const { script } = makeRace(8, 2, seed);
    const events = raceEvents(script);
    const done = events[events.length - 1];
    assert.equal(done.type, 'done');
    const lastFinish = Math.max(...events.filter((event) => event.type === 'finish').map((event) => event.atMs));
    assert.equal(done.atMs, lastFinish + TRIP_BET_TIMING.race.resultDelayMs);
    const countdown = 3 * TRIP_BET_TIMING.race.countdownStepMs + TRIP_BET_TIMING.race.countdownGoMs;
    const total = countdown + done.atMs + 700; // 발표 0.7초
    assert.ok(total > 19000 && total < 20200, `${total}`);
    const duel = events.find((event) => event.type === 'duel');
    const n = script.finishOrder.length;
    assert.deepEqual(duel.ids, [script.finishOrder[n - 3], script.finishOrder[n - 2]]);
    const ending = events.find((event) => event.type === 'ending');
    assert.equal(ending.ending, script.ending);
    assert.ok(ending.atMs > lastFinish - 1 && ending.atMs < done.atMs);
  }
});

test('달리기 v3: 미리 알리는 사건 없음(꼴찌 싸움 사건 없음), 막판 해설은 8초', () => {
  const { script } = makeRace(8, 2, 3);
  const events = raceEvents(script);
  assert.ok(!events.some((event) => event.type === 'battle'));
  const late = events.find((event) => event.type === 'late');
  assert.equal(late.atMs, Math.round(createRaceWarp(script).toReal(TRIP_BET_TIMING.race.lateTalkSec) * 1000));
});

/** 시험용 큰 표본: 2~8명, 사요 1~n−1명 */
function sampleMany(count, minPeople = 2) {
  const out = [];
  for (let seed = 1; seed <= count; seed += 1) {
    const rng = seeded(seed * 7919);
    const n = minPeople + Math.floor(rng() * (9 - minPeople));
    const k = 1 + Math.floor(rng() * (n - 1));
    const people = ids(n);
    const winners = pickWinners(people, k, rng);
    const plan = createRacePlan(people, winners, rng);
    out.push({ n, k, winners, plan, script: createRaceScript(plan.finishOrder, k, rng) });
  }
  return out;
}
const pace = 1 / TRIP_BET_TIMING.race.paceSec;
const curveOf = (script, id) => monotoneCurve(script.tracks[id].times, script.tracks[id].values);

test('달리기 v3: 사는 사람 = 시작 때 뽑은 사람(결승 통과 순서로 다시 잼), 아무도 뒤로 안 감, 막판 속도 급변 없음', () => {
  let spMin = Infinity;
  let spMax = 0;
  for (const { n, k, winners, plan, script } of sampleMany(300)) {
    const cross = {};
    for (const id of script.finishOrder) {
      const curve = curveOf(script, id);
      let prev = curve(0);
      for (let t = 0.004; t <= script.endAt + 0.01; t += 0.004) {
        const y = curve(t);
        assert.ok(y >= prev - 1e-9, `뒤로 감 ${id} t=${t}`);
        // 막판(뭉침 이후) 속도: 기준 페이스의 일정 배 안(순간이동·급가속 없음)
        if (t > TRIP_BET_TIMING.race.bunchSec && y < 1) {
          const sp = (y - prev) / 0.004 / pace;
          spMin = Math.min(spMin, sp);
          spMax = Math.max(spMax, sp);
        }
        if (cross[id] === undefined && y >= 1 - 1e-9) cross[id] = t;
        prev = y;
      }
    }
    const order = [...script.finishOrder].sort((a, b) => cross[a] - cross[b]);
    assert.deepEqual(order, plan.finishOrder);
    assert.deepEqual(new Set(order.slice(n - k)), new Set(winners));
  }
  assert.ok(spMin > 0.5 && spMax < 1.6, `속도 ${spMin}~${spMax}`);
});

test('달리기 v3: 두 명이 드러날 때(확대 절반) 앞선 쪽이 빠져나갈 확률 45~55%, 통과 차이 0.32~0.61m', () => {
  const runs = sampleMany(2000);
  let aheadWins = 0;
  let gapMin = Infinity;
  let gapMax = 0;
  for (const { script } of runs) {
    const warp = createRaceWarp(script);
    const [a, b] = script.pairIds;
    assert.ok(Math.abs(warp.rateAt(warp.revealSec) - 0.35) < 1e-9);
    if (curveOf(script, a)(warp.revealSec) > curveOf(script, b)(warp.revealSec)) aheadWins += 1;
    const gap = (script.finishAt[b] - script.finishAt[a]) * pace * 100;
    gapMin = Math.min(gapMin, gap);
    gapMax = Math.max(gapMax, gap);
    assert.ok(Math.abs(gap - script.finishGapM) < 1e-9);
  }
  const ratio = aheadWins / runs.length;
  assert.ok(ratio >= 0.45 && ratio <= 0.55, `앞선 쪽 승률 ${ratio}`);
  assert.ok(gapMin >= 0.32 - 1e-9 && gapMax <= 0.61, `통과 차이 ${gapMin}~${gapMax}`);
});

test('달리기 v3: 끝맺음 비율 막판 역전 45 / 다시 뒤집힘 22 / 겨우 버팀 23 / 셋 엉킴 10(3명 이상, ±3%p)', () => {
  const runs = sampleMany(3000, 3);
  const count = { comeback: 0, reflip: 0, hold: 0, tangle: 0 };
  for (const { script } of runs) count[script.ending] += 1;
  const want = { comeback: 0.45, reflip: 0.22, hold: 0.23, tangle: 0.1 };
  for (const key of Object.keys(want)) {
    const ratio = count[key] / runs.length;
    assert.ok(Math.abs(ratio - want[key]) <= 0.03, `${key} ${ratio}`);
  }
});

test('달리기 v3: 셋 엉킴은 세 명이 0.15초 안에 통과, 2명(1명 사요)은 셋 엉킴 없음', () => {
  let tangles = 0;
  for (const { script } of sampleMany(1500)) {
    if (script.ending !== 'tangle') continue;
    tangles += 1;
    const [a, b] = script.pairIds;
    const ts = [a, b, script.tangleId].map((id) => script.finishAt[id]);
    assert.ok(Math.max(...ts) - Math.min(...ts) <= 0.15, `${ts}`);
  }
  assert.ok(tangles > 50);
  for (let seed = 1; seed <= 200; seed += 1) assert.notEqual(makeRace(2, 1, seed).script.ending, 'tangle');
});

test('달리기 v3: 끝맺음 강제(캡처용)도 결과를 바꾸지 않음', () => {
  for (const ending of ['comeback', 'reflip', 'hold', 'tangle']) {
    for (let seed = 1; seed <= 20; seed += 1) {
      const rng = seeded(seed);
      const people = ids(8);
      const winners = pickWinners(people, 2, rng);
      const plan = createRacePlan(people, winners, rng);
      const script = createRaceScript(plan.finishOrder, 2, rng, { ending });
      assert.equal(script.ending, ending);
      assert.deepEqual(crossingOrder(script), plan.finishOrder);
    }
  }
});

test('달리기 막판 배속: 1 → 0.5 → 0.2(약 3초) → 1, 실제 시간은 단조이고 서로 역함수', () => {
  const { script } = makeRace(8, 2, 11);
  const warp = createRaceWarp(script);
  const T = TRIP_BET_TIMING.race;
  const n = script.finishOrder.length;
  const te = script.teSec;
  const tp = script.tpSec;
  assert.equal(te, script.finishAt[script.finishOrder[n - 3]]);
  assert.equal(warp.rateAt(5), 1);
  assert.ok(Math.abs(warp.rateAt(10.6) - 0.5) < 1e-9);
  assert.ok(Math.abs(warp.rateAt((te - 0.5 + tp + 0.04) / 2) - 0.2) < 1e-9);
  assert.ok(Math.abs(warp.rateAt(tp + 0.5) - 1) < 1e-9);
  const slowReal = warp.toReal(tp + T.recoverAfterSec) - warp.toReal(te - T.finalSlowLeadSec + T.finalSlowRampSec);
  assert.ok(slowReal > 2.5 && slowReal < 3.6, `${slowReal}`);
  assert.ok(Math.abs(warp.toReal(9.5) - 9.5) < 1e-6);
  let prev = -1;
  for (let real = 0; real <= warp.realEnd; real += 0.01) {
    const x = warp.toRace(real);
    assert.ok(x > prev);
    prev = x;
    assert.ok(Math.abs(warp.toReal(x) - real) < 1e-6);
  }
});

test('달리기: 슬로모션(0.2배) 구간을 지나도 실제 화면 도착 순서 = finishOrder, 꼴찌 k명 = 뽑힌 사람', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const n = 2 + (seed % 7);
    const k = 1 + (seed % (n - 1));
    const { winners, plan, script } = makeRace(n, k, seed);
    const frames = sampleRaceFrames(script);
    const cross = plan.finishOrder.map((id) => ({ id, i: frames.progress[id].findIndex((value) => value >= 1 - 1e-9) }));
    for (let a = 0; a < cross.length; a += 1) for (let b = a + 1; b < cross.length; b += 1) assert.ok(cross[a].i <= cross[b].i, `seed ${seed}`);
    const realOrder = raceEvents(script).filter((event) => event.type === 'finish').map((event) => event.id);
    assert.deepEqual(realOrder, plan.finishOrder);
    assert.deepEqual(new Set(realOrder.slice(n - k)), new Set(winners));
  }
});

test('달리기 화면: 캐릭터 표본은 끝에서 1등 웃음·사는 사람 눈물, 다리 동작 계단은 시간 순', () => {
  const { script } = makeRace(8, 2, 5);
  const lanes = [...script.finishOrder].reverse();
  const view = buildRaceView(script, lanes, { heightPx: 440, widthPx: 312, charW: 33, charH: 38, tagW: 80 });
  const last = view.realTimes.length - 1;
  assert.equal(view.faces[script.finishOrder[0]][last], 'first');
  for (const id of script.finishOrder.slice(6)) assert.equal(view.faces[id][last], 'last');
  for (const id of lanes) {
    const { times, values } = view.pose[id];
    for (let i = 1; i < times.length; i += 1) assert.ok(times[i] > times[i - 1]);
    assert.equal(values[values.length - 1], 0);
  }
  assert.ok(Math.max(...view.vignette) > 0.99);
});

/** 두 명 상자가 확대 뒤에도 무대 안(이름줄 위)에 온전히 있는지 */
function assertDuelVisible(z, input) {
  const { stageW: W, stageH: H, nameRowH } = input;
  const x0 = z.scale * z.box.x0 + z.tx;
  const x1 = z.scale * z.box.x1 + z.tx;
  const y0 = z.scale * z.box.y0 + z.ty;
  const y1 = z.scale * z.box.y1 + z.ty;
  assert.ok(x0 >= -1e-6 && x1 <= W + 1e-6, `x ${x0}..${x1}`);
  assert.ok(y0 >= -1e-6 && y1 <= H - nameRowH + 1e-6, `y ${y0}..${y1}`);
}

test('달리기 확대 제한: 레인 1·8 / 1·2 / 7·8 / 4·5 — 두 명은 늘 온전히, 양 끝이면 확대 없음', () => {
  for (const [laneCount, W] of [[8, 312], [8, 640], [5, 312], [3, 312]]) {
    const laneW = W / laneCount;
    const charW = Math.min(36, laneW - 6);
    const charH = (charW * 46) / 40;
    const last = laneCount - 1;
    const pairs = [[0, last], [0, 1], [last - 1, last], [Math.floor(laneCount / 2) - 1, Math.floor(laneCount / 2)]];
    for (const [laneA, laneB] of pairs) {
      for (const [topA, topB] of [[180, 190], [30, 320], [360, 370], [10, 12]]) {
        for (const focus of [0, 0.3, 1]) {
          const input = { stageW: W, stageH: 440, nameRowH: 24, laneCount, laneA, laneB, topA, topB, charW, charH, tagW: 80, focus };
          const z = duelZoom(input);
          assert.ok(z.scale >= 1 && z.scale <= TRIP_BET_TIMING.race.zoomMax + 1e-9);
          if (focus === 0) assert.ok(z.scale === 1 && Math.abs(z.tx) < 1e-9 && Math.abs(z.ty) < 1e-9);
          // 확대 전부터 무대 안이던 상자는 확대 뒤에도 무대 안
          const inside = z.box.y0 >= 0 && z.box.y1 <= 440 - 24;
          if (inside) assertDuelVisible(z, input);
        }
      }
    }
    // 8명 양 끝 레인: 확대 없이 어둡게만 / 붙은 레인: 확대
    if (laneCount === 8 && W === 312) {
      const base = { stageW: W, stageH: 440, nameRowH: 24, laneCount, topA: 180, topB: 190, charW, charH, tagW: 80, focus: 1 };
      assert.equal(duelZoom({ ...base, laneA: 0, laneB: 7 }).scale, 1);
      assert.ok(duelZoom({ ...base, laneA: 3, laneB: 4 }).scale > 1.1);
      assert.ok(duelZoom({ ...base, laneA: 6, laneB: 7 }).scale > 1.04);
    }
  }
});

test('달리기 머리 위 이름표: 1번 레인은 왼쪽 끝, 마지막 레인은 오른쪽 끝(무대 밖으로 안 나감)', () => {
  const W = 312;
  const laneW = W / 8;
  assert.equal(duelTagLeft(0, 8, W, 80) + 0 * laneW, 0);
  assert.equal(duelTagLeft(7, 8, W, 80) + 7 * laneW + 80, W);
  const mid = duelTagLeft(3, 8, W, 80) + 3 * laneW;
  assert.ok(Math.abs(mid + 40 - 3.5 * laneW) < 1e-9);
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
// 타이머 정리(나감·바로 결과)는 4게임 공통 tripBetScheduler 하나 → trip-bet-roulette-ladder.test.mjs '타이머 정리'에서 확인
