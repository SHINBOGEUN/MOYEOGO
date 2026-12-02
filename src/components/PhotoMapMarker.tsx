import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import { colors } from '../theme/colors';

type PhotoMapMarkerProps = {
  coordinate: { latitude: number; longitude: number };
  uri: string;
  title: string;
  description: string;
  onCalloutPress: () => void;
};

/**
 * 사진 썸네일 카드 모양의 2.5D 지도 마커입니다. 처음 표시될 때 짧게 떨어졌다가 떠오르고,
 * 애니메이션과 이미지 로드가 모두 끝나면 `tracksViewChanges`를 꺼서 지도 성능을 유지합니다.
 */
export function PhotoMapMarker({ coordinate, uri, title, description, onCalloutPress }: PhotoMapMarkerProps) {
  const translateY = useRef(new Animated.Value(-28)).current;
  const [animationDone, setAnimationDone] = useState(false);
  const [imageSettled, setImageSettled] = useState(false);

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.timing(translateY, { toValue: 4, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.timing(translateY, { toValue: -6, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 120, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]);
    animation.start(() => setAnimationDone(true));
    return () => animation.stop();
  }, [translateY]);

  return (
    <Marker
      coordinate={coordinate}
      title={title}
      description={description}
      onCalloutPress={onCalloutPress}
      anchor={{ x: 0.5, y: 1 }}
      tracksViewChanges={!(animationDone && imageSettled)}
      accessibilityLabel={`${title} 여행 사진 위치`}
    >
      <Animated.View style={[styles.wrapper, { transform: [{ translateY }] }]}>
        <View style={styles.card}>
          <Image
            source={{ uri }}
            style={styles.thumb}
            onLoad={() => setImageSettled(true)}
            onError={() => setImageSettled(true)}
          />
        </View>
        <View style={styles.tail} />
      </Animated.View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', paddingHorizontal: 6, paddingTop: 30, paddingBottom: 2 },
  card: {
    padding: 3,
    borderRadius: 9,
    backgroundColor: colors.surface,
    transform: [{ rotate: '-6deg' }],
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  thumb: { width: 44, height: 44, borderRadius: 6, backgroundColor: colors.line },
  tail: {
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: colors.surface,
  },
});
