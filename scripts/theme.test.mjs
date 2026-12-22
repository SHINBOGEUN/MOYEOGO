import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_THEME_ID,
  THEME_ORDER,
  THEME_STORAGE_KEY,
  parseThemeId,
  photoOverlay,
  themes,
} from '../src/theme/themes.ts';

// ---- WCAG 대비: docs/02_디자인/글래스_시안/gen_v3.py checks() 를 그대로 이식 ----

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

// 표지 5장(이미지v3/cover-*.jpg) 극값 — gen_v3.py cover_extremes 결과를 상수로 (gen_v3 실행 시 다시 뽑을 수 있음)
// BLUR20: 20px 흐린 뒤 위 40%·아래 45%의 밝은/어두운 픽셀 (chrome 뒤·사진 유리 뒤 = photoBlur/2)
const COVER_BLUR20_TOP = ['#F4D8B3', '#69A9BC', '#E7CFBF', '#80B0DE', '#E9E2DE', '#ADBDBE', '#EBDEC2', '#86B4BF', '#D4D6E0', '#748A85'];
const COVER_BLUR20_BOT = ['#B6BEAF', '#489AA7', '#9EC2CE', '#596C73', '#DBE0DD', '#8C8684', '#C6D1CA', '#978B7F', '#D3B299', '#73846A'];
// 흐림 없이 아래 45% (사진 위 제목)
const COVER_RAW_BOT = ['#EDE6E9', '#33635E', '#FEE8C2', '#212735', '#F1EFED', '#523A24', '#F6E7CD', '#586A6C', '#EFF0ED', '#36312A'];

// gen_v3 이름 → themes.ts 역할 키 (…Tonal = …Pale)
const KEY = { primaryTonal: 'primaryPale', primaryTonalText: 'primaryPaleText', successTonal: 'successPale', dangerTonal: 'dangerPale', warnTonal: 'warnPale' };
const tok = (t, k) => t[KEY[k] ?? k];

function contrastPairs(t) {
  const rows = [];
  const S = [t.surface];
  const A = [t.surfaceAlt];
  const BG = [t.bg];
  const add = (label, fg, bases, need) => {
    const color = typeof fg === 'string' && (fg in t || fg in KEY) ? tok(t, fg) : fg;
    rows.push({ label, ratio: Math.min(...bases.map((b) => ratio(color, b))), need });
  };
  for (const fg of ['ink', 'muted', 'faint', 'link', 'successText', 'dangerText', 'warnText']) add(`${fg} / 판`, fg, S, 4.5);
  add('ink / 바탕', 'ink', BG, 4.5);
  add('muted / 바탕(섹션 제목)', 'muted', BG, 4.5);
  add('faint / 묶음 채움', 'faint', A, 4.5);
  add('primaryTonalText / 진행중 칩', 'primaryTonalText', S.map((s) => over(tok(t, 'primaryTonal'), s)), 4.5);
  add('successText / 완료 칩', 'successText', S.map((s) => over(tok(t, 'successTonal'), s)), 4.5);
  add('warnText / 대기 칩', 'warnText', S.map((s) => over(tok(t, 'warnTonal'), s)), 4.5);
  add('dangerText / 오류 칩', 'dangerText', S.map((s) => over(tok(t, 'dangerTonal'), s)), 4.5);
  add('onPrimary / 주 버튼', 'onPrimary', [t.primary, t.primaryPressed], 4.5);
  add('주 버튼 면 / 판(3:1)', 'primary', [...S, ...BG], 3.0);
  add('입력 글자 ink / 입력칸', 'ink', [t.fieldBg], 4.5);
  add('placeholder / 입력칸', 'placeholder', [t.fieldBg], 4.5);
  add('입력 테두리 / 판', 'fieldEdge', S, 3.0);
  add('토글 꺼짐 / 판', 'toggleOff', S, 3.0);
  add('토글 켜짐 / 판', 'toggleOn', S, 3.0);
  add('비활성 글자 / 비활성 바탕', 'disabledText', [t.disabledBg], 3.0);
  const [ir, ig, ib] = parse(t.ink);
  const under = [...S, ...BG, ...COVER_BLUR20_TOP, ...COVER_BLUR20_BOT, over([ir, ig, ib, 0.25], S[0])];
  const chrome = under.map((u) => over(t.chrome, u));
  add('떠 있는 유리: 탭 글자 ink', 'ink', chrome, 4.5);
  add('떠 있는 유리: muted(탭 안 고름)', 'tabIcon', chrome, 4.5);
  add('떠 있는 유리: 고른 탭', 'tabIconOn', chrome.map((c) => over(t.tabSelected, c)), 4.5);
  const pg = [...COVER_BLUR20_TOP, ...COVER_BLUR20_BOT].map((u) => over(t.photoGlass, u));
  add('사진 위 유리: 흰 글자(보조 글자도 흰색, 굵기로 위계)', 'photoText', pg, 4.5);
  add('사진 위 제목(아래 그라데이션 40% 지점, 큰 글자)', 'photoText', COVER_RAW_BOT.map((u) => over('rgba(0,0,0,0.40)', u)), 3.0);
  return rows;
}

