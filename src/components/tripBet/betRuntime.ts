import { useCallback, useEffect, useRef } from 'react';
import { Platform, Vibration, type Animated } from 'react-native';
import { createBetScheduler, type BetScheduler } from '../../domain/tripBetScheduler';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';

/**
 * 이 화면 조각이 쓰는 타이머·프레임·애니메이션을 한 스케줄러로 묶고, 화면에서 빠질 때(unmount) 모두 정리한다.
 * 돌려주는 get()은 정리된 뒤에는 새 스케줄러를 만든다(개발 모드 effect 두 번 실행 대비).
 */
export function useBetScheduler(): () => BetScheduler {
  const ref = useRef<BetScheduler | null>(null);
  const get = useCallback(() => {
    if (!ref.current || ref.current.isDisposed()) ref.current = createBetScheduler();
    return ref.current;
  }, []);
  useEffect(() => () => ref.current?.dispose(), []);
  return get;
}

/** 시작한 애니메이션을 스케줄러 정리 때 멈춘다 */
export function runBetAnimation(scheduler: BetScheduler, animation: Animated.CompositeAnimation) {
  scheduler.onDispose(() => animation.stop());
  animation.start();
}

/**
 * 진동(§4-0): RN 기본 Vibration만. Android만 길이 조절 → 틱·확정. iOS는 길이를 못 바꿔 결과 발표 1번만.
 * 틱은 hapticTickMinGapMs보다 자주 울리지 않는다.
 */
export function createBetHaptics(now: () => number = Date.now) {
  const { hapticTickMs, hapticTickMinGapMs } = TRIP_BET_TIMING.common;
  const android = Platform.OS === 'android';
  let lastTick = -Infinity;
  return {
    tick(ms: number = hapticTickMs) {
      if (!android) return;
      const t = now();
      if (t - lastTick < hapticTickMinGapMs) return;
      lastTick = t;
      Vibration.vibrate(ms);
    },
    confirm(ms: number) {
      if (android) Vibration.vibrate(ms);
    },
    result() {
      if (android) Vibration.vibrate([0, 60, 80, 120]);
      else Vibration.vibrate();
    },
  };
}
export type BetHaptics = ReturnType<typeof createBetHaptics>;
