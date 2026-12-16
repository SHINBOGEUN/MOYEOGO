import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_THEME_ID,
  THEME_ORDER,
  THEME_STORAGE_KEY,
  parseThemeId,
  photoOverlay,
  themes,
  lens,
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

// 실제 배경 그림(이미지v2/bg-*.jpg, 108×234로 줄여 잰) 가장 어두운·밝은 픽셀 — contrast.py real_extremes 결과를 상수로.
// head = 위 머리 띠(위 22%). 대비는 휘도만으로 정해지므로 극값 두 점이 전 픽셀 최악값과 같다(글자 휘도가 범위 밖일 때).
const BG_PIXELS = {
  A: { full: ['#161230', '#9B5D4E'], head: ['#161230', '#6A4A7B'] },
  B: { full: ['#D28F7E', '#FEFDF9'], head: ['#DDD4C1', '#FEFDF9'] },
  C: { full: ['#E19384', '#F9FDFF'], head: ['#88C8F2', '#F9FDFF'] },
};

function contrastPairs(t) {
  const mid = t.bgBase[1];
  const real = BG_PIXELS[t.id];
  const bg = [
    ...t.bgBase.map(parse),
    ...t.blobs.map(parse).map((b) => over([b[0], b[1], b[2], t.blobAlpha], mid)),
    ...real.full.map(parse),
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
  // v2 리퀴드 글래스: 더 투명한 카드 + 위쪽 광택까지 겹친 최악값, 색 유리 버튼(글자 줄 = 광택 절반)
  const [sr, sg, sb, sa] = parse(t.buttonSheen);
  const halfSheen = [sr, sg, sb, sa * 0.5];
  const cardV2Base = bg.map((b) => over(t.glassV2, b));
  const cardV2 = [...cardV2Base, ...cardV2Base.map((c) => over(t.sheenTop, c))];
  const btnP = [...cardV2.map((c) => over(halfSheen, over(t.primaryGlass, c))), ...cardV2.map((c) => over(t.primaryGlass, c))];
  const btnS = [...cardV2.map((c) => over(halfSheen, over(t.successGlass, c))), ...cardV2.map((c) => over(t.successGlass, c))];
  const btnSec = cardV2.map((c) => over(t.secondaryGlass, c));
  return [
    ['실제 배경 그림: ink / 전 영역', 'ink', real.full.map(parse), 4.5],
    ['실제 배경 그림: muted / 위 머리 띠', 'muted', real.head.map(parse), 4.5],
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
    ['v2 본문 ink / 카드(광택 포함)', 'ink', cardV2, 4.5], ['v2 보조 muted / 카드(광택 포함)', 'muted', cardV2, 4.5],
    ['v2 메타 faint / 카드(광택 포함)', 'faint', cardV2, 4.5], ['v2 링크 / 카드(광택 포함)', 'link', cardV2, 4.5],
    ['v2 칩 진행중 / 카드', 'primaryPaleText', on('primaryPale', cardV2), 4.5], ['v2 칩 정산완료 / 카드', 'successText', on('successPale', cardV2), 4.5],
    ['v2 칩 정산대기 / 카드', 'warnText', on('warnPale', cardV2), 4.5],
    ['v2 onPrimary / 색 유리 버튼(글자 줄 광택)', 'onPrimary', btnP, 4.5], ['v2 onSuccess / 정산 유리 버튼', 'onSuccess', btnS, 4.5],
    ['v2 보조 유리 버튼 글자', 'secondaryText', btnSec, 4.5], ['v2 색 유리 버튼 면 / 카드', 'primaryGlass', cardV2, 3.0],
    ['v2 맨 배경 위 ink(큰 글자)', 'ink', bg, 3.0],
    ['v2 비활성 탭(지도) disabledText / 탭 렌즈', 'disabledText', cardBlur, 3.0],
    ['v2 유리 효과 줄이기: muted / glassStrong', 'muted', strong, 4.5],
    ['비활성 재전송 링크 ink(얇은 굵기) / 맨 배경(실제 그림 포함)', 'ink', bg, 3.0],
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

const V2_KEYS = ['glassV2', 'glassBarV2', 'rimTop', 'rimBottom', 'sheenTop', 'sheenBottom', 'specular',
  'primaryGlass', 'buttonSheen', 'secondaryGlass', 'successGlass', 'shadowDeep', 'shadowContact'];

test('liquid glass v2: 13 tokens in every theme as rgba strings, A faint/warnText updated, lens constants', () => {
  for (const id of THEME_ORDER) {
    for (const key of V2_KEYS) {
      assert.equal(typeof themes[id][key], 'string', `${id}.${key}`);
      assert.match(themes[id][key], /^rgba\(/, `${id}.${key}`);
    }
  }
  assert.equal(themes.C.glassV2, 'rgba(255,255,255,0.52)');
  assert.equal(themes.A.primaryGlass, 'rgba(255,138,102,0.92)');
  assert.equal(themes.B.shadowContact, 'rgba(110,80,40,0.10)');
  assert.equal(themes.A.faint, '#C0B7D6');
  // 이미지 v2 실제 배경 픽셀에 맞춘 토큰 5개 (261216_11)
  assert.equal(themes.C.faint, '#3F5A68');
  assert.equal(themes.C.link, '#085E67');
  assert.equal(themes.B.faint, '#5D564B');
  for (const k of ['fieldEdge', 'secondaryEdge', 'toggleOff']) assert.equal(themes.B[k], '#7E7668');
  assert.equal(themes.A.warnText, '#FFDDB0');
  assert.deepEqual(lens, { ior: 1.3, edge: 12, blur: 5, highlight: 0.55, inner: 0.10, maxScale: 2 });
});

test('all 60 contrast pairs (incl. v2 + real background pixels) pass in every theme (worst case over background extremes)', () => {
  for (const id of THEME_ORDER) {
    const pairs = contrastPairs(themes[id]);
    assert.equal(pairs.length, 60);
    for (const p of pairs) {
      assert.ok(p.ratio >= p.need, `${id} ${p.label}: ${p.ratio.toFixed(2)} < ${p.need}`);
    }
  }
});

test('contrast numbers match contrast_result.md (2 decimals)', () => {
  const pick = (id, label) => round2(contrastPairs(themes[id]).find((p) => p.label === label).ratio);
  assert.equal(pick('C', '실제 배경 그림: ink / 전 영역'), 6.16);
  assert.equal(pick('A', '실제 배경 그림: muted / 위 머리 띠'), 4.7);
  assert.equal(pick('B', '실제 배경 그림: ink / 전 영역'), 6.08);
  assert.equal(pick('C', '본문 ink / 카드'), 11.64);
  assert.equal(pick('C', '보조 muted / 카드'), 6.52);
  // 비밀번호 재설정 '다시 받기' 비활성 링크 (맨 배경 위, 261216_이미지v2_구현점검)
  const resend = '비활성 재전송 링크 ink(얇은 굵기) / 맨 배경(실제 그림 포함)';
  assert.equal(pick('A', resend), 3.96);
  assert.equal(pick('B', resend), 6.08);
  assert.equal(pick('C', resend), 6.16);
  assert.equal(pick('C', '제목 ink / 맨 배경(큰 글자)'), 6.16);
  assert.equal(pick('C', 'placeholder / 입력칸'), 5);
  assert.equal(pick('C', '보조버튼 글자 / 보조버튼'), 14.11);
  assert.equal(pick('C', '탭 선택 링 / 탭바'), 4.28);
  assert.equal(pick('C', '흰 글자 / 사진 위 검정55%(흰 사진)'), 4.76);
  assert.equal(pick('A', '본문 ink / 카드'), 10.91);
  assert.equal(pick('A', 'onPrimary / primary'), 7.51);
  assert.equal(pick('B', '본문 ink / 카드'), 12.31);
  assert.equal(pick('B', 'onPrimary / primary'), 5.27);
  assert.equal(pick('C', 'v2 메타 faint / 카드(광택 포함)'), 4.9);
  assert.equal(pick('C', 'v2 onPrimary / 색 유리 버튼(글자 줄 광택)'), 4.83);
  assert.equal(pick('A', 'v2 칩 진행중 / 카드'), 4.53);
  assert.equal(pick('A', 'v2 비활성 탭(지도) disabledText / 탭 렌즈'), 3.91);
  assert.equal(pick('B', 'v2 onPrimary / 색 유리 버튼(글자 줄 광택)'), 5);
  assert.equal(pick('B', 'v2 유리 효과 줄이기: muted / glassStrong'), 6.4);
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
