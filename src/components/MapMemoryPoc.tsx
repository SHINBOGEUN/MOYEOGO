import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { PhotoMapMarker, type PhotoMarkerMetrics, type PhotoMarkerVariant } from './PhotoMapMarker';

export type MapMemoryPocPhoto = {
  key: string;
  uri: string;
  latitude: number;
  longitude: number;
  title: string;
  description: string;
  count: number;
};

const VARIANTS: Array<{ id: PhotoMarkerVariant; label: string }> = [
  { id: 'drop', label: 'A 낙하 카드' },
  { id: 'stack', label: 'B 스택 카드' },
  { id: 'diorama', label: 'C 디오라마' },
];

/** 16.7ms(60fps 한 프레임)를 넘긴 rAF 간격을 떨어진 프레임으로 셉니다. */
const FRAME_BUDGET_MS = 1000 / 60;
/** 마커가 자리를 잡은 뒤에도 잠깐 더 세어 지도 첫 그리기 부담을 포함합니다. */
const TAIL_SAMPLE_MS = 300;

type FrameStats = { frames: number; slowFrames: number; worstMs: number };

/**
 * 개발 빌드 전용 PoC: 대표 사진 한 장으로 지도 마커 표현 A·B·C를 바꿔 보며 품질과 성능을 비교합니다.
 * 측정값은 JS 스레드 기준이라 네이티브 애니메이션·지도 렌더 성능을 그대로 보여 주지 않습니다.
 */
