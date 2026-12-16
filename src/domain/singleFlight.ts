/**
 * 같은 동작이 겹쳐 실행되지 않게 막는다. busy는 첫 await 전에 동기로 켜지고,
 * 끝나면 release를 defer로 넘겨 끈다(같은 프레임의 두 번째 탭이 옛 화면 상태로 다시 저장하지 않게
 * 다음 프레임까지 미룰 수 있다).
 */
export function createSingleFlight(defer: (release: () => void) => void = (release) => release()) {
  let busy = false;
  return {
    isBusy: () => busy,
    async run<T>(task: () => Promise<T> | T): Promise<T | undefined> {
      if (busy) return undefined;
      busy = true;
      try {
        return await task();
      } finally {
        defer(() => { busy = false; });
      }
    },
  };
}
