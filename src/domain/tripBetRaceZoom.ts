// 달리기 막판 "결정적 0.2배" 확대 제한(구성안 §4-2). 화면과 분리된 순수 함수.
// 규칙: 꼴찌 싸움 두 명(탈출할 1명·첫 사요)은 어느 레인이든 머리 위 이름표~발까지 온전히 보인다. 다른 사람·결승 글자가 잘리는 것은 허용.
import { TRIP_BET_TIMING } from './tripBetTiming.ts';

const T = TRIP_BET_TIMING.race;

export type DuelZoomInput = {
  /** 무대(트랙) 폭·높이 px, 아래 이름줄 높이 px */
  stageW: number;
  stageH: number;
  nameRowH: number;
  laneCount: number;
  /** 두 명의 레인 번호(0부터) */
  laneA: number;
  laneB: number;
  /** 두 명 캐릭터 위쪽 y(확대 전 화면 px) */
  topA: number;
  topB: number;
  charW: number;
  charH: number;
  /** 머리 위 이름표 폭 px */
  tagW: number;
  /** 초점 0~1 */
  focus: number;
};

export type DuelZoom = {
  /** 배율과 이동값: 화면점 = scale·점 + (tx, ty) (기준점 0 0) */
  scale: number;
  tx: number;
  ty: number;
  /** 이번 상자에서 낼 수 있는 최대 배율(확대 안 하면 1) */
  maxScale: number;
  /** 확대 전 두 명 상자 */
  box: { x0: number; y0: number; x1: number; y1: number };
  /** 확대 뒤 상자 중심·비네트 투명 반지름 */
  centerX: number;
  centerY: number;
  vignetteR: number;
};

export function duelZoom(input: DuelZoomInput): DuelZoom {
  const { stageW: W, stageH: H, nameRowH, laneCount, laneA, laneB, topA, topB, charW, charH, tagW } = input;
  const focus = Math.max(0, Math.min(1, input.focus));
  const laneW = W / Math.max(1, laneCount);
  const half = Math.max(charW + T.zoomBoxSidePx, tagW) / 2;
  const cxA = (laneA + 0.5) * laneW;
  const cxB = (laneB + 0.5) * laneW;
  // 이름표는 무대 밖으로 나가지 않게 양 끝 레인에서 안쪽으로 맞춘다 → 상자도 무대 폭 안으로 자른다
  const x0 = Math.max(0, Math.min(cxA, cxB) - half);
  const x1 = Math.min(W, Math.max(cxA, cxB) + half);
  const y0 = Math.min(topA, topB) - T.zoomTagAbovePx;
  const y1 = Math.max(topA, topB) + charH + T.zoomFootPx;
  const pad = T.zoomPadPx;
  const usableH = H - nameRowH;
  let maxScale = Math.min(T.zoomMax, (W - 2 * pad) / (x1 - x0), (usableH - 2 * pad) / (y1 - y0));
  if (!(maxScale >= T.zoomMinUseful)) maxScale = 1;
  const scale = 1 + (maxScale - 1) * focus;

  // 상자 중심을 제자리에 두는 이동값
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  let tx = cx * (1 - scale);
  let ty = cy * (1 - scale);
  // 안쪽 여백을 벗어나면 밀어 넣는다(확대 전부터 바깥이던 만큼은 그대로 둬서 배율 1이면 이동 0)
  const fit = (lo: number, hi: number, a: number, b: number, t: number) => {
    const minLo = Math.min(lo, a);
    const maxHi = Math.max(hi, b);
    const sa = scale * a + t;
    const sb = scale * b + t;
    if (sa < minLo) return t + (minLo - sa);
    if (sb > maxHi) return t - (sb - maxHi);
    return t;
  };
  tx = fit(pad, W - pad, x0, x1, tx);
  ty = fit(pad, usableH - pad, y0, y1, ty);

  const centerX = scale * cx + tx;
  const centerY = scale * cy + ty;
  const vignetteR = Math.max(T.vignetteInnerPx, (scale * (x1 - x0)) / 2 + T.vignetteBoxMarginPx);
  return { scale, tx, ty, maxScale, box: { x0, y0, x1, y1 }, centerX, centerY, vignetteR };
}

/** 머리 위 이름표 가로 위치(레인 안 왼쪽 끝 기준 px): 1번 레인은 왼쪽 끝, 마지막 레인은 오른쪽 끝에 맞춤 */
export function duelTagLeft(lane: number, laneCount: number, stageW: number, tagW: number): number {
  const laneW = stageW / Math.max(1, laneCount);
  const center = (lane + 0.5) * laneW;
  const left = Math.max(0, Math.min(stageW - tagW, center - tagW / 2));
  return left - lane * laneW;
}
