import assert from 'node:assert/strict';
import test from 'node:test';
import { isLargeFontScale, LARGE_FONT_SCALE } from '../src/domain/fontScale.ts';
import { friendAlbumLayout, tripAlbumLayout } from '../src/domain/tabAlbum.ts';
import { heroPhotoHeight } from '../src/domain/groupDetailView.ts';

// 261224_65 M3: 안드로이드 fontScale 1.3은 float(1.2999…)로 들어온다
test('글자 1.3배 문턱은 float 오차를 허용한다', () => {
  const androidScale = Math.fround(1.3);
  assert.ok(androidScale < 1.3);
  assert.ok(isLargeFontScale(androidScale));
  assert.ok(isLargeFontScale(1.3));
  assert.ok(isLargeFontScale(2));
  assert.ok(!isLargeFontScale(1.15));
  assert.ok(!isLargeFontScale(1));
  assert.ok(LARGE_FONT_SCALE > 1.15 && LARGE_FONT_SCALE < 1.3);
});

test('앨범·모임 사진 높이도 float 1.3에서 큰 글자 배치를 켠다', () => {
  const s = Math.fround(1.3);
  assert.equal(tripAlbumLayout(390, s).list, true);
  assert.equal(friendAlbumLayout(390, s).columns, 2);
  assert.equal(heroPhotoHeight(900, false, s), heroPhotoHeight(900, false, 1.3));
});
