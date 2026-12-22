import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { FONT_LOAD_TIMEOUT_MS, PLEX_FAMILY, plexFontStyle, plexWeight } from '../src/theme/fonts.ts';

// 261222_52 B안 글꼴: IBM Plex Sans KR 300·400·500·600만, 굵은 값은 600으로, Android 가짜 굵기 막기(fontWeight normal)
test('font weights map to the four bundled Plex weights', () => {
  assert.deepEqual(Object.keys(PLEX_FAMILY).sort(), ['300', '400', '500', '600']);
  assert.equal(plexWeight(undefined), '400');
  assert.equal(plexWeight('normal'), '400');
  assert.equal(plexWeight('100'), '300');
  assert.equal(plexWeight('300'), '300');
  assert.equal(plexWeight('400'), '400');
  assert.equal(plexWeight(500), '500');
  assert.equal(plexWeight('600'), '600');
  assert.equal(plexWeight('700'), '600');
  assert.equal(plexWeight('800'), '600');
  assert.equal(plexWeight('bold'), '600');
  assert.deepEqual(plexFontStyle('800'), { fontFamily: 'IBMPlexSansKR-SemiBold', fontWeight: 'normal' });
});

test('font loading has a timeout fallback and only the four weight files are bundled, with the OFL license', () => {
  assert.ok(FONT_LOAD_TIMEOUT_MS > 0 && FONT_LOAD_TIMEOUT_MS <= 5000);
  const src = readFileSync(new URL('../src/theme/AppFonts.tsx', import.meta.url), 'utf8');
  const files = [...src.matchAll(/require\('([^']+\.ttf)'\)/g)].map((m) => m[1]);
  assert.equal(files.length, 4);
  assert.ok(!/from '@expo-google-fonts\/ibm-plex-sans-kr'/.test(src), 'package index would bundle every weight');
  assert.ok(existsSync(new URL('../assets/fonts/OFL.txt', import.meta.url)));
});
