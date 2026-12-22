// 여행 내기 달리기 연출(구성안 v2 §4-2). 화면과 분리된 순수 함수만 둔다.
// 입력은 1차 RacePlan.finishOrder(맨 뒤 k명 = 미리 뽑은 사는 사람). 이 함수들은 그 순서로 가는 길만 만들고 순서를 바꾸지 않는다.
// 말 위치 = 순위 지점들을 지나는 단조(Fritsch–Carlson) 곡선 → 뒤로 가지 않고, 결승 통과 시각이 등수대로 고정돼 결과와 반드시 일치한다.
import { shuffleFair, type BetRng } from './tripBet.ts';
import { TRIP_BET_TIMING } from './tripBetTiming.ts';
import { duelZoom } from './tripBetRaceZoom.ts';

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

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** smoothstep: from에서 0, from+len에서 1 */
const smooth = (from: number, len: number, x: number) => {
  const q = clamp01((x - from) / len);
  return q * q * (3 - 2 * q);
};

/**
 * 막판 배속(구성안 §4-2 표). 경주 시간 x ↔ 실제 시간. rate는 늘 finalSlowRate 이상이라 실제 시간은 단조.
 * duelIds = [빠져나갈 1명, 첫 사는 사람], duelFromSec = 결정적 0.2배 시작(경주 시간).
 */
export type RaceWarp = {
  rateAt: (raceSec: number) => number;
  toRace: (realSec: number) => number;
  toReal: (raceSec: number) => number;
  realEnd: number;
  duelIds: [string, string] | null;
  duelFromSec: number;
};

export function createRaceWarp(script: RaceScript): RaceWarp {
  const n = script.finishOrder.length;
  const k = script.winnerCount;
  const escaper = n - k - 1 >= 0 ? script.finishOrder[n - k - 1] : null;
  const firstBuyer = k > 0 ? script.finishOrder[n - k] : null;
  const te = escaper ? script.finishAt[escaper] : script.endAt;
  const tp = firstBuyer ? script.finishAt[firstBuyer] : script.endAt;
  const rateAt = (x: number) => 1
    - (1 - T.slowRate) * smooth(T.slowFromSec, T.slowRampSec, x)
    - (T.slowRate - T.finalSlowRate) * smooth(te - T.finalSlowLeadSec, T.finalSlowRampSec, x)
    + (1 - T.finalSlowRate) * smooth(tp + T.recoverAfterSec, T.recoverRampSec, x);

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
    duelIds: escaper && firstBuyer ? [escaper, firstBuyer] : null,
    duelFromSec: te - T.finalSlowLeadSec + T.finalSlowRampSec,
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
  | { atMs: number; type: 'battle' }
  | { atMs: number; type: 'slow' }
  | { atMs: number; type: 'duel'; ids: [string, string] }
  | { atMs: number; type: 'finish'; id: string; rank: number; buyer: boolean }
  | { atMs: number; type: 'done' };

/** 출발(카운트다운 뒤)부터의 실제 시각(ms)으로 정렬한 사건 목록: 선두 바뀜·꼴찌 싸움·슬로모션·두 명 대결·도착·끝 */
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
  events.push({ atMs: ms(T.battleFromSec), type: 'battle' });
  events.push({ atMs: ms(T.slowFromSec), type: 'slow' });
  if (warp.duelIds) events.push({ atMs: ms(warp.duelFromSec), type: 'duel', ids: warp.duelIds });
  const n = script.finishOrder.length;
  let lastFinishMs = 0;
  script.finishOrder.forEach((id, index) => {
    const atMs = ms(script.finishAt[id]);
    lastFinishMs = Math.max(lastFinishMs, atMs);
    events.push({ atMs, type: 'finish', id, rank: index + 1, buyer: index >= n - script.winnerCount });
  });
  events.push({ atMs: lastFinishMs + T.resultDelayMs, type: 'done' });
  return events.sort((a, b) => a.atMs - b.atMs);
}

// ───────── 세로 트랙 화면(구성안 §4-2 v2): 카메라·캐릭터 위치·표정을 미리 표본으로 계산 → Animated interpolate ─────────
/** 트랙 길이(m) / 한 화면에 보이는 거리(m) / 아래 이름표 줄 높이(px) */
export const RACE_TRACK_METERS = 100;
export const RACE_VISIBLE_METERS = 16;
export const RACE_NAME_ROW_PX = 24;
/** 카메라 아래 한계(출발선 보임) / 결승선이 위에서 34% 지점 / 도착한 친구들은 결승 1.2m 앞에 섬 */
const CAMERA_MIN_M = -1.2;
const FINISH_TOP_FRAC = 0.34;
const FINISH_OVERSHOOT_M = 1.2;
/** 선두 평균은 아래에서 70%, 꼴찌 싸움 평균은 아래에서 30% 지점 */
const CAMERA_LEAD_FRAC = 0.7;
const CAMERA_BATTLE_FRAC = 0.3;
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

/** 카메라(화면 아래 끝이 가리키는 m). 시간의 함수, 상태 없음 */
export function raceCameraMeters(meters: readonly number[], bottomMeters: readonly number[], raceSec: number): number {
  const sorted = [...meters].sort((a, b) => b - a);
  const lead = (sorted[0] + (sorted[1] ?? sorted[0])) / 2;
  const mb = bottomMeters.length ? bottomMeters.reduce((a, b) => a + b, 0) / bottomMeters.length : lead;
  const w = smooth(T.cameraShiftFromSec, T.cameraShiftSec, raceSec);
  const want = (1 - w) * (lead - CAMERA_LEAD_FRAC * RACE_VISIBLE_METERS) + w * (mb - CAMERA_BATTLE_FRAC * RACE_VISIBLE_METERS);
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
  const bottom = new Set(script.bottomIds);
  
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
    const cam = raceCameraMeters(meters, script.bottomIds.map((id) => metersOf(curves.get(id)!, x)), x);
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
      } else if (x > T.battleFromSec && bottom.has(id)) face = recentGain ? 'push' : 'tired';
      else if (rank.get(id) === 0) face = 'first';
      else face = recentGain ? 'push' : 'normal';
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
