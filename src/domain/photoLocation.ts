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

function withHemisphere(value: unknown, reference: unknown, maximum: number): number | undefined {
  const parsed = degrees(value);
  if (parsed === null || Math.abs(parsed) > maximum) return undefined;
  const ref = typeof reference === 'string' ? reference.trim().toUpperCase() : '';
  if (ref && ref !== 'N' && ref !== 'S' && ref !== 'E' && ref !== 'W') return undefined;
  if (!ref) return parsed;
  if (parsed < 0) return undefined;
  return ref === 'S' || ref === 'W' ? -parsed : parsed;
}

/**
 * 사진 EXIF에서 지도 좌표를 읽습니다. 최상위 GPS* 키(Android 등)가 없으면 iOS의 `{GPS}` 사전을 읽습니다.
 * 위도·경도가 모두 유효할 때만 좌표를 돌려주고, 한쪽만 있거나 0,0이면 위치를 만들지 않고 undefined를 돌려줍니다.
 * Ref가 없으면 범위 안의 음수 십진수를 그대로 쓰고, Ref가 있는데 값이 음수이면 거부합니다.
 */
export function coordinatesFromExif(exif: Record<string, unknown> | null | undefined) {
  if (!exif) return undefined;
  const nested = exif['{GPS}'];
  const gps = typeof nested === 'object' && nested !== null && !Array.isArray(nested) ? nested as Record<string, unknown> : undefined;
  const hasTopLevel = exif.GPSLatitude !== undefined || exif.GPSLongitude !== undefined;
  const source = hasTopLevel || !gps
    ? { latitude: exif.GPSLatitude, latitudeRef: exif.GPSLatitudeRef, longitude: exif.GPSLongitude, longitudeRef: exif.GPSLongitudeRef }
    : { latitude: gps.Latitude, latitudeRef: gps.LatitudeRef, longitude: gps.Longitude, longitudeRef: gps.LongitudeRef };
  const latitude = withHemisphere(source.latitude, source.latitudeRef, 90);
  const longitude = withHemisphere(source.longitude, source.longitudeRef, 180);
  if (latitude === undefined || longitude === undefined) return undefined;
  if (latitude === 0 && longitude === 0) return undefined;
  return { latitude, longitude };
}
