// 261224_64a 모임·여행·친구 첫 화면 앨범 계산 (규격 B안_규격.md 4-14, 8-12). 수치와 고르기만, 화면은 64b.
// React Native import 금지 — scripts/tab-album.test.mjs가 직접 읽는다.
import type { Trip, TripPhoto } from './models';
import { parseTripDays } from './bScreens.ts';
import { getTripCoverPhoto } from './tripCoverPhoto.ts';
import { isPhotoReadable } from './groupDetailView.ts';
import { isLargeFontScale } from './fontScale.ts';
// 글자 1.3배 이상이면 한 줄 목록형 (문턱은 fontScale.ts isLargeFontScale)

/** 한 줄이 모두 하늘일 때 사진 높이 */
export const ALBUM_SKY_ROW_HEIGHT = 104;

export type AlbumLayout = {
  columns: number;
  columnGap: number;
  rowGap: number;
  photoHeight: number;
  /** 한 줄 목록형(글자 1.3배 이상)일 때만: 왼쪽 사진 폭 */
  photoWidth?: number;
  /** 사진과 글 사이: 칸형은 사진 아래 9, 목록형은 오른쪽 16 */
  photoTextGap: number;
  sidePadding: number;
  list: boolean;
};

/** 모임·여행 앨범 (4-14 표): ~599 2칸 / 600~ 3칸 / 글자 1.3배 이상 1칸(사진 132×99) */
export function tripAlbumLayout(width: number, fontScale: number): AlbumLayout {
  const wide = width >= 600;
  const sidePadding = wide ? 32 : 24;
  if (isLargeFontScale(fontScale)) {
    return { columns: 1, columnGap: 0, rowGap: 20, photoHeight: 99, photoWidth: 132, photoTextGap: 16, sidePadding, list: true };
  }
  return wide
    ? { columns: 3, columnGap: 30, rowGap: 28, photoHeight: 224, photoTextGap: 9, sidePadding, list: false }
    : { columns: 2, columnGap: 28, rowGap: 26, photoHeight: 190, photoTextGap: 9, sidePadding, list: false };
}

/** 친구 얼굴 앨범 (8-12-4): 접음 3칸, 폭 600부터 5칸, 글자 1.3배 이상 2칸. 칸 사이 8, 줄 사이 26, 원 84 */
export function friendAlbumLayout(width: number, fontScale: number): { columns: number; columnGap: number; rowGap: number; avatar: number; sidePadding: number } {
  const wide = width >= 600;
  const columns = isLargeFontScale(fontScale) ? 2 : wide ? 5 : 3;
  return { columns, columnGap: 8, rowGap: 26, avatar: 84, sidePadding: wide ? 32 : 24 };
}

/** 칸 폭: (전체 − 좌우 − 칸 사이) ÷ 칸 수 */
export function albumCellWidth(width: number, layout: Pick<AlbumLayout, 'columns' | 'columnGap' | 'sidePadding'>): number {
  const inner = Math.max(0, width - layout.sidePadding * 2 - layout.columnGap * (layout.columns - 1));
  return Math.floor(inner / Math.max(1, layout.columns));
}

/**
 * 줄마다 사진 높이: 한 줄의 칸이 모두 하늘(hasPhoto false)이면 104, 하나라도 사진이면 기본 높이.
 * 목록형(1칸)은 늘 99. 결과 길이 = 줄 수.
 */
export function albumRowPhotoHeights(hasPhoto: readonly boolean[], layout: Pick<AlbumLayout, 'columns' | 'photoHeight' | 'list'>): number[] {
  const rows: number[] = [];
  for (let i = 0; i < hasPhoto.length; i += layout.columns) {
    const row = hasPhoto.slice(i, i + layout.columns);
    rows.push(layout.list || row.some(Boolean) ? layout.photoHeight : ALBUM_SKY_ROW_HEIGHT);
  }
  return rows;
}

export type SkyCrop = { key: 'a' | 'b' | 'c'; from: number; to: number };
const SKY_CROPS: readonly SkyCrop[] = [
  { key: 'a', from: 0, to: 1 },
  { key: 'b', from: 0.3, to: 0.8 },
  { key: 'c', from: 0, to: 0.6 },
];

/** 하늘 칸 순서(화면 순서에서 하늘 칸만 0,1,2…)로 ㄱ(0~1)→ㄴ(.30~.80)→ㄷ(0~.60) 돌려 쓰기 */
export function skyCropFor(skyIndex: number): SkyCrop {
  return SKY_CROPS[((skyIndex % 3) + 3) % 3];
}

/**
 * 잘라 쓰는 하늘 그리기 값: 칸 높이 h를 구간 길이로 나눈 만큼 크게 그리고(height) 위로 올린다(top, 음수).
 * 넘친 곳은 화면에서 overflow hidden.
 */
export function skyCropFrame(crop: Pick<SkyCrop, 'from' | 'to'>, cellHeight: number): { height: number; top: number } {
  const height = cellHeight / (crop.to - crop.from);
  return { height, top: -crop.from * height };
}

/** 각 칸이 하늘이면 몇 번째 하늘인지(사진 칸은 null) — skyCropFor에 넘긴다 */
export function skyIndexes(hasPhoto: readonly boolean[]): (number | null)[] {
  let n = 0;
  return hasPhoto.map((photo) => (photo ? null : n++));
}

/**
 * 모임 칸 대표 사진 (4-14-1): 가장 최근 여행(시작일 늦은 순, 날짜 못 읽으면 뒤·목록 순서)부터
 * 읽을 수 있는 대표 사진이 있는 첫 여행의 것. 모두 없으면 undefined(하늘).
 */
export function groupAlbumCover(trips: readonly Pick<Trip, 'dateRange' | 'photos' | 'coverPhotoId'>[], failedUris?: ReadonlySet<string>): TripPhoto | undefined {
  const ordered = trips
    .map((trip, index) => ({ trip, index, start: parseTripDays(trip.dateRange)?.start.utc ?? null }))
    .sort((a, b) => {
      if (a.start === null || b.start === null) return a.start === b.start ? a.index - b.index : a.start === null ? 1 : -1;
      return b.start - a.start || a.index - b.index;
    });
  for (const { trip } of ordered) {
    const readable = (trip.photos ?? []).filter((photo) => isPhotoReadable(photo, failedUris));
    const cover = getTripCoverPhoto(readable, trip.coverPhotoId);
    if (cover) return cover;
  }
  return undefined;
}
