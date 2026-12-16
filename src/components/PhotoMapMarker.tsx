import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Marker } from 'react-native-maps';
import { photoOverlay } from '../theme/themes';
import { calculateInitialMarkerHeights, photoMarkerDimensions } from './photoMarkerGeometry';

/** 지도 사진 마커 표현 방식입니다. drop: 낙하 썸네일 카드, stack: 대표 사진 스택 카드, diorama: 기울인 사진 바닥판 위 카드. */
export type PhotoMarkerVariant = 'drop' | 'stack' | 'diorama';

/** 마커가 그리기를 마쳤을 때 전달하는 측정값입니다(마운트 시점부터 잰 ms). */
export type PhotoMarkerMetrics = {
  variant: PhotoMarkerVariant;
  /** 애니메이션이 끝나기까지 걸린 시간. */
  animationMs: number;
  /** 애니메이션과 이미지 로드가 모두 끝나 `tracksViewChanges`를 끈 시간. */
  settledMs: number;
};

type PhotoMapMarkerProps = {
  coordinate: { latitude: number; longitude: number };
  uri: string;
  title: string;
  description: string;
  onCalloutPress: () => void;
  variant?: PhotoMarkerVariant;
  /** 이 마커가 대표하는 사진 수. 2 이상이면 stack 방식에서 배지를 표시합니다. */
  count?: number;
  onSettled?: (metrics: PhotoMarkerMetrics) => void;
};

