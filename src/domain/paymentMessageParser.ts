// 결제 문자(카드·은행 SMS, 알림톡)에서 원화 결제 금액만 읽는다. 기기 안에서만 실행, 원문은 저장하지 않는다.
// 정본: docs/01_설계/261217_결제_잊음방지.md §1단계(b) 금액 규칙

export type PaymentAmountResult = { amount?: number; isCancel: boolean };

const MAX_AMOUNT = 100_000_000;
const NUMBER = String.raw`(\d{1,3}(?:,\d{3})+|\d+)`;
// 숫자 앞뒤가 다른 숫자·쉼표·소수점에 붙어 있으면(카드번호·외화 소수 등) 금액으로 보지 않는다
const AMOUNT_PATTERNS = [
  new RegExp(String.raw`(?<![\d,.])${NUMBER}(?![\d.]|,\d)\s*원`, 'g'),
  new RegExp(String.raw`(?:₩|\\|KRW)\s*${NUMBER}(?![\d.]|,\d)`, 'gi'),
  new RegExp(String.raw`(?<![\d,.])${NUMBER}(?![\d.]|,\d)\s*KRW`, 'gi'),
];
const EXCLUDE_WORDS = /잔액|누적|한도|포인트/;
const PAYMENT_WORDS = /승인|결제|출금|사용/g;
const CANCEL_WORDS = /취소/;

type Candidate = { amount: number; start: number; end: number };

export function parsePaymentAmount(text: string): PaymentAmountResult {
  const source = typeof text === 'string' ? text : '';
  if (CANCEL_WORDS.test(source)) return { isCancel: true };

  const matches: Candidate[] = [];
  for (const pattern of AMOUNT_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of source.matchAll(pattern)) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      if (matches.some((other) => start < other.end && other.start < end)) continue;
      matches.push({ amount: Number(match[1].replace(/,/g, '')), start, end });
    }
  }
  matches.sort((a, b) => a.start - b.start);

  const candidates = matches.filter((candidate, index) => {
    if (!(candidate.amount > 0 && candidate.amount <= MAX_AMOUNT)) return false;
    // 같은 줄에서 이 금액 앞(직전 금액 뒤부터)에 잔액·누적·한도·포인트가 있으면 제외
    const lineStart = source.lastIndexOf('\n', candidate.start - 1) + 1;
    const previous = matches[index - 1];
    const segmentStart = previous && previous.end > lineStart ? previous.end : lineStart;
    return !EXCLUDE_WORDS.test(source.slice(segmentStart, candidate.start));
  });
  if (candidates.length === 0) return { isCancel: false };
  if (candidates.length === 1) return { amount: candidates[0].amount, isCancel: false };

  const keywords = [...source.matchAll(PAYMENT_WORDS)].map((match) => {
    const start = match.index ?? 0;
    return { start, end: start + match[0].length };
  });
  if (keywords.length === 0) return { amount: candidates[0].amount, isCancel: false };

  let best = candidates[0];
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const distance = Math.min(...keywords.map((keyword) => (
      keyword.end <= candidate.start ? candidate.start - keyword.end
        : candidate.end <= keyword.start ? keyword.start - candidate.end
          : 0
    )));
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return { amount: best.amount, isCancel: false };
}