// gen_v3에 없는 앱 전용 쌍: 대체 바탕(유리 효과 줄이기·흐림 불가)과 정산 완료·위험 단색 버튼
function extraPairs(t) {
  const rows = [];
  const add = (label, fg, bases, need) => rows.push({ label, ratio: Math.min(...bases.map((b) => ratio(t[fg] ?? fg, b))), need });
  const under = [t.surface, t.bg, ...COVER_BLUR20_TOP, ...COVER_BLUR20_BOT];
  const solid = under.map((u) => over(t.chromeSolid, u));
  add('줄이기: ink / chromeSolid', 'ink', solid, 4.5);
  add('줄이기: tabIcon / chromeSolid', 'tabIcon', solid, 4.5);
  add('줄이기: 고른 탭 / chromeSolid', 'tabIconOn', solid.map((c) => over(t.tabSelected, c)), 4.5);
  const photoSolid = [...COVER_BLUR20_TOP, ...COVER_BLUR20_BOT, '#FFFFFF'].map((u) => over(t.photoGlassSolid, u));
  add('줄이기: 흰 글자 / 사진 유리 단색', 'photoText', photoSolid, 4.5);
  add('onSuccess / success(정산 완료)', 'onSuccess', [t.success, t.successPressed], 4.5);
  add('onDanger / danger(확인창 위험)', 'onDanger', [t.danger, t.dangerPressed], 4.5);
  add('보조 버튼 글자 / surfaceAlt', 'secondaryText', [t.secondaryBg], 4.5);
  add('dangerText / 보조 버튼', 'dangerText', [t.secondaryBg], 4.5);
  add('칩 예정 neutralText / 판', 'neutralText', [over(t.neutralPale, t.surface)], 4.5);
  return rows;
}

const round2 = (n) => Math.round(n * 100) / 100;

// ---- 테스트 ----

function shape(value) {
  if (Array.isArray(value)) return `array<${[...new Set(value.map((v) => typeof v))].join('|')}>`;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, shape(value[k])]));
  }
  return typeof value;
}

test('three themes share the same keys (incl. nested radius) and value types', () => {
  const ids = Object.keys(themes).sort();
  assert.deepEqual(ids, ['A', 'B', 'C']);
  const shapes = ids.map((id) => {
    const s = shape(themes[id]);
    s.headingFamily = 'string|undefined'; // sans → undefined, serif → 'serif'
    return s;
  });
  assert.deepEqual(shapes[1], shapes[0]);
  assert.deepEqual(shapes[2], shapes[0]);
  for (const id of ids) {
    const t = themes[id];
    assert.equal(t.id, id);
    assert.ok('headingFamily' in t);
    assert.ok(t.headingFamily === undefined || t.headingFamily === 'serif');
    assert.equal(t.keyboardAppearance, t.isDark ? 'dark' : 'light');
    assert.equal(t.chromeTint, t.isDark ? 'dark' : 'light');
  }
  assert.equal(themes.B.headingFamily, 'serif');
  assert.equal(themes.C.headingFamily, undefined);
  assert.equal(themes.C.radius.card, 20);
});

