// 여행 내기 게임 타이머 묶음. 나감·뒤로·백그라운드·바로 결과 보기 때 clearAll 한 번으로 모두 멈춘다.
// clearAll 뒤에는 새로 걸어도 무시한다(끝난 판의 남은 단계가 다시 시작되지 않게).

type SetTimer = (fn: () => void, ms: number) => unknown;
type ClearTimer = (handle: never) => void;

export type BetTimerBag = {
  after: (ms: number, fn: () => void) => void;
  clearAll: () => void;
  readonly pending: number;
  readonly stopped: boolean;
};

export function createBetTimerBag(
  set: SetTimer = (fn, ms) => setTimeout(fn, ms),
  clear: ClearTimer = (handle) => clearTimeout(handle),
): BetTimerBag {
  const handles = new Set<unknown>();
  let stopped = false;
  return {
    after(ms, fn) {
      if (stopped) return;
      const handle = set(() => {
        handles.delete(handle);
        if (!stopped) fn();
      }, Math.max(0, ms));
      handles.add(handle);
    },
    clearAll() {
      stopped = true;
      handles.forEach((handle) => clear(handle as never));
      handles.clear();
    },
    get pending() {
      return handles.size;
    },
    get stopped() {
      return stopped;
    },
  };
}
