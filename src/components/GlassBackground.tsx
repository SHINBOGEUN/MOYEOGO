import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

// 화면 바탕. 261222_52 B안부터 테마 바탕 그라데이션(theme.bgGradient)만 그린다(아래 GlassBackgroundProvider). 옛 v4c 사진 배경·veil·흐림 대상은 폐지.

export type GlassBackgroundPhoto = {
  /** 같은 사진이면 같은 열쇠 (예: 'photo:<uri>', 'plain') — 열쇠가 바뀔 때만 교차 페이드 */
  key: string;
  /** 없으면 사진 없음(테마 바탕색) */
  source?: ImageSourcePropType;
};

/** 사용자 사진 표지 */
export function photoBackground(uri: string): GlassBackgroundPhoto {
  return { key: `photo:${uri}`, source: { uri } };
}

/** 사진 없음 = 테마 바탕색만 */
export const PLAIN_BACKGROUND: GlassBackgroundPhoto = { key: 'plain' };

const SetBackgroundContext = createContext<(photo: GlassBackgroundPhoto) => void>(() => undefined);

/** 화면이 지금 배경 사진을 알려 준다. 열쇠가 바뀔 때만 다시 알린다 */
export function useGlassBackground(photo: GlassBackgroundPhoto) {
  const setBackground = useContext(SetBackgroundContext);
  const latest = useRef(photo);
  latest.current = photo;
  useEffect(() => {
    setBackground(latest.current);
  }, [photo.key, setBackground]);
}

// 261222_52 B안: 바탕은 테마 바탕 그라데이션(theme.bgGradient) 한 장. 사진은 화면 안(홈·여행 장면)에 놓고 바탕에 깔지 않는다.
// 화면이 알려 주는 사진(useGlassBackground)은 받아만 둔다 — 화면 코드 호환. 흐림 대상 없음.
export function GlassBackgroundProvider({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const [setBackground] = useState(() => (photo: GlassBackgroundPhoto) => {
    void photo;
  });
  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <LinearGradient
        pointerEvents="none"
        colors={theme.bgGradient.colors as unknown as readonly [string, string, ...string[]]}
        locations={theme.bgGradient.locations as unknown as readonly [number, number, ...number[]]}
        style={StyleSheet.absoluteFill}
      />
      <SetBackgroundContext.Provider value={setBackground}>{children}</SetBackgroundContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
