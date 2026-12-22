// 여행 내기 달리기 연출(구성안 v3 §4-2). 화면과 분리된 순수 함수만 둔다.
// 입력은 1차 RacePlan.finishOrder(맨 뒤 k명 = "시작" 때 pickWinners로 미리 뽑은 사는 사람). 이 함수들은 그 순서로 가는 길만 만들고 순서를 바꾸지 않는다.
// 말 위치 = 키프레임(모두 앞으로만 증가)을 지나는 단조(Fritsch–Carlson) 곡선 → 뒤로 가지 않고, 결승 통과 시각이 등수대로 고정돼 결과와 반드시 일치한다.
// v3: 꼴찌 후보를 미리 알리는 표시·카메라·해설 없음. 경계 두 명(빠져나갈 A = n−k등, 첫 사는 사람 B)의 끝맺음 4가지는 연출만 고른다.
import { shuffleFair, type BetRng } from './tripBet.ts';
import { TRIP_BET_TIMING } from './tripBetTiming.ts';
import { duelZoom } from './tripBetRaceZoom.ts';

const T = TRIP_BET_TIMING.race;
/** 결승선 = 진행률 1, 화면 끝 = 1.02 */
export const RACE_FINISH = 1;
export const RACE_TRACK_END = 1.02;
/** 선두 판정 여유(가까이 붙어 있을 때 배지가 떨리지 않게) */
const LEAD_HYSTERESIS = 0.002;
/** 기준 페이스(진행률/초) */
const PACE = 1 / T.paceSec;

/** 끝맺음: 막판 역전 / 다시 뒤집힘 / 겨우 버팀 / 셋 엉킴 */
export type RaceEnding = 'comeback' | 'reflip' | 'hold' | 'tangle';
export type RacePairEnding = Exclude<RaceEnding, 'tangle'>;
export const RACE_ENDING_TALK: Readonly<Record<RaceEnding, string>> = {
  comeback: '막판 역전!',
  reflip: '다시 뒤집었다!',
  hold: '겨우 버텼다!',
  tangle: '셋이 한꺼번에!',
};
/** 끝맺음 해설: `막판 역전! 차이 0.4m` */
export function raceEndingTalk(ending: RaceEnding, gapM: number): string {
  return `${RACE_ENDING_TALK[ending]} 차이 ${gapM.toFixed(1)}m`;
}

export type RaceTrack = { times: number[]; values: number[] };
export type RaceScript = {
  finishOrder: string[];
  winnerCount: number;
  /** 경계 두 명 [빠져나갈 A(n−k등), 첫 사는 사람 B]. 사는 사람이 0명이거나 전원이면 null */
  pairIds: [string, string] | null;
  /** 셋 엉킴의 세 번째(바로 앞 안전 1명, 없으면 둘째 사요) */
  tangleId: string | null;
  ending: RaceEnding | null;
  /** 두 명이 따르는 프로필(셋 엉킴이면 역전·다시 뒤집힘 중 하나) */
  pairEnding: RacePairEnding | null;
  /** A·B 결승 통과 차이(m) */
  finishGapM: number;
  /** A 통과(Te) · 마지막 경계 통과(Tp = B, 셋 엉킴 세 번째가 사요 쪽이면 그 사람까지) 경주 시각 */
  teSec: number;
  tpSec: number;
  tracks: Record<string, RaceTrack>;
  /** 결승 통과 시각(경주 시간, 초) */
  finishAt: Record<string, number>;
  /** 마지막 말이 멈추는 시각(경주 시간, 초) */
  endAt: number;
};

