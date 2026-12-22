import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import {
  DEFAULT_THEME_ID,
  DEFAULT_THEME_MODE,
  THEME_STORAGE_KEY,
  migrateStoredThemeMode,
  resolveThemeId,
  themes,
  type Theme,
  type ThemeId,
  type ThemeMode,
} from './themes';

type ThemeContextValue = {
  theme: Theme;
  /** 지금 그리는 테마(휴대폰 따라가기면 낮·밤 중 하나) */
  themeId: ThemeId;
  /** 설정에서 고른 값 (system·day·dusk·night) */
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  /** 옛 이름 호환: 특정 테마로 고정 */
  setThemeId: (id: ThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: themes[DEFAULT_THEME_ID],
  themeId: DEFAULT_THEME_ID,
  themeMode: DEFAULT_THEME_MODE,
  setThemeMode: () => undefined,
  setThemeId: () => undefined,
});

function readStoredThemeMode(): ThemeMode {
  try {
    const stored = Storage.getItemSync(THEME_STORAGE_KEY);
    const { mode, rewrite } = migrateStoredThemeMode(stored);
    // 옛 값(A·B·C)·깨진 값은 새 이름으로 한 번 다시 저장한다. 실패해도 읽은 값으로 계속
    if (rewrite) Storage.setItem(THEME_STORAGE_KEY, mode).catch(() => undefined);
    return mode;
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // 시작 시 동기로 읽어 첫 화면부터 저장된 테마 → 깜빡임 없음
  const [themeMode, setThemeModeState] = useState<ThemeMode>(readStoredThemeMode);
  const colorScheme = useColorScheme();
  const themeId = resolveThemeId(themeMode, colorScheme);

  const setThemeMode = useCallback((next: ThemeMode) => {
    setThemeModeState(next);
    Storage.setItem(THEME_STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo(
    () => ({ theme: themes[themeId], themeId, themeMode, setThemeMode, setThemeId: setThemeMode }),
    [themeId, themeMode, setThemeMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}

/** 테마 객체별로 factory를 한 번만 실행해 캐시한다(사진 카드 테마처럼 덮어쓴 테마도 따로). 사용: const useXStyles = makeStyleHook((t) => StyleSheet.create({...})) */
export function makeStyleHook<T>(factory: (t: Theme) => T): () => T {
  const cache = new WeakMap<Theme, T>();
  return function useThemedStyles(): T {
    const { theme } = useTheme();
    let styles = cache.get(theme);
    if (styles === undefined) {
      styles = factory(theme);
      cache.set(theme, styles);
    }
    return styles;
  };
}

/** 이 아래 부품만 다른 테마 객체로 그린다 (예: 로그인 사진 카드 = photoCardThemes). theme은 고정 객체를 넘긴다. */
export function ThemeOverride({ theme, children }: { theme: Theme; children: ReactNode }) {
  const outer = useContext(ThemeContext);
  const value = useMemo(() => ({ ...outer, theme }), [outer, theme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
