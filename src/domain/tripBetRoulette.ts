// 룰렛 움직임(구성안 v3 §4-1·§4-5). 결과(뽑힌 사람)는 이미 정해져 있고, 여기서는 그 칸에 멈추는 길만 만든다.
// 좌표: 0° = 12시, 시계 방향. 원판을 R° 돌리면 바늘 아래 원판 각도(read) = (−R) mod 360 (tripBet.rouletteSliceAtPointer와 같음).
// 원판이 시계 방향으로 돌면 read는 줄어든다 → 칸 i에는 위 경계 (i+1)·w로 들어와 아래 경계 i·w로 나간다. 핀은 칸 경계마다.
// v3: 판 각도는 늘기만 하고(역회전 0), 속도는 최고 뒤로 줄기만 한다(가속 → 유지 → 감속 v = vmax(1−q)^p → 0).
// 위치는 끝 각도를 알고 푼 식 하나(수치 적분 없음). 바늘은 같은 시간 진행값에서 계산한다(sampleRouletteMotion).

import type { BetRng } from './tripBet';
import { TRIP_BET_TIMING, type RouletteSpinTiming } from './tripBetTiming.ts';

/** over 핀 넘기(핀을 넘어 그 칸 끝 쪽) / short 핀 앞 멈춤(다음 핀 앞) / middle 칸 가운데. 경계와 최소 거리 stopEdgeMinRatio */
export type RouletteEnding = 'over' | 'short' | 'middle';

/** 끝맺음 확률(§4-1): 핀 넘기 35% · 핀 앞 멈춤 35% · 칸 가운데 30% */
export const ROULETTE_ENDING_WEIGHTS: readonly (readonly [RouletteEnding, number])[] = [['over', 0.35], ['short', 0.35], ['middle', 0.3]];

export function chooseRouletteEnding(rng: BetRng = Math.random): RouletteEnding {
  let x = rng();
  for (const [ending, weight] of ROULETTE_ENDING_WEIGHTS) {
    if (x < weight) return ending;
    x -= weight;
  }
  return ROULETTE_ENDING_WEIGHTS[ROULETTE_ENDING_WEIGHTS.length - 1][0];
}

export type RouletteMotion = {
  ending: RouletteEnding;
  first: boolean;
  sliceCount: number;
  winnerIndex: number;
  startRotation: number;
  turns: number;
  /** 판이 멈추는 시각(가속+유지+감속) */
  durationMs: number;
  /** 멈춘 회전 각도(시작 각도 포함, 누적) / 멈춘 바늘 아래 각도 */
  finalRotation: number;
  stopRead: number;
  timing: RouletteSpinTiming;
  vmax: number;
  /** 바늘이 다음 핀에 닿는 구간(도) */
  contactDeg: number;
};

const mod360 = (angle: number) => ((angle % 360) + 360) % 360;
const between = (rng: BetRng, min: number, max: number) => min + rng() * (max - min);

/** 바늘이 핀에 닿는 구간 c = min(칸 × 0.4, 7°) */
export function rouletteContactDeg(sliceCount: number): number {
  const N = TRIP_BET_TIMING.roulette.needle;
  return Math.min((360 / sliceCount) * N.contactRatio, N.contactMaxDeg);
}

/**
 * 한 판의 회전 곡선. 끝맺음·멈출 자리는 rng로 정하되 칸은 언제나 winnerIndex.
 * ending을 주면 그 끝맺음으로(테스트용).
 */
