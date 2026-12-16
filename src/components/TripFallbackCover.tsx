import { Image, type ImageStyle, type StyleProp } from 'react-native';

// 기본 표지 = AI 수채 그림 5종 (이미지 v3, 테마 무관). option은 1~5, 모르는 값은 2.
const covers: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: require('../../assets/covers/cover-1.jpg'),
  2: require('../../assets/covers/cover-2.jpg'),
  3: require('../../assets/covers/cover-3.jpg'),
  4: require('../../assets/covers/cover-4.jpg'),
  5: require('../../assets/covers/cover-5.jpg'),
};

export function TripFallbackCover({ option, style }: { option: number; style: StyleProp<ImageStyle> }) {
  const source = covers[option as keyof typeof covers] ?? covers[2];
  return <Image source={source} style={style} resizeMode="cover" accessible={false} />;
}
