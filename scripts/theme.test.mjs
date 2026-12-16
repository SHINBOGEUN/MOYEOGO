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

// ---- 글래스 v4c: 사진 배경 위 투명 유리 + 글자 후광 (gen_v4c.py checks() 이식) ----
// 표지 5장을 화면에 채워 15px 흐린 뒤 가장 어두운·밝은 픽셀 (gen_v4.bg_extremes(15) 결과)
const BG_V4_EXTREMES = [[57, 63, 77, 1], [231, 226, 222, 1]];
const HALO_A = 0.70; // 획 바로 옆 실효 덮임 (겹친 그림자 2겹 근사)
const rgbOf = (c) => parse(c.replace(/^rgb\(/, 'rgba(')).slice(0, 3);

function v4cPairs(t) {
  const rows = [];
  const pair = (label, fg, bases) => {
    const halo = rgbOf(lum(fg) < 0.3 ? t.haloLight : t.haloDark);
    rows.push({
      label,
      body: Math.min(...bases.map((b) => ratio(fg, b))),
      halo: Math.min(...bases.map((b) => ratio(fg, over([...halo, HALO_A], b)))),
    });
  };
  const spec = parse(t.buttonSpecular)[3];
  const base = BG_V4_EXTREMES.map((x) => over(t.veil, x));
  const card = base.map((x) => over(t.glass, x));
  const cardS = [...card.map((c) => over(t.sheen, c)), ...card];
  const row = cardS.map((c) => over(t.rowGlass, c));
  pair('판 본문 ink', t.ink, cardS);
  pair('판 보조 glassMuted', t.glassMuted, cardS);
  pair('행 제목·금액', t.ink, row);
  pair('행 보조', t.glassMuted, row);
  pair('진행 칩', t.glassChipProgressText, row.map((r) => over(t.glassChipProgress, r)));
  pair('완료 칩', t.glassChipDoneText, row.map((r) => over(t.glassChipDone, r)));
  pair('대기 칩', t.glassChipWaitText, row.map((r) => over(t.glassChipWait, r)));
  for (const [where, unders] of [['맨 사진 위', base], ['판 위', card]]) {
    const withSpec = (fill) => {
      const layer = unders.map((u) => over(fill, u));
      return [...layer, ...layer.map((p) => over([255, 255, 255, spec * 0.3], p))]; // 글자 윗줄에 걸리는 반사광 꼬리
    };
    pair(`주 버튼 글자 · ${where}`, t.onPrimaryGlass, withSpec(t.primaryGlass));
    pair(`보조 버튼 글자 · ${where}`, t.onSecondaryGlass, withSpec(t.secondaryGlass));
  }
  const tab = base.map((x) => over(t.glass, x));
  pair('탭 글자', t.glassMuted, tab);
  pair('고른 탭', t.glassTabOn, tab.map((x) => over(t.glassTabSelected, x)));
  return rows;
}

test('v4c contrast (halo model) matches v4시안/contrast_v4c.md for C·A, and B passes 4.5', () => {
  // [채움만, 후광 포함] — contrast_v4c.md 순서
  const expected = {
    C: [[3.21, 10.18], [2.23, 7.08], [4.04, 10.68], [2.81, 7.43], [5.54, 6.93], [5.55, 7.03], [5.31, 6.51], [1.71, 7.99], [2.62, 9.77], [1.65, 7.87], [4.04, 10.68], [2.23, 7.08], [3.34, 6.09]],
    A: [[3.11, 12.04], [2.56, 9.91], [2.89, 11.74], [2.38, 9.66], [2.61, 11.19], [2.77, 11.53], [2.63, 11.20], [2.04, 11.01], [2.11, 11.14], [2.71, 12.30], [3.05, 12.80], [3.06, 10.47], [2.47, 10.22]],
  };
  for (const id of ['C', 'A']) {
    const rows = v4cPairs(themes[id]);
    assert.equal(rows.length, expected[id].length);
    rows.forEach((row, i) => {
      assert.ok(Math.abs(round2(row.body) - expected[id][i][0]) <= 0.011, `${id} ${row.label} body ${row.body.toFixed(2)} vs ${expected[id][i][0]}`);
      assert.ok(Math.abs(round2(row.halo) - expected[id][i][1]) <= 0.011, `${id} ${row.label} halo ${row.halo.toFixed(2)} vs ${expected[id][i][1]}`);
    });
  }
  for (const id of THEME_ORDER) {
    for (const row of v4cPairs(themes[id])) assert.ok(row.halo >= 4.5, `${id} ${row.label}: ${row.halo.toFixed(2)} < 4.5`);
  }
});

test('v4c fallbacks: flat panels (blur unavailable) are readable without halo', () => {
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
