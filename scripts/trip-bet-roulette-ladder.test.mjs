// 여행 내기 2차 A(261222_35): 룰렛 곡선·끝맺음, 사다리 길·순서, 타이머 정리, 무대 글자
import assert from 'node:assert/strict';
import test from 'node:test';
import { createLadderPlan, createRoulettePlan, pickWinners } from '../src/domain/tripBet.ts';
import {
  buildRouletteMotion,
  chooseRouletteEnding,
  rouletteLabelUnits,
  rouletteRotationAt,
  rouletteSliceAt,
  sampleRouletteMotion,
} from '../src/domain/tripBetRoulette.ts';
import { ladderPathPoints, ladderSegments, ladderWalkTalk, planLadderWalk } from '../src/domain/tripBetLadder.ts';
import { createBetScheduler } from '../src/domain/tripBetScheduler.ts';
import { betColorSlots, fitBetName, getBetBuyChipLabel, shortBetName } from '../src/domain/tripBetText.ts';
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
const ENDINGS = ['over', 'short', 'creep', 'back'];

test('룰렛: 끝맺음 4가지 모두 최종 각도의 칸 = 뽑힌 사람 (2~20칸, 첫 판·다음 판)', () => {
  const rng = seeded(35);
  for (let n = 2; n <= 20; n += 1) {
    for (let winner = 0; winner < n; winner += 1) {
      for (const ending of ENDINGS) {
        for (const first of [true, false]) {
          const motion = buildRouletteMotion({ sliceCount: n, winnerIndex: winner, first, rng, ending });
          assert.equal(rouletteSliceAt(motion.finalRotation, n), winner, `n${n} w${winner} ${ending}`);
          assert.ok(Math.abs(rouletteRotationAt(motion, motion.durationMs) - motion.finalRotation) < 1e-6, 'curve ends at final');
          const { times, rotations } = sampleRouletteMotion(motion);
          assert.equal(times[times.length - 1], motion.durationMs);
          assert.equal(rotations[rotations.length - 1], motion.finalRotation);
          for (let i = 1; i < times.length; i += 1) assert.ok(times[i] > times[i - 1]);
          assert.ok(motion.turns >= (first ? 6 : 3));
        }
      }
    }
  }
});

test('룰렛: 실제 판(createRoulettePlan) 그대로 돌려도 바퀴마다 뽑힌 사람 칸에 멈춤', () => {
  const rng = seeded(7);
  for (let n = 2; n <= 20; n += 1) {
    const all = ids(n);
    for (let k = 1; k <= n - 1; k += 3) {
      const plan = createRoulettePlan(all, pickWinners(all, k, rng), rng);
      plan.spins.forEach((spin, i) => {
        const motion = buildRouletteMotion({ sliceCount: spin.wheelIds.length, winnerIndex: spin.wheelIds.indexOf(spin.winnerId), first: i === 0, rng });
        assert.equal(spin.wheelIds[rouletteSliceAt(motion.finalRotation, spin.wheelIds.length)], spin.winnerId);
      });
    }
  }
});

test('룰렛: 되감기·되돌기 밖에서는 뒤로 안 감, 끝에 순간이동·급가속 없음', () => {
  const rng = seeded(11);
  for (const ending of ENDINGS) {
    for (const n of [2, 5, 8, 20]) {
      const motion = buildRouletteMotion({ sliceCount: n, winnerIndex: n - 1, first: true, rng, ending });
      const step = 1000 / 120;
      const maxStep = (motion.vmax * step) / 1000 * 1.02 + 1e-9;
      let prev = rouletteRotationAt(motion, motion.timing.windupMs);
      for (let t = motion.timing.windupMs + step; t <= motion.durationMs; t += step) {
        const cur = rouletteRotationAt(motion, t);
        if (t <= motion.mainEndMs || ending === 'creep') assert.ok(cur >= prev - 1e-9, `${ending} backwards at ${t}`);
        if (ending === 'back' && t - step > motion.mainEndMs) assert.ok(cur <= prev + 1e-9, 'back phase goes only backwards');
        assert.ok(Math.abs(cur - prev) <= maxStep, `${ending} jump at ${t}: ${cur - prev}`);
        prev = cur;
      }
    }
  }
});

