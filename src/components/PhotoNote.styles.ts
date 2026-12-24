import { StyleSheet } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { ACTION } from './actionTokens';
import { B_RADIUS, LAYOUT, NOTE, ROW, SPACE, TYPE, typeStyle } from '../theme/typography';

// 사진 한마디·날짜별 보기 (작업지시 261223_59c, 구성안 1·2·3절). 새 색 없음 — 테마 역할 이름만, 수치는 typography NOTE
export const usePhotoNoteStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  // ── 한마디·쓴 사람 (여행 상세·크게 보기 공통) ──
  caption: { ...typeStyle('body', t.isDark), color: t.ink, textAlign: 'center' },
  author: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: NOTE.authorTop },
  unsaved: { ...typeStyle('small', t.isDark), color: t.warnText, textAlign: 'center', marginTop: NOTE.authorTop },
  small: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center' },
  dangerSmall: { ...typeStyle('small', t.isDark), color: t.dangerText, textAlign: 'center' },
  section: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center' },
  // ── 여행 상세 날짜별 (2-1) ──
  dayHead: { alignItems: 'center', paddingHorizontal: SPACE.side, marginBottom: NOTE.dayTitleBelow },
  dayDate: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: NOTE.dayDateTop },
  dayHint: { marginTop: SPACE.smallGap },
  // 261224_65 M2: 여행 상세 본문(날 제목·날짜·한마디·쓴 사람)만 왼쪽. 크게 보기·모두 보기는 가운데 그대로
  bodyLeft: { alignItems: 'flex-start' },
  textLeft: { textAlign: 'left' },
  // 재점검 A3: 왼쪽 글 아래 작은 버튼(날짜 정하기)은 글자 시작선에 맞춰 왼쪽
  actionLeft: { alignSelf: 'flex-start', marginLeft: -ACTION.smallPadX },
  scene: { marginBottom: NOTE.photoGap },
  sceneImage: { backgroundColor: t.skeleton },
  sceneText: { paddingHorizontal: NOTE.captionSide, marginTop: NOTE.captionTop },
  dayMore: { marginTop: NOTE.dayMoreTop - NOTE.photoGap },
  allMore: { marginTop: NOTE.allMoreTop },
  jump: { marginTop: SPACE.smallGap },
  skeletonTitle: { width: 96, height: 24, alignSelf: 'center', marginBottom: NOTE.dayTitleBelow, borderRadius: B_RADIUS.smallPhoto },
  // ── 펼침 (2-3) ──
  wideDayHead: { alignItems: 'center', marginTop: NOTE.wideTitleTop, marginBottom: NOTE.wideTitleBelow },
  thumbGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: LAYOUT.thumbGap },
  thumb: { borderRadius: B_RADIUS.smallPhoto, overflow: 'hidden', borderWidth: LAYOUT.selectedEdge, borderColor: 'transparent' },
  thumbSelected: { borderColor: t.accent },
  thumbImage: { width: '100%', height: '100%', backgroundColor: t.skeleton },
  widePane: { flex: 1 },
  widePhoto: { flex: 1 },
  wideText: { backgroundColor: 'transparent', paddingTop: NOTE.wideTextPadY, paddingHorizontal: SPACE.side, alignItems: 'center' },
  // ── 크게 보기 (3-1) ──
  viewerRoot: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: LAYOUT.backLeft, minHeight: LAYOUT.headerBar },
  headerSpacer: { flex: 1 },
  page: { alignItems: 'center' },
  wait: { backgroundColor: t.skeleton, alignItems: 'center', justifyContent: 'center', padding: SPACE.smallGap },
  noteArea: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', paddingHorizontal: SPACE.side, paddingTop: NOTE.viewerCaptionTop, alignItems: 'center' },
  statusLine: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: NOTE.viewerStatusTop },
  warnLine: { ...typeStyle('small', t.isDark), color: t.warnText, textAlign: 'center', marginTop: NOTE.authorTop },
  noteActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  bar: { alignItems: 'center', paddingTop: LAYOUT.barTop, backgroundColor: t.bg },
  // ── 쓰기 (3-2) ──
  composeField: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', paddingHorizontal: SPACE.side, marginTop: NOTE.composeGap },
  composeLabel: { ...typeStyle('small', t.isDark), color: t.muted },
  composeInput: {
    ...typeStyle('body', t.isDark), color: t.ink, textAlign: 'left', paddingHorizontal: 0, paddingVertical: SPACE.smallGap,
    minHeight: ROW.fieldHeight, maxHeight: TYPE.body.line * NOTE.composeMaxLines + SPACE.smallGap * 2,
  },
  composeIdle: { borderBottomWidth: 1, borderColor: t.fieldEdge },
  composeFocused: { borderBottomWidth: 2, borderColor: t.accent },
  composeFoot: { flexDirection: 'row', justifyContent: 'flex-end', minHeight: TYPE.small.line, marginTop: NOTE.authorTop },
  countText: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'right' },
  countOver: { color: t.dangerText },
  composeHint: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'left', marginTop: NOTE.authorTop },
  composeBar: { paddingTop: LAYOUT.barTop, paddingBottom: LAYOUT.barTop, paddingHorizontal: SPACE.side, alignItems: 'center' },
  /** 60b-1: 키보드 위에서는 PrimaryAction 아래 간격(14)을 빼고 줄 아래 여백(barTop 12)만 → 버튼과 키보드 사이 12 */
  composeSaveOverKeyboard: { marginBottom: 0 },
  // ── 먼저 쓴 사람·다른 폰 (3-3·3-4) ──
  conflictText: { ...typeStyle('body', t.isDark), color: t.ink, textAlign: 'center', marginTop: NOTE.conflictGap },
  conflictMineLabel: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: NOTE.conflictMineTop },
  conflictMine: { ...typeStyle('body', t.isDark), color: t.muted, textAlign: 'center', marginTop: NOTE.authorTop },
  choice: { flexDirection: 'row', alignItems: 'center', minHeight: NOTE.choiceMinHeight, width: '100%', paddingVertical: SPACE.smallGap, gap: SPACE.smallGap },
  choiceMain: { flex: 1, minWidth: 0 },
  choiceTitle: { ...typeStyle('list', t.isDark), color: t.ink },
  choiceSub: { ...typeStyle('small', t.isDark), color: t.muted },
  choiceCheck: { width: NOTE.choiceCheck, height: NOTE.choiceCheck, flexShrink: 0 },
  choices: { width: '100%', marginTop: NOTE.conflictGap },
}));
