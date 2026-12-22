// 여행 내기 달리기 연출(구성안 v2 §4-2). 화면과 분리된 순수 함수만 둔다.
// 입력은 1차 RacePlan.finishOrder(맨 뒤 k명 = 미리 뽑은 사는 사람). 이 함수들은 그 순서로 가는 길만 만들고 순서를 바꾸지 않는다.
// 말 위치 = 순위 지점들을 지나는 단조(Fritsch–Carlson) 곡선 → 뒤로 가지 않고, 결승 통과 시각이 등수대로 고정돼 결과와 반드시 일치한다.
import { shuffleFair, type BetRng } from './tripBet.ts';
import { TRIP_BET_TIMING } from './tripBetTiming.ts';

const T = TRIP_BET_TIMING.race;
/** 혼전 지점에서 선두가 바뀔 확률(같으면 다시 섞음) */
export const RACE_LEAD_CHANGE_CHANCE = 0.85;
/** 막판 역전: 빠져나갈 1명이 직전 지점엔 꼴찌일 확률 */
export const RACE_LATE_ESCAPE_CHANCE = 0.7;
/** 마지막 지점에서 1등이 될 사람을 2위로 두었다가 뒤집을 확률 */
export const RACE_LATE_LEAD_SWAP_CHANCE = 0.5;
/** 결승선 = 진행률 1, 화면 끝 = 1.02 */
export const RACE_FINISH = 1;
export const RACE_TRACK_END = 1.02;
/** 선두 판정 여유(가까이 붙어 있을 때 배지가 떨리지 않게) */
const LEAD_HYSTERESIS = 0.002;

