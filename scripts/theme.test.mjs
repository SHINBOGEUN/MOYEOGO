import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_THEME_ID,
  DEFAULT_THEME_MODE,
  LEGACY_THEME_MAP,
  THEME_MODE_ORDER,
  THEME_ORDER,
  THEME_STORAGE_KEY,
  migrateStoredThemeMode,
  parseThemeId,
  parseThemeMode,
  photoCardThemes,
  photoChromeTheme,
  photoOverlay,
  PHOTO_CHROME_TEXT,
  PHOTO_TOP_SHADE,
  resolveThemeId,
  themes,
} from '../src/theme/themes.ts';

// 261222_52 B안 테마 낮·노을·밤. 옛 C·A·B 유리 값(gen_v3·v4d 대비표) 시험은 B안으로 값이 바뀌어 이 파일로 대체했다.
// ---- WCAG 대비 ----

function parse(c) {
  if (Array.isArray(c)) return c;
  const s = c.trim();
  if (s.startsWith('#')) {
    const h = s.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1.0];
  }
  const [r, g, b, a = 1] = s.match(/[\d.]+/g).map(Number);
  return [r, g, b, a];
}

function over(top, under) {
  const [r, g, b, a] = parse(top);
  const [R, G, B] = parse(under);
  return [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1.0];
}

function lum(c) {
  const [r, g, b] = parse(c);
  const ch = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function ratio(fg, bg) {
  const a = lum(fg);
  const b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const alphaOf = (c) => parse(c)[3];
const min = (fg, bases) => Math.min(...bases.map((b) => ratio(fg, b)));

function shape(value) {
  if (Array.isArray(value)) return `array<${[...new Set(value.map((v) => typeof v))].join('|')}>`;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape(value[k])]));
  }
  return typeof value;
}

test('three B themes (day, dusk, night) share the same keys and value types', () => {
  const ids = Object.keys(themes).sort();
  assert.deepEqual(ids, ['day', 'dusk', 'night']);
  const shapes = ids.map((id) => {
    const s = shape(themes[id]);
    s.headingFamily = 'undefined';
    return s;
  });
  assert.deepEqual(shapes[1], shapes[0]);
  assert.deepEqual(shapes[2], shapes[0]);
  for (const id of ids) {
    const t = themes[id];
    assert.equal(t.id, id);
    assert.equal(t.headingFamily, undefined);
    assert.equal(t.keyboardAppearance, t.isDark ? 'dark' : 'light');
    assert.equal(t.statusBar, t.isDark ? 'light' : 'dark');
    assert.equal(t.bgGradient.colors.length, t.bgGradient.locations.length);
    assert.ok(t.bgGradient.colors.length >= 2);
  }
  assert.deepEqual(THEME_ORDER, ['day', 'dusk', 'night']);
});

