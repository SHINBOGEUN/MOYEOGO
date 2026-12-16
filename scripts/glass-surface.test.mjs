import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveGlassSurface } from '../src/domain/glassSurface.ts';

// 구성안 §3b 표: reduced → flat / 렌즈 준비 안 됨 → 흐림 / API<31·대상 없음·흐림 꺼짐 → 그림 / 렌즈+API<31 → 그림
const base = {
  requested: 'lens',
  reduced: false,
  platform: 'android',
  apiLevel: 34,
  blurEnabled: true,
  lensEnabled: true,
  lensReady: true,
  blurTargetReady: true,
};
const resolve = (patch) => resolveGlassSurface({ ...base, ...patch });

test('reduced (app setting or iOS reduce transparency) always gives flat', () => {
  for (const requested of ['lens', 'blur', 'paint']) {
    for (const platform of ['android', 'ios']) {
      assert.equal(resolve({ requested, platform, reduced: true }), 'flat');
      assert.equal(resolve({ requested, platform, reduced: true, apiLevel: 29, blurEnabled: false, lensReady: false }), 'flat');
    }
  }
});

test('lens when ready on Android 12+ and iOS', () => {
  assert.equal(resolve({}), 'lens');
  assert.equal(resolve({ apiLevel: 31 }), 'lens');
  assert.equal(resolve({ platform: 'ios', apiLevel: 0, blurTargetReady: false }), 'lens');
});

test('lens not ready (shader failed / no background / redrawing / size mismatch) falls to blur, then paint', () => {
  assert.equal(resolve({ lensReady: false }), 'blur');
  assert.equal(resolve({ lensEnabled: false }), 'blur');
  assert.equal(resolve({ lensReady: false, platform: 'ios', blurTargetReady: false }), 'blur');
  assert.equal(resolve({ lensReady: false, blurTargetReady: false }), 'paint');
  assert.equal(resolve({ lensReady: false, blurEnabled: false }), 'paint');
});

test('lens on Android 11 or lower is paint (never blur, never lens)', () => {
  assert.equal(resolve({ apiLevel: 30 }), 'paint');
  assert.equal(resolve({ apiLevel: 30, lensReady: false }), 'paint');
  assert.equal(resolve({ apiLevel: 26, lensEnabled: false }), 'paint');
});

test('blur request: Android 12+ with target, iOS without target; otherwise paint', () => {
  assert.equal(resolve({ requested: 'blur' }), 'blur');
  assert.equal(resolve({ requested: 'blur', platform: 'ios', blurTargetReady: false }), 'blur');
  assert.equal(resolve({ requested: 'blur', apiLevel: 30 }), 'paint');
  assert.equal(resolve({ requested: 'blur', blurTargetReady: false }), 'paint');
  assert.equal(resolve({ requested: 'blur', blurEnabled: false }), 'paint');
  assert.equal(resolve({ requested: 'blur', platform: 'ios', blurEnabled: false }), 'paint');
  // 렌즈 상태는 흐림 요청에 영향 없음
  assert.equal(resolve({ requested: 'blur', lensReady: false, lensEnabled: false }), 'blur');
});

test('paint request stays paint; unknown platforms never blur or lens', () => {
  assert.equal(resolve({ requested: 'paint' }), 'paint');
  assert.equal(resolve({ requested: 'paint', platform: 'ios' }), 'paint');
  assert.equal(resolve({ platform: 'web' }), 'paint');
  assert.equal(resolve({ requested: 'blur', platform: 'web' }), 'paint');
});

test('exhaustive: result is always one of the four non-empty surfaces and never climbs above the request', () => {
  const rank = { lens: 3, blur: 2, paint: 1, flat: 0 };
  const bools = [true, false];
  let count = 0;
  for (const requested of ['lens', 'blur', 'paint']) {
    for (const platform of ['android', 'ios', 'web']) {
      for (const apiLevel of [0, 29, 30, 31, 35]) {
        for (const reduced of bools) for (const blurEnabled of bools) for (const lensEnabled of bools)
          for (const lensReady of bools) for (const blurTargetReady of bools) {
            const input = { requested, platform, apiLevel, reduced, blurEnabled, lensEnabled, lensReady, blurTargetReady };
            const out = resolveGlassSurface(input);
            count += 1;
            assert.ok(['lens', 'blur', 'paint', 'flat'].includes(out), JSON.stringify(input));
            assert.ok(rank[out] <= rank[requested], `climbed: ${JSON.stringify(input)} → ${out}`);
            if (reduced) assert.equal(out, 'flat');
            else assert.notEqual(out, 'flat');
            if (out === 'lens') assert.ok(lensEnabled && lensReady && (platform === 'ios' || apiLevel >= 31));
            if (out === 'blur') {
              assert.ok(blurEnabled);
              if (platform === 'android') assert.ok(apiLevel >= 31 && blurTargetReady);
              else assert.equal(platform, 'ios');
            }
            if (platform === 'android' && apiLevel < 31 && !reduced) assert.equal(out, 'paint');
          }
      }
    }
  }
  assert.equal(count, 3 * 3 * 5 * 32);
});