export type RaceTrack = { times: number[]; values: number[] };
export type RaceScript = {
  finishOrder: string[];
  winnerCount: number;
  /** 꼴찌 싸움 무리 = 사는 사람 k + 빠져나갈 1명(인원이 모자라면 전원) */
  bottomIds: string[];
  /** 순위 지점(checkpointSec[1..]) 마다의 순위. 마지막 = finishOrder */
  checkpointRanks: string[][];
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

/** 실제 경과 시간(초) → 경주 시간(초). 슬로모션 구간은 slowRate 배로 흐른다 */
export function raceSecFromReal(realSec: number): number {
  return realSec < T.slowFromSec ? realSec : T.slowFromSec + (realSec - T.slowFromSec) * T.slowRate;
}

/** 경주 시간(초) → 실제 경과 시간(초) */
export function realSecFromRace(raceSec: number): number {
  return raceSec < T.slowFromSec ? raceSec : T.slowFromSec + (raceSec - T.slowFromSec) / T.slowRate;
}

/**
 * 순위 지점·말마다의 곡선을 만든다. finishOrder는 1등 → 꼴찌, 맨 뒤 winnerCount명 = 사는 사람.
 * 선두는 혼전 지점에서 적어도 한 번 바뀐다(2명 이상이면).
 */
export function createRaceScript(finishOrder: readonly string[], winnerCount: number, rng: BetRng = Math.random): RaceScript {
  const final = [...finishOrder];
  const n = final.length;
  const k = Math.max(0, Math.min(n, winnerCount));
  const bottomIds = final.slice(Math.max(0, n - k - 1));
  const bottom = new Set(bottomIds);
  const topCount = n - bottomIds.length;
  const cps = T.checkpointSec;
  const lastCp = cps.length - 2; // 순위가 섞이는 마지막 지점(10.6초)

  const ranks: string[][] = [];
  let prevLead: string | null = null;
  for (let j = 1; j <= lastCp; j += 1) {
    let order: string[];
    if (j <= T.mixedCheckpoints) {
      order = shuffleFair(final, rng);
      // 같은 사람이 계속 선두면 대부분 다시 섞는다
      for (let tries = 0; tries < 20 && n > 1 && prevLead !== null && order[0] === prevLead && rng() < RACE_LEAD_CHANGE_CHANCE; tries += 1) {
        order = shuffleFair(final, rng);
      }
    } else {
      const top = shuffleFair(final.filter((id) => !bottom.has(id)), rng);
      let bot = shuffleFair(bottomIds, rng);
      if (j === lastCp && bottomIds.length > k && rng() < RACE_LATE_ESCAPE_CHANCE) {
        const escaper = bottomIds[0];
        bot = [...bot.filter((id) => id !== escaper), escaper];
      }
      order = [...top, ...bot];
      if (j === lastCp && top.length > 1 && order[0] === final[0] && rng() < RACE_LATE_LEAD_SWAP_CHANCE) {
        [order[0], order[1]] = [order[1], order[0]];
      }
    }
    ranks.push(order);
    prevLead = order[0];
  }
  // 선두가 한 번도 안 바뀌었으면 둘째 지점 선두를 바꿔 역전을 보장한다
  if (n > 1 && ranks.every((order) => order[0] === ranks[0][0])) {
    const second = ranks[1];
    const swapWith = 1 + Math.floor(rng() * (n - 1));
    [second[0], second[swapWith]] = [second[swapWith], second[0]];
  }

  const spreadAt = (j: number) => (j <= T.mixedCheckpoints ? 0.1 : j <= T.mixedCheckpoints + 2 ? 0.07 : 0.05);
  const per = Math.max(1, n - 1);
  const finishAt: Record<string, number> = {};
  final.forEach((id, rank) => {
    finishAt[id] = rank < topCount
      ? T.finishStartSec + rank * T.frontFinishGapSec
      : T.finishStartSec + topCount * T.frontFinishGapSec + (topCount > 0 ? T.escapeGapSec : 0) + (rank - topCount) * T.backFinishGapSec;
  });

  const tracks: Record<string, RaceTrack> = {};
  let endAt = 0;
  final.forEach((id) => {
    const times = [0];
    const values = [0];
    for (let j = 1; j <= lastCp; j += 1) {
      const order = ranks[j - 1];
      const center = (cps[j] / cps[cps.length - 1]) * 0.97;
      const spread = spreadAt(j);
      const place = order.indexOf(id);
      const gap = j > T.mixedCheckpoints && bottom.has(id)
        ? (topCount * spread) / per + (place - topCount) * 0.006 + 0.01
        : (place * spread) / per;
      times.push(cps[j]);
      values.push(center - gap);
    }
    times.push(finishAt[id], finishAt[id] + T.afterFinishSec);
    values.push(RACE_FINISH, RACE_FINISH + 0.05);
    endAt = Math.max(endAt, finishAt[id] + T.afterFinishSec);
    tracks[id] = { times, values };
  });

  return { finishOrder: final, winnerCount: k, bottomIds, checkpointRanks: [...ranks, final], tracks, finishAt, endAt };
}

/** 경주 시간 t(초)에서 말의 진행률(0 → 1 결승 → 1.05 멈춤) */
export function raceProgressAt(track: RaceTrack, raceSec: number): number {
  return monotoneCurve(track.times, track.values)(raceSec);
}

/** 화면 이동용 표본: 실제 시간(초) 목록과 말마다 그 시각의 진행률. Animated interpolate 입력으로 쓴다 */
export function sampleRaceFrames(script: RaceScript, stepRealSec = 0.05): { realTimes: number[]; progress: Record<string, number[]>; realEnd: number } {
  const realEnd = realSecFromRace(script.endAt);
  const realTimes: number[] = [];
  for (let t = 0; t < realEnd; t += stepRealSec) realTimes.push(Math.round(t * 1000) / 1000);
  realTimes.push(realEnd);
  const progress: Record<string, number[]> = {};
  for (const id of script.finishOrder) {
    const curve = monotoneCurve(script.tracks[id].times, script.tracks[id].values);
    progress[id] = realTimes.map((real) => curve(raceSecFromReal(real)));
  }
  return { realTimes, progress, realEnd };
}

export type RaceEvent =
  | { atMs: number; type: 'lead'; id: string; initial: boolean }
  | { atMs: number; type: 'battle' }
  | { atMs: number; type: 'slow' }
  | { atMs: number; type: 'finish'; id: string; rank: number; buyer: boolean }
  | { atMs: number; type: 'done' };

/** 출발(카운트다운 뒤)부터의 실제 시각(ms)으로 정렬한 사건 목록: 선두 바뀜·꼴찌 싸움·슬로모션·도착·끝 */
export function raceEvents(script: RaceScript, stepRaceSec = 0.02): RaceEvent[] {
  const events: RaceEvent[] = [];
  const curves = script.finishOrder.map((id) => ({ id, curve: monotoneCurve(script.tracks[id].times, script.tracks[id].values) }));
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
      events.push({ atMs: Math.round(t * 1000), type: 'lead', id: best.id, initial: lead === null });
      lead = best.id;
    }
  }
  events.push({ atMs: Math.round(realSecFromRace(T.battleFromSec) * 1000), type: 'battle' });
  events.push({ atMs: Math.round(realSecFromRace(T.slowFromSec) * 1000), type: 'slow' });
  const n = script.finishOrder.length;
  let lastFinishMs = 0;
  script.finishOrder.forEach((id, index) => {
    const atMs = Math.round(realSecFromRace(script.finishAt[id]) * 1000);
    lastFinishMs = Math.max(lastFinishMs, atMs);
    events.push({ atMs, type: 'finish', id, rank: index + 1, buyer: index >= n - script.winnerCount });
  });
  events.push({ atMs: lastFinishMs + T.resultDelayMs, type: 'done' });
  return events.sort((a, b) => a.atMs - b.atMs);
}

/** 화면 이동 거리 비율(0~1). 결승 뒤 조금 더 가되 트랙 끝을 넘지 않음 */
export function raceScreenFraction(progress: number): number {
  return Math.max(0, Math.min(RACE_TRACK_END, progress)) / RACE_TRACK_END;
}