test('B tokens follow B안_규격.md §1-1·1-2 (night, day, dusk)', () => {
  const want = {
    day: { bg: '#E3EBEA', selected: '#FFFFFF', surface: '#F3F7F6', surfaceAlt: '#C9DDE5', line: '#C5D5D8', ink: '#12303D', muted: '#3D5B67', faint: '#466069', amount: '#0C5570', primary: '#F1BA58', primaryPressed: '#E2A740', onPrimary: '#1B2A30', danger: '#9A2F24', success: '#1D5C45', warnText: '#6B4708', fieldEdge: '#607B86', disabledBg: '#CCD8DB', disabledText: '#5B727C', skeleton: '#CDDCE1', knob: '#FFFFFF', scrim: 'rgba(18,48,61,0.44)', headingWeight: '400' },
    dusk: { bg: '#BFC7D7', selected: '#F3F3F1', surface: '#ECEAE6', surfaceAlt: '#B0B8CB', line: '#A6AFC3', ink: '#232A3D', muted: '#434A5B', faint: '#454C5E', amount: '#2F3F74', primary: '#E0A243', primaryPressed: '#CF8F2F', onPrimary: '#241F1C', danger: '#84261F', success: '#1C4C3A', warnText: '#5A3A08', fieldEdge: '#646D84', disabledBg: '#B3BAC9', disabledText: '#4F5769', skeleton: '#B6BFD0', knob: '#FFFFFF', scrim: 'rgba(35,42,61,0.48)', headingWeight: '400' },
    night: { bg: '#122028', selected: '#283C46', surface: '#1B2C35', surfaceAlt: '#1F3039', line: '#2A3E48', ink: '#F0EBE0', muted: '#A3B3B8', faint: '#94A6AC', amount: '#EEBF7C', primary: '#EEBF7C', primaryPressed: '#DCAB64', onPrimary: '#1A2023', danger: '#F2A594', success: '#A3CFB5', warnText: '#ECCB8F', fieldEdge: '#6F858E', disabledBg: '#24353E', disabledText: '#8397A0', skeleton: '#1D2F39', knob: '#122028', scrim: 'rgba(5,11,15,0.64)', headingWeight: '300' },
  };
  for (const [id, values] of Object.entries(want)) {
    for (const [key, value] of Object.entries(values)) assert.equal(themes[id][key], value, `${id}.${key}`);
  }
  assert.deepEqual(themes.day.bgGradient, { colors: ['#C9DDE6', '#D9E6EA', '#E3EBEA'], locations: [0, 0.45, 0.88] });
  assert.deepEqual(themes.dusk.bgGradient, { colors: ['#E9D7B0', '#DCD3C1', '#C9CDD3', '#BFC7D7'], locations: [0, 0.34, 0.6, 0.9] });
  assert.deepEqual(themes.night.bgGradient.colors, ['#122028', '#122028']);
  for (const id of THEME_ORDER) {
    const t = themes[id];
    // 같은 값 묶음(규격 1-1 표의 한 줄)
    for (const key of ['link', 'accentTeal', 'tabIconOn', 'focusEdge', 'glassTabOn', 'toggleOn', 'accent']) assert.equal(t[key], t.amount, `${id}.${key}`);
    assert.equal(t.secondaryText, t.ink);
    assert.equal(t.neutralText, t.muted);
    assert.equal(t.tabIcon, t.faint);
    assert.equal(t.placeholder, t.faint);
    assert.equal(t.secondaryBg, t.surfaceAlt);
    assert.equal(t.glassTabSelected, t.selected);
    assert.equal(t.dangerText, t.danger);
    assert.equal(t.successText, t.success);
    assert.equal(t.toggleOff, t.fieldEdge);
    // 채운 초록·빨강 버튼 없음: success·danger 버튼 자리는 긴 버튼·글자 버튼 값
    assert.equal(t.successPressed, t.primaryPressed);
    assert.equal(t.onSuccess, t.onPrimary);
    assert.equal(t.dangerPressed, t.dangerPale);
    assert.equal(t.onDanger, t.danger);
    // 유리 없음: 판 = 투명, 시트 = surface, 탭바·머리줄 띠 = bg, 테두리·광택·그림자·후광 = 투명
    assert.equal(t.glassBlurIntensity, 0);
    assert.equal(t.glassBandWidth, 0);
    for (const key of ['veil', 'glass', 'glassBed', 'glassFlat', 'rowGlass', 'fieldGlass', 'rimA', 'rimB', 'rimEnd', 'sheen', 'buttonSpecular', 'buttonRim', 'buttonShadow', 'tabSelected', 'chromeShadow', 'haloLight', 'haloDark', 'primaryPale']) assert.equal(alphaOf(t[key]), 0, `${id}.${key}`);
    assert.equal(t.glassStrong, t.surface);
    assert.equal(t.glassStrongFlat, t.surface);
    assert.equal(t.chrome, t.bg);
    assert.equal(t.chromeSolid, t.bg);
    assert.equal(t.photoText, '#F0EBE0');
  }
});

test('B contrast: text 4.5+ on both ends of the background gradient and on sheets, UI parts 3+', () => {
  for (const id of THEME_ORDER) {
    const t = themes[id];
    const page = [...t.bgGradient.colors, t.bg];
    const plain = [...page, t.surface];
    const rows = [
      ['ink / 바탕·시트', min(t.ink, plain), 4.5],
      ['muted / 바탕·시트', min(t.muted, plain), 4.5],
      ['faint / 바탕·시트', min(t.faint, plain), 4.5],
      ['accent / 바탕·시트', min(t.amount, plain), 4.5],
      ['ink / 눌림(soft)·고름(selected)', min(t.ink, [t.surfaceAlt, t.selected]), 4.5],
      ['긴 버튼 글자 / primary·눌림', min(t.onPrimary, [t.primary, t.primaryPressed]), 4.5],
      ['못 쓰는 버튼 글자 / disabledBg (비활성은 WCAG 예외, 3 이상)', min(t.disabledText, [t.disabledBg]), 3],
      ['danger 글자 / 바탕·시트·오류 띠', min(t.danger, [...plain, t.dangerPale]), 4.5],
      ['success 글자 / 바탕·완료 띠', min(t.success, [...plain, t.successPale]), 4.5],
      ['warnText / 바탕·확인 띠', min(t.warnText, [...plain, t.warnPale]), 4.5],
      ['토스트 bg 글자 / ink 바탕', ratio(t.bg, t.ink), 4.5],
      ['탭 글자 / 탭 막대', min(t.tabIcon, [t.chrome]), 4.5],
      ['지금 탭 / 탭 막대', min(t.tabIconOn, [t.chrome]), 4.5],
      ['입력 테두리 / 바탕', min(t.fieldEdge, plain), 3],
      ['스위치 꺼짐·켜짐 / 바탕', min(t.toggleOff, plain), 3],
      ['스위치 켜짐 / 바탕', min(t.toggleOn, plain), 3],
      ['긴 버튼 면 / 바탕(3:1 대신 글자 대비로 구분) — 손잡이 / 켜짐', ratio(t.knob, t.toggleOn), 3],
    ];
    for (const [label, r, need] of rows) assert.ok(r >= need, `${id} ${label}: ${r.toFixed(2)} < ${need}`);
  }
});

