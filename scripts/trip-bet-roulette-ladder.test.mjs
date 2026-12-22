// 여행 내기 2차 A(261222_35): 룰렛 곡선·끝맺음, 사다리 길·순서, 타이머 정리, 무대 글자
import assert from 'node:assert/strict';
import test from 'node:test';
import { createLadderPlan, createRoulettePlan, pickWinners } from '../src/domain/tripBet.ts';
import {
  buildRouletteMotion,
  chooseRouletteEnding,
  rouletteLabelUnits,
  rouletteNeedleAngle,
  rouletteRotationAt,
  rouletteSliceAt,
  rouletteSpeedAt,
  sampleRouletteMotion,
} from '../src/domain/tripBetRoulette.ts';
import { ladderPathPoints, ladderSegments, ladderWalkTalk, planLadderWalk } from '../src/domain/tripBetLadder.ts';
import { createBetScheduler } from '../src/domain/tripBetScheduler.ts';
import {
  betColorSlots,
  fitBetName,
  getBetBuyChipLabel,
  ladderTagLayout,
  shortBetName,
  withDistinctBetNames,
} from '../src/domain/tripBetText.ts';
import { TRIP_BET_TIMING, rouletteRoundTimings, rouletteTotalMs } from '../src/domain/tripBetTiming.ts';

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
const ENDINGS = ['over', 'short', 'middle'];

test('룰렛 v3: 끝맺음 3가지 모두 최종 각도의 칸 = 뽑힌 사람 (2~20칸, 첫 판·다음 판, 여러 바퀴)', () => {
  const rng = seeded(35);
  for (let n = 2; n <= 20; n += 1) {
    for (let winner = 0; winner < n; winner += 1) {
      for (const ending of ENDINGS) {
        for (const first of [true, false]) {
          const startRotation = rng() * 720;
          const motion = buildRouletteMotion({ sliceCount: n, winnerIndex: winner, first, rng, ending, startRotation });
          assert.equal(rouletteSliceAt(motion.finalRotation, n), winner, `n${n} w${winner} ${ending}`);
          assert.ok(Math.abs(rouletteRotationAt(motion, motion.durationMs - 1e-6) - motion.finalRotation) < 1e-3, 'curve ends at final');
          assert.ok(motion.turns >= (first ? 6 : 3));
          const { times, rotations, needles, endMs } = sampleRouletteMotion(motion);
          assert.equal(times.length, rotations.length);
          assert.equal(times.length, needles.length);
          assert.equal(times[times.length - 1], endMs);
          assert.equal(rotations[rotations.length - 1], motion.finalRotation);
          assert.equal(needles[needles.length - 1], 0, 'needle settles');
          for (let i = 1; i < times.length; i += 1) assert.ok(times[i] > times[i - 1]);
        }
      }
    }
  }
});

