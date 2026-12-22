// 여행 내기 연출 시간표 한 곳. 화면 코드에 숫자를 흩지 않고 여기 값만 쓴다(단위 ms).
// 지금 값은 구성안(docs/02_디자인/여행내기_구성안.md §4·§5·§6) 값. design 연출 보강이 끝나면 여기만 바꾼다.

export const TRIP_BET_TIMING = {
  roulette: {
    /** 첫 바퀴 총 시간·바퀴 수 */
    firstSpinMs: 3000,
    firstSpinTurns: 5,
    /** 다음 바퀴부터 */
    nextSpinMs: 1500,
    nextSpinTurns: 3,
    /** 감속 곡선 cubic-bezier(x1, y1, x2, y2): 빠르게 출발, 길게 감속 */
    easing: [0.12, 0.67, 0.1, 1] as const,
    /** 멈춘 조각 펄스 → 원판 사라짐 → 다시 나타남 */
    winnerPulseMs: 700,
    wheelFadeOutMs: 150,
    wheelFadeInMs: 150,
  },
  ladder: {
    /** 가로줄 가림막 유지 → 사라짐 → 모두 함께 내려감(직선 속도) */
    coverHoldMs: 1000,
    coverFadeMs: 400,
    descendMs: 4000,
    resultDelayMs: 900,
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
    /** 사요 칩 팝, 결과 판 등장 */
    buyChipPopMs: 280,
    resultEnterMs: 280,
    /** 움직임 줄이기: 끝 상태를 보여 주고 결과로 넘어가기까지 */
    reducedMotionResultDelayMs: 900,
  },
} as const;
