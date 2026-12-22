// 여행 내기 연출 시간표 한 곳. 화면 코드에 숫자를 흩지 않고 여기 값만 쓴다(단위 ms, 각도는 도).
// 정본: docs/02_디자인/여행내기_구성안.md v2 §4(연출 시간표)·§5·§6. 시연 뒤 다듬을 때도 여기만 바꾼다.

/** 룰렛 한 판의 구간 시간(구성안 §4-1 표 / §4-5 둘째 판부터) */
export type RouletteSpinTiming = {
  windupMs: number;
  accelMs: number;
  cruiseMs: number;
  decelMs: number;
  /** 끝맺음 "한 칸 더" 기어가기 / "되돌기" 거꾸로 돌아오기 */
  creepMs: number;
  backMs: number;
  /** 최고 속도 목표(도/초). 바퀴 수는 이 속도에 맞춰 자동 */
  topSpeedDegPerSec: number;
  minTurns: number;
};

export const TRIP_BET_TIMING = {
  roulette: {
    first: { windupMs: 600, accelMs: 1400, cruiseMs: 2000, decelMs: 6400, creepMs: 1800, backMs: 600, topSpeedDegPerSec: 820, minTurns: 6 } as RouletteSpinTiming,
    next: { windupMs: 0, accelMs: 500, cruiseMs: 800, decelMs: 3200, creepMs: 1100, backMs: 500, topSpeedDegPerSec: 620, minTurns: 3 } as RouletteSpinTiming,
    /** 되감기: 반대로 당기는 각도 */
    windupDeg: 10,
    /** 긴 감속 곡선 v = v끝 + (최고 − v끝)(1 − u)^power */
    decelPower: 2.4,
    /** 네이티브 회전 키프레임 간격(60fps) */
    keyframeStepMs: 1000 / 60,
    /** 해설·이름표·진동이 켜지는 시점(판 끝까지 남은 시간) */
    slowTalkBeforeEndMs: 4500,
    nowLabelBeforeEndMs: 3200,
    tickHapticBeforeEndMs: 3000,
    creepTalkBeforeEndMs: 1600,
    /** 바늘 깃발: 칸 경계마다 꺾였다 제자리 */
    flapKickDeg: -22,
    flapReturnMs: 140,
    /** 멈춘 뒤 나머지 조각 흐림 */
    dimOthersMs: 400,
    dimOthersOpacity: 0.35,
    /** 멈춤 뒤 쉼(마지막 판 / 다음 판 있을 때) → 0.2초 사라짐 → 다시 그림(0.2초 나타남) → 0.3초 쉼 → 다음 판 */
    holdAfterLastStopMs: 900,
    holdAfterStopMs: 1100,
    wheelFadeMs: 200,
    redrawPauseMs: 300,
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
    /** 카드 뒤집기와 카드 사이 간격 */
    flipMs: 400,
    flipStaggerMs: 60,
  },
  race: {
    /** 1등 도착 시각 + 등수마다 더하는 간격 */
    firstFinishMs: 4200,
    finishGapMs: 260,
    /** 속도가 바뀌는 지점(전체 거리 비율) */
    speedChangeAt: [0.4, 0.75] as const,
    resultDelayMs: 1100,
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
