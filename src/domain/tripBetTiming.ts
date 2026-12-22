// 여행 내기 연출 시간표 한 곳. 화면 코드에 숫자를 흩지 않고 여기 값만 쓴다(단위 ms, 각도는 도).
// 정본: docs/02_디자인/여행내기_구성안.md v2 §4(연출 시간표)·§5·§6. 시연 뒤 다듬을 때도 여기만 바꾼다.

/** 룰렛 한 판의 구간 시간(구성안 §4-1 v3 표). 판은 한 방향·감속만(되감기·되돌기·기어가기 없음) */
export type RouletteSpinTiming = {
  accelMs: number;
  cruiseMs: number;
  decelMs: number;
  /** 감속 곡선 v = 최고 × (1 − q)^decelPower → 0 */
  decelPower: number;
  /** 최고 속도 목표(도/초). 바퀴 수는 이 속도에 맞춰 자동 */
  topSpeedDegPerSec: number;
  minTurns: number;
};

export const TRIP_BET_TIMING = {
  roulette: {
    first: { accelMs: 600, cruiseMs: 1600, decelMs: 7600, decelPower: 2.2, topSpeedDegPerSec: 820, minTurns: 6 } as RouletteSpinTiming,
    next: { accelMs: 350, cruiseMs: 500, decelMs: 3800, decelPower: 2.0, topSpeedDegPerSec: 620, minTurns: 3 } as RouletteSpinTiming,
    /** 네이티브 회전·바늘 키프레임 간격(60fps) */
    keyframeStepMs: 1000 / 60,
    /** 해설·이름표가 켜지는 시점(판 끝까지 남은 시간) */
    slowTalkBeforeEndMs: 4600,
    nowLabelBeforeEndMs: 3200,
    finalTalkBeforeEndMs: 1800,
    /** 핀 진동(Android): 이 속도(도/초)보다 느릴 때 핀마다 짧게 / 더 느리면 조금 길게 */
    tickBelowDegPerSec: 320,
    tickMs: 6,
    tickStrongBelowDegPerSec: 90,
    tickStrongMs: 12,
    /** 바늘-핀: 닿는 구간 c = min(칸 × contactRatio, contactMaxDeg), 최대 휨, 넘은 뒤 감쇠 진동(크기 base + speedK/속도, 최대 max) */
    needle: {
      contactRatio: 0.4,
      contactMaxDeg: 7,
      bendDeg: 26,
      kickBaseDeg: 4,
      kickMaxDeg: 14,
      kickSpeedK: 240,
      kickMinSpeed: 60,
      decayPerSec: 14,
      freqRadPerSec: 38,
      kickWindowMs: 500,
      /** 멈춘 뒤 바늘만 제자리로 */
      settleMs: 300,
    },
    /** 전구: 돌 때 반씩 교대로 깜빡(반주기) / 꺼진 쪽 투명도 / 멈추면 3번 깜빡 */
    bulbBlinkMs: 250,
    bulbDimOpacity: 0.25,
    bulbStopFlashes: 3,
    bulbStopFlashMs: 150,
    /** 멈춘 뒤 나머지 조각 흐림 */
    dimOthersMs: 400,
    dimOthersOpacity: 0.35,
    /** 멈춤 뒤 쉼(마지막 판 / 다음 판 있을 때) → 0.2초 사라짐 → 다시 그림(0.2초 나타남) → 0.3초 쉼 → 다음 판 */
    holdAfterLastStopMs: 900,
    holdAfterStopMs: 1100,
    wheelFadeMs: 200,
    redrawPauseMs: 300,
    /**
     * 멈춘 바늘과 칸 경계 사이 거리 = 조각 각도 × [stopEdgeMinRatio, stopEdgeMaxRatio] (핀 넘기·핀 앞 멈춤).
     * 최소보다 가까이 멈추면 옆 칸처럼 보여 헷갈림. 아슬아슬함은 이 범위 안에서
     */
    stopEdgeMinRatio: 0.12,
    stopEdgeMaxRatio: 0.2,
    /** 여러 명 뽑기: 이 판 수까지는 시간 그대로, 넘으면 2번째 판부터(판+판 사이)를 같은 비율로 줄여 총 totalCapMs 이하 */
    fullSpinsUpTo: 3,
    totalCapMs: 30000,
  },
  ladder: {
    /** 섞는 중 가림막 유지 → 사라짐 */
    coverHoldMs: 1000,
    coverFadeMs: 400,
    /** 한 명 내려가기(6명 이상은 짧게) + 쉼 */
    walkMs: 2200,
    walkMsCrowded: 1600,
    crowdedFrom: 6,
    walkEasing: [0.25, 0.1, 0.45, 1] as const,
    pauseMs: 500,
    /** 도착 칸 공개 팝 */
    cellPopMs: 250,
    /** 남은 사람이 모두 통과 / 모두 사요로 정해졌을 때 함께 내려가기 */
    restPassMs: 1400,
    restBuyMs: 2600,
    /** 모두 사요: 끝을 길게 늦추는 곡선 */
    restBuyEasing: [0.3, 0.5, 0.05, 1] as const,
    /** 마지막 도착 뒤 발표까지 */
    endHoldMs: 900,
    /** 지금 내려가는 사람 이름표 */
    activeTagScale: 1.12,
    activeTagMs: 200,
  },
  draw: {
    /** 구성안 v2 §4-4. 한 장: 들어 올림 → 흔들림 → 뒤집기 → 쉼 */
    liftMs: 250,
    shakeMs: 500,
    /** 남은 제비 3장 이하일 때 흔들림 */
    tenseShakeMs: 1000,
    shakePeriodMs: 250,
    flipMs: 350,
    passRestMs: 500,
    buyRestMs: 900,
    /** 마지막 두 장 대결: 흔들림 → 빠른 흔들림 → 첫 장 천천히 뒤집기 → 쉼 → 둘째 장 */
    duelShakeMs: 1200,
    duelFastShakeMs: 1000,
    fastShakePeriodMs: 140,
    duelFirstFlipMs: 800,
    duelGapMs: 1000,
    /** 남은 제비가 모두 사요일 때 흔든 뒤 한꺼번에 */
    allBuyShakeMs: 1400,
    /** 다 연 뒤 결과로 넘어가기까지 */
    endDelayMs: 800,
  },
  race: {
    /** 구성안 v3 §4-2(세로 100m 트랙 + 동물 친구들, 막판 배속 표). 카운트다운 3·2·1(각 500) + 출발!(350) */
    countdownStepMs: 500,
    countdownGoMs: 350,
    /**
     * 구성안 v3 §4-2. 혼전 순위 지점(경주 시간, 초): 지점마다 전원 무작위 순위(꼴찌 무리 따로 없음),
     * 순위 간격(진행률, 1 = 100m) 7% → 6% → 4.5%
     */
    mixWaypointSec: [1.6, 3.2, 4.8, 6.4, 8.0] as const,
    mixSpread: [0.07, 0.07, 0.07, 0.06, 0.045] as const,
    /** `막판! 아직 아무도 몰라요` 해설(경주 시간, 초) */
    lateTalkSec: 8.0,
    /** 지친 표정(지금 뒤 두 명, 결과와 무관) 시작(경주 시간, 초) */
    tiredFromSec: 6.4,
    /**
     * 뭉침 지점: 두 명(경계 A·B)·세 번째 말고는 무리 평균 ± bunchJitter(진행률) 무작위 자리,
     * 두 명은 무리 가운데에서 자기 자리 쪽으로 bunchPairPull만큼(± bunchPairJitter)
     */
    bunchSec: 9.4,
    bunchJitter: 0.015,
    bunchPairPull: 0.25,
    bunchPairJitter: 0.003,
    /** 기준 페이스(100m를 paceSec초) · 빠져나갈 1명 A(최종 n−k등)의 결승 시각 Te */
    paceSec: 11.4,
    escapeFinishSec: 11.6,
    /** 앞 사람들 = Te − frontGapSec − frontStepSec씩, 뒤 사는 사람들 = Tp + backGapSec + backStepSec씩 */
    frontGapSec: 0.16,
    frontStepSec: 0.06,
    backGapSec: 0.16,
    backStepSec: 0.1,
    /**
     * 막판 승부 끝맺음(결과는 먼저 뽑고 연출만 고름). 비율(셋 엉킴은 세 번째가 있을 때만, 없으면 다음으로 넘어감)
     * 프로필 = [결승 기준 경주 시각(초), A − B 거리(m)], 마지막 점(0초)의 거리는 통과 차이 dE(gapM 범위 무작위)
     * 중간 거리는 × profileJitter 범위 무작위. 셋 엉킴: 두 명은 역전·다시 뒤집힘 반반 + 세 번째가 tangleGapM 차이로 통과
     */
    endingWeights: { tangle: 0.1, comeback: 0.45, reflip: 0.22, hold: 0.23 },
    endingProfiles: {
      comeback: [[-1.2, -0.8], [-0.7, -0.7], [-0.42, -0.42], [-0.2, 0]],
      reflip: [[-1.2, 0.7], [-0.7, 0.55], [-0.5, 0], [-0.34, -0.3], [-0.18, 0]],
      hold: [[-1.2, 1.0], [-0.7, 0.85], [-0.35, 0.55], [-0.12, 0.32]],
    } as Record<'comeback' | 'reflip' | 'hold', readonly (readonly [number, number])[]>,
    endingGapM: { comeback: [0.36, 0.6], reflip: [0.36, 0.5], hold: [0.32, 0.38] } as Record<'comeback' | 'reflip' | 'hold', readonly [number, number]>,
    profileJitter: [0.85, 1.15] as const,
    tangleGapM: [0.25, 0.4] as const,
    /** 셋 엉킴 세 번째의 상대 자리(m): 안전 쪽(A 기준) / 사요 쪽(B 기준), [결승 기준 경주 시각, 거리] */
    tangleSafeOffsets: [[-1.2, -0.8], [-0.7, -0.45], [-0.35, 0], [-0.15, 0.22]] as const,
    tangleBuyOffsets: [[-1.2, 0.7], [-0.7, 0.45], [-0.35, 0.1], [-0.15, -0.12]] as const,
    /** 뭉침 지점에서 세 번째 자리(진행률): 안전 쪽은 A보다 뒤, 사요 쪽은 B보다 앞 */
    tangleBunchSafe: -0.008,
    tangleBunchBuy: 0.007,
    /**
     * 막판 배속(§4-2 표). rate(x) = 1 − (1−slowRate)·S(slowFromSec, +slowRampSec)
     *   − (slowRate−finalSlowRate)·S(Te − finalSlowLeadSec, +finalSlowRampSec)
     *   + (1−finalSlowRate)·S(Tp + recoverAfterSec, +recoverRampSec)   (S = smoothstep)
     * Te = 빠져나갈 1명(n−k등) 결승 시각, Tp = 첫 사는 사람(n−k+1등) 결승 시각. 실제 시간 = rate를 warpStepSec씩 적분.
     * 결과·도착 순서는 경주 시간 곡선이 정하므로 이 값들과 무관. 막판 느낌을 바꿀 때는 여기만 바꾼다
     */
    slowFromSec: 10.0,
    slowRampSec: 0.5,
    slowRate: 0.5,
    finalSlowLeadSec: 0.8,
    finalSlowRampSec: 0.3,
    finalSlowRate: 0.2,
    recoverAfterSec: 0.04,
    recoverRampSec: 0.36,
    warpStepSec: 1 / 240,
    /**
     * 결정적 0.2배 확대 제한(§4-2): 초점 fo = clamp((slowRate − rate)/(slowRate − finalSlowRate)).
     * 두 명 상자 = 각자 [레인 중심 ± max(캐릭터 폭 + zoomBoxSidePx, 이름표 폭)/2] × [머리 위 zoomTagAbovePx ~ 발 + zoomFootPx].
     * smax = min(zoomMax, (폭 − 2·zoomPadPx)/상자 폭, (높이 − 이름줄 − 2·zoomPadPx)/상자 높이), zoomMinUseful 미만이면 확대 없이 어둡게만
     */
    zoomMax: 1.16,
    zoomMinUseful: 1.04,
    zoomPadPx: 6,
    zoomBoxSidePx: 8,
    zoomTagAbovePx: 22,
    zoomFootPx: 6,
    /** 주변 어둡게: 반지름 max(vignetteInnerPx, 확대된 상자 폭/2 + vignetteBoxMarginPx) 투명 → + vignetteFadePx에서 진하게 */
    vignetteInnerPx: 70,
    vignetteBoxMarginPx: 20,
    vignetteFadePx: 120,
    /** fo가 이보다 크면 두 명 머리 위 이름표, 아래 이름줄 opacity = 1 − nameRowDim·fo */
    duelTagFromFocus: 0.05,
    nameRowDim: 0.8,
    /** 다리·팔 2동작 교대(1초당 번수): 보통(경주 시간) / 슬로모션(실제 시간 — 0.2배에도 멈춰 보이지 않게) */
    strideHz: 8,
    slowStrideHz: 5,
    /** 통통 튀기: sin(시간 × bobHz) 크기 px. 슬로모션부터는 실제 시간 */
    bobHz: 9,
    bobPx: 3,
    /** 역전 표정 유지(경주 시간, 초) */
    pushFaceSec: 0.8,
    /**
     * 카메라(v3): 0.2배 직전까지 무리 전체 = min(선두 두 명 평균 − cameraLeadFrac·16m, 전원 평균 − cameraMeanFrac·16m),
     * (Te − cameraPairLeadSec)부터 cameraPairShiftSec 동안 → 경계 두 명 평균을 아래에서 cameraPairFrac 지점
     */
    cameraLeadFrac: 0.62,
    cameraMeanFrac: 0.45,
    cameraPairFrac: 0.3,
    cameraPairLeadSec: 1.1,
    cameraPairShiftSec: 0.4,
    /** 화면 이동 표본 간격(실제 ms, 네이티브 interpolate 입력) */
    frameStepMs: 1000 / 30,
    /** 결승 뒤 조금 더 달려 멈춤 */
    afterFinishSec: 0.5,
    /** 마지막 도착 → 끝맺음 해설(`막판 역전! 차이 0.4m`) → 결과 */
    resultDelayMs: 1300,
  },
  common: {
    /** "바로 결과 보기 ›": 시작 2초 뒤 0.4초 서서히, 투명도 .7 */
    skipLinkDelayMs: 2000,
    skipLinkFadeMs: 400,
    skipLinkOpacity: 0.7,
    /** 사요 칩 팝 */
    buyChipPopMs: 280,
    /** 발표: 어두운 막 0.4초 → 진동 → 0.3초 뒤 결과 */
    announceDimMs: 400,
    announceHoldMs: 300,
    /** 결과 판: 아래 40px에서 0.38초 올라옴 → 0.25초 뒤 이름 0.6→1.08→1 (0.55초) */
    resultEnterMs: 380,
    resultRisePx: 40,
    resultEasing: [0.2, 0.9, 0.3, 1] as const,
    namePopDelayMs: 250,
    namePopMs: 550,
    /** 축하 조각 */
    confettiMs: 1800,
    confettiCount: 26,
    /** 움직임 줄이기: 끝 상태를 보여 주고 결과로 넘어가기까지(0.3~0.7초) */
    reducedMotionResultDelayMs: 500,
    /** 진동(Android만 길이): 틱 / 확정 / 틱 사이 최소 간격 */
    hapticTickMs: 8,
    hapticConfirmMs: 70,
    hapticTickMinGapMs: 120,
    /** 사다리 도착: 통과 / 사요 */
    hapticPassMs: 10,
    hapticBuyMs: 80,
  },
} as const;