/** Fritsch–Carlson 단조 3차 보간. xs 오름차순, ys 단조면 결과도 단조 */
export function monotoneCurve(xs: readonly number[], ys: readonly number[]): (x: number) => number {
  const n = xs.length;
  const d: number[] = [];
  for (let i = 0; i < n - 1; i += 1) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m: number[] = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i += 1) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i += 1) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) {
      const s = 3 / Math.sqrt(h);
      m[i] = s * a * d[i];
      m[i + 1] = s * b * d[i];
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i += 1;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/** 끝맺음 고르기(구성안 §4-2 비율). 셋 엉킴은 세 번째가 있을 때만(없으면 그 몫은 막판 역전) */
export function pickRaceEnding(n: number, k: number, rng: BetRng = Math.random): RaceEnding {
  const w = T.endingWeights;
  const r = rng();
  const canTangle = n - k - 2 >= 0 || k >= 2;
  if (r < w.tangle && canTangle) return 'tangle';
  if (r < w.tangle + w.comeback) return 'comeback';
  if (r < w.tangle + w.comeback + w.reflip) return 'reflip';
  return 'hold';
}

/**
 * 말마다의 곡선을 만든다. finishOrder는 1등 → 꼴찌, 맨 뒤 winnerCount명 = 사는 사람(바꾸지 않음).
 * 혼전(~8초)은 지점마다 전원 무작위 순위, 9.4초 뭉침, 그 뒤 경계 두 명은 끝맺음 프로필을 따른다.
 * options.ending = 캡처·시험용 끝맺음 강제(셋 엉킴이 안 되는 인원이면 무시하고 고름).
 */
export function createRaceScript(finishOrder: readonly string[], winnerCount: number, rng: BetRng = Math.random, options: { ending?: RaceEnding } = {}): RaceScript {
  const final = [...finishOrder];
  const n = final.length;
  const k = Math.max(0, Math.min(n, winnerCount));
  const rnd = (lo: number, hi: number) => lo + rng() * (hi - lo);
  const iA = n - k - 1;
  const iB = n - k;
  const hasPair = iA >= 0 && iB < n && k > 0;
  const canTangle = n - k - 2 >= 0 || k >= 2;
  const ending: RaceEnding | null = !hasPair
    ? null
    : options.ending && (options.ending !== 'tangle' || canTangle) ? options.ending : pickRaceEnding(n, k, rng);
  const pairEnding: RacePairEnding | null = ending === null ? null : ending === 'tangle' ? (rng() < 0.5 ? 'comeback' : 'reflip') : ending;
  const Tf = T.escapeFinishSec;
  const dE = pairEnding ? rnd(T.endingGapM[pairEnding][0], T.endingGapM[pairEnding][1]) : 0;
  const sj = rnd(T.profileJitter[0], T.profileJitter[1]);
  /** [Te 기준 시각, A − B 거리(m)] — 마지막 점(0초) = dE */
  const prof: [number, number][] = pairEnding ? [...T.endingProfiles[pairEnding].map(([t, d]) => [t, d * sj] as [number, number]), [0, dE]] : [];
  const tB = Tf + dE / 100 / PACE;
  let iC = -1;
  let tC = 0;
  if (ending === 'tangle') {
    const cGap = rnd(T.tangleGapM[0], T.tangleGapM[1]);
    if (n - k - 2 >= 0) {
      iC = n - k - 2;
      tC = Tf - cGap / 100 / PACE;
    } else {
      iC = n - k + 1;
      tC = tB + cGap / 100 / PACE;
    }
  }
  const backFrom = Math.max(tB, iC > iB ? tC : 0);
  const finishTimes = final.map((_, r) => {
    if (!hasPair) return Tf - T.frontGapSec - (n - 1 - r) * T.frontStepSec;
    if (r === iA) return Tf;
    if (r === iB) return tB;
    if (r === iC) return tC;
    if (r < iA) return Tf - T.frontGapSec - (iA - 1 - r) * T.frontStepSec;
    return backFrom + T.backGapSec + (r - iB - 1) * T.backStepSec;
  });

  const ranks = T.mixWaypointSec.map(() => shuffleFair(final, rng));
  const mean = finishTimes.reduce((sum, t) => sum + t, 0) / Math.max(1, n);
  const bunchMid = 1 - PACE * (mean - T.bunchSec);
  /** 두 명의 가운데(진행률) */
  const pairMid = (t: number) => 1 - PACE * (Tf - t) - dE / 200;
  const base = bunchMid + T.bunchPairPull * (pairMid(T.bunchSec) - bunchMid) + rnd(-T.bunchPairJitter, T.bunchPairJitter);
  const firstD = prof.length ? prof[0][1] : 0;
  const pairDistAt = (rt: number) => {
    for (let q = 0; q < prof.length - 1; q += 1) {
      if (rt <= prof[q + 1][0]) {
        const [t0, d0] = prof[q];
        const [t1, d1] = prof[q + 1];
        return d0 + ((d1 - d0) * (rt - t0)) / (t1 - t0);
      }
    }
    return dE;
  };
  const per = Math.max(1, n - 1);
  const finishAt: Record<string, number> = {};
  const tracks: Record<string, RaceTrack> = {};
  let endAt = 0;
  final.forEach((id, r) => {
    const times = [0];
    const values = [0];
    T.mixWaypointSec.forEach((t, j) => {
      times.push(t);
      values.push(PACE * t - (ranks[j].indexOf(id) * T.mixSpread[j]) / per);
    });
    times.push(T.bunchSec);
    const isA = hasPair && r === iA;
    const isB = hasPair && r === iB;
    if (isA || isB) {
      const sign = isA ? 1 : -1;
      values.push(base + (sign * firstD) / 200);
      for (const [rt, d] of prof) {
        times.push(Tf + rt);
        values.push(pairMid(Tf + rt) + (sign * d) / 200);
      }
      if (isB) {
        times.push(tB);
        values.push(RACE_FINISH);
      }
    } else if (r === iC) {
      const safe = iC < iA;
      values.push(base + (safe ? firstD / 200 + T.tangleBunchSafe : -firstD / 200 + T.tangleBunchBuy));
      for (const [rt, o] of safe ? T.tangleSafeOffsets : T.tangleBuyOffsets) {
        times.push(Tf + rt);
        values.push(pairMid(Tf + rt) + ((safe ? 1 : -1) * pairDistAt(rt)) / 200 + o / 100);
      }
      times.push(tC);
      values.push(RACE_FINISH);
    } else {
      values.push(bunchMid + rnd(-T.bunchJitter, T.bunchJitter));
      times.push(finishTimes[r]);
      values.push(RACE_FINISH);
    }
    times.push(finishTimes[r] + T.afterFinishSec);
    values.push(RACE_FINISH + 0.05);
    finishAt[id] = finishTimes[r];
    endAt = Math.max(endAt, finishTimes[r] + T.afterFinishSec);
    tracks[id] = { times, values };
  });

  return {
    finishOrder: final,
    winnerCount: k,
    pairIds: hasPair ? [final[iA], final[iB]] : null,
    tangleId: iC >= 0 ? final[iC] : null,
    ending,
    pairEnding,
    finishGapM: dE,
    teSec: hasPair ? Tf : endAt,
    tpSec: hasPair ? backFrom : endAt,
    tracks,
    finishAt,
    endAt,
  };
}

/** 경주 시간 t(초)에서 말의 진행률(0 → 1 결승 → 1.05 멈춤) */
export function raceProgressAt(track: RaceTrack, raceSec: number): number {
  return monotoneCurve(track.times, track.values)(raceSec);
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** smoothstep: from에서 0, from+len에서 1 */
const smooth = (from: number, len: number, x: number) => {
  const q = clamp01((x - from) / len);
  return q * q * (3 - 2 * q);
};

/**
 * 막판 배속(구성안 §4-2 표). 경주 시간 x ↔ 실제 시간. rate는 늘 finalSlowRate 이상이라 실제 시간은 단조.
 * duelIds = 경계 두 명 [빠져나갈 A, 첫 사는 사람 B]. Te·Tp = script.teSec·tpSec.
 */
export type RaceWarp = {
  rateAt: (raceSec: number) => number;
  toRace: (realSec: number) => number;
  toReal: (raceSec: number) => number;
  realEnd: number;
  duelIds: [string, string] | null;
  /** 결정적 0.2배 시작(경주 시간) */
  duelFromSec: number;
  /** 두 명이 드러나는 순간 = 확대 절반(rate 0.35, 경주 시간) */
  revealSec: number;
};

export function createRaceWarp(script: RaceScript): RaceWarp {
  const pair = script.pairIds;
  const te = script.teSec;
  const tp = script.tpSec;
  // 경계 두 명이 없으면(사는 사람 0명·전원) 0.5배까지만
  const rateAt = (x: number) => 1
    - (1 - T.slowRate) * smooth(T.slowFromSec, T.slowRampSec, x)
    - (pair ? (T.slowRate - T.finalSlowRate) * smooth(te - T.finalSlowLeadSec, T.finalSlowRampSec, x) : 0)
    + (pair ? (1 - T.finalSlowRate) * smooth(tp + T.recoverAfterSec, T.recoverRampSec, x) : 0);

  // 실제 시간 dt씩 적분한 표: reals[i] = i·dt, races[i]
  const dt = T.warpStepSec;
  const races = [0];
  let x = 0;
  while (x < script.endAt) {
    x += rateAt(x) * dt;
    races.push(x);
  }
  const last = races.length - 1;
  const toRace = (real: number) => {
    if (real <= 0) return 0;
    const f = real / dt;
    if (f >= last) return races[last] + (real - last * dt) * rateAt(races[last]);
    const i = Math.floor(f);
    return races[i] + (races[i + 1] - races[i]) * (f - i);
  };
  const toReal = (raceSec: number) => {
    if (raceSec <= 0) return 0;
    if (raceSec >= races[last]) return last * dt + (raceSec - races[last]) / rateAt(races[last]);
    let lo = 0;
    let hi = last;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (races[mid] <= raceSec) lo = mid;
      else hi = mid;
    }
    return (lo + (raceSec - races[lo]) / (races[lo + 1] - races[lo])) * dt;
  };
  return {
    rateAt,
    toRace,
    toReal,
    realEnd: toReal(script.endAt),
    duelIds: pair,
    duelFromSec: te - T.finalSlowLeadSec + T.finalSlowRampSec,
    revealSec: te - T.finalSlowLeadSec + T.finalSlowRampSec / 2,
  };
}

/** 표본: 실제 시간(초) 목록과 말마다 그 시각의 진행률(배속 반영) */
export function sampleRaceFrames(script: RaceScript, warp: RaceWarp = createRaceWarp(script), stepRealSec = T.frameStepMs / 1000): { realTimes: number[]; progress: Record<string, number[]>; realEnd: number } {
  const realEnd = warp.realEnd;
  const realTimes: number[] = [];
  for (let i = 0; i * stepRealSec < realEnd; i += 1) realTimes.push(i * stepRealSec);
  realTimes.push(realEnd);
  const progress: Record<string, number[]> = {};
  for (const id of script.finishOrder) {
    const curve = monotoneCurve(script.tracks[id].times, script.tracks[id].values);
    progress[id] = realTimes.map((real) => curve(warp.toRace(real)));
  }
  return { realTimes, progress, realEnd };
}

export type RaceEvent =
  | { atMs: number; type: 'lead'; id: string; initial: boolean }
  | { atMs: number; type: 'late' }
  | { atMs: number; type: 'slow' }
  | { atMs: number; type: 'duel'; ids: [string, string] }
  | { atMs: number; type: 'ahead'; id: string }
  | { atMs: number; type: 'finish'; id: string; rank: number; buyer: boolean }
  | { atMs: number; type: 'ending'; ending: RaceEnding; gapM: number }
  | { atMs: number; type: 'done' };

/**
 * 출발(카운트다운 뒤)부터의 실제 시각(ms)으로 정렬한 사건 목록:
 * 선두 바뀜 · 막판 해설 · 슬로모션 · 두 명 드러남(누가 먼저?) · 두 명 순서 바뀜(앞으로!) · 도착 · 끝맺음 해설 · 끝
 */
export function raceEvents(script: RaceScript, warp: RaceWarp = createRaceWarp(script), stepRaceSec = 0.02): RaceEvent[] {
  const events: RaceEvent[] = [];
  const curves = script.finishOrder.map((id) => ({ id, curve: monotoneCurve(script.tracks[id].times, script.tracks[id].values) }));
  const ms = (raceSec: number) => Math.round(warp.toReal(raceSec) * 1000);
  let lead: string | null = null;
  for (let t = stepRaceSec; t < T.slowFromSec; t += stepRaceSec) {
    let best = curves[0];
    let bestValue = -Infinity;
    let leadValue = -Infinity;
    for (const entry of curves) {
      const value = entry.curve(t);
      if (value > bestValue) {
        best = entry;
        bestValue = value;
      }
      if (entry.id === lead) leadValue = value;
    }
    if (lead === null || (best.id !== lead && bestValue > leadValue + LEAD_HYSTERESIS)) {
      events.push({ atMs: ms(t), type: 'lead', id: best.id, initial: lead === null });
      lead = best.id;
    }
  }
  events.push({ atMs: ms(T.lateTalkSec), type: 'late' });
  events.push({ atMs: ms(T.slowFromSec), type: 'slow' });
  if (warp.duelIds) {
    const [a, b] = warp.duelIds;
    events.push({ atMs: ms(warp.revealSec), type: 'duel', ids: warp.duelIds });
    // 드러난 뒤 둘 중 하나가 통과하기 전까지 앞선 사람이 바뀔 때마다
    const curveA = monotoneCurve(script.tracks[a].times, script.tracks[a].values);
    const curveB = monotoneCurve(script.tracks[b].times, script.tracks[b].values);
    const until = Math.min(script.finishAt[a], script.finishAt[b]);
    let ahead: string | null = null;
    for (let t = warp.revealSec; t < until; t += 0.005) {
      const diff = curveA(t) - curveB(t);
      if (Math.abs(diff) < 1e-4) continue;
      const now = diff > 0 ? a : b;
      if (ahead !== null && now !== ahead) events.push({ atMs: ms(t), type: 'ahead', id: now });
      ahead = now;
    }
  }
  const n = script.finishOrder.length;
  let lastFinishMs = 0;
  script.finishOrder.forEach((id, index) => {
    const atMs = ms(script.finishAt[id]);
    lastFinishMs = Math.max(lastFinishMs, atMs);
    events.push({ atMs, type: 'finish', id, rank: index + 1, buyer: index >= n - script.winnerCount });
  });
  if (script.ending) events.push({ atMs: lastFinishMs + 1, type: 'ending', ending: script.ending, gapM: script.finishGapM });
  events.push({ atMs: lastFinishMs + T.resultDelayMs, type: 'done' });
  return events.sort((a, b) => a.atMs - b.atMs);
}

// ───────── 세로 트랙 화면(구성안 §4-2 v3): 카메라·캐릭터 위치·표정을 미리 표본으로 계산 → Animated interpolate ─────────
/** 트랙 길이(m) / 한 화면에 보이는 거리(m) / 아래 이름표 줄 높이(px) */
export const RACE_TRACK_METERS = 100;
export const RACE_VISIBLE_METERS = 16;
export const RACE_NAME_ROW_PX = 24;
/** 카메라 아래 한계(출발선 보임) / 결승선이 위에서 34% 지점 / 도착한 친구들은 결승 1.2m 앞에 섬 */
const CAMERA_MIN_M = -1.2;
const FINISH_TOP_FRAC = 0.34;
const FINISH_OVERSHOOT_M = 1.2;
/** 뒤처진 캐릭터: 이름표 줄 위에 0.62배 + 80% */
export const RACE_BEHIND_SCALE = 0.62;
export const RACE_BEHIND_OPACITY = 0.8;

export type RaceFace = 'normal' | 'push' | 'tired' | 'first' | 'last';
export type RaceStep = { times: number[]; values: number[] };
export type RaceView = {
  realTimes: number[];
  realEnd: number;
  /** 거리 층 translateY / 카메라(px, 줄무늬 띠 modulo용) */
  worldY: number[];
  cameraPx: number[];
  /** 말마다: 캐릭터 위쪽 translateY(통통 포함) / 뒤처짐 0·1 / 표정 / 뒤처진 거리(m, 0이면 없음) */
  runnerY: Record<string, number[]>;
  behind: Record<string, number[]>;
  faces: Record<string, RaceFace[]>;
  gapMeters: Record<string, number[]>;
  /** 선두 기준 남은 거리(m, 0 = 결승) */
  remaining: number[];
  /** 결정적 0.2배: 트랙 층 scale·translate(RN 가운데 기준) / 초점 fo(비네트 투명도·이름줄 흐림·머리 위 이름표) / 비네트 중심·배율 */
  zoom: number[];
  zoomX: number[];
  zoomY: number[];
  vignette: number[];
  vignetteX: number[];
  vignetteY: number[];
  vignetteScale: number[];
  /** 말마다 다리 동작 0·1 계단(실제 초). Animated interpolate에 그대로 넣는다 */
  pose: Record<string, RaceStep>;
};

/** 경주 시간 x에서 미터 위치(도착 뒤 조금 더 가되 트랙 끝 + 1.5m까지) */
const metersOf = (curve: (x: number) => number, x: number) => Math.min(RACE_TRACK_METERS * 1.015, curve(x) * RACE_TRACK_METERS);

/**
 * 카메라(화면 아래 끝이 가리키는 m). 시간의 함수, 상태 없음.
 * 0.2배 직전까지 무리 전체(누구 쪽으로도 기울지 않음) → (Te − 1.1)부터 경계 두 명 평균을 아래에서 30% 지점.
 * pairMeters가 비면 무리 전체만.
 */
export function raceCameraMeters(meters: readonly number[], pairMeters: readonly number[], raceSec: number, teSec: number): number {
  const sorted = [...meters].sort((a, b) => b - a);
  const lead = (sorted[0] + (sorted[1] ?? sorted[0])) / 2;
  const mean = meters.reduce((a, b) => a + b, 0) / Math.max(1, meters.length);
  const crowd = Math.min(lead - T.cameraLeadFrac * RACE_VISIBLE_METERS, mean - T.cameraMeanFrac * RACE_VISIBLE_METERS);
  let want = crowd;
  if (pairMeters.length) {
    const pair = pairMeters.reduce((a, b) => a + b, 0) / pairMeters.length;
    const w = smooth(teSec - T.cameraPairLeadSec, T.cameraPairShiftSec, raceSec);
    want = (1 - w) * crowd + w * (pair - T.cameraPairFrac * RACE_VISIBLE_METERS);
  }
  return Math.max(CAMERA_MIN_M, Math.min(RACE_TRACK_METERS - (1 - FINISH_TOP_FRAC) * RACE_VISIBLE_METERS, want));
}

/**
 * 화면 표본. laneIds = 레인 순서, heightPx·widthPx = 트랙, charW·charH = 캐릭터, tagW = 막판 머리 위 이름표 폭.
 * 실제 시간 0 → realEnd를 frameStepMs 간격으로.
 */
export function buildRaceView(
  script: RaceScript,
  laneIds: readonly string[],
  layout: { heightPx: number; widthPx: number; charW: number; charH: number; tagW: number },
  warp: RaceWarp = createRaceWarp(script),
): RaceView {
  const { heightPx: H, widthPx: W, charH: ch } = layout;
  const n = laneIds.length;
  const k = script.winnerCount;
  const sc = H / RACE_VISIBLE_METERS;
  const step = T.frameStepMs / 1000;
  const curves = new Map(laneIds.map((id) => [id, monotoneCurve(script.tracks[id].times, script.tracks[id].values)]));
  const finishRank = new Map(script.finishOrder.map((id, index) => [id, index + 1]));
  
  const view: RaceView = {
    realTimes: [], realEnd: warp.realEnd, worldY: [], cameraPx: [], runnerY: {}, behind: {}, faces: {}, gapMeters: {},
    remaining: [], zoom: [], zoomX: [], zoomY: [], vignette: [], vignetteX: [], vignetteY: [], vignetteScale: [], pose: {},
  };
  for (const id of laneIds) {
    view.runnerY[id] = [];
    view.behind[id] = [];
    view.faces[id] = [];
    view.gapMeters[id] = [];
  }
  const prevRank = new Map<string, number>();
  const gainAt = new Map<string, number>();
  const times: number[] = [];
  for (let i = 0; i * step < warp.realEnd; i += 1) times.push(i * step);
  times.push(warp.realEnd);

  for (const real of times) {
    const x = warp.toRace(real);
    const meters = laneIds.map((id) => metersOf(curves.get(id)!, x));
    const cam = raceCameraMeters(meters, (script.pairIds ?? []).map((id) => metersOf(curves.get(id)!, x)), x, script.teSec);
    const lead = Math.max(...meters);
    const order = laneIds.map((id, j) => ({ id, m: meters[j] })).sort((a, b) => b.m - a.m);
    const rank = new Map<string, number>();
    order.forEach(({ id }, r) => {
      rank.set(id, r);
      const before = prevRank.get(id);
      if (before !== undefined && r < before) gainAt.set(id, x);
      prevRank.set(id, r);
    });
    view.realTimes.push(real);
    view.cameraPx.push(cam * sc);
    view.worldY.push(H + cam * sc);
    view.remaining.push(lead >= RACE_TRACK_METERS ? 0 : Math.ceil(RACE_TRACK_METERS - lead));
    const slow = x >= T.slowFromSec;
    const ys = new Map<string, number>();
    laneIds.forEach((id, j) => {
      const m = meters[j];
      const done = x >= script.finishAt[id];
      let y = H - (Math.min(m, RACE_TRACK_METERS + FINISH_OVERSHOOT_M) - cam) * sc - ch;
      const isBehind = y > H - RACE_NAME_ROW_PX - ch * 0.55;
      if (isBehind) y = H - RACE_NAME_ROW_PX - ch * RACE_BEHIND_SCALE;
      const bob = done ? 0 : Math.abs(Math.sin(real * T.bobHz + j)) * T.bobPx;
      ys.set(id, y);
      view.runnerY[id].push(y - bob);
      view.behind[id].push(isBehind ? 1 : 0);
      view.gapMeters[id].push(isBehind ? Math.max(1, Math.round(lead - m)) : 0);
      const recentGain = x - (gainAt.get(id) ?? -9) < T.pushFaceSec;
      let face: RaceFace;
      if (done) {
        const r = finishRank.get(id)!;
        face = r === 1 ? 'first' : r > n - k ? 'last' : 'normal';
      } else if (recentGain) face = 'push';
      // 지친 표정 = 지금 뒤 두 명(결과와 무관, 순위가 바뀌면 같이 바뀜)
      else if (x > T.tiredFromSec && n > 2 && rank.get(id)! >= n - 2) face = 'tired';
      else if (rank.get(id) === 0) face = 'first';
      else face = 'normal';
      view.faces[id].push(face);
    });
    // 결정적 0.2배: 두 명이 온전히 보이게 확대 제한(tripBetRaceZoom) + 비네트
    const fo = slow && warp.duelIds ? clamp01((T.slowRate - warp.rateAt(x)) / (T.slowRate - T.finalSlowRate)) : 0;
    if (warp.duelIds) {
      const [a, b] = warp.duelIds;
      const z = duelZoom({
        stageW: W, stageH: H, nameRowH: RACE_NAME_ROW_PX, laneCount: n, laneA: laneIds.indexOf(a), laneB: laneIds.indexOf(b),
        topA: ys.get(a) ?? 0, topB: ys.get(b) ?? 0, charW: layout.charW, charH: ch, tagW: layout.tagW, focus: fo,
      });
      // RN transform은 가운데 기준 → 기준점 0 0 이동값으로 바꿔 둔다
      view.zoom.push(z.scale);
      view.zoomX.push(z.tx - (W / 2) * (1 - z.scale));
      view.zoomY.push(z.ty - (H / 2) * (1 - z.scale));
      view.vignetteX.push(z.centerX);
      view.vignetteY.push(z.centerY);
      view.vignetteScale.push(z.vignetteR / T.vignetteInnerPx);
    } else {
      view.zoom.push(1);
      view.zoomX.push(0);
      view.zoomY.push(0);
      view.vignetteX.push(W / 2);
      view.vignetteY.push(H / 2);
      view.vignetteScale.push(1);
    }
    view.vignette.push(fo);
  }

  // 다리 동작: 슬로모션 전 = 경주 시간(= 실제) × strideHz, 뒤 = 실제 시간 × slowStrideHz. 도착하면 0
  const slowReal = warp.toReal(T.slowFromSec);
  const poseAt = (real: number, finishReal: number) => {
    if (real >= finishReal) return 0;
    return Math.floor(real * (real < slowReal ? T.strideHz : T.slowStrideHz)) % 2;
  };
  const EPS = 0.001;
  for (const id of laneIds) {
    const finishReal = warp.toReal(script.finishAt[id]);
    const stepTimes = [0];
    const values = [poseAt(0, finishReal)];
    for (let ms = 1; ms <= Math.ceil(warp.realEnd * 1000); ms += 1) {
      const real = ms / 1000;
      const value = poseAt(real, finishReal);
      if (value !== values[values.length - 1]) {
        stepTimes.push(real - EPS, real);
        values.push(values[values.length - 1], value);
      }
    }
    stepTimes.push(Math.max(warp.realEnd, stepTimes[stepTimes.length - 1] + EPS));
    values.push(values[values.length - 1]);
    view.pose[id] = { times: stepTimes, values };
  }
  return view;
}

/** 움직임 줄이기 끝 상태 표정: 1등 웃음, 사는 사람 눈물 */
export function raceFinalFace(script: RaceScript, id: string): RaceFace {
  const r = script.finishOrder.indexOf(id) + 1;
  return r === 1 ? 'first' : r > script.finishOrder.length - script.winnerCount ? 'last' : 'normal';
}