test('룰렛: 시간표(첫 판 약 10.4~12.2초, 다음 판 4.5초+), 다음 판은 되돌기 없음', () => {
  const rng = seeded(3);
  const counts = { over: 0, short: 0, creep: 0, back: 0 };
  for (let i = 0; i < 20000; i += 1) counts[chooseRouletteEnding(true, rng)] += 1;
  assert.ok(Math.abs(counts.over / 20000 - 0.3) < 0.02);
  assert.ok(Math.abs(counts.back / 20000 - 0.15) < 0.02);
  for (let i = 0; i < 2000; i += 1) assert.notEqual(chooseRouletteEnding(false, rng), 'back');
  for (const ending of ENDINGS) {
    const first = buildRouletteMotion({ sliceCount: 5, winnerIndex: 2, first: true, rng, ending });
    assert.ok(first.durationMs >= 10400 && first.durationMs <= 12200, `${ending} ${first.durationMs}`);
  }
  const next = buildRouletteMotion({ sliceCount: 5, winnerIndex: 2, first: false, rng, ending: 'over' });
  assert.equal(next.durationMs, 4500);
  assert.equal(next.windupDeg, 0);
});

test('룰렛 글자: 칸 안에서 끝나는 글자 수(r=160: 6명 6자·12명 7자·20명 7자), 줄임표', () => {
  assert.equal(rouletteLabelUnits(160, 6), 6);
  assert.equal(rouletteLabelUnits(160, 12), 7);
  assert.equal(rouletteLabelUnits(160, 20), 7);
  assert.ok(rouletteLabelUnits(200, 6) > 6);
  assert.equal(fitBetName('김수한무거북이와두루미', 6), '김수한무거…');
  assert.equal(fitBetName('김수한무거북이와두루미', 4), '김수한…');
  assert.equal(fitBetName('민준', 4), '민준');
  assert.equal(fitBetName('Alexander', 4), 'Alexa…');
  assert.equal(shortBetName('김수한무거북이와두루미', 8), '김수한무거북이와…');
  assert.equal(getBetBuyChipLabel('민준'), '민준 · 사요');
});

test('색 순서: 홀수 명이면 마지막이 산호(2), 이웃·처음과 끝 같은 색 없음', () => {
  for (let n = 2; n <= 20; n += 1) {
    const slots = betColorSlots(n);
    assert.equal(slots.length, n);
    if (n % 2 === 1) assert.equal(slots[n - 1], 2);
    for (let i = 0; i < n; i += 1) assert.notEqual(slots[i], slots[(i + 1) % n], `n${n} i${i}`);
  }
});

test('사다리: 길의 끝 칸 = 도착 칸, 사요 칸 공개 = 뽑힌 사람, 한 명씩 + 남은 사람 한꺼번에', () => {
  const rng = seeded(21);
  for (let n = 2; n <= 8; n += 1) {
    const all = ids(n);
    for (let round = 0; round < 200; round += 1) {
      const k = 1 + (round % (n - 1));
      const winners = pickWinners(all, k, rng);
      const plan = createLadderPlan(all, winners, rng);
      plan.columnIds.forEach((id, start) => {
        const points = ladderPathPoints(plan.rungs, start);
        const end = points[points.length - 1].column;
        assert.equal(end, plan.endColumnByStart[start]);
        assert.equal(plan.buyAtEnd[end], winners.includes(id), 'revealed cell matches winner');
        for (let i = 1; i < points.length; i += 1) {
          const a = points[i - 1];
          const b = points[i];
          assert.ok(a.column === b.column || a.level === b.level, 'axis-aligned');
          assert.ok(b.level >= a.level, 'never goes up');
          if (a.level === b.level) assert.equal(Math.abs(a.column - b.column), 1);
        }
        const segments = ladderSegments(points, (c) => 40 * c + 20, (l) => 50 + l * 20);
        assert.equal(segments[0].from, 0);
        assert.ok(Math.abs(segments[segments.length - 1].to - 1) < 1e-9);
        for (let i = 1; i < segments.length; i += 1) assert.ok(Math.abs(segments[i].from - segments[i - 1].to) < 1e-9);
      });
      const steps = planLadderWalk(plan, rng);
      const walked = steps.flatMap((step) => step.starts);
      assert.deepEqual(walked.slice().sort((a, b) => a - b), all.map((_, i) => i));
      const isBuy = (start) => plan.buyAtEnd[plan.endColumnByStart[start]];
      steps.forEach((step, i) => {
        if (step.kind !== 'single') assert.equal(i, steps.length - 1, 'rest step is last');
        if (step.kind === 'restPass') assert.ok(step.starts.every((s) => !isBuy(s)));
        if (step.kind === 'restBuy') assert.ok(step.starts.every(isBuy));
        if (step.kind === 'single') {
          const left = steps.slice(i).flatMap((item) => item.starts);
          const buyLeft = left.filter(isBuy).length;
          assert.ok(buyLeft > 0 && buyLeft < left.length, 'single only while undecided');
          assert.equal(step.durationMs, n >= 6 ? TRIP_BET_TIMING.ladder.walkMsCrowded : TRIP_BET_TIMING.ladder.walkMs);
        }
      });
      const buyers = walked.filter(isBuy).map((start) => plan.columnIds[start]);
      assert.deepEqual(buyers.slice().sort(), winners.slice().sort());
    }
  }
  assert.deepEqual(ladderWalkTalk('민준', 1, 2), { text: '민준 내려가요 · 사요 칸 1개 남음', hot: true });
  assert.equal(ladderWalkTalk('민준', 1, 5).hot, false);
});

function fakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  const frames = new Map();
  const stats = { setT: 0, clearT: 0, reqF: 0, cancelF: 0 };
  return {
    stats,
    timers,
    frames,
    clock: {
      setTimeout: (fn, ms) => { stats.setT += 1; const id = nextId++; timers.set(id, { fn, at: now + ms }); return id; },
      clearTimeout: (id) => { stats.clearT += 1; timers.delete(id); },
      requestFrame: (fn) => { stats.reqF += 1; const id = nextId++; frames.set(id, fn); return id; },
      cancelFrame: (id) => { stats.cancelF += 1; frames.delete(id); },
      now: () => now,
    },
    advance(ms) {
      const end = now + ms;
      while (now < end) {
        now = Math.min(end, now + 16);
        for (const [id, fn] of [...frames]) { frames.delete(id); fn(now); }
        for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.fn(); }
      }
    },
  };
}

test('타이머 정리: 정리하면 걸린 타이머·프레임 0, 그 뒤 콜백 안 부름, 정리 함수 1번', () => {
  const fake = fakeClock();
  const s = createBetScheduler(fake.clock);
  let fired = 0;
  let frames = 0;
  let stopped = 0;
  s.after(100, () => { fired += 1; });
  s.after(5000, () => { fired += 100; });
  s.loop(() => { frames += 1; return true; });
  s.onDispose(() => { stopped += 1; });
  assert.equal(s.pendingCount(), 3);
  fake.advance(120);
  assert.equal(fired, 1);
  assert.ok(frames > 0);
  assert.equal(s.pendingCount(), 2);
  s.dispose();
  assert.equal(s.pendingCount(), 0);
  assert.equal(fake.timers.size, 0);
  assert.equal(fake.frames.size, 0);
  assert.equal(stopped, 1);
  const framesAtDispose = frames;
  fake.advance(6000);
  assert.equal(fired, 1);
  assert.equal(frames, framesAtDispose);
  s.after(10, () => { fired += 1000; });
  s.loop(() => { frames += 1; });
  assert.equal(s.pendingCount(), 0);
  assert.equal(fake.timers.size, 0);
  s.dispose();
  assert.equal(stopped, 1);
});

test('타이머 정리: 프레임 루프는 false면 스스로 멈추고, 끝난 타이머는 목록에서 빠짐', () => {
  const fake = fakeClock();
  const s = createBetScheduler(fake.clock);
  let count = 0;
  s.loop((elapsed) => { count += 1; return elapsed < 100; });
  s.after(50, () => {});
  fake.advance(300);
  assert.equal(s.pendingCount(), 0);
  assert.ok(count >= 6 && count <= 8, `frames ${count}`);
});
