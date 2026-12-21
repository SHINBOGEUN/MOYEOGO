import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDevMapPocPhotos, DEV_MAP_POC_SAMPLE_PLACES } from '../src/domain/devMapPocSamples.ts';

const real = [{ key: 'r1', uri: 'file://a.jpg', latitude: 37.5, longitude: 127, title: 'T', description: 'D', count: 3 }];

test('real geotagged photos are used as-is', () => {
  assert.equal(buildDevMapPocPhotos(real, ['file://x.jpg'], 'asset://f.png'), real);
});

test('without real photos, sample places cycle through trip photos', () => {
  const out = buildDevMapPocPhotos([], ['file://x.jpg', '', 'file://y.jpg'], 'asset://f.png');
  assert.equal(out.length, DEV_MAP_POC_SAMPLE_PLACES.length);
  assert.deepEqual(out.map((p) => p.uri), ['file://x.jpg', 'file://y.jpg', 'file://x.jpg', 'file://y.jpg']);
  assert.ok(out.every((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude)));
  assert.equal(new Set(out.map((p) => p.key)).size, out.length);
});

test('without any photo, the bundled fallback is used; without fallback, empty', () => {
  assert.ok(buildDevMapPocPhotos([], [], 'asset://f.png').every((p) => p.uri === 'asset://f.png'));
  assert.deepEqual(buildDevMapPocPhotos([], []), []);
});
