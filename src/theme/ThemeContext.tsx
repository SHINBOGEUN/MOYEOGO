import Storage from 'expo-sqlite/kv-store';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_THEME_ID, THEME_STORAGE_KEY, parseThemeId, themes, type Theme, type ThemeId } from './themes';

type ThemeContextValue = {
  theme: Theme;
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
};

const ThemeContext = createContext<ThemeContextValue>({
  theme: themes[DEFAULT_THEME_ID],
  themeId: DEFAULT_THEME_ID,
  setThemeId: () => undefined,
});

function readStoredThemeId(): ThemeId {
  try {
    return parseThemeId(Storage.getItemSync(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_ID;
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // 시작 시 동기로 읽어 첫 화면부터 저장된 테마 → 깜빡임 없음
  const [themeId, setThemeIdState] = useState<ThemeId>(readStoredThemeId);

  const setThemeId = useCallback(
    (next: ThemeId) => {
      if (next === themeId) return;
      setThemeIdState(next);
      Storage.setItem(THEME_STORAGE_KEY, next).catch(() => undefined);
    },
    [themeId],
  );

  const value = useMemo(() => ({ theme: themes[themeId], themeId, setThemeId }), [themeId, setThemeId]);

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