export function buildRouletteMotion({ sliceCount, winnerIndex, first, rng = Math.random, startRotation = 0, ending, timing: given }: {
  sliceCount: number;
  winnerIndex: number;
  first: boolean;
  rng?: BetRng;
  startRotation?: number;
  ending?: RouletteEnding;
  /** 여러 명 뽑기에서 줄인 시간(rouletteRoundTimings). 없으면 첫 판/다음 판 기본값 */
  timing?: RouletteSpinTiming;
}): RouletteMotion {
  const timing = given ?? (first ? TRIP_BET_TIMING.roulette.first : TRIP_BET_TIMING.roulette.next);
  const chosen = ending ?? chooseRouletteEnding(rng);
  const width = 360 / sliceCount;
  const contactDeg = rouletteContactDeg(sliceCount);
  const bottom = winnerIndex * width;
  // 경계에서 조각 × [최소, 최대] 비율만큼 안쪽(너무 붙으면 옆 칸처럼 보임). 칸 가운데는 25~75%
  const R = TRIP_BET_TIMING.roulette;
  const edge = () => width * between(rng, R.stopEdgeMinRatio, R.stopEdgeMaxRatio);
  let stopRead: number;
  if (chosen === 'over') stopRead = bottom + width - edge();
  else if (chosen === 'short') stopRead = bottom + edge();
  else stopRead = bottom + width * between(rng, 0.25, 0.75);

  const sec = (ms: number) => ms / 1000;
  const p = timing.decelPower;
  const area = sec(timing.accelMs) / 2 + sec(timing.cruiseMs) + sec(timing.decelMs) / (p + 1);
  const travel = mod360(mod360(-startRotation) - stopRead);
  const turns = Math.max(timing.minTurns, Math.round((timing.topSpeedDegPerSec * area - travel) / 360));
  const distance = travel + turns * 360;
  return {
    ending: chosen,
    first,
    sliceCount,
    winnerIndex,
    startRotation,
    turns,
    durationMs: timing.accelMs + timing.cruiseMs + timing.decelMs,
    finalRotation: startRotation + distance,
    stopRead,
    timing,
    vmax: distance / area,
    contactDeg,
  };
}

/** t(ms) 시점의 회전 각도(누적). 0 이전 = 시작, 끝 이후 = 멈춘 각도. 늘기만 한다 */
export function rouletteRotationAt(motion: RouletteMotion, tMs: number): number {
  const { timing, vmax } = motion;
  if (tMs >= motion.durationMs) return motion.finalRotation;
  const t = Math.max(0, tMs) / 1000;
  const accel = timing.accelMs / 1000;
  const cruise = timing.cruiseMs / 1000;
  const decel = timing.decelMs / 1000;
  const p = timing.decelPower;
  let s: number;
  if (t < accel) {
    const q = t / accel;
    s = vmax * accel * (q ** 3 - q ** 4 / 2); // ∫ smoothstep
  } else if (t < accel + cruise) {
    s = (vmax * accel) / 2 + vmax * (t - accel);
  } else {
    const q = Math.min(1, (t - accel - cruise) / decel);
    s = (vmax * accel) / 2 + vmax * cruise + ((vmax * decel) / (p + 1)) * (1 - (1 - q) ** (p + 1));
  }
  return motion.startRotation + s;
}

/** t(ms) 시점의 속도(도/초). 0 → 최고 → 줄기만 → 0 */
export function rouletteSpeedAt(motion: RouletteMotion, tMs: number): number {
  const { timing, vmax } = motion;
  const t = Math.max(0, tMs);
  if (t >= motion.durationMs) return 0;
  if (t < timing.accelMs) {
    const q = t / timing.accelMs;
    return vmax * q * q * (3 - 2 * q);
  }
  if (t < timing.accelMs + timing.cruiseMs) return vmax;
  const q = (t - timing.accelMs - timing.cruiseMs) / timing.decelMs;
  return vmax * (1 - q) ** timing.decelPower;
}

/** 핀을 넘은 순간 튕김 크기: 느릴수록 크게(4 + 240/속도, 최대 14) */
export function rouletteNeedleKick(speedDegPerSec: number): number {
  const N = TRIP_BET_TIMING.roulette.needle;
  return Math.min(N.kickMaxDeg, N.kickBaseDeg + N.kickSpeedK / Math.max(speedDegPerSec, N.kickMinSpeed));
}

/**
 * 바늘 각도(도, 음수 = 바늘 끝이 오른쪽으로 밀림). read = 바늘 아래 원판 각도.
 * 다음 핀이 닿는 구간 안이면 밀려 휨(최대 26°) + 핀을 넘은 뒤 반대로 튕겼다 잦아듦(감쇠 진동).
 */