export function MapMemoryPoc({ photos, onClose }: { photos: MapMemoryPocPhoto[]; onClose: () => void }) {
  const styles = useMapMemoryPocStyles();
  const { width, height, scale } = useWindowDimensions();
  const [photoIndex, setPhotoIndex] = useState(0);
  const [variant, setVariant] = useState<PhotoMarkerVariant>('stack');
  const [run, setRun] = useState(0);
  const [metrics, setMetrics] = useState<PhotoMarkerMetrics | null>(null);
  const [frameStats, setFrameStats] = useState<FrameStats | null>(null);
  const sampling = useRef<{ frames: number; slowFrames: number; worstMs: number; last: number; stopAt: number | null; handle: number | null } | null>(null);
  const photo = photos[Math.min(photoIndex, photos.length - 1)];

  const stopSampling = useCallback(() => {
    const current = sampling.current;
    if (current?.handle != null) cancelAnimationFrame(current.handle);
    sampling.current = null;
  }, []);

  useEffect(() => {
    setMetrics(null);
    setFrameStats(null);
    stopSampling();
    const state = { frames: 0, slowFrames: 0, worstMs: 0, last: Date.now(), stopAt: null as number | null, handle: null as number | null };
    sampling.current = state;
    const tick = () => {
      if (sampling.current !== state) return;
      const now = Date.now();
      const gap = now - state.last;
      state.last = now;
      state.frames += 1;
      if (gap > FRAME_BUDGET_MS + 1) state.slowFrames += 1;
      state.worstMs = Math.max(state.worstMs, gap);
      if (state.stopAt !== null && now >= state.stopAt) {
        setFrameStats({ frames: state.frames, slowFrames: state.slowFrames, worstMs: state.worstMs });
        sampling.current = null;
        return;
      }
      state.handle = requestAnimationFrame(tick);
    };
    state.handle = requestAnimationFrame(tick);
    return stopSampling;
  }, [run, variant, photoIndex, stopSampling]);

  const handleSettled = useCallback((value: PhotoMarkerMetrics) => {
    setMetrics(value);
    if (sampling.current) sampling.current.stopAt = Date.now() + TAIL_SAMPLE_MS;
  }, []);

  if (!photo) {
    return (
      <View style={styles.panel}>
        <Text style={styles.title}>PoC: 지도 추억 표현 비교</Text>
        <Text style={styles.note}>위치 정보가 있는 사진을 한 장 이상 추가하면 비교할 수 있어요.</Text>
        <Pressable onPress={onClose} accessibilityRole="button" style={styles.chip}><Text style={styles.chipText}>닫기</Text></Pressable>
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>PoC: 지도 추억 표현 비교</Text>
        <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8}><Text style={styles.close}>닫기</Text></Pressable>
      </View>
      <View style={styles.mapBox}>
        <MapView
          key={photo.key}
          style={styles.map}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          initialRegion={{ latitude: photo.latitude, longitude: photo.longitude, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
          accessibilityLabel="지도 추억 표현 비교 지도"
        >
          <PhotoMapMarker
            key={`${photo.key}-${variant}-${run}`}
            coordinate={{ latitude: photo.latitude, longitude: photo.longitude }}
            uri={photo.uri}
            title={photo.title}
            description={photo.description}
            onCalloutPress={() => undefined}
            variant={variant}
            count={photo.count}
            onSettled={handleSettled}
          />
        </MapView>
      </View>
      <View style={styles.row}>
        {VARIANTS.map((item) => (
          <Pressable
            key={item.id}
            onPress={() => setVariant(item.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: variant === item.id }}
            style={[styles.chip, variant === item.id && styles.chipActive]}
          >
            <Text style={[styles.chipText, variant === item.id && styles.chipTextActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.row}>
        <Pressable onPress={() => setRun((value) => value + 1)} accessibilityRole="button" style={styles.chip}>
          <Text style={styles.chipText}>다시 재생</Text>
        </Pressable>
        {photos.length > 1 ? (
          <Pressable onPress={() => setPhotoIndex((value) => (value + 1) % photos.length)} accessibilityRole="button" style={styles.chip}>
            <Text style={styles.chipText}>다른 사진 ({Math.min(photoIndex, photos.length - 1) + 1}/{photos.length})</Text>
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.metric}>기기: {Platform.OS} {String(Platform.Version)} · 화면 {Math.round(width)}×{Math.round(height)}pt @{scale}x</Text>
      <Text style={styles.metric}>사진: {photo.title} · 묶음 {photo.count}장</Text>
      <Text style={styles.metric}>
        애니메이션 완료: {metrics ? `${metrics.animationMs}ms` : '측정 중'} · tracksViewChanges 해제: {metrics ? `${metrics.settledMs}ms` : '측정 중'}
      </Text>
      <Text style={styles.metric}>
        JS 프레임: {frameStats ? `${frameStats.frames}개 · 16.7ms 초과 ${frameStats.slowFrames}개 · 최장 ${frameStats.worstMs}ms` : '측정 중'}
      </Text>
      <Text style={styles.note}>
        프레임 수는 JS 스레드(requestAnimationFrame) 기준입니다. 네이티브 애니메이션과 지도 렌더 성능은 그대로 반영하지 않으니, 줌·이동 중 끊김과 Android 마커 잘림은 눈으로 함께 확인해 주세요.
      </Text>
    </View>
  );
}

const useMapMemoryPocStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  panel: { borderWidth: 1, borderColor: t.line, borderRadius: 10, padding: 12, marginBottom: 14, backgroundColor: t.surfaceAlt },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  title: { fontSize: 15, fontWeight: '800', color: t.ink },
  close: { fontSize: 14, fontWeight: '700', color: t.link },
  mapBox: { height: 220, overflow: 'hidden', borderRadius: 8, backgroundColor: t.skeleton, marginBottom: 8 },
  map: { flex: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: t.line, backgroundColor: t.surfaceAlt },
  chipActive: { borderColor: t.primary, backgroundColor: t.primaryPale },
  chipText: { fontSize: 13, color: t.ink, fontWeight: '600' },
  chipTextActive: { color: t.primaryPaleText },
  metric: { fontSize: 12, color: t.ink, marginBottom: 3 },
  note: { fontSize: 11, color: t.muted, marginTop: 4, lineHeight: 16 },
}));