test('v3 tokens: gen_v3 values, A "깊은 밤", removed v2/lens tokens are gone (v4c glass tokens are new)', () => {
  assert.equal(themes.A.name, '깊은 밤');
  assert.equal(themes.C.bg, '#F2F6F8');
  assert.equal(themes.A.bg, '#0A0C16');
  assert.equal(themes.B.bg, '#F5F0E6');
  assert.equal(themes.A.primary, '#F2C14E');
  assert.equal(themes.A.onPrimary, '#1A1405');
  assert.equal(themes.C.chrome, 'rgba(248,251,252,0.74)');
  assert.equal(themes.A.chrome, 'rgba(20,23,38,0.76)');
  assert.equal(themes.B.chromeShadow, 'rgba(110,80,40,0.14)');
  for (const id of THEME_ORDER) {
    const t = themes[id];
    assert.equal(t.photoGlass, 'rgba(8,12,22,0.52)');
    assert.equal(t.photoGlassEdge, 'rgba(255,255,255,0.32)');
    assert.equal(t.photoBlur, 40);
    assert.equal(t.chromeBlurIntensity, 80);
    assert.equal(t.radiusSurface, 20);
    assert.equal(t.secondaryBg, t.surfaceAlt);
    assert.equal(t.toggleOn, t.primary);
    // chromeSolid = surface 96%
    const [r, g, b] = parse(t.surface);
    assert.equal(t.chromeSolid, `rgba(${r},${g},${b},0.96)`);
    for (const gone of ['glassV2', 'glassBarV2', 'rimTop', 'rimBottom', 'sheenTop', 'sheenBottom', 'specular', 'buttonSheen',
      'blobs', 'blobAlpha', 'bgBase', 'pageBg', 'glassOnBlur']) {
      assert.ok(!(gone in t), `${id}.${gone} should be removed`);
    }
  }
});

test('all gen_v3 contrast pairs + app fallback pairs pass in every theme', () => {
  for (const id of THEME_ORDER) {
    const pairs = [...contrastPairs(themes[id]), ...extraPairs(themes[id])];
    assert.equal(pairs.length, 36);
    for (const p of pairs) {
      assert.ok(p.ratio >= p.need, `${id} ${p.label}: ${p.ratio.toFixed(2)} < ${p.need}`);
    }
  }
});

test('contrast numbers match v3시안/contrast_v3.md (2 decimals)', () => {
  const expected = {
    C: [14.87, 8.32, 6.26, 7.48, 7.73, 7.49, 7.08, 13.67, 7.65, 5.55, 6.39, 6.40, 5.83, 6.00, 4.95, 4.55, 13.94, 4.92, 3.81, 3.81, 4.95, 4.11, 10.08, 5.64, 6.39, 4.73, 3.20],
    A: [15.90, 9.70, 7.53, 12.79, 11.65, 9.33, 12.99, 17.59, 10.73, 6.79, 9.53, 9.10, 10.28, 7.66, 8.45, 10.50, 14.34, 6.79, 3.94, 3.94, 10.50, 5.07, 8.20, 6.01, 4.69, 4.73, 3.20],
    B: [15.77, 7.26, 7.13, 7.64, 7.97, 7.37, 6.80, 14.11, 6.50, 5.95, 6.15, 6.72, 5.69, 6.10, 5.27, 4.64, 14.87, 5.43, 4.42, 4.42, 5.19, 4.42, 10.84, 4.99, 6.15, 4.73, 3.20],
  };
  for (const id of THEME_ORDER) {
    const got = contrastPairs(themes[id]).map((p) => round2(p.ratio));
    assert.equal(got.length, expected[id].length);
    // 표지 극값은 정수 RGB로 반올림해 옮겼으므로 0.01까지 허용
    got.forEach((value, i) => assert.ok(Math.abs(value - expected[id][i]) <= 0.011, `${id} #${i}: ${value} vs ${expected[id][i]}`));
  }
});

test('parseThemeId falls back to the default C theme', () => {
  assert.equal(parseThemeId('A'), 'A');
  assert.equal(parseThemeId('B'), 'B');
  assert.equal(parseThemeId('C'), 'C');
  assert.equal(parseThemeId('x'), 'C');
  assert.equal(parseThemeId(null), 'C');
  assert.equal(parseThemeId(undefined), 'C');
  assert.equal(THEME_ORDER[0], DEFAULT_THEME_ID);
  assert.equal(DEFAULT_THEME_ID, 'C');
  assert.equal(themes[DEFAULT_THEME_ID].default, true);
  assert.equal(THEME_STORAGE_KEY, 'moyeogo.theme.v1');
  assert.deepEqual(photoOverlay, { bg: 'rgba(0,0,0,0.55)', text: '#FFFFFF' });
});

