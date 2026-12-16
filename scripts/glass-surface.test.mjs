import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveGlassSurface } from '../src/domain/glassSurface.ts';

// 글래스 v4c 구성안 §2·§10: panel·strong = 흐림 → 진한 대체(flat), row·field = 채움만(tint), 줄이기 = v3 불투명 판(solid).
const base = {
  kind: 'panel',
  reduced: false,
  platform: 'android',
  apiLevel: 34,
  blurEnabled: true,
  blurTargetReady: true,
};
const resolve = (patch) => resolveGlassSurface({ ...base, ...patch });
const BLURRED = ['panel', 'strong'];

test('reduced: panel·strong·row·field → opaque v3 panel', () => {
  for (const platform of ['android', 'ios']) {
    for (const kind of ['panel', 'strong', 'row', 'field']) assert.equal(resolve({ kind, platform, reduced: true }), 'solid');
  }
});

test('row and field never blur (fill only), on every platform', () => {
  for (const kind of ['row', 'field']) {
    for (const platform of ['android', 'ios', 'web']) {
      assert.equal(resolve({ kind, platform }), 'tint');
      assert.equal(resolve({ kind, platform, apiLevel: 26, blurTargetReady: false, blurEnabled: false }), 'tint');
    }
  }
});

test('blur on Android 12+ with target and on iOS without target', () => {
  for (const kind of BLURRED) {
    assert.equal(resolve({ kind }), 'blur');
    assert.equal(resolve({ kind, apiLevel: 31 }), 'blur');
    assert.equal(resolve({ kind, platform: 'ios', apiLevel: 0, blurTargetReady: false }), 'blur');
  }
});

test('Android 11 or lower, missing target, blur switched off or unknown platform → flat', () => {
  for (const kind of BLURRED) {
    assert.equal(resolve({ kind, apiLevel: 30 }), 'flat');
    assert.equal(resolve({ kind, blurTargetReady: false }), 'flat');
    assert.equal(resolve({ kind, blurEnabled: false }), 'flat');
    assert.equal(resolve({ kind, platform: 'ios', blurEnabled: false }), 'flat');
    assert.equal(resolve({ kind, platform: 'web' }), 'flat');
  }
});

test('exhaustive: result is never empty and follows the kind', () => {
  const bools = [true, false];
  const kinds = ['panel', 'strong', 'row', 'field'];
  let count = 0;
  for (const kind of kinds) {
    for (const platform of ['android', 'ios', 'web']) {
      for (const apiLevel of [0, 29, 30, 31, 35]) {
        for (const reduced of bools) for (const blurEnabled of bools) for (const blurTargetReady of bools) {
          const input = { kind, platform, apiLevel, reduced, blurEnabled, blurTargetReady };
          const out = resolveGlassSurface(input);
          count += 1;
          assert.ok(['blur', 'flat', 'tint', 'solid'].includes(out), JSON.stringify(input));
          if (reduced) assert.equal(out, 'solid');
          if (!reduced && (kind === 'row' || kind === 'field')) assert.equal(out, 'tint');
          if (out === 'blur') {
            assert.ok(BLURRED.includes(kind));
            assert.ok(blurEnabled && !reduced);
            if (platform === 'android') assert.ok(apiLevel >= 31 && blurTargetReady);
            else assert.equal(platform, 'ios');
          }
        }
      }
    }
  }
  assert.equal(count, kinds.length * 3 * 5 * 8);
});
