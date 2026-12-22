// 주 버튼·빠른 메뉴·⋯ 시트의 크기 한 곳 (작업지시 261222_45, 배경버튼_개편안.md §4).
// 모양이 바뀌면 여기 숫자만 고친다. 색은 테마 토큰(src/theme/themes.ts)만 쓴다 — 화면 코드에 크기·색을 직접 쓰지 않는다.
export const ACTION = {
  /** 폭 전체 주 버튼 (원칙 1) */
  primaryHeight: 54,
  primaryFontSize: 16,
  primaryIconSize: 20,
  primaryGapBelow: 14,
  /** 빠른 메뉴 칸 (원칙 2·11) */
  quickTileSize: 54,
  quickTileRadius: 20,
  quickIconSize: 24,
  quickHitMinWidth: 68,
  quickHitMinWidthLargeText: 72,
  quickHitMinHeight: 80,
  quickHitMaxWidth: 96,
  quickGapCentered: 14,
  quickLabelFontSize: 12.5,
  quickLabelLineHeight: 16,
  quickGapBelow: 14,
  /** 하나뿐인 보조 동작 = 작은 유리 버튼 (원칙 5) */
  smallHeight: 44,
  smallFontSize: 14,
  smallIconSize: 18,
  /** 머리줄 ⋯ 원 (원칙 6) */
  moreSize: 44,
  moreIconSize: 22,
  /** ⋯ 시트 (원칙 7) */
  sheetItemHeight: 52,
  sheetItemRadius: 16,
  sheetItemFontSize: 15,
  sheetIconSize: 22,
  /** 정산 결과 아래 버튼 줄과 내용 사이 여백 (pm 보충) */
  bottomBarContentGap: 24,
} as const;