test('룰렛 v3: 실제 판(createRoulettePlan) 그대로 돌려도 바퀴마다 뽑힌 사람 칸에 멈춤', () => {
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

test('룰렛 v3: 각도는 줄지 않음(역회전 0), 최고 속도 뒤로 다시 빨라지지 않음, 순간이동 없음', () => {
  const rng = seeded(11);
  for (let round = 0; round < 600; round += 1) {
    const n = 2 + (round % 19);
    const first = round % 2 === 0;
    const motion = buildRouletteMotion({ sliceCount: n, winnerIndex: Math.floor(rng() * n), first, rng, startRotation: rng() * 360 });
    const step = 1000 / 120;
    const maxStep = (motion.vmax * step) / 1000 * 1.001 + 1e-9;
    let prev = rouletteRotationAt(motion, 0);
    let prevDelta = 0;
    let peaked = false;
    for (let t = step; t <= motion.durationMs + 200; t += step) {
      const cur = rouletteRotationAt(motion, t);
      const delta = cur - prev;
      assert.ok(delta >= -1e-9, `backwards at ${t}`);
      assert.ok(delta <= maxStep, `jump at ${t}: ${delta}`);
      if (t > motion.timing.accelMs) peaked = true;
      if (peaked && t > motion.timing.accelMs + step) assert.ok(delta <= prevDelta + 1e-6, `speeds up again at ${t}`);
      const v = rouletteSpeedAt(motion, t);
      const vPrev = rouletteSpeedAt(motion, t - step);
      if (t - step >= motion.timing.accelMs) assert.ok(v <= vPrev + 1e-9, 'speed only falls after peak');
      prev = cur;
      prevDelta = delta;
    }
    assert.equal(rouletteRotationAt(motion, motion.durationMs + 5000), motion.finalRotation);
  }
});

test('룰렛 v3: 시간표(첫 판 9.8초, 다음 판 4.65초), 끝맺음 확률 35/35/30, 바늘 휨 범위', () => {
  const rng = seeded(3);
  const counts = { over: 0, short: 0, middle: 0 };
  for (let i = 0; i < 20000; i += 1) counts[chooseRouletteEnding(rng)] += 1;
  assert.ok(Math.abs(counts.over / 20000 - 0.35) < 0.02);
  assert.ok(Math.abs(counts.short / 20000 - 0.35) < 0.02);
  assert.ok(Math.abs(counts.middle / 20000 - 0.3) < 0.02);
  const first = buildRouletteMotion({ sliceCount: 5, winnerIndex: 2, first: true, rng });
  assert.equal(first.durationMs, 9800);
  const next = buildRouletteMotion({ sliceCount: 5, winnerIndex: 2, first: false, rng });
  assert.equal(next.durationMs, 4650);
  // 핀 앞 멈춤·핀 넘기: 경계에서 조각 × [최소, 최대] 비율 안쪽(261222_40). 20칸이면 핀 닿는 구간 안(휜 채)
  const R = TRIP_BET_TIMING.roulette;
  for (let n = 2; n <= 20; n += 1) {
    const w = 360 / n;
    const short = buildRouletteMotion({ sliceCount: n, winnerIndex: 0, first: true, rng, ending: 'short' });
    assert.ok(short.stopRead <= w * R.stopEdgeMaxRatio + 1e-9, `short near pin n${n}`);
    assert.ok(short.contactDeg <= 7 + 1e-9);
    if (n === 20) assert.ok(short.stopRead < short.contactDeg, 'short bends needle at 20');
    const over = buildRouletteMotion({ sliceCount: n, winnerIndex: 0, first: true, rng, ending: 'over' });
    assert.ok(w - over.stopRead <= w * R.stopEdgeMaxRatio + 1e-9, 'over stops just past the pin');
    const { needles } = sampleRouletteMotion(over);
    for (const a of needles) assert.ok(a >= -26 - 14 - 1e-9 && a <= 14 + 1e-9, `needle range ${a}`);
  }
  assert.ok(rouletteNeedleAngle(0.001, 10, 7, Infinity, 0) < -25.9);
  assert.equal(rouletteNeedleAngle(20, 10, 7, Infinity, 0), 0);
});

test('룰렛 멈춤 위치: 멈춘 바늘과 칸 경계 거리 ≥ 조각 × 최소 비율 (2~20칸, 끝맺음 3가지, 시작 각도 무관)', () => {
  const rng = seeded(40);
  const minRatio = TRIP_BET_TIMING.roulette.stopEdgeMinRatio;
  assert.ok(minRatio > 0.05, 'margin is meaningful');
  for (let n = 2; n <= 20; n += 1) {
    const w = 360 / n;
    for (let winner = 0; winner < n; winner += 1) {
      for (const ending of ENDINGS) {
        for (let k = 0; k < 6; k += 1) {
          const motion = buildRouletteMotion({ sliceCount: n, winnerIndex: winner, first: k % 2 === 0, rng, ending, startRotation: rng() * 720 });
          const read = ((-motion.finalRotation % 360) + 360) % 360;
          const inside = read - winner * w;
          const gap = Math.min(inside, w - inside);
          assert.ok(gap >= w * minRatio - 1e-6, `n${n} w${winner} ${ending} gap ${gap.toFixed(3)} < ${(w * minRatio).toFixed(3)}`);
        }
      }
    }
  }
});

test('룰렛 여러 명: 1~3명은 시간 그대로, 4명부터 뒤쪽 판을 줄여 총 시간 ≤ 30초 (19명까지)', () => {
  const R = TRIP_BET_TIMING.roulette;
  assert.equal(R.totalCapMs, 30000);
  for (let k = 1; k <= 3; k += 1) {
    const rounds = rouletteRoundTimings(k);
    assert.equal(rounds.length, k);
    assert.deepEqual(rounds[0].spin, R.first);
    for (let i = 1; i < k; i += 1) {
      assert.deepEqual(rounds[i].spin, R.next);
      assert.equal(rounds[i].holdAfterStopMs, R.holdAfterStopMs);
      assert.equal(rounds[i].wheelFadeMs, R.wheelFadeMs);
      assert.equal(rounds[i].redrawPauseMs, R.redrawPauseMs);
    }
  }
  assert.equal(rouletteTotalMs(rouletteRoundTimings(1)), 9800 + 900);
  assert.equal(rouletteTotalMs(rouletteRoundTimings(3)), 9800 + 2 * (1800 + 4650) + 900);
  let previousNext = Infinity;
  for (let k = 4; k <= 19; k += 1) {
    const rounds = rouletteRoundTimings(k);
    assert.equal(rounds.length, k);
    assert.deepEqual(rounds[0].spin, R.first, 'first spin keeps its full time');
    const total = rouletteTotalMs(rounds);
    assert.ok(total <= 30000, `k${k} total ${total}`);
    const nextMs = rounds[1].spin.accelMs + rounds[1].spin.cruiseMs + rounds[1].spin.decelMs;
    assert.ok(nextMs > 0 && nextMs <= previousNext, `k${k} later spins shrink`);
    assert.ok(rounds[1].spin.minTurns >= 1);
    previousNext = nextMs;
    // 줄인 시간으로도 뽑힌 칸에 멈춤
    const motion = buildRouletteMotion({ sliceCount: 20 - 1, winnerIndex: 3, first: false, timing: rounds[1].spin, rng: seeded(k) });
    assert.equal(motion.durationMs, nextMs);
    assert.equal(rouletteSliceAt(motion.finalRotation, 19), 3);
  }
});

test('룰렛 글자: 칸 안에서 끝나는 글자 수(r=144: 6명 4자·12명 5자·20명 5자), 줄임표', () => {
  assert.equal(rouletteLabelUnits(144, 6), 4);
  assert.equal(rouletteLabelUnits(144, 12), 5);
  assert.equal(rouletteLabelUnits(144, 20), 5);
  assert.ok(rouletteLabelUnits(184, 6) > 4);
  assert.equal(fitBetName('김수한무거북이와두루미', 6), '김수한무거…');
  assert.equal(fitBetName('김수한무거북이와두루미', 4), '김수한…');
  assert.equal(fitBetName('민준', 4), '민준');
  assert.equal(fitBetName('Alexander', 4), 'Alexa…');
  assert.equal(shortBetName('김수한무거북이와두루미', 8), '김수한무거북이와…');
  assert.equal(getBetBuyChipLabel('민준'), '민준 · 사요');
});

test('같은 이름: 내기 화면에서 "민준 (2)"로 구분(ID·순서 그대로), 줄여도 번호는 남음', () => {
  const members = [
    { id: 'a', name: '민준' },
    { id: 'b', name: '서연' },
    { id: 'c', name: '민준' },
    { id: 'd', name: '민준 (2)' },
    { id: 'e', name: '민준' },
  ];
  const shown = withDistinctBetNames(members);
  assert.deepEqual(shown.map((m) => m.id), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(shown.map((m) => m.name), ['민준', '서연', '민준 (3)', '민준 (2)', '민준 (4)']);
  assert.equal(new Set(shown.map((m) => m.name)).size, shown.length, 'all distinct');
  assert.equal(shown[1], members[1], 'unique names untouched');
  assert.equal(members[2].name, '민준', 'input not changed');
  // 좁은 칸에서도 번호는 남는다
  assert.equal(fitBetName('민준 (2)', 3), '민(2)');
  assert.equal(fitBetName('김민준 (2)', 5), '김민준(2)');
  assert.equal(fitBetName('김수한무거북이 (2)', 5), '김수…(2)');
  assert.equal(fitBetName('민준 (2)', 6), '민준 (2)');
  assert.notEqual(fitBetName('민준 (2)', 3), fitBetName('민준', 3));
  assert.equal(shortBetName('가나다라마바사아자 (2)', 8), '가나다라마바사아… (2)');
  assert.equal(getBetBuyChipLabel('민준 (2)'), '민준 (2) · 사요');
});

test('사다리 이름표: 좁은 폭(접힘 360~411, 6~8명)에서도 3글자 이름이 글자 크기 안에 온전히', () => {
  for (let width = 360; width <= 411; width += 1) {
    const stage = Math.max(220, Math.min(width - 90, 600));
    for (let n = 2; n <= 8; n += 1) {
      const layout = ladderTagLayout(stage / n);
      const inner = layout.tagWidth - layout.paddingHorizontal * 2;
      assert.ok(layout.tagWidth <= stage / n, 'tag stays inside its column');
      assert.ok(layout.units >= 3, `w${width} n${n} units ${layout.units}`);
      assert.ok(layout.fontSize >= 9 && layout.fontSize <= 13);
      assert.ok(layout.units * layout.fontSize <= inner + 1e-9, `w${width} n${n} ${layout.units}×${layout.fontSize} > ${inner}`);
      assert.equal(fitBetName('김민준', layout.units), '김민준');
    }
  }
  assert.deepEqual(ladderTagLayout(600 / 8), { tagWidth: 73, paddingHorizontal: 4, fontSize: 13, units: 4 });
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