test('photo header (261223_56): shade .60 → .55 → 0, header text and icons #FFFFFF in all three themes', () => {
  assert.deepEqual([...PHOTO_TOP_SHADE.colors], ['rgba(0,0,0,0.6)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0)']);
  assert.equal(PHOTO_CHROME_TEXT, '#FFFFFF');
  for (const id of THEME_ORDER) {
    const chrome = photoChromeTheme(themes[id]);
    assert.equal(chrome.ink, '#FFFFFF', id);
    assert.equal(chrome.onSecondaryGlass, '#FFFFFF', id);
    assert.equal(chrome.statusBar, 'light', id);
  }
});

test('login (photo card) themes are the chosen B theme itself (B안 규격 8-15: no white-on-photo card)', () => {
  for (const id of THEME_ORDER) assert.equal(photoCardThemes[id], themes[id]);
  assert.deepEqual(photoOverlay, { bg: 'rgba(0,0,0,0.55)', text: '#FFFFFF' });
});

test('theme mode: system (default) follows the phone, light → day, dark → night', () => {
  assert.equal(DEFAULT_THEME_MODE, 'system');
  assert.deepEqual(THEME_MODE_ORDER, ['system', 'day', 'dusk', 'night']);
  assert.equal(THEME_STORAGE_KEY, 'moyeogo.theme.v1');
  assert.equal(resolveThemeId('system', 'light'), 'day');
  assert.equal(resolveThemeId('system', 'dark'), 'night');
  assert.equal(resolveThemeId('system', null), 'day');
  assert.equal(resolveThemeId('system', undefined), 'day');
  assert.equal(resolveThemeId('dusk', 'dark'), 'dusk');
  assert.equal(resolveThemeId('day', 'dark'), 'day');
  assert.equal(resolveThemeId('night', 'light'), 'night');
  assert.equal(DEFAULT_THEME_ID, 'day');
});

test('stored old theme ids migrate without errors (C → system, A → night, B → day)', () => {
  assert.deepEqual(LEGACY_THEME_MAP, { C: 'system', A: 'night', B: 'day' });
  assert.deepEqual(migrateStoredThemeMode('C'), { mode: 'system', rewrite: true });
  assert.deepEqual(migrateStoredThemeMode('A'), { mode: 'night', rewrite: true });
  assert.deepEqual(migrateStoredThemeMode('B'), { mode: 'day', rewrite: true });
  for (const mode of ['system', 'day', 'dusk', 'night']) assert.deepEqual(migrateStoredThemeMode(mode), { mode, rewrite: false });
  assert.deepEqual(migrateStoredThemeMode(null), { mode: 'system', rewrite: false });
  assert.deepEqual(migrateStoredThemeMode(undefined), { mode: 'system', rewrite: false });
  assert.deepEqual(migrateStoredThemeMode('x'), { mode: 'system', rewrite: true });
  assert.deepEqual(migrateStoredThemeMode(''), { mode: 'system', rewrite: true });
  assert.deepEqual(migrateStoredThemeMode('constructor'), { mode: 'system', rewrite: true });
  assert.equal(parseThemeMode(42), 'system');
  assert.equal(parseThemeId('A'), 'night');
  assert.equal(parseThemeId('B'), 'day');
  assert.equal(parseThemeId('C'), 'day');
  assert.equal(parseThemeId('dusk'), 'dusk');
});
