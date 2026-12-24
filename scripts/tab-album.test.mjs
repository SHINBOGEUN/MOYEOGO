import assert from 'node:assert/strict';
import test from 'node:test';
import { tripAlbumLayout, friendAlbumLayout, albumCellWidth, albumRowPhotoHeights, skyCropFor, skyCropFrame, skyIndexes, groupAlbumCover } from '../src/domain/tabAlbum.ts';

test('앨범 칸 수·수치 (4-14 표)', () => {
  assert.deepEqual([tripAlbumLayout(390, 1).columns, tripAlbumLayout(390, 1).photoHeight, tripAlbumLayout(390, 1).columnGap], [2, 190, 28]);
  assert.deepEqual([tripAlbumLayout(600, 1).columns, tripAlbumLayout(600, 1).photoHeight, tripAlbumLayout(600, 1).sidePadding], [3, 224, 32]);
  const big = tripAlbumLayout(390, 1.3);
  assert.deepEqual([big.columns, big.photoWidth, big.photoHeight, big.rowGap, big.list], [1, 132, 99, 20, true]);
  assert.deepEqual([friendAlbumLayout(390, 1).columns, friendAlbumLayout(700, 1).columns, friendAlbumLayout(700, 1.5).columns], [3, 5, 2]);
  assert.equal(albumCellWidth(390, tripAlbumLayout(390, 1)), Math.floor((390 - 48 - 28) / 2));
});

test('한 줄이 모두 하늘이면 104', () => {
  assert.deepEqual(albumRowPhotoHeights([false, false, true, false, false], tripAlbumLayout(390, 1)), [104, 190, 104]);
  assert.deepEqual(albumRowPhotoHeights([false, false], tripAlbumLayout(390, 1.4)), [99, 99]);
});

test('하늘 ㄱ→ㄴ→ㄷ 돌려 쓰기와 그리기 값', () => {
  assert.deepEqual(skyIndexes([true, false, false, true, false, false]), [null, 0, 1, null, 2, 3]);
  assert.deepEqual([0, 1, 2, 3].map((i) => skyCropFor(i).key), ['a', 'b', 'c', 'a']);
  assert.deepEqual(skyCropFrame(skyCropFor(1), 100), { height: 200, top: -60 });
  assert.deepEqual(skyCropFrame(skyCropFor(0), 100), { height: 100, top: -0 });
});

test('모임 칸 대표 사진: 최근 여행에 없으면 그 앞 여행 것', () => {
  const p = (id) => ({ id, uri: `file:${id}`, addedAt: 'x' });
  const trips = [
    { dateRange: '2026. 1. 1. - 2026. 1. 2.', photos: [p('old')] },
    { dateRange: '2026. 9. 1. - 2026. 9. 2.', photos: [p('a'), p('b')], coverPhotoId: 'b' },
    { dateRange: '2026. 10. 1. - 2026. 10. 2.', photos: [] },
  ];
  assert.equal(groupAlbumCover(trips)?.id, 'b');
  assert.equal(groupAlbumCover(trips, new Set(['file:a', 'file:b']))?.id, 'old');
  assert.equal(groupAlbumCover([{ dateRange: '?', photos: [] }]), undefined);
});
