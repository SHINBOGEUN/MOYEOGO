import { StyleSheet } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import { PHOTO_BADGE_TEXT, PHOTO_PICK_FILL, PHOTO_PICK_RING, type Theme } from '../theme/themes';
import { LAYOUT, PHOTO, SPACE, typeStyle } from '../theme/typography';

// B안 규격 8-3 사진 모두 보기·크게 보기 (작업지시 261222_54b). 판·테두리 없음, 사진은 화면 끝까지. 크기는 typography.ts만
export const useTripPhotosStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: t.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: LAYOUT.backLeft, minHeight: LAYOUT.headerBar },
  headerSpacer: { flex: 1 },
  body: { paddingTop: SPACE.titleTop - 14 },
  col: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', paddingHorizontal: SPACE.side, alignItems: 'center' },
  title: { ...typeStyle('title', t.isDark), color: t.ink, textAlign: 'center', marginBottom: SPACE.titleToDesc },
  meta: { ...typeStyle('meta', t.isDark), color: t.muted, textAlign: 'center' },
  small: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center' },
  share: { marginTop: SPACE.smallGap },
  empty: { marginTop: SPACE.descToContent },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: PHOTO.gridGap },
  // 261223_59d 구성안 5-1·5-2: 날 제목 줄(왼쪽 정렬, 좌우 24, 위 34, 아래 12)·고르기 표시
  sections: { marginTop: SPACE.descToContent - SPACE.smallGap * 2 - PHOTO.dayHeadTop },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: SPACE.smallGap },
  dayHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.side, paddingTop: PHOTO.dayHeadTop, paddingBottom: PHOTO.dayHeadBelow, gap: SPACE.smallGap },
  dayHeadText: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: PHOTO.dayHeadGap },
  dayTitle: { ...typeStyle('body', t.isDark), color: t.ink },
  daySub: { ...typeStyle('small', t.isDark), color: t.muted },
  unknownAction: { alignItems: 'flex-start', paddingHorizontal: SPACE.side, marginTop: -PHOTO.dayHeadBelow, marginBottom: PHOTO.dayHeadBelow / 2 },
  unknownHint: { textAlign: 'left', paddingHorizontal: SPACE.side, marginTop: -PHOTO.dayHeadBelow / 2, marginBottom: PHOTO.dayHeadBelow },
  busyCell: { marginTop: PHOTO.gridGap },
  pickedEdge: { ...StyleSheet.absoluteFill, borderWidth: PHOTO.pickEdge, borderColor: t.primary },
  pickMark: { position: 'absolute', top: PHOTO.pickInset, right: PHOTO.pickInset, width: PHOTO.pickMark, height: PHOTO.pickMark, borderRadius: PHOTO.pickMark / 2,
    backgroundColor: PHOTO_PICK_FILL, borderWidth: PHOTO.pickRing, borderColor: PHOTO_PICK_RING, alignItems: 'center', justifyContent: 'center' },
  pickMarkOn: { backgroundColor: t.primary, borderColor: t.primary },
  cellImage: { width: '100%', height: '100%', backgroundColor: t.skeleton },
  cellWait: { alignItems: 'center', justifyContent: 'center', padding: SPACE.smallGap },
  skeleton: { backgroundColor: t.skeleton },
  badge: { ...typeStyle('small', t.isDark), color: PHOTO_BADGE_TEXT, position: 'absolute', left: SPACE.smallGap, bottom: SPACE.smallGap / 2 },
  viewer: { flex: 1, justifyContent: 'space-between' },
  viewerMeta: { marginTop: SPACE.smallGap * 2 },
  bar: { alignItems: 'center', paddingTop: LAYOUT.barTop, backgroundColor: t.bg },
}));