function useMarkerAnimation(variant: PhotoMarkerVariant) {
  const translateY = useRef(new Animated.Value(variant === 'diorama' ? -12 : -28)).current;
  const [animationMs, setAnimationMs] = useState<number | null>(null);
  const startedAt = useRef(Date.now()).current;

  useEffect(() => {
    const steps = variant === 'diorama'
      // 바닥판 위로 카드가 한 번 떠올랐다가 자리를 잡습니다(반복하지 않음).
      ? [
        Animated.timing(translateY, { toValue: -18, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(translateY, { toValue: -10, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]
      : [
        Animated.timing(translateY, { toValue: 4, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(translateY, { toValue: -6, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 120, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ];
    const animation = Animated.sequence(steps);
    animation.start(() => setAnimationMs(Date.now() - startedAt));
    return () => animation.stop();
  }, [translateY, variant, startedAt]);

  return { translateY, animationMs, startedAt };
}

/**
 * 사진 썸네일 기반의 2.5D 지도 마커입니다. 처음 표시될 때 한 번만 움직이고(무한 반복 없음),
 * 애니메이션과 이미지 로드가 모두 끝나면 `tracksViewChanges`를 꺼서 지도 성능을 유지합니다.
 * 기본 방식은 여행 단위 대표 사진 스택 카드(`stack`)입니다.
 */
export function PhotoMapMarker({
  coordinate, uri, title, description, onCalloutPress, variant = 'stack', count, onSettled,
}: PhotoMapMarkerProps) {
  const { translateY, animationMs, startedAt } = useMarkerAnimation(variant);
  const [imageSettled, setImageSettled] = useState(false);
  const [measuredHeight, setMeasuredHeight] = useState<number | null>(null);
  const settled = animationMs !== null && imageSettled;
  const reported = useRef(false);
  // Apple Maps는 마커 뷰의 중심을 좌표에 맞춥니다.
  const usesAppleMaps = Platform.OS === 'ios';
  const markerHeight = measuredHeight ?? initialMarkerHeights[variant];
  const measureMarker = ({ nativeEvent: { layout: { height } } }: LayoutChangeEvent) => {
    if (!Number.isFinite(height) || height <= 0) return;
    setMeasuredHeight(height);

    if (__DEV__ && usesAppleMaps && lastLoggedMarkerHeights.get(variant) !== height) {
      lastLoggedMarkerHeights.set(variant, height);
      const expectedHeight = initialMarkerHeights[variant];
      const difference = height - expectedHeight;
      const measurement = { variant, expectedHeight, measuredHeight: height, difference };
      if (Math.abs(difference) > markerHeightRoundingTolerance) {
        console.warn('[PhotoMapMarker] 높이 차이가 반올림 허용 범위를 벗어났습니다.', measurement);
      } else {
        console.info('[PhotoMapMarker] 예상 높이와 측정 높이를 비교했습니다.', measurement);
      }
    }
  };

  useEffect(() => {
    if (!settled || reported.current) return;
    reported.current = true;
    onSettled?.({ variant, animationMs, settledMs: Date.now() - startedAt });
  }, [settled, animationMs, onSettled, variant, startedAt]);

  const image = (
    <Image
      source={{ uri }}
      style={variant === 'diorama' ? styles.dioramaThumb : styles.thumb}
      onLoad={() => setImageSettled(true)}
      onError={() => setImageSettled(true)}
    />
  );

  return (
    <Marker
      coordinate={coordinate}
      title={title}
      description={description}
      onCalloutPress={onCalloutPress}
      anchor={usesAppleMaps ? undefined : { x: 0.5, y: 1 }}
      centerOffset={usesAppleMaps ? { x: 0, y: -markerHeight / 2 } : undefined}
      onLayout={usesAppleMaps ? measureMarker : undefined}
      tracksViewChanges={!settled}
      accessibilityLabel={count && count > 1 ? `${title} 여행 사진 ${count}장 위치` : `${title} 여행 사진 위치`}
    >
      {variant === 'drop' ? (
        <Animated.View style={[styles.wrapper, { transform: [{ translateY }] }]}>
          <View style={styles.card}>{image}</View>
          <View style={styles.tail} />
        </Animated.View>
      ) : variant === 'stack' ? (
        <View style={styles.stackWrapper}>
          <View style={styles.groundShadow} />
          <Animated.View style={[styles.stackBody, { transform: [{ translateY }] }]}>
            <View style={styles.stackFrame}>
              {(count ?? 1) > 2 ? <View style={[styles.stackBackCard, styles.stackBackFar]} /> : null}
              <View style={[styles.stackBackCard, styles.stackBackNear]} />
              <View style={styles.stackCard}>{image}</View>
              {count && count > 1 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.tail} />
          </Animated.View>
        </View>
      ) : (
        <View style={styles.dioramaWrapper}>
          <View style={styles.dioramaBase}>
            <Image source={{ uri }} style={styles.dioramaBaseImage} blurRadius={2} />
          </View>
          <Animated.View style={[styles.dioramaCard, { transform: [{ translateY }] }]}>{image}</Animated.View>
        </View>
      )}
    </Marker>
  );
}

// 지도 위 사진 마커는 테마와 무관하게 고정색(흰 테두리 + 그림자). 지도 타일이 항상 밝기 때문.
const MARKER_FRAME = '#FFFFFF';
const MARKER_PLACEHOLDER = 'rgba(0,0,0,0.12)';

const cardShadow = {
  shadowColor: '#000',
  shadowOpacity: 0.28,
  shadowRadius: 5,
  shadowOffset: { width: 0, height: 4 },
  elevation: 6,
} as const;

const styles = StyleSheet.create({
  wrapper: { alignItems: 'center', paddingHorizontal: 6, ...photoMarkerDimensions.wrapper },
  card: {
    ...photoMarkerDimensions.card,
    borderRadius: 9,
    backgroundColor: MARKER_FRAME,
    transform: [{ rotate: '-6deg' }],
    ...cardShadow,
  },
  thumb: { ...photoMarkerDimensions.thumb, borderRadius: 6, backgroundColor: MARKER_PLACEHOLDER },
  tail: {
    width: 0,
    ...photoMarkerDimensions.tail,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: MARKER_FRAME,
  },
  stackWrapper: { alignItems: 'center', paddingHorizontal: 10, ...photoMarkerDimensions.stackWrapper },
  stackBody: { alignItems: 'center' },
  stackFrame: { ...photoMarkerDimensions.stackFrame, alignItems: 'center', justifyContent: 'center' },
  stackBackCard: {
    position: 'absolute',
    width: 50,
    height: 50,
    borderRadius: 9,
    backgroundColor: MARKER_FRAME,
    borderWidth: 1,
    borderColor: MARKER_PLACEHOLDER,
  },
  stackBackNear: { transform: [{ rotate: '7deg' }, { translateX: 4 }] },
  stackBackFar: { transform: [{ rotate: '14deg' }, { translateX: 7 }, { translateY: -2 }] },
  stackCard: {
    padding: 3,
    borderRadius: 9,
    backgroundColor: MARKER_FRAME,
    transform: [{ rotate: '-6deg' }],
    ...cardShadow,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: photoOverlay.bg,
    borderWidth: 2,
    borderColor: MARKER_FRAME,
  },
  badgeText: { color: photoOverlay.text, fontSize: 10, fontWeight: '800' },
  groundShadow: {
    position: 'absolute',
    bottom: 0,
    width: 30,
    height: 8,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  dioramaWrapper: { ...photoMarkerDimensions.dioramaWrapper, alignItems: 'center', justifyContent: 'flex-end' },
  dioramaBase: {
    width: 76,
    height: 46,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: MARKER_FRAME,
    backgroundColor: MARKER_PLACEHOLDER,
    transform: [{ perspective: 300 }, { rotateX: '55deg' }],
  },
  dioramaBaseImage: { width: '100%', height: '100%', opacity: 0.85 },
  dioramaCard: {
    position: 'absolute',
    bottom: 22,
    padding: 3,
    borderRadius: 8,
    backgroundColor: MARKER_FRAME,
    ...cardShadow,
  },
  dioramaThumb: { width: 40, height: 40, borderRadius: 5, backgroundColor: MARKER_PLACEHOLDER },
});

const initialMarkerHeights = calculateInitialMarkerHeights(photoMarkerDimensions);
const markerHeightRoundingTolerance = 0.5; // iOS 레이아웃 포인트
const lastLoggedMarkerHeights = new Map<PhotoMarkerVariant, number>();
