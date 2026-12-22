// 여행 내기 무대 글자·색 순서(구성안 v2 §3·§7). 화면과 분리된 순수 함수.

const isNarrow = (ch: string) => /[\x00-\x7F]/.test(ch);

/**
 * 폭 단위(한글 1, 영문·숫자 0.6)로 maxUnits 안에 들어가게 줄이고 넘치면 "…".
 * 결과 화면은 줄이지 않는다(§7 "결과는 전부").
 */
export function fitBetName(name: string, maxUnits: number): string {
  const chars = Array.from(name.trim());
  const total = chars.reduce((sum, ch) => sum + (isNarrow(ch) ? 0.6 : 1), 0);
  if (total <= maxUnits) return chars.join('');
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

/** 글자 수로 줄이기(해설·칩): n자 넘으면 n자 + "…" */
export function shortBetName(name: string, maxChars: number): string {
  const chars = Array.from(name.trim());
  return chars.length > maxChars ? `${chars.slice(0, maxChars).join('')}…` : chars.join('');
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
