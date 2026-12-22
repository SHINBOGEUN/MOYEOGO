// 작업지시 261222_41: react-native-svg 15.16은 stopColor의 rgba 알파를 버린다(검게 칠해짐).
// 반투명 Stop은 svgStop()으로 불투명색 + stopOpacity로 나눠야 한다.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { svgStop } from '../src/theme/color.ts';

test('svgStop splits rgba alpha into stopOpacity', () => {
  assert.deepEqual(svgStop('rgba(5,30,38,0.45)'), { stopColor: 'rgb(5,30,38)', stopOpacity: 0.45 });
  assert.deepEqual(svgStop('rgba(0, 20, 26, 0)'), { stopColor: 'rgb(0,20,26)', stopOpacity: 0 });
});

test('svgStop multiplies extra opacity and accepts hex', () => {
  assert.deepEqual(svgStop('#FFFFFF', 0.55), { stopColor: 'rgb(255,255,255)', stopOpacity: 0.55 });
  const half = svgStop('rgba(10,20,30,0.5)', 0.5);
  assert.equal(half.stopColor, 'rgb(10,20,30)');
  assert.ok(Math.abs(half.stopOpacity - 0.25) < 1e-9);
});

function tsxFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return path.endsWith('.tsx') ? [path] : [];
  });
}

test('no Stop passes stopColor directly (use {...svgStop(color)})', () => {
  const files = [...tsxFiles('src'), 'App.tsx'];
  const offenders = files.filter((file) => /stopColor\s*=/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(offenders, []);
});
