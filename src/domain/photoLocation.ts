type CoordinatePart = number | string | { numerator?: number; denominator?: number };

function scalar(value: CoordinatePart): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const rational = trimmed.match(/^(-?[\d.]+)\s*\/\s*(-?[\d.]+)$/);
    if (rational) {
      const numerator = Number(rational[1]);
      const denominator = Number(rational[2]);
      if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator === 0) return null;
      return numerator / denominator;
    }
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (typeof value === 'object' && value !== null && typeof value.numerator === 'number' && typeof value.denominator === 'number' && value.denominator !== 0) {
    return value.numerator / value.denominator;
  }
  return null;
}

function degrees(value: unknown): number | null {
  if (Array.isArray(value)) {
    const parts = value.map((part) => scalar(part as CoordinatePart));
    if (parts.length >= 3 && parts.slice(0, 3).every((part) => part !== null)) {
      return (parts[0] as number) + (parts[1] as number) / 60 + (parts[2] as number) / 3600;
    }
    return parts.length === 1 ? parts[0] : null;
  }
  if (typeof value === 'string' && value.includes(',')) {
    return degrees(value.split(',').map((part) => part.trim()));
  }
  if (typeof value === 'object' && value !== null) {
    const objectValue = value as Record<string, unknown>;
    if ('degrees' in objectValue && 'minutes' in objectValue && 'seconds' in objectValue) {
      return degrees([objectValue.degrees, objectValue.minutes, objectValue.seconds]);
    }
  }
  return scalar(value as CoordinatePart);
}

function withHemisphere(value: unknown, reference: unknown, maximum: number, signedReference?: 'S' | 'W'): number | undefined {
  const parsed = degrees(value);
  if (parsed === null || Math.abs(parsed) > maximum) return undefined;
  const ref = typeof reference === 'string' ? reference.trim().toUpperCase() : '';
  if (ref && ref !== 'N' && ref !== 'S' && ref !== 'E' && ref !== 'W') return undefined;
  if (!ref) return parsed;
  if (parsed < 0) return typeof value === 'number' && ref === signedReference ? parsed : undefined;
  return ref === 'S' || ref === 'W' ? -parsed : parsed;
}

/**
 * 사진 EXIF에서 지도 좌표를 읽습니다. 최상위 GPS* 키(Android 등)가 없으면 iOS의 `{GPS}` 사전을 읽습니다.
 * 위도·경도가 모두 유효할 때만 좌표를 돌려주고, 한쪽만 있거나 0,0이면 위치를 만들지 않고 undefined를 돌려줍니다.
 * Android 사진 선택기는 부호가 적용된 숫자와 원래 Ref를 함께 반환하므로 방향이 일치하는 경우에 허용합니다.
 */
export function coordinatesFromExif(exif: Record<string, unknown> | null | undefined, pickerPlatform?: string) {
  if (!exif) return undefined;
  const nested = exif['{GPS}'];
  const gps = typeof nested === 'object' && nested !== null && !Array.isArray(nested) ? nested as Record<string, unknown> : undefined;
  const hasTopLevel = exif.GPSLatitude !== undefined || exif.GPSLongitude !== undefined;
  const source = hasTopLevel || !gps
    ? { latitude: exif.GPSLatitude, latitudeRef: exif.GPSLatitudeRef, longitude: exif.GPSLongitude, longitudeRef: exif.GPSLongitudeRef }
    : { latitude: gps.Latitude, latitudeRef: gps.LatitudeRef, longitude: gps.Longitude, longitudeRef: gps.LongitudeRef };
  const hasAndroidPickerCoordinates = pickerPlatform === 'android' && hasTopLevel;
  const latitude = withHemisphere(source.latitude, source.latitudeRef, 90, hasAndroidPickerCoordinates ? 'S' : undefined);
  const longitude = withHemisphere(source.longitude, source.longitudeRef, 180, hasAndroidPickerCoordinates ? 'W' : undefined);
  if (latitude === undefined || longitude === undefined) return undefined;
  if (latitude === 0 && longitude === 0) return undefined;
  return { latitude, longitude };
}

export type MapCoordinates = { latitude: number; longitude: number };

/**
 * 지도에 마커로 올릴 수 있는 사진인지 판단합니다. 위도·경도가 모두 유한한 숫자이고
 * 범위(±90, ±180) 안에 있으며 0,0이 아닐 때만 true입니다. 위치가 없거나 위치를 빼고 공유된 사진은 지도에 나오지 않습니다.
 */
export function hasMapCoordinates<T extends { latitude?: unknown; longitude?: unknown }>(photo: T): photo is T & MapCoordinates {
  const { latitude, longitude } = photo;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return false;
  return !(latitude === 0 && longitude === 0);
}

/** 좌표가 없으면 쓰는 한국 전체 영역입니다. */
export const DEFAULT_MAP_REGION = { latitude: 36.5, longitude: 127.8, latitudeDelta: 7.2, longitudeDelta: 7.2 };

/** 사진 좌표를 모두 덮는 지도 첫 영역을 계산합니다. 좌표가 없으면 한국 전체 영역을 돌려줍니다. */
export function getMapPhotoRegion(coordinates: MapCoordinates[]) {
  if (coordinates.length === 0) return { ...DEFAULT_MAP_REGION };
  const latitudes = coordinates.map((item) => item.latitude);
  const longitudes = coordinates.map((item) => item.longitude);
  const minLatitude = Math.min(...latitudes);
  const maxLatitude = Math.max(...latitudes);
  const minLongitude = Math.min(...longitudes);
  const maxLongitude = Math.max(...longitudes);
  return {
    latitude: (minLatitude + maxLatitude) / 2,
    longitude: (minLongitude + maxLongitude) / 2,
    latitudeDelta: Math.max(0.16, maxLatitude - minLatitude + 0.35),
    longitudeDelta: Math.max(0.16, maxLongitude - minLongitude + 0.35),
  };
}

type MapPhotoLike = { id: string; latitude?: unknown; longitude?: unknown };
type MapTripLike = { photos?: MapPhotoLike[]; coverPhotoId?: string };
type PhotoOf<T extends MapTripLike> = NonNullable<T['photos']>[number];

/**
 * 여행마다 지도에 올릴 대표 사진 하나를 고릅니다. 대표 사진(`coverPhotoId`)에 유효한 좌표가 있으면 그 사진을,
 * 없으면 위치가 있는 첫 사진을 씁니다(`getTripCoverPhoto`의 대표 사진 → 첫 사진 순서와 같습니다).
 * 위치 있는 사진이 하나도 없는 여행은 결과에서 빠지고, `geotaggedCount`는 그 여행의 위치 있는 사진 수입니다.
 */
export function getTripMapRepresentatives<G, T extends MapTripLike>(
  records: Array<{ group: G; trip: T }>,
): Array<{ group: G; trip: T; photo: PhotoOf<T> & MapCoordinates; geotaggedCount: number }> {
  return records.flatMap(({ group, trip }) => {
    const photos: PhotoOf<T>[] = trip.photos ?? [];
    const geotagged = photos.filter(hasMapCoordinates);
    if (geotagged.length === 0) return [];
    const photo = geotagged.find((item) => item.id === trip.coverPhotoId) ?? geotagged[0];
    return [{ group, trip, photo, geotaggedCount: geotagged.length }];
  });
}
