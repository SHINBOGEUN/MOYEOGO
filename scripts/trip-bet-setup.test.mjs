// 261225_66b 준비 화면 문구·배치 (구성안 261225_내기입구_시안 §3)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  BET_GAME_DESC,
  BET_SETUP_DESC,
  BET_SETUP_TITLE,
  BET_START_LABEL,
  betCardArtRoom,
  betStartSummary,
} from '../src/domain/tripBetText.ts';

const RACE_ART = 112;
const MONEY = /돈|판돈|당첨|상금|베팅|내기/;

test('준비 화면 제목·설명·카드 설명·시작 버튼 문구', () => {
  assert.equal(BET_SETUP_TITLE, '누가 쏠까?');
  assert.equal(BET_SETUP_DESC, '커피나 점심 살 사람을 게임으로 뽑아요');
  assert.deepEqual(BET_GAME_DESC, { roulette: '멈춘 칸의 사람이 사요', race: '꼴찌가 사요', ladder: '한 명씩 내려가요', draw: '한 장씩 열어 봐요' });
  assert.deepEqual(BET_START_LABEL, { roulette: '룰렛 돌리기', race: '달리기 시작', ladder: '사다리 타기', draw: '제비 뽑기' });
  for (const text of [BET_SETUP_TITLE, BET_SETUP_DESC, ...Object.values(BET_GAME_DESC), ...Object.values(BET_START_LABEL)]) {
    assert.doesNotMatch(text, MONEY, text);
  }
});

test('시작 버튼 위 요약', () => {
  assert.equal(betStartSummary('커피', 1, 5), '커피 살 사람 1명, 5명 중에서');
  assert.equal(betStartSummary('점심', 2, 8), '점심 살 사람 2명, 8명 중에서');
  // 66c L1: 2명 미만이면 "-명, 1명 중에서" 대신 안내
  assert.equal(betStartSummary('커피', 1, 1), '2명 이상 골라 주세요');
  assert.equal(betStartSummary('커피', 1, 0), '2명 이상 골라 주세요');
  assert.equal(betStartSummary('', 1, 1), '2명 이상 골라 주세요');
  assert.equal(betStartSummary('', 1, 5), '무엇을 살지 적어 주세요');
});

test('펼침 카드 줄: 좌우 32면 폭 600부터 달리기 그림(112)이 카드 안, 540 기둥이면 넘침', () => {
  const ty = readFileSync(new URL('../src/theme/typography.ts', import.meta.url), 'utf8');
  const num = (key) => Number(new RegExp(`${key}: (\\d+)`).exec(ty.slice(ty.indexOf('export const BET')))[1]);
  const gap = num('cardGap'); const edge = num('cardEdge'); const pad = num('cardPad'); const side = num('wideSide'); const max = num('wideMax');
  assert.equal(side, 32);
  // 예전: 최대 540 기둥 - 좌우 24 → 테두리 안 111.5 < 112
  assert.ok(betCardArtRoom(540 - 48, 4, gap, edge, pad).withPad < RACE_ART);
  // 지금: 그림은 안쪽 여백까지 쓴다(cardArt marginHorizontal -cardPad). 펼침 최소 폭 600 ~ 최대 폭
  for (const width of [600, 700, 800, 884, 1000]) {
    const row = Math.min(width, max) - side * 2;
    const room = betCardArtRoom(row, 4, gap, edge, pad);
    assert.ok(room.withPad >= RACE_ART, `${width}: ${room.withPad}`);
  }
  // 폭 654부터는 안쪽 여백 안에도 들어감
  assert.ok(betCardArtRoom(654 - side * 2, 4, gap, edge, pad).inner >= RACE_ART);
  // 접음 2×2(폭 360, 좌우 24)
  assert.ok(betCardArtRoom(360 - 48, 2, gap, edge, pad).inner >= RACE_ART);
});

test('화면 코드: 최대 N명은 못 고를 때만, 그림은 여백까지 씀, 머리줄 제목', () => {
  const src = readFileSync(new URL('../src/components/tripBet/TripBetScreen.tsx', import.meta.url), 'utf8');
  assert.match(src, /available \? null : <Text[^>]*>\{`최대 \$\{BET_GAME_MAX\[candidate\]\}명`\}/);
  assert.match(src, /cardArt: \{[^}]*marginHorizontal: -BET\.cardPad/);
  assert.match(src, /phase === 'prepare' \? BET_SETUP_TITLE/);
  assert.doesNotMatch(src, /내기 하기/);
});

test('준비 화면(66c): 상한 안내는 지금 인원 기준만, 2명 미만 안내는 한 곳, 체크 뒤 불투명 원', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/components/tripBet/TripBetScreen.tsx', import.meta.url), 'utf8');
  // 예전 notice 상태(누른 때 글이 8명 이하로 줄어도 남던 것)가 없다
  assert.ok(!/setNotice|notice \?\?/.test(src));
  assert.match(src, /\{limitNotice \? <Text[^>]*>\{limitNotice\}<\/Text> : null\}/);
  assert.match(src, /startBlocker && count >= 2/);
  assert.match(src, /cardCheck: \{[^}]*backgroundColor: t\.selected/);
});
