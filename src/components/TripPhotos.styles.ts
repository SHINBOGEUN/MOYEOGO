import { StyleSheet } from 'react-native';
import { makeStyleHook } from '../theme/ThemeContext';
import { photoOverlay, type Theme } from '../theme/themes';

export const useTripPhotosStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  container: { marginTop: 6, marginBottom: 16, paddingHorizontal: 14, paddingTop: 8, paddingBottom: 14 },
  heading: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 10 },
  // 접힌 폭(~390dp)·글자 1.3배에서 긴 안내가 버튼을 판 밖으로 밀지 않게: 글 칸만 줄고 버튼은 제 폭 유지
  headingText: { flex: 1, minWidth: 0 },
  // 261222_42: 다른 판 제목(cardTitle 17/800)과 같게
  title: { color: t.ink, fontFamily: t.headingFamily, fontSize: 17, fontWeight: '800' },
  note: { color: t.glassMuted, fontWeight: '700', fontSize: 10, marginTop: 3 },
  addButton: { flexShrink: 0, minHeight: 36,justifyContent: 'center', paddingHorizontal: 13, borderRadius: 18, backgroundColor: t.primaryPale },
  addButtonText: { color: t.primaryPaleText, fontSize: 11, fontWeight: '700' },
  empty: { minHeight: 82, justifyContent: 'center', alignItems: 'center', backgroundColor: t.surfaceAlt, borderRadius: 10, padding: 14 },
  emptyTitle: { color: t.ink, fontSize: 12, fontWeight: '700' },
  emptyText: { color: t.glassMuted, fontWeight: '700', fontSize: 10, marginTop: 4, textAlign: 'center' },
  photoList: { gap: 9, paddingBottom: 4 },
  photoCard: { width: 112, position: 'relative' },
  photo: { width: 112, height: 112, borderRadius: 8, backgroundColor: t.skeleton },
  coverBadge: { position: 'absolute', left: 5, top: 6, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8, backgroundColor: t.primary },
  coverBadgeText: { color: t.onPrimary, fontSize: 8, fontWeight: '700' },
  removeButton: { position: 'absolute', right: 6, top: 6, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: photoOverlay.bg },
  removeButtonText: { color: photoOverlay.text, fontSize: 19, lineHeight: 22, marginTop: -2 },
  photoLocation: { color: t.link, fontSize: 9, fontWeight: '600', marginTop: 5 },
  photoDate: { color: t.glassMuted, fontWeight: '700', fontSize: 9, marginTop: 2 },
  coverSelected: { color: t.link, fontSize: 9, fontWeight: '700', marginTop: 7 },
  setCoverButton: { minHeight: 26, marginTop: 5, justifyContent: 'center', alignItems: 'center', borderRadius: 13, backgroundColor: t.primaryPale },
  setCoverButtonText: { color: t.primaryPaleText, fontSize: 9, fontWeight: '700' },
}));
