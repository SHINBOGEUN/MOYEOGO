// 룰렛 움직임(구성안 v2 §4-1·§4-5). 결과(뽑힌 사람)는 이미 정해져 있고, 여기서는 그 칸에 멈추는 길만 만든다.
// 좌표: 0° = 12시, 시계 방향. 원판을 R° 돌리면 바늘 아래 원판 각도 = (−R) mod 360 (tripBet.rouletteSliceAtPointer와 같음).
// 원판이 시계 방향으로 돌면 바늘 아래 각도는 줄어든다 → 칸 i에는 위 경계 (i+1)·w로 들어와 아래 경계 i·w로 나간다.
// 곡선은 처음부터 끝 각도를 알고 계산한 한 줄의 식(적분해 둔 꼴)이라 끝에 순간이동·급가속이 없다.

import type { BetRng } from './tripBet';
import { TRIP_BET_TIMING, type RouletteSpinTiming } from './tripBetTiming.ts';

/** over 넘기(경계를 아슬아슬 넘어 들어옴) / short 못 넘기 / creep 한 칸 더(기어서 넘어옴) / back 되돌기 */
export type RouletteEnding = 'over' | 'short' | 'creep' | 'back';

/** 끝맺음 확률. 둘째 판부터는 되돌기 없음(§4-5) */
export const ROULETTE_ENDING_WEIGHTS: Readonly<Record<'first' | 'next', readonly (readonly [RouletteEnding, number])[]>> = {
  first: [['over', 0.3], ['short', 0.25], ['creep', 0.3], ['back', 0.15]],
  next: [['over', 0.4], ['short', 0.3], ['creep', 0.3]],
};

export function chooseRouletteEnding(first: boolean, rng: BetRng = Math.random): RouletteEnding {
  const table = ROULETTE_ENDING_WEIGHTS[first ? 'first' : 'next'];
  let x = rng();
  for (const [ending, weight] of table) {
    if (x < weight) return ending;
    x -= weight;
  }
  return table[table.length - 1][0];
}

export type RouletteMotion = {
  ending: RouletteEnding;
  first: boolean;
  sliceCount: number;
  winnerIndex: number;
  startRotation: number;
  turns: number;
  /** 전체 시간(끝맺음 포함) / 긴 감속이 끝나는 시각 */
  durationMs: number;
  mainEndMs: number;
  /** 멈춘 회전 각도(시작 각도 포함, 누적) */
  finalRotation: number;
  // 곡선 계수(초·도)
  timing: RouletteSpinTiming;
  windupDeg: number;
  power: number;
  vmax: number;
  vEnd: number;
  mainDist: number;
  creepDist: number;
  backDist: number;
};

const mod360 = (angle: number) => ((angle % 360) + 360) % 360;
const between = (rng: BetRng, min: number, max: number) => min + rng() * (max - min);

/**
 * 한 판의 회전 곡선. 끝맺음·멈출 자리는 rng로 정하되 칸은 언제나 winnerIndex.
 * ending을 주면 그 끝맺음으로(테스트용).
 */
export function buildRouletteMotion({ sliceCount, winnerIndex, first, rng = Math.random, startRotation = 0, ending }: {
  sliceCount: number;
  winnerIndex: number;
  first: boolean;
  rng?: BetRng;
  startRotation?: number;
  ending?: RouletteEnding;
}): RouletteMotion {
  const timing = first ? TRIP_BET_TIMING.roulette.first : TRIP_BET_TIMING.roulette.next;
  const chosen = ending ?? chooseRouletteEnding(first, rng);
  const width = 360 / sliceCount;
  const top = (winnerIndex + 1) * width;
  const bottom = winnerIndex * width;

  // 감속이 끝나는 바늘 아래 각도(mainEnd)와 그 뒤 기어가기·되돌기 거리
  let mainEnd: number;
  let creepDist = 0;
  let backDist = 0;
  if (chosen === 'over') mainEnd = top - width * between(rng, 0.03, 0.08);
  else if (chosen === 'short') mainEnd = bottom + width * between(rng, 0.03, 0.08);
  else if (chosen === 'creep') {
    // 앞 칸(경계 바로 앞 8~15%)에서 거의 멈춤 → 기어서 경계를 넘어 20~35% 안까지
    mainEnd = top + width * between(rng, 0.08, 0.15);
    creepDist = mainEnd - (top - width * between(rng, 0.2, 0.35));
  } else {
    // 경계를 5~9% 넘어 멈춘 뒤 거꾸로 돌아와 그 칸 4~8% 안
    mainEnd = bottom - width * between(rng, 0.05, 0.09);
    backDist = bottom + width * between(rng, 0.04, 0.08) - mainEnd;
  }

  const sec = (ms: number) => ms / 1000;
  const power = TRIP_BET_TIMING.roulette.decelPower;
  const accel = sec(timing.accelMs);
  const cruise = sec(timing.cruiseMs);
  const decel = sec(timing.decelMs);
  const creep = sec(timing.creepMs);
  const decelArea = decel / (power + 1);
  const vEnd = creepDist > 0 ? (2 * creepDist) / creep : 0;

  const startRead = mod360(-startRotation);
  const travel = mod360(startRead - mainEnd);
  const turns = Math.max(timing.minTurns, Math.round((timing.topSpeedDegPerSec * (accel / 2 + cruise + decelArea) - travel) / 360));
  const mainDist = travel + turns * 360;
  const vmax = (mainDist - vEnd * (decel - decelArea)) / (accel / 2 + cruise + decelArea);

  const mainEndMs = timing.windupMs + timing.accelMs + timing.cruiseMs + timing.decelMs;
  const durationMs = mainEndMs + (creepDist > 0 ? timing.creepMs : 0) + (backDist > 0 ? timing.backMs : 0);
  return {
    ending: chosen,
    first,
    sliceCount,
    winnerIndex,
    startRotation,
    turns,
    durationMs,
    mainEndMs,
    finalRotation: startRotation + mainDist + creepDist - backDist,
    timing,
    windupDeg: first ? TRIP_BET_TIMING.roulette.windupDeg : 0,
    power,
    vmax,
    vEnd,
    mainDist,
    creepDist,
    backDist,
  };
}

