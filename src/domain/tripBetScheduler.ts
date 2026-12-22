// 여행 내기 타이머·프레임·애니메이션 정리 한 곳. 화면 나감/뒤로/앱 백그라운드에서 dispose() 한 번이면 남는 것이 없다.
// 시계(clock)를 주입할 수 있어 가짜 타이머로 "등록 → 정리 후 0"을 테스트한다.

export type BetClock = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  requestFrame: (fn: (now: number) => void) => unknown;
  cancelFrame: (handle: unknown) => void;
  now: () => number;
};

const defaultClock = (): BetClock => ({
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  requestFrame: (fn) => (typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(fn)
    : setTimeout(() => fn(Date.now()), 16)),
  cancelFrame: (handle) => {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle as number);
    else clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
  now: () => Date.now(),
});

export type BetScheduler = {
  /** ms 뒤 한 번. 정리되면 부르지 않는다 */
  after: (ms: number, fn: () => void) => void;
  /** 매 프레임 fn(경과 ms). false를 돌려주면 멈춘다 */
  loop: (fn: (elapsedMs: number) => boolean | void) => void;
  /** 정리 때 함께 부를 것(애니메이션 stop 등) */
  onDispose: (fn: () => void) => void;
  dispose: () => void;
  isDisposed: () => boolean;
  /** 아직 걸려 있는 타이머·프레임 수(테스트용) */
  pendingCount: () => number;
  now: () => number;
};

export function createBetScheduler(clock: BetClock = defaultClock()): BetScheduler {
  const timers = new Set<unknown>();
  const frames = new Set<unknown>();
  const cleanups: (() => void)[] = [];
  let disposed = false;

  const after = (ms: number, fn: () => void) => {
    if (disposed) return;
    const handle = clock.setTimeout(() => {
      timers.delete(handle);
      if (!disposed) fn();
    }, Math.max(0, ms));
    timers.add(handle);
  };

  const loop = (fn: (elapsedMs: number) => boolean | void) => {
    if (disposed) return;
    const start = clock.now();
    const step = () => {
      const handle = clock.requestFrame(() => {
        frames.delete(handle);
        if (disposed) return;
        if (fn(clock.now() - start) === false) return;
        step();
      });
      frames.add(handle);
    };
    step();
  };

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    timers.forEach((handle) => clock.clearTimeout(handle));
    timers.clear();
    frames.forEach((handle) => clock.cancelFrame(handle));
    frames.clear();
    cleanups.splice(0).forEach((fn) => {
      try { fn(); } catch { /* 정리 중 오류는 무시 */ }
    });
  };

  return {
    after,
    loop,
    onDispose: (fn) => {
      if (disposed) fn();
      else cleanups.push(fn);
    },
    dispose,
    isDisposed: () => disposed,
    pendingCount: () => timers.size + frames.size,
    now: clock.now,
  };
}
