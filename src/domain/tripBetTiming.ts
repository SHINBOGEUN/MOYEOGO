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
    /** 구성안 v2 §4-2. 카운트다운 3·2·1(각 500) + 출발!(350) */
    countdownStepMs: 500,
    countdownGoMs: 350,
    /** 순위 지점(경주 시간, 초). 1~4번째 = 혼전, 그 뒤 = 꼴찌 싸움, 마지막 값 = 진행률 기준 끝 */
    checkpointSec: [0, 1.6, 3.2, 4.8, 6.4, 8.0, 9.4, 10.6, 11.6] as const,
    mixedCheckpoints: 4,
    /** 꼴찌 싸움 해설·트랙 표시 시작(경주 시간, 초) */
    battleFromSec: 6.4,
    /** 슬로모션: 이 경주 시간부터 실제 시간이 1/slowRate 배로 늘어남 */
    slowFromSec: 10.2,
    slowRate: 0.5,
    /** 결승 통과(경주 시간): 첫 도착 + 앞 무리 간격 / 빠져나갈 1명 간격 / 뒤 무리 간격 */
    finishStartSec: 10.8,
    frontFinishGapSec: 0.16,
    escapeGapSec: 0.1,
    backFinishGapSec: 0.12,
    /** 결승 뒤 조금 더 달려 멈춤 */
    afterFinishSec: 0.5,
    /** 마지막 도착 → `꼴찌 확정!` → 결과 */
    resultDelayMs: 900,
  },
  common: {
    /** 사요 칩 팝, 결과 판 등장 */
    buyChipPopMs: 280,
    resultEnterMs: 280,
    /** 움직임 줄이기: 끝 상태를 보여 주고 결과로 넘어가기까지 */
    reducedMotionResultDelayMs: 900,
  },
} as const;