/** t(ms) 시점의 회전 각도(누적). 0 이전 = 시작, 끝 이후 = 멈춘 각도 */
export function rouletteRotationAt(motion: RouletteMotion, tMs: number): number {
  const { timing, power, vmax, vEnd, mainDist, creepDist, backDist } = motion;
  const t = Math.max(0, Math.min(tMs, motion.durationMs)) / 1000;
  const windup = timing.windupMs / 1000;
  if (t < windup) return motion.startRotation - motion.windupDeg * Math.sin((Math.PI * t) / windup);
  const accel = timing.accelMs / 1000;
  const cruise = timing.cruiseMs / 1000;
  const decel = timing.decelMs / 1000;
  let u = t - windup;
  let s: number;
  if (u < accel) {
    const q = u / accel;
    s = vmax * accel * (q ** 3 - q ** 4 / 2); // ∫ smoothstep
  } else {
    const sAccel = (vmax * accel) / 2;
    u -= accel;
    if (u < cruise) s = sAccel + vmax * u;
    else {
      const sCruise = sAccel + vmax * cruise;
      u -= cruise;
      if (u < decel) {
        const q = u / decel;
        s = sCruise + vEnd * u + ((vmax - vEnd) * decel) / (power + 1) * (1 - (1 - q) ** (power + 1));
      } else {
        u -= decel;
        s = mainDist;
        if (creepDist > 0) {
          const creep = timing.creepMs / 1000;
          const w = Math.min(u, creep);
          s += vEnd * (w - (w * w) / (2 * creep));
        } else if (backDist > 0) {
          const q = Math.min(1, u / (timing.backMs / 1000));
          s -= backDist * (1 - (1 - q) ** 3); // ease-out
        }
      }
    }
  }
  return motion.startRotation + s;
}

/** 네이티브 interpolate용 키프레임(시간 ms 오름차순, 마지막은 정확히 끝 시각·끝 각도) */
export function sampleRouletteMotion(motion: RouletteMotion, stepMs: number = TRIP_BET_TIMING.roulette.keyframeStepMs): { times: number[]; rotations: number[] } {
  const times: number[] = [];
  const rotations: number[] = [];
  for (let t = 0; t < motion.durationMs; t += stepMs) {
    times.push(t);
    rotations.push(rouletteRotationAt(motion, t));
  }
  times.push(motion.durationMs);
  rotations.push(motion.finalRotation);
  return { times, rotations };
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

/** 이름이 시작하는 반지름 비율(가운데 원 피함) */
export function rouletteLabelStart(sliceCount: number): number {
  return sliceCount <= 12 ? 0.3 : 0.36;
}

/**
 * 조각 안에 들어갈 글자 수(§4-1 261222 수정): ⌊r × (0.92 − 시작) ÷ 글자 크기⌋, 한글 1자 = 글자 크기 폭.
 * 이름은 시작~0.92r 안에서 끝난다(넘치면 fitBetName이 한 자 줄이고 "…"). 예: r=160 → 6명 6자, 12명 7자, 20명 7자
 */
export function rouletteLabelUnits(radius: number, sliceCount: number): number {
  const units = Math.floor((radius * (0.92 - rouletteLabelStart(sliceCount))) / rouletteFontSize(sliceCount));
  return Math.max(2, units);
}
