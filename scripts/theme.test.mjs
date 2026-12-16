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

// ---- WCAG 대비: docs/02_디자인/글래스_시안/contrast.py 를 그대로 이식 ----

function parse(c) {
  if (Array.isArray(c)) return c;
  const s = c.trim();
  if (s.startsWith('#')) {
    const h = s.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1.0];
  }
  const [r, g, b, a] = s.match(/[\d.]+/g).map(Number);
  return [r, g, b, a];
}

function over(top, under) {
  const [r, g, b, a] = parse(top);
  const [R, G, B] = parse(under);
  return [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a), 1.0];
}

function lum([r, g, b]) {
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

function worst(fg, bgs) {
  return Math.min(...bgs.map((b) => ratio(parse(fg)[3] < 1 ? over(fg, b) : parse(fg), b)));
}

function contrastPairs(t) {
  const mid = t.bgBase[1];
  const bg = [
    ...t.bgBase.map(parse),
    ...t.blobs.map(parse).map((b) => over([b[0], b[1], b[2], t.blobAlpha], mid)),
  ];
  const card = bg.map((b) => over(t.glass, b));
  const cardBlur = bg.map((b) => over(t.glassOnBlur, b));
  const strong = bg.map((b) => over(t.glassStrong, b));
  const field = card.map((c) => over(t.fieldBg, c));
  const solid = (c) => [parse(c)];
  const mapTiles = ['#FFFFFF', '#F2EFE9', '#AADAFF', '#C8E6C9'].map(parse);
  const mapCard = mapTiles.map((m) => over(t.glassStrong, m));
  const photoScrim = [over('rgba(0,0,0,0.55)', '#FFFFFF'), over('rgba(0,0,0,0.55)', '#FFF3D6')];
  const on = (tok, base) => base.map((c) => over(t[tok], c));
  return [
    ['본문 ink / 카드', 'ink', card, 4.5], ['보조 muted / 카드', 'muted', card, 4.5], ['메타 faint / 카드', 'faint', card, 4.5],
    ['링크 link / 카드', 'link', card, 4.5],
    ['본문 ink / 흐림 카드(최악)', 'ink', cardBlur, 4.5], ['보조 muted / 흐림 카드(최악)', 'muted', cardBlur, 4.5],
    ['보조 muted / 모달·탭', 'muted', strong, 4.5], ['제목 ink / 맨 배경(큰 글자)', 'ink', bg, 3.0],
    ['입력 글자 ink / 입력칸', 'ink', field, 4.5], ['placeholder / 입력칸', 'placeholder', field, 4.5],
    ['입력 테두리 fieldEdge / 카드', 'fieldEdge', card, 3.0], ['보조버튼 테두리 / 카드', 'secondaryEdge', card, 3.0],
    ['onPrimary / primary', 'onPrimary', solid(t.primary), 4.5], ['onPrimary / 눌림', 'onPrimary', solid(t.primaryPressed), 4.5],
    ['onSuccess / success(정산 완료)', 'onSuccess', solid(t.success), 4.5], ['onDanger / danger', 'onDanger', solid(t.danger), 4.5],
    ['보조버튼 글자 / 보조버튼', 'secondaryText', on('secondaryBg', card), 4.5],
    ['비활성 글자 / 비활성 바탕', 'disabledText', on('disabledBg', card), 3.0],
    ['오류 글자 dangerText / 카드', 'dangerText', card, 4.5],
    ['칩 진행중', 'primaryPaleText', on('primaryPale', card), 4.5], ['칩 정산완료', 'successText', on('successPale', card), 4.5],
    ['칩 정산대기', 'warnText', on('warnPale', card), 4.5], ['칩 예정', 'neutralText', on('neutralPale', card), 4.5],
    ['탭 아이콘 navIcon / 탭바', 'navIcon', strong, 3.0], ['탭 선택 링 / 탭바', 'navSelectedRing', strong, 3.0],
    ['토글 켜짐 / 카드', 'toggleOn', card, 3.0], ['토글 꺼짐 트랙 / 카드', 'toggleOff', card, 3.0],
    ['primary 버튼 면 / 카드', 'primary', card, 3.0],
    ['링크 link / 흐림 카드(최악)', 'link', cardBlur, 4.5], ['메타 faint / 흐림 카드(최악)', 'faint', cardBlur, 4.5],
    ['오류 dangerText / 흐림 카드(최악)', 'dangerText', cardBlur, 4.5], ['successText / 흐림 카드(최악)', 'successText', cardBlur, 4.5],
    ['링크 link / 모달·탭', 'link', strong, 4.5], ['오류 dangerText / 모달·탭', 'dangerText', strong, 4.5],
    ['successText / 모달·탭', 'successText', strong, 4.5], ['메타 faint / 모달·탭', 'faint', strong, 4.5],
    ['칩 진행중 / 흐림 카드', 'primaryPaleText', on('primaryPale', cardBlur), 4.5],
    ['내 송금 줄 ink / primaryPale', 'ink', on('primaryPale', card), 4.5],
    ['ink / 지도 위 카드(밝은 지도)', 'ink', mapCard, 4.5], ['muted / 지도 위 카드(밝은 지도)', 'muted', mapCard, 4.5],
    ['링크 / 지도 위 카드', 'link', mapCard, 4.5],
    ['흰 글자 / 사진 위 검정55%(흰 사진)', '#FFFFFF', photoScrim, 4.5],
    ['onDanger / danger 눌림', 'onDanger', solid(t.dangerPressed), 4.5],
  ].map(([label, tok, bases, need]) => ({ label, ratio: worst(t[tok] ?? tok, bases), need }));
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
    assert.equal(t.bgBase.length, 3);
    assert.equal(t.blobs.length, 4);
    assert.equal(t.keyboardAppearance, t.isDark ? 'dark' : 'light');
  }
  assert.equal(themes.A.keyboardAppearance, 'dark');
  assert.equal(themes.B.headingFamily, 'serif');
  assert.equal(themes.C.headingFamily, undefined);
  assert.deepEqual(themes.C.radius, { card: 22, photo: 26, nav: 26, row: 18, field: 14, button: 16 });
});

test('all 43 contrast pairs pass in every theme (worst case over background extremes)', () => {
  for (const id of THEME_ORDER) {
    const pairs = contrastPairs(themes[id]);
    assert.equal(pairs.length, 43);
    for (const p of pairs) {
      assert.ok(p.ratio >= p.need, `${id} ${p.label}: ${p.ratio.toFixed(2)} < ${p.need}`);
    }
  }
});

test('contrast numbers match contrast_result.md (2 decimals)', () => {
  const pick = (id, label) => round2(contrastPairs(themes[id]).find((p) => p.label === label).ratio);
  assert.equal(pick('C', '본문 ink / 카드'), 12.14);
  assert.equal(pick('C', '보조 muted / 카드'), 6.8);
  assert.equal(pick('C', '제목 ink / 맨 배경(큰 글자)'), 7.22);
  assert.equal(pick('C', 'placeholder / 입력칸'), 5.04);
  assert.equal(pick('C', '보조버튼 글자 / 보조버튼'), 14.23);
  assert.equal(pick('C', '탭 선택 링 / 탭바'), 4.39);
  assert.equal(pick('C', '흰 글자 / 사진 위 검정55%(흰 사진)'), 4.76);
  assert.equal(pick('A', '본문 ink / 카드'), 10.91);
  assert.equal(pick('A', 'onPrimary / primary'), 7.51);
  assert.equal(pick('B', '본문 ink / 카드'), 13.73);
  assert.equal(pick('B', 'onPrimary / primary'), 5.27);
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
