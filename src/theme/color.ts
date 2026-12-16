// 토큰 색에 알파만 바꿔 붙인다 (그라데이션 끝 투명값·후광 겹 알파). React Native import 금지 — node 테스트에서도 읽을 수 있게.

/** '#RRGGBB' · 'rgb(r,g,b)' · 'rgba(r,g,b,a)' → [r, g, b, a] */
export function parseColor(color: string): [number, number, number, number] {
  const value = color.trim();
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16), 1];
  }
  const [r = 0, g = 0, b = 0, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
  return [r, g, b, a];
}

export function withAlpha(color: string, alpha: number): string {
  const [r, g, b] = parseColor(color);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** WCAG 상대 휘도 (후광 색 고르기: 어두운 글자 < 0.3) */
export function luminance(color: string): number {
  const [r, g, b] = parseColor(color);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
