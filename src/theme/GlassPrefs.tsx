import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// 앱 설정 "유리 효과 줄이기" (구성안 §3b-2). 이 휴대폰에만 저장, 테마처럼 즉시 적용·재시작 후 유지.
export const GLASS_REDUCED_STORAGE_KEY = 'moyeogo.glassReduced.v1';

type GlassPrefsValue = {
  /** 실효값 = 앱 설정 || iOS 투명도 줄이기 */
  reduced: boolean;
  /** iOS 시스템 투명도 줄이기 (켜져 있으면 앱 스위치는 켜진 채 잠김) */
  systemReduced: boolean;
  /** 앱 설정값만 (스위치 표시용) */
  appReduced: boolean;
  setReduced: (next: boolean) => void;
};

const GlassPrefsContext = createContext<GlassPrefsValue>({
  reduced: false,
  systemReduced: false,
  appReduced: false,
  setReduced: () => undefined,
});

function readStoredReduced(): boolean {
  try {
    return Storage.getItemSync(GLASS_REDUCED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function useSystemReduceTransparency() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then((enabled) => { if (active) setReduce(enabled); }).catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);
  return reduce;
}

export function GlassPrefsProvider({ children }: { children: ReactNode }) {
  // 시작 시 동기로 읽어 첫 화면부터 저장값 → 깜빡임 없음
  const [appReduced, setAppReduced] = useState<boolean>(readStoredReduced);
  const systemReduced = useSystemReduceTransparency();

  const setReduced = useCallback((next: boolean) => {
    setAppReduced(next);
    Storage.setItem(GLASS_REDUCED_STORAGE_KEY, next ? 'true' : 'false').catch(() => undefined);
  }, []);

  const value = useMemo(
    () => ({ reduced: appReduced || systemReduced, systemReduced, appReduced, setReduced }),
    [appReduced, systemReduced, setReduced],
  );
  return <GlassPrefsContext.Provider value={value}>{children}</GlassPrefsContext.Provider>;
}

export function useGlassPrefs(): GlassPrefsValue {
  return useContext(GlassPrefsContext);
}
