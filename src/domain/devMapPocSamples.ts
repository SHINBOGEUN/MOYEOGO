// 개발용 지도 3D 비교(261221_32): 위치 사진이 없어도 MapMemoryPoc(A·B·C)를 볼 수 있게 고정 샘플을 만든다.
// __DEV__ 화면에서만 쓴다. 서버·저장과 무관.

export type DevMapPocPhoto = {
  key: string;
  uri: string;
  latitude: number;
  longitude: number;
  title: string;
  description: string;
  count: number;
};

/** 여수·남해 고정 좌표(개발용 샘플). */
export const DEV_MAP_POC_SAMPLE_PLACES: ReadonlyArray<{ title: string; description: string; latitude: number; longitude: number; count: number }> = [
  { title: '여수 오동도', description: '샘플 · 여수', latitude: 34.7446, longitude: 127.7663, count: 1 },
  { title: '여수 낭만포차', description: '샘플 · 여수', latitude: 34.7375, longitude: 127.7377, count: 4 },
  { title: '남해 독일마을', description: '샘플 · 남해', latitude: 34.7966, longitude: 128.0412, count: 7 },
  { title: '남해 상주은모래비치', description: '샘플 · 남해', latitude: 34.7203, longitude: 127.9877, count: 2 },
];

/**
 * 실제 위치 사진이 있으면 그대로 쓰고, 없으면 샘플 좌표에 여행 사진(없으면 번들 그림)을 돌려 끼운다.
 * photoUris가 비고 fallbackUri도 없으면 빈 목록(MapMemoryPoc가 안내 문구를 보여 줌).
 */
export function buildDevMapPocPhotos(realPhotos: DevMapPocPhoto[], photoUris: string[], fallbackUri?: string): DevMapPocPhoto[] {
  if (realPhotos.length > 0) return realPhotos;
  const uris = photoUris.filter((uri) => uri.length > 0);
  const pool = uris.length > 0 ? uris : fallbackUri ? [fallbackUri] : [];
  if (pool.length === 0) return [];
  return DEV_MAP_POC_SAMPLE_PLACES.map((place, index) => ({
    key: `dev-sample-${index}`,
    uri: pool[index % pool.length],
    ...place,
  }));
}
