// 여행 내기 무대 글자·색 순서(구성안 v2 §3·§7). 화면과 분리된 순수 함수.

const isNarrow = (ch: string) => /[\x00-\x7F]/.test(ch);
const unitsOf = (text: string) => Array.from(text).reduce((sum, ch) => sum + (isNarrow(ch) ? 0.6 : 1), 0);

/**
 * 폭 단위(한글 1, 영문·숫자 0.6)로 maxUnits 안에 들어가게 줄이고 넘치면 "…".
 * 결과 화면은 줄이지 않는다(§7 "결과는 전부").
 */
export function fitBetName(name: string, maxUnits: number): string {
  const chars = Array.from(name.trim());
  const total = chars.reduce((sum, ch) => sum + (isNarrow(ch) ? 0.6 : 1), 0);
  if (total <= maxUnits) return chars.join('');
  // 같은 이름 번호("민준 (2)")는 줄여도 남긴다: 이름 앞부분 + "(2)"
  const numbered = /^(.+?) \((\d+)\)$/.exec(name.trim());
  if (numbered) {
    const suffix = `(${numbered[2]})`;
    const budget = maxUnits - unitsOf(suffix);
    const base = numbered[1];
    if (unitsOf(base) <= budget) return `${base}${suffix}`;
    const short = fitBetName(base, budget);
    return short.length > 1 ? `${short}${suffix}` : `${Array.from(base)[0]}${suffix}`;
  }
  let out = '';
  let used = 0;
  for (const ch of chars) {
    const w = isNarrow(ch) ? 0.6 : 1;
    if (used + w > maxUnits - 1) break;
    out += ch;
    used += w;
  }
  return `${out}…`;
}

/** 한글 1자 실제 폭 ≈ 글자 크기 × 이 값(여유 포함) */
const HANGUL_ADVANCE = 1.05;

/**
 * 사다리 위 이름표 크기(좁은 폭 대응). 칸 폭에서 이름표 폭·안쪽 여백을 정하고,
 * 3글자 이름이 줄임 없이 들어가도록 글자 크기(최대 13, 최소 9)를 줄인 뒤 들어가는 글자 수(3~6)를 센다.
 * 예: 폭 360 접힘 8명(칸 약 34) → 글자 9, 3자 / 폭 411(칸 약 40) → 11, 3자 / 펼침 8명(칸 75) → 13, 4자
 */
export function ladderTagLayout(columnWidth: number): { tagWidth: number; paddingHorizontal: number; fontSize: number; units: number } {
  const tagWidth = Math.max(0, Math.min(columnWidth - 2, 96));
  const paddingHorizontal = tagWidth < 48 ? 1 : 4;
  const inner = tagWidth - paddingHorizontal * 2;
  const fontSize = Math.max(9, Math.min(13, Math.floor(inner / (3 * HANGUL_ADVANCE))));
  const units = Math.max(3, Math.min(6, Math.floor(inner / (fontSize * HANGUL_ADVANCE))));
  return { tagWidth, paddingHorizontal, fontSize, units };
}

/**
 * 같은 이름 구분(내기 화면에서만): 이름이 겹치면 두 번째부터 "민준 (2)", "민준 (3)". ID·순서는 그대로.
 * 처음 나온 사람은 그대로 둔다. 표시 이름끼리 다시 겹치지 않게 번호를 건너뛴다.
 */
export function withDistinctBetNames<T extends { id: string; name: string }>(members: readonly T[]): T[] {
  const used = new Set<string>();
  const seen = new Map<string, number>();
  for (const member of members) used.add(member.name.trim());
  return members.map((member) => {
    const base = member.name.trim();
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    if (n === 1) return member;
    let k = n;
    let label = `${base} (${k})`;
    while (used.has(label)) {
      k += 1;
      label = `${base} (${k})`;
    }
    used.add(label);
    return { ...member, name: label };
  });
}

/** 글자 수로 줄이기(해설·칩): n자 넘으면 n자 + "…" */
export function shortBetName(name: string, maxChars: number): string {
  const chars = Array.from(name.trim());
  if (chars.length <= maxChars) return chars.join('');
  const numbered = /^(.+?) \((\d+)\)$/.exec(name.trim());
  if (numbered) return `${shortBetName(numbered[1], maxChars)} (${numbered[2]})`;
  return `${chars.slice(0, maxChars).join('')}…`;
}

/** 사람 i의 색 순서(0~5) = i mod 6, 홀수 명이면 마지막 = 산호(2). 이웃·처음/끝 같은 색 피함(§3) */
export function betColorSlots(count: number): number[] {
  const slots = Array.from({ length: count }, (_, i) => i % 6);
  if (count > 1 && count % 2 === 1) slots[count - 1] = 2;
  return slots;
}

/** 무대 아래 사요 칩: "민준 · 사요" */
export function getBetBuyChipLabel(name: string): string {
  return `${shortBetName(name, 8)} · 사요`;
}

// ── 준비 화면 문구·배치 (261225_66b, 구성안 261225_내기입구_시안 §3) ──
// 돈·판돈·당첨금 같은 말은 쓰지 않는다(시험으로 막음).

/** 준비 화면 제목(머리줄 제목도 같은 말) */
export const BET_SETUP_TITLE = '누가 쏠까?';
export const BET_SETUP_DESC = '커피나 점심 살 사람을 게임으로 뽑아요';

type BetGameKey = 'roulette' | 'race' | 'ladder' | 'draw';

/** 게임 카드 설명 한 줄 */
export const BET_GAME_DESC: Record<BetGameKey, string> = {
  roulette: '멈춘 칸의 사람이 사요',
  race: '꼴찌가 사요',
  ladder: '한 명씩 내려가요',
  draw: '한 장씩 열어 봐요',
};

/** 시작 버튼: 고른 게임에 따라 */
export const BET_START_LABEL: Record<BetGameKey, string> = {
  roulette: '룰렛 돌리기',
  race: '달리기 시작',
  ladder: '사다리 타기',
  draw: '제비 뽑기',
};

/** 시작 버튼 위 요약: "커피 살 사람 1명, 5명 중에서". 2명 미만이면 "2명 이상 골라 주세요"(261225_66c L1), 무엇을 살지 비었으면 안내만 */
export const BET_SUMMARY_NEED_TWO = '2명 이상 골라 주세요';
export function betStartSummary(itemName: string, winnerCount: number, count: number): string {
  if (count < 2) return BET_SUMMARY_NEED_TWO;
  if (!itemName) return '무엇을 살지 적어 주세요';
  return `${itemName} 살 사람 ${winnerCount}명, ${count}명 중에서`;
}

/**
 * 게임 카드 한 장의 그림 칸 폭(테두리 안쪽, 안쪽 여백 포함/제외).
 * rowWidth = 카드 줄 폭, columns = 한 줄 카드 수. 그림이 padded보다 넓으면 카드 밖으로 넘친다.
 */
export function betCardArtRoom(rowWidth: number, columns: number, gap: number, edge: number, pad: number): { outer: number; withPad: number; inner: number } {
  const outer = (rowWidth - gap * (columns - 1)) / columns;
  const withPad = outer - edge * 2;
  return { outer, withPad, inner: withPad - pad * 2 };
}
