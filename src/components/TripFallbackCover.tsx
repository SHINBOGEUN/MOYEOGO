import { Image, type ImageStyle, type StyleProp } from 'react-native';
import type { ThemeId } from '../theme/themes';
import { useTheme } from '../theme/ThemeContext';

// 기본 표지 = 테마별 평면 그림 5종 × 3 (이미지 v2). option은 1~5, 모르는 값은 2.
const covers: Record<1 | 2 | 3 | 4 | 5, Record<ThemeId, number>> = {
  1: { A: require('../../assets/covers/cover-1-A.jpg'), B: require('../../assets/covers/cover-1-B.jpg'), C: require('../../assets/covers/cover-1-C.jpg') },
  2: { A: require('../../assets/covers/cover-2-A.jpg'), B: require('../../assets/covers/cover-2-B.jpg'), C: require('../../assets/covers/cover-2-C.jpg') },
  3: { A: require('../../assets/covers/cover-3-A.jpg'), B: require('../../assets/covers/cover-3-B.jpg'), C: require('../../assets/covers/cover-3-C.jpg') },
  4: { A: require('../../assets/covers/cover-4-A.jpg'), B: require('../../assets/covers/cover-4-B.jpg'), C: require('../../assets/covers/cover-4-C.jpg') },
  5: { A: require('../../assets/covers/cover-5-A.jpg'), B: require('../../assets/covers/cover-5-B.jpg'), C: require('../../assets/covers/cover-5-C.jpg') },
};

export function TripFallbackCover({ option, style }: { option: number; style: StyleProp<ImageStyle> }) {
  const { theme } = useTheme();
  const set = covers[option as keyof typeof covers] ?? covers[2];
  return <Image source={set[theme.id]} style={style} resizeMode="cover" accessible={false} />;
}