export function rouletteNeedleAngle(read: number, sliceCount: number, contactDeg: number, sincePassMs: number, kick: number): number {
  const N = TRIP_BET_TIMING.roulette.needle;
  const width = 360 / sliceCount;
  const d = read - Math.floor(read / width) * width;
  let angle = d < contactDeg ? -N.bendDeg * (1 - d / contactDeg) : 0;
  if (sincePassMs >= 0 && sincePassMs < N.kickWindowMs) {
    const s = sincePassMs / 1000;
    angle += kick * Math.exp(-N.decayPerSec * s) * Math.cos(N.freqRadPerSec * s);
  }
  return angle;
}

/**
 * 네이티브 interpolate용 키프레임(시간 ms 오름차순). 회전과 바늘이 같은 진행값(시간)에서 나온다.
 * 판은 durationMs에 정확히 끝 각도, 그 뒤 settleMs 동안 판은 그대로·바늘만 제자리(0°)로.
 */
export function sampleRouletteMotion(motion: RouletteMotion, stepMs: number = TRIP_BET_TIMING.roulette.keyframeStepMs): {
  times: number[];
  rotations: number[];
  needles: number[];
  endMs: number;
} {
  const settleMs = TRIP_BET_TIMING.roulette.needle.settleMs;
  const times: number[] = [];
  const rotations: number[] = [];
  const needles: number[] = [];
  let lastSlice = -1;
  let passMs = -Infinity;
  let kick = 0;
  const push = (t: number, rotation: number) => {
    const read = mod360(-rotation);
    const slice = rouletteSliceAt(rotation, motion.sliceCount);
    if (lastSlice >= 0 && slice !== lastSlice) {
      passMs = t;
      kick = rouletteNeedleKick(rouletteSpeedAt(motion, t));
    }
    lastSlice = slice;
    times.push(t);
    rotations.push(rotation);
    needles.push(rouletteNeedleAngle(read, motion.sliceCount, motion.contactDeg, t - passMs, kick));
  };
  for (let t = 0; t < motion.durationMs; t += stepMs) push(t, rouletteRotationAt(motion, t));
  push(motion.durationMs, motion.finalRotation);
  // 바늘만 제자리(ease-out)
  const stopNeedle = needles[needles.length - 1];
  for (let u = stepMs; u < settleMs; u += stepMs) {
    const q = u / settleMs;
    times.push(motion.durationMs + u);
    rotations.push(motion.finalRotation);
    needles.push(stopNeedle * (1 - q) ** 2);
  }
  times.push(motion.durationMs + settleMs);
  rotations.push(motion.finalRotation);
  needles.push(0);
  return { times, rotations, needles, endMs: motion.durationMs + settleMs };
}

/** 바늘 아래 칸(회전 각도 → 칸 번호) */
export function rouletteSliceAt(rotation: number, sliceCount: number): number {
  return Math.min(sliceCount - 1, Math.floor(mod360(-rotation) / (360 / sliceCount)));
}

// ── 원판 글자(§7) ──────────────────────────────────────

/** 원판 이름 글자 크기: 8명 이하 15 / 12명 이하 13 / 그 밖 12 */
export function rouletteFontSize(sliceCount: number): number {
  return sliceCount <= 8 ? 15 : sliceCount <= 12 ? 13 : 12;
}

/** 이름이 시작하는 반지름 비율(가운데 장식 피함, §4-1 v3): 12명까지 0.32, 13명+ 0.38 */
export function rouletteLabelStart(sliceCount: number): number {
  return sliceCount <= 12 ? 0.32 : 0.38;
}

/** 이름이 끝나는 반지름 비율(A 무대 경품판, 핀·음영 안쪽) */
export const ROULETTE_LABEL_END = 0.84;

/**
 * 조각 안에 들어갈 글자 수(§4-1 v3): ⌊r × (0.84 − 시작) ÷ 글자 크기⌋, 한글 1자 = 글자 크기 폭. r = 테두리 안쪽 반지름.
 * 넘치면 fitBetName이 한 자 줄이고 "…". 예: r=144(지름 320) → 6명 4자, 12명 5자, 20명 5자
 */
export function rouletteLabelUnits(radius: number, sliceCount: number): number {
  const units = Math.floor((radius * (ROULETTE_LABEL_END - rouletteLabelStart(sliceCount))) / rouletteFontSize(sliceCount));
  return Math.max(2, units);
}
