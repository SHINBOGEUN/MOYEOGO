import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveGlassSurface } from '../src/domain/glassSurface.ts';

// 글래스 v3 구성안 §2: solid는 항상 판, chrome·photo는 흐림 → 불투명 대체(flat). 줄이기·Android<31·대상 없음 → flat
const base = {
  kind: 'chrome',
  reduced: false,
  platform: 'android',
  apiLevel: 34,
  blurEnabled: true,
  blurTargetReady: true,
};
const resolve = (patch) => resolveGlassSurface({ ...base, ...patch });

test('solid is always a solid panel (reduced or not, any platform)', () => {
  for (const platform of ['android', 'ios', 'web']) {
    for (const reduced of [true, false]) {
      assert.equal(resolve({ kind: 'solid', platform, reduced }), 'solid');
      assert.equal(resolve({ kind: 'solid', platform, reduced, apiLevel: 26, blurEnabled: false, blurTargetReady: false }), 'solid');
    }
  }
});

test('reduced (app setting or iOS reduce transparency) gives flat for chrome and photo', () => {
  for (const kind of ['chrome', 'photo']) {
    for (const platform of ['android', 'ios']) {
      assert.equal(resolve({ kind, platform, reduced: true }), 'flat');
    }
  }
});

test('blur on Android 12+ with target and on iOS without target', () => {
  for (const kind of ['chrome', 'photo']) {
    assert.equal(resolve({ kind }), 'blur');
    assert.equal(resolve({ kind, apiLevel: 31 }), 'blur');
    assert.equal(resolve({ kind, platform: 'ios', apiLevel: 0, blurTargetReady: false }), 'blur');
  }
});

test('Android 11 or lower, missing target, blur switched off or unknown platform → flat', () => {
  for (const kind of ['chrome', 'photo']) {
    assert.equal(resolve({ kind, apiLevel: 30 }), 'flat');
    assert.equal(resolve({ kind, blurTargetReady: false }), 'flat');
    assert.equal(resolve({ kind, blurEnabled: false }), 'flat');
    assert.equal(resolve({ kind, platform: 'ios', blurEnabled: false }), 'flat');
    assert.equal(resolve({ kind, platform: 'web' }), 'flat');
  }
});

test('exhaustive: result is never empty and follows the kind', () => {
  const bools = [true, false];
  let count = 0;
  for (const kind of ['chrome', 'photo', 'solid']) {
    for (const platform of ['android', 'ios', 'web']) {
      for (const apiLevel of [0, 29, 30, 31, 35]) {
        for (const reduced of bools) for (const blurEnabled of bools) for (const blurTargetReady of bools) {
          const input = { kind, platform, apiLevel, reduced, blurEnabled, blurTargetReady };
          const out = resolveGlassSurface(input);
          count += 1;
          assert.ok(['blur', 'flat', 'solid'].includes(out), JSON.stringify(input));
          if (kind === 'solid') assert.equal(out, 'solid');
          else assert.notEqual(out, 'solid');
          if (reduced && kind !== 'solid') assert.equal(out, 'flat');
          if (out === 'blur') {
            assert.ok(blurEnabled && !reduced);
            if (platform === 'android') assert.ok(apiLevel >= 31 && blurTargetReady);
            else assert.equal(platform, 'ios');
          }
        }
      }
    }
  }
  assert.equal(count, 3 * 3 * 5 * 8);
});
