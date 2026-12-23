import * as Font from 'expo-font';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { FONT_LOAD_TIMEOUT_MS, PLEX_FAMILY } from './fonts';

// B안 글꼴 읽기. 다 읽거나 FONT_LOAD_TIMEOUT_MS가 지나면 앱을 그린다(실패·시간 초과 → 시스템 글꼴).
// 패키지 index를 가져오면 모든 굵기가 묶이므로 쓰는 4개 파일만 직접 가져온다.
const FONT_FILES = {
  [PLEX_FAMILY['300']]: require('@expo-google-fonts/ibm-plex-sans-kr/300Light/IBMPlexSansKR_300Light.ttf'),
  [PLEX_FAMILY['400']]: require('@expo-google-fonts/ibm-plex-sans-kr/400Regular/IBMPlexSansKR_400Regular.ttf'),
  [PLEX_FAMILY['500']]: require('@expo-google-fonts/ibm-plex-sans-kr/500Medium/IBMPlexSansKR_500Medium.ttf'),
  [PLEX_FAMILY['600']]: require('@expo-google-fonts/ibm-plex-sans-kr/600SemiBold/IBMPlexSansKR_600SemiBold.ttf'),
};

const FontsReadyContext = createContext(false);

/** B안 글꼴을 쓸 수 있는지 (false면 시스템 글꼴) */
export function useAppFontsReady(): boolean {
  return useContext(FontsReadyContext);
}

export function AppFontsProvider({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { if (active) setState((s) => (s === 'loading' ? 'failed' : s)); }, FONT_LOAD_TIMEOUT_MS);
    Font.loadAsync(FONT_FILES)
      .then(() => { if (active) setState('ready'); })
      .catch(() => { if (active) setState((s) => (s === 'loading' ? 'failed' : s)); })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  if (state === 'loading') return <>{fallback}</>;
  return <FontsReadyContext.Provider value={state === 'ready'}>{children}</FontsReadyContext.Provider>;
}