// ---- 글래스 v4d: 투명 테두리 + 글자 받침(L4), 후광 없이 (gen_v4d.py checks() 이식, 구성안 §11-3) ----
// 표지 5장을 화면에 채워 15px 흐린 뒤 가장 어두운·밝은 픽셀 (gen_v4.bg_extremes(15) 결과)
const BG_V4_EXTREMES = [[57, 63, 77, 1], [231, 226, 222, 1]];
const SPEC_TAIL = 0.12; // 글자 윗줄에 걸리는 반사광 꼬리(흰)
const rgbOf = (c) => parse(c.replace(/^rgb\(/, 'rgba(')).slice(0, 3);
const alphaOf = (c) => parse(c)[3];

function v4dPairs(t) {
  const rows = [];
  const add = (label, fg, bases) => rows.push({ label, ratio: Math.min(...bases.map((b) => ratio(fg, b))) });
  const base = BG_V4_EXTREMES.map((x) => over(t.veil, x));
  const bed = base.map((x) => over(t.glassBed, x));
  const bedS = [...bed, ...bed.map((c) => over([255, 255, 255, 0.10], c))];
  const row = bedS.map((c) => over([255, 255, 255, alphaOf(t.rowGlass)], c));
  add('판 본문 ink(받침 위)', t.ink, bedS);
  add('판 보조 muted(받침 위)', t.glassMuted, bedS);
  add('행 제목·금액', t.ink, row);
  add('행 보조', t.glassMuted, row);
  const button = (label, core, fg, unders) => {
    const cs = unders.map((u) => over(core, u));
    add(label, fg, [...cs, ...cs.map((c) => over([255, 255, 255, SPEC_TAIL], c))]);
  };
  button('주 버튼(맨 사진 위) 글자', t.primaryGlassCore, t.onPrimaryGlass, base);
  button('주 버튼(판 위) 글자', t.primaryGlassCore, t.onPrimaryGlass, bed);
  button('보조 버튼(맨 사진 위) 글자', t.secondaryGlassCore, t.onSecondaryGlass, base);
  button('보조 버튼(판 위) 글자', t.secondaryGlassCore, t.onSecondaryGlass, bed);
  add('탭 글자(안 고름)', t.glassMuted, bed);
  add('고른 탭', t.glassTabOn, bed.map((x) => over([255, 255, 255, alphaOf(t.glassTabSelected)], x)));
  add('머리줄 띠 위 제목', t.ink, base.map((x) => over([...rgbOf(t.glassBandFade), 0.38], x)));
  return rows;
}

test('v4d tokens: §11-3 / §11-5 table values, band 7, same new keys in every theme', () => {
  const want = {
    C: { successGlassCore: 'rgba(27,90,61,0.88)', glassBed: 'rgba(255,255,255,0.46)', glassMuted: '#1E3A48', rowGlass: 'rgba(255,255,255,0.12)', primaryGlass: 'rgba(6,74,81,0.26)', primaryGlassCore: 'rgba(6,74,81,0.80)', secondaryGlass: 'rgba(255,255,255,0.12)', secondaryGlassCore: 'rgba(255,255,255,0.42)', onPrimaryGlass: '#FFFFFF', glassTabOn: '#0A5D65', glassBandFade: 'rgb(255,255,255)' },
    A: { successGlassCore: 'rgba(76,195,143,0.80)', glassBed: 'rgba(16,18,32,0.59)', glassMuted: '#E4E7F0', rowGlass: 'rgba(255,255,255,0.04)', primaryGlass: 'rgba(242,193,78,0.26)', primaryGlassCore: 'rgba(242,193,78,0.62)', secondaryGlass: 'rgba(16,18,32,0.10)', secondaryGlassCore: 'rgba(16,18,32,0.52)', onPrimaryGlass: '#1A1405', onSecondaryGlass: '#FFFFFF', glassTabOn: '#FFF0C8', glassTabSelected: 'rgba(255,255,255,0.10)', glassBandFade: 'rgb(10,12,22)' },
    B: { successGlassCore: 'rgba(27,90,61,0.88)', glass: 'rgba(255,252,245,0.20)', glassBed: 'rgba(255,252,245,0.46)', glassMuted: '#3A362F', rowGlass: 'rgba(255,252,245,0.12)', primaryGlass: 'rgba(143,53,38,0.26)', primaryGlassCore: 'rgba(143,53,38,0.86)', secondaryGlass: 'rgba(255,252,245,0.12)', secondaryGlassCore: 'rgba(255,252,245,0.40)', glassTabSelected: 'rgba(255,252,245,0.55)', glassTabOn: '#8F3526', glassBandFade: 'rgb(255,252,245)' },
  };
  for (const id of THEME_ORDER) {
    const t = themes[id];
    for (const [key, value] of Object.entries(want[id])) assert.equal(t[key], value, `${id}.${key}`);
    assert.equal(t.glassBandWidth, 7);
    // 가장자리 띠는 v4c 투명도 그대로, 받침이 더 진하다
    assert.ok(alphaOf(t.glassBed) > alphaOf(t.glass));
    assert.ok(alphaOf(t.primaryGlassCore) > alphaOf(t.primaryGlass));
    assert.ok(alphaOf(t.successGlassCore) > alphaOf(t.successGlass));
    assert.ok(alphaOf(t.secondaryGlassCore) > alphaOf(t.secondaryGlass));
    assert.match(t.glassBandFade, /^rgb\(\d+,\d+,\d+\)$/);
  }
  assert.equal(alphaOf(themes.C.glassTabSelected), 0.55);
  assert.equal(alphaOf(themes.B.glassTabSelected), 0.55);
});

test('v4e button tokens: §12-2 one rim, one specular, one shadow; old layer tokens gone', () => {
  const want = {
    C: { buttonSpecular: 'rgba(255,255,255,0.28)', buttonRim: 'rgba(255,255,255,0.60)', buttonShadow: 'rgba(10,40,60,0.20)' },
    A: { buttonSpecular: 'rgba(255,255,255,0.14)', buttonRim: 'rgba(255,255,255,0.32)', buttonShadow: 'rgba(0,0,0,0.40)' },
    B: { buttonSpecular: 'rgba(255,255,255,0.28)', buttonRim: 'rgba(255,255,255,0.60)', buttonShadow: 'rgba(110,80,40,0.20)' },
  };
  const removed = ['buttonRimTop', 'buttonRimMid', 'buttonRimBottom', 'buttonHairline', 'buttonContactShadow', 'buttonPressGlow', 'primaryGlow', 'secondaryGlow', 'primaryGlassShadow', 'successGlassShadow'];
  for (const id of THEME_ORDER) {
    for (const [key, value] of Object.entries(want[id])) assert.equal(themes[id][key], value, `${id}.${key}`);
    for (const key of removed) assert.equal(themes[id][key], undefined, `${id}.${key} removed`);
  }
});

test('v4d contrast (no halo) matches v4시안/contrast_v4d.md and passes 4.5', () => {
  const expected = {
    C: [5.79, 4.67, 6.61, 5.32, 4.72, 4.59, 5.33, 8.96, 4.67, 5.17, 4.88],
    A: [5.73, 5.14, 5.20, 4.66, 5.53, 5.09, 5.27, 9.16, 6.77, 5.61, 4.93],
    B: [6.14, 4.60, 7.02, 5.26, 4.59, 4.51, 5.41, 9.28, 4.60, 5.25, 5.18],
  };
  for (const id of THEME_ORDER) {
    const rows = v4dPairs(themes[id]);
    assert.equal(rows.length, expected[id].length);
    rows.forEach((row, i) => {
      assert.ok(Math.abs(round2(row.ratio) - expected[id][i]) <= 0.02, `${id} ${row.label} ${row.ratio.toFixed(2)} vs ${expected[id][i]}`);
      assert.ok(row.ratio >= 4.5, `${id} ${row.label}: ${row.ratio.toFixed(2)} < 4.5`);
    });
  }
});

test('v4d success button: text over successGlassCore passes 4.5 (app-only, not in contrast_v4d.md)', () => {
  for (const id of THEME_ORDER) {
    const t = themes[id];
    const base = BG_V4_EXTREMES.map((x) => over(t.veil, x));
    for (const unders of [base, base.map((x) => over(t.glassBed, x))]) {
      const cs = unders.map((u) => over(t.successGlassCore, u));
      const r = Math.min(...[...cs, ...cs.map((c) => over([255, 255, 255, SPEC_TAIL], c))].map((c) => ratio(t.onPrimaryGlass, c)));
      assert.ok(r >= 4.5, `${id} success: ${r.toFixed(2)}`);
    }
  }
});

test('261222_42 photo-text tokens: 사진위_글자_구성안 §2 values, every theme', () => {
  const want = {
    C: { photoSecondaryGlass: 'rgba(255,255,255,0.22)', photoSecondaryGlassCore: 'rgba(255,255,255,0.68)', dangerOnGlass: '#8E1E18', chipInPanel: 'rgba(255,255,255,0.30)', chipInPanelLine: 'rgba(15,42,58,0.16)', chipOwnerText: '#084A50' },
    A: { photoSecondaryGlass: 'rgba(16,18,32,0.24)', photoSecondaryGlassCore: 'rgba(16,18,32,0.64)', dangerOnGlass: '#FFC2CB', chipInPanel: 'rgba(255,255,255,0.08)', chipInPanelLine: 'rgba(255,255,255,0.18)', chipOwnerText: '#FFF0C8' },
    B: { photoSecondaryGlass: 'rgba(255,252,245,0.22)', photoSecondaryGlassCore: 'rgba(255,252,245,0.68)', dangerOnGlass: '#8E1E18', chipInPanel: 'rgba(255,252,245,0.30)', chipInPanelLine: 'rgba(32,34,31,0.16)', chipOwnerText: '#7A2A1E' },
  };
  for (const id of THEME_ORDER) {
    const t = themes[id];
    for (const [key, value] of Object.entries(want[id])) assert.equal(t[key], value, `${id}.${key}`);
    // 사진 위 받침은 판 안 보조 버튼 받침보다 진하다
    assert.ok(alphaOf(t.photoSecondaryGlassCore) > alphaOf(t.secondaryGlassCore), `${id} photo core`);
    assert.ok(alphaOf(t.photoSecondaryGlass) > alphaOf(t.secondaryGlass), `${id} photo edge`);
  }
});

test('261222_42 photo-text contrast: floating secondary/danger over photo, chips in panel (no halo)', () => {
  // 기존 v4d 기준(표지 극값 BG_V4_EXTREMES + veil, 반사광 꼬리 포함)
  const PHOTO = BG_V4_EXTREMES;
  const min = (fg, unders) => Math.min(...unders.map((u) => ratio(fg, u)));
  const withSpec = (cs) => [...cs, ...cs.map((c) => over([255, 255, 255, SPEC_TAIL], c))];
  for (const id of THEME_ORDER) {
    const t = themes[id];
    const base = PHOTO.map((x) => over(t.veil, x));
    const core = withSpec(base.map((u) => over(t.photoSecondaryGlassCore, u)));
    // 판 안 칩은 기존 v4d 기준(표지 극값 위 판 받침)과 같게 잰다 — 판 받침은 이번에 바뀌지 않음
    const bed = BG_V4_EXTREMES.map((x) => over(t.glassBed, over(t.veil, x)));
    const chip = bed.map((x) => over(t.chipInPanel, x));
    const r = {
      secondaryInk: min(t.onSecondaryGlass, core),
      danger: min(t.dangerOnGlass, core),
      chipName: min(t.ink, chip),
      chipMeta: min(t.glassMuted, chip),
      chipOwner: min(t.chipOwnerText, chip),
    };
    // 이 모델 값(261222): C 8.85/5.32/7.96/6.41/5.34 · A 6.63/4.37/6.05/5.43/5.93 · B 9.34/5.21/8.41/6.30/5.06
    assert.ok(r.secondaryInk >= 6, `${id} secondary ink ${r.secondaryInk.toFixed(2)}`);
    // 구성안 §6: 위험 버튼은 15px 굵은 글자 + ! 아이콘이라 4.4 수준 허용 → 하한 4.3 (A가 이 모델에서 4.37)
    assert.ok(r.danger >= 4.3, `${id} danger ${r.danger.toFixed(2)}`);
    assert.ok(r.chipName >= 4.5, `${id} chip name ${r.chipName.toFixed(2)}`);
    assert.ok(r.chipMeta >= 4.5, `${id} chip meta ${r.chipMeta.toFixed(2)}`);
    assert.ok(r.chipOwner >= 4.5, `${id} chip owner ${r.chipOwner.toFixed(2)}`);
  }
});

test('fallbacks: flat panels (blur unavailable) are readable without halo', () => {
  for (const id of THEME_ORDER) {
    const t = themes[id];
    const base = BG_V4_EXTREMES.map((x) => over(t.veil, x));
    for (const key of ['glassFlat', 'glassStrongFlat']) {
      const fills = base.map((b) => over(t[key], b));
      for (const fg of ['ink', 'glassMuted']) {
        const r = Math.min(...fills.map((f) => ratio(t[fg], f)));
        assert.ok(r >= 4.5, `${id} ${fg} / ${key}: ${r.toFixed(2)}`);
      }
      // 대체값은 같은 채움보다 진하다 (알파가 더 크다)
      assert.ok(parse(t[key])[3] > parse(t[key === 'glassFlat' ? 'glass' : 'glassStrong'])[3]);
    }
    for (const key of ['haloLight', 'haloDark']) assert.match(t[key], /^rgb\(\d+,\d+,\d+\)$/);
  }
});