/** 룰렛 한 판의 시간: 회전 곡선 + 앞 판 멈춤 → 이 판 시작 사이(쉼·사라짐·나타남·쉼, 첫 판은 안 씀) */
export type RouletteRoundTiming = {
  spin: RouletteSpinTiming;
  holdAfterStopMs: number;
  wheelFadeMs: number;
  redrawPauseMs: number;
};

const spinMs = (spin: RouletteSpinTiming) => spin.accelMs + spin.cruiseMs + spin.decelMs;

/**
 * 뽑을 사람 수(spinCount)만큼 판별 시간. fullSpinsUpTo 이하면 기본값 그대로.
 * 넘으면 2번째 판부터 회전·사이 시간을 같은 비율 f로 줄여 총 시간(rouletteTotalMs) ≤ totalCapMs.
 */
export function rouletteRoundTimings(spinCount: number): RouletteRoundTiming[] {
  const R = TRIP_BET_TIMING.roulette;
  const base = (spin: RouletteSpinTiming): RouletteRoundTiming => ({
    spin,
    holdAfterStopMs: R.holdAfterStopMs,
    wheelFadeMs: R.wheelFadeMs,
    redrawPauseMs: R.redrawPauseMs,
  });
  const count = Math.max(0, Math.floor(spinCount));
  if (count === 0) return [];
  const rounds = [base(R.first), ...Array.from({ length: count - 1 }, () => base(R.next))];
  if (count <= R.fullSpinsUpTo) return rounds;
  const gapMs = R.holdAfterStopMs + 2 * R.wheelFadeMs + R.redrawPauseMs;
  const budget = R.totalCapMs - spinMs(R.first) - R.holdAfterLastStopMs;
  const f = Math.min(1, budget / ((count - 1) * (gapMs + spinMs(R.next))));
  if (f >= 1) return rounds;
  const scale = (ms: number) => Math.floor(ms * f);
  const next: RouletteRoundTiming = {
    spin: {
      ...R.next,
      accelMs: scale(R.next.accelMs),
      cruiseMs: scale(R.next.cruiseMs),
      decelMs: scale(R.next.decelMs),
      minTurns: Math.max(1, Math.round(R.next.minTurns * f)),
    },
    holdAfterStopMs: scale(R.holdAfterStopMs),
    wheelFadeMs: scale(R.wheelFadeMs),
    redrawPauseMs: scale(R.redrawPauseMs),
  };
  return [rounds[0], ...Array.from({ length: count - 1 }, () => next)];
}

/** 룰렛 전체 시간(첫 판 시작 ~ 마지막 판 멈춤 뒤 쉼 끝) */
export function rouletteTotalMs(rounds: readonly RouletteRoundTiming[]): number {
  if (rounds.length === 0) return 0;
  return rounds.reduce<number>((sum, round, i) => {
    const before = i === 0 ? 0 : round.holdAfterStopMs + 2 * round.wheelFadeMs + round.redrawPauseMs;
    return sum + before + spinMs(round.spin);
  }, TRIP_BET_TIMING.roulette.holdAfterLastStopMs);
}
