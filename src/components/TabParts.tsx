import { type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { albumCellWidth, albumRowPhotoHeights, friendAlbumLayout, skyCropFor, skyCropFrame, skyIndexes, tripAlbumLayout, type AlbumLayout } from '../domain/tabAlbum';
import type { TripTimeLabel } from '../domain/tripTimeLabel';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { PHOTO, SPACE, TAB, typeStyle } from '../theme/typography';
import { touchSlop } from './ScreenActions';
import { SkyBand } from './BParts';
import { GlassText as Text } from './GlassText';

// 261224_64 탭 첫 화면(앨범)·여행 상세 부품 (규격 B안_규격.md 4-1 · 4-12 · 4-14 · 8-2 · 8-4 · 8-6 · 8-12).
// 색은 테마 토큰만, 크기는 typography TAB·SPACE·PHOTO만. 고르기·계산은 src/domain(tabAlbum·tripTimeLabel 등).

/** 이름 + 오른쪽 끝 여행 때 표시(4-12). 표시는 줄지 않고, 이름이 남은 폭에서 lines줄까지 감긴 뒤 … */
export function TimedName({ name, label, size, lines = 2, header = false, style }: {
  name: string;
  label: TripTimeLabel | null;
  size: 'title' | 'body';
  lines?: number;
  /** 화면 제목이면 읽어 주기 header (이름 + 표시를 한 번에) */
  header?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return (
    <View
      style={[styles.nameRow, style]}
      accessible={header}
      accessibilityRole={header ? 'header' : undefined}
      accessibilityLabel={header ? (label ? `${name}, ${label.a11y}` : name) : undefined}
    >
      <Text style={[size === 'title' ? styles.nameTitle : styles.nameBody]} numberOfLines={lines}>{name}</Text>
      {label ? <Text style={[styles.label, size === 'title' ? styles.labelTitle : styles.labelBody]} numberOfLines={1}>{label.text}</Text> : null}
    </View>
  );
}

/** 작은 채운 버튼(4-1, 2026-12-24): 제목 줄·쓴 돈 옆·머리줄. 진행 중이면 글자를 바꾸고 못 씀 */
export function SmallFilledButton({ label, onPress, disabled = false, busy = false, inHeader = false, accessibilityLabel, accessibilityHint, style }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  inHeader?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const off = disabled || busy;
  const showOff = disabled && !busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      hitSlop={touchSlop(inHeader ? TAB.filledHeader.height : TAB.filled.height)}
      style={({ pressed }) => [styles.filled, inHeader && styles.filledHeader, showOff ? styles.filledOff : pressed && styles.filledPressed, style]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={showOff ? accessibilityHint : undefined}
      accessibilityState={{ disabled: off, busy }}
    >
      <Text style={[styles.filledText, showOff && styles.filledTextOff]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

/** 탭 제목 줄(4-14): title 이름 + 6 + meta 개수 (+ 옆 ↻), 오른쪽 끝 버튼. 글자 1.3배 이상이면 버튼이 다음 줄 왼쪽 */
export function TabTitleRow({ title, count, beside, right, stacked = false, style }: {
  title: string;
  count?: string;
  beside?: ReactNode;
  right?: ReactNode;
  stacked?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  return (
    <View style={[stacked ? styles.titleStack : styles.titleRow, style]}>
      <View style={styles.titleLeft}>
        <Text style={styles.tabTitle} accessibilityRole="header" numberOfLines={2}>{title}{count ? <Text style={styles.tabCount}>{`  ${count}`}</Text> : null}</Text>
        {beside}
      </View>
      {right ? <View style={stacked ? null : styles.titleRight}>{right}</View> : null}
    </View>
  );
}

/** 둘째 줄(여행·친구): 왼쪽 15/25 ink, 오른쪽 끝 작은 글자 버튼 accent(글자 끝이 여백선에) */
export function TabSecondRow({ text, actionLabel, actionA11y, onAction }: { text: string; actionLabel: string; actionA11y?: string; onAction: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.secondRow}>
      <Text style={styles.secondText}>{text}</Text>
      <Pressable onPress={onAction} hitSlop={touchSlop(TAB.titleMin)} style={({ pressed }) => [styles.textButton, pressed && styles.textButtonPressed]} accessibilityRole="button" accessibilityLabel={actionA11y ?? actionLabel}>
        <Text style={styles.textButtonLabel} numberOfLines={1}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

/** 앨범 칸 사진: 사진(모서리 4, 가운데 자르기) 또는 잘라 쓴 하늘(4-14-2). 칸 폭은 부모 */
export function AlbumPhoto({ uri, height, width, skyIndex, pressed = false, onError }: {
  uri?: string;
  height: number;
  width?: number;
  skyIndex: number | null;
  pressed?: boolean;
  onError?: (uri: string) => void;
}) {
  const styles = useStyles();
  const box = [styles.albumPhoto, { height }, width !== undefined && { width }, pressed && styles.albumPressed];
  if (uri) return <View style={box}><Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} onError={onError ? () => onError(uri) : undefined} /></View>;
  const frame = skyCropFrame(skyCropFor(skyIndex ?? 0), height);
  return <View style={box}><SkyBand style={{ position: 'absolute', left: 0, right: 0, top: frame.top, height: frame.height }} /></View>;
}

export type AlbumCellInfo = { photoHeight: number; cellWidth: number; skyIndex: number | null; layout: AlbumLayout };

/** 모임·여행 앨범 격자(4-14): 칸 수·사이·줄 높이(하늘만 있는 줄 104)·하늘 ㄱㄴㄷ 돌려쓰기는 tabAlbum 계산 그대로 */
export function AlbumGrid<T>({ items, width, fontScale, hasPhoto, keyOf, renderCell }: {
  items: readonly T[];
  width: number;
  fontScale: number;
  hasPhoto: (item: T) => boolean;
  keyOf: (item: T) => string;
  renderCell: (item: T, info: AlbumCellInfo) => ReactNode;
}) {
  const layout = tripAlbumLayout(width, fontScale);
  const photos = items.map(hasPhoto);
  const heights = albumRowPhotoHeights(photos, layout);
  const skies = skyIndexes(photos);
  const cellWidth = layout.list ? width - layout.sidePadding * 2 : albumCellWidth(width, layout);
  return (
    <View style={{ paddingHorizontal: layout.sidePadding, rowGap: layout.rowGap }}>
      {heights.map((photoHeight, row) => (
        <View key={row} style={{ flexDirection: 'row', columnGap: layout.columnGap, alignItems: 'flex-start' }}>
          {items.slice(row * layout.columns, row * layout.columns + layout.columns).map((item, column) => {
            const index = row * layout.columns + column;
            return <View key={keyOf(item)} style={{ width: cellWidth }}>{renderCell(item, { photoHeight, cellWidth, skyIndex: skies[index], layout })}</View>;
          })}
        </View>
      ))}
    </View>
  );
}

export type FriendCell = { id: string; name: string; line?: string; a11y: string; onPress?: () => void; tag?: string };

/** 친구 얼굴 앨범(8-12-4): 원 84 → 8 → 이름 1줄 → small "함께 N번". 가운데 정렬(이 앨범만) */
export function FriendAlbum({ friends, width, fontScale }: { friends: readonly FriendCell[]; width: number; fontScale: number }) {
  const styles = useStyles();
  const layout = friendAlbumLayout(width, fontScale);
  const cellWidth = albumCellWidth(width, layout);
  const rows: FriendCell[][] = [];
  for (let i = 0; i < friends.length; i += layout.columns) rows.push(friends.slice(i, i + layout.columns));
  return (
    <View style={{ paddingHorizontal: layout.sidePadding, rowGap: layout.rowGap }}>
      {rows.map((row, index) => (
        <View key={index} style={{ flexDirection: 'row', columnGap: layout.columnGap }}>
          {row.map((friend) => (
            <Pressable
              key={friend.id}
              onPress={friend.onPress}
              disabled={!friend.onPress}
              style={({ pressed }) => [styles.friendCell, { width: cellWidth }, pressed && styles.albumPressed]}
              accessibilityRole={friend.onPress ? 'button' : undefined}
              accessibilityLabel={friend.a11y}
            >
              <View style={[styles.friendAvatar, { width: layout.avatar, height: layout.avatar, borderRadius: layout.avatar / 2 }]}>
                <Text style={styles.friendAvatarText} allowFontScaling={false}>{friend.name.trim().slice(0, 1) || '·'}</Text>
              </View>
              <Text style={styles.friendName} numberOfLines={1}>{friend.name}</Text>
              {friend.line || friend.tag ? <Text style={styles.friendLine} numberOfLines={1}>{friend.tag ?? friend.line}</Text> : null}
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

/** 탭 빈 상태(8-4·8-6·8-12): 위 16 → 하늘 2.2:1(폭 전체) → 18 → section 왼쪽 → 4 → 15/25 ink → 24 → 긴 버튼 */
export function TabEmpty({ title, body, children, columnStyle }: { title: string; body: string; children?: ReactNode; columnStyle?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={styles.emptyWrap}>
      <SkyBand style={styles.emptySky} />
      <View style={columnStyle}>
        <Text style={styles.emptyTitle} accessibilityRole="header">{title}</Text>
        <Text style={styles.emptyBody}>{body}</Text>
        {children ? <View style={styles.emptyButton}>{children}</View> : null}
      </View>
    </View>
  );
}

/** 아래 방향 꺾쇠 16 (쓴 돈 묶음 "지출 N건 보기") */
export function ChevronDown({ color }: { color: string }) {
  return (
    <Svg width={TAB.spendChevron} height={TAB.spendChevron} viewBox="0 0 24 24" accessible={false}>
      <Path d="M6 9l6 6 6-6" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}


const useStyles = makeStyleHook((t: Theme) => {
  const labelWeight = t.isDark ? '500' as const : '600' as const;
  return StyleSheet.create({
    nameRow: { flexDirection: 'row', alignItems: 'baseline' },
    nameTitle: { ...typeStyle('title', t.isDark), color: t.ink, flex: 1, minWidth: 0 },
    nameBody: { ...typeStyle('body', t.isDark), color: t.ink, flex: 1, minWidth: 0 },
    label: { color: t.accent, fontWeight: labelWeight, fontVariant: ['tabular-nums'], marginLeft: TAB.labelGap, flexShrink: 0 },
    labelTitle: { fontSize: TAB.labelTitle.size, lineHeight: TAB.labelTitle.line },
    labelBody: { fontSize: TAB.labelBody.size, lineHeight: TAB.labelBody.line },
    filled: { minHeight: TAB.filled.height, borderRadius: TAB.filled.radius, paddingHorizontal: TAB.filled.padX, backgroundColor: t.primary, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
    filledHeader: { minHeight: TAB.filledHeader.height, borderRadius: TAB.filledHeader.radius, paddingHorizontal: TAB.filledHeader.padX },
    filledPressed: { backgroundColor: t.primaryPressed },
    filledOff: { backgroundColor: t.disabledBg },
    filledText: { fontSize: TAB.filled.font, lineHeight: TAB.filled.line, fontWeight: '600', color: t.onPrimary },
    filledTextOff: { color: t.disabledText },
    titleRow: { flexDirection: 'row', alignItems: 'center', minHeight: TAB.titleMin },
    titleStack: { minHeight: TAB.titleMin, alignItems: 'flex-start', rowGap: SPACE.smallGap },
    titleLeft: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
    titleRight: { flexShrink: 0, marginLeft: SPACE.smallGap },
    tabTitle: { ...typeStyle('title', t.isDark), color: t.ink, flexShrink: 1 },
    tabCount: { ...typeStyle('meta', t.isDark), color: t.muted },
    secondRow: { flexDirection: 'row', alignItems: 'center', minHeight: TAB.titleMin, marginTop: TAB.secondTop },
    secondText: { ...typeStyle('meta', t.isDark), color: t.ink, flex: 1, minWidth: 0 },
    textButton: { minHeight: TAB.titleMin, justifyContent: 'center', flexShrink: 0, marginLeft: SPACE.smallGap, borderRadius: TAB.filled.radius },
    textButtonPressed: { backgroundColor: t.surfaceAlt },
    textButtonLabel: { ...typeStyle('buttonSm', t.isDark), color: t.accent },
    albumPhoto: { width: '100%', borderRadius: TAB.photoRadius, overflow: 'hidden' },
    albumPressed: { opacity: TAB.pressedOpacity },
    friendCell: { alignItems: 'center' },
    friendAvatar: { backgroundColor: t.selected, alignItems: 'center', justifyContent: 'center' },
    friendAvatarText: { ...typeStyle('body', t.isDark), fontSize: TAB.friendAvatarText, lineHeight: Math.round(TAB.friendAvatarText * 1.3), color: t.ink },
    friendName: { ...typeStyle('body', t.isDark), color: t.ink, marginTop: TAB.friendNameTop, textAlign: 'center' },
    friendLine: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center' },
    emptyWrap: { marginTop: TAB.emptyTop },
    emptySky: { width: '100%', aspectRatio: PHOTO.rowAspect },
    emptyTitle: { ...typeStyle('section', t.isDark), color: t.ink, marginTop: TAB.emptyTitleTop },
    emptyBody: { ...typeStyle('meta', t.isDark), color: t.ink, marginTop: TAB.emptyBodyTop },
    emptyButton: { marginTop: TAB.emptyButtonTop },
  });
});
