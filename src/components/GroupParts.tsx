import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Image, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { faceStack } from '../domain/groupDetailView';
import { isLargeFontScale } from '../domain/fontScale';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { GROUP, LAYOUT, ROW, SPACE, typeStyle } from '../theme/typography';
import { GLASS_SHEET_RADIUS, ModalGlassScope } from './GlassSurface';
import { useReduceMotion } from './GlassButton';
import { GlassText } from './GlassText';
import { SkyBand } from './BParts';
import { SHEET_MODAL_PROPS, useSheetBottomInset } from './sheetInsets';

// 모임 화면 '가'·모임 고르기 시트 부품 (작업지시 261224_62, 규격 B안_규격.md 4-4·6·8-7·8-7-1).
// 색은 테마 토큰만, 크기는 typography GROUP만.

export type FacePerson = { id: string; name: string; uri?: string };
/** 얼굴이 놓인 바탕: 화면 바탕 / 고른 줄(selected) / 시트(surface) */
export type FaceOn = 'screen' | 'selected' | 'sheet';

/** 겹친 얼굴 (규격 4-4): 큰 것 36(모임 상세) / 작은 것 26(목록·시트). 읽어 주기에서 빼고 묶은 줄 이름으로 읽음 */
export function FaceStack({ people, size, max, on = 'screen', style }: { people: readonly FacePerson[]; size: 'large' | 'small'; max: number; on?: FaceOn; style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  const spec = size === 'large' ? GROUP.faceLarge : GROUP.faceSmall;
  const fill = on === 'screen' ? theme.selected : theme.surfaceAlt;
  const ring = on === 'screen' ? theme.faceRing : on === 'selected' ? theme.selected : theme.surface;
  const items = faceStack(people, max);
  if (items.length === 0) return null;
  const outer = spec.circle + spec.ring * 2;
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]} accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {items.map((item, index) => (
        <View
          key={item.kind === 'face' ? item.member.id : 'more'}
          style={{
            width: outer, height: outer, borderRadius: outer / 2, borderWidth: spec.ring, borderColor: ring, backgroundColor: fill,
            marginLeft: index === 0 ? 0 : -spec.overlap, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
          }}
        >
          {item.kind === 'face' && item.member.uri
            ? <Image source={{ uri: item.member.uri }} style={{ width: spec.circle, height: spec.circle, borderRadius: spec.circle / 2 }} resizeMode="cover" />
            : (
              <GlassText allowFontScaling={false} style={{ ...typeStyle('body', theme.isDark), fontSize: spec.text, lineHeight: Math.round(spec.text * 1.3), color: theme.ink }}>
                {item.kind === 'more' ? `+${item.count}` : item.member.name.trim().slice(0, 1) || '·'}
              </GlassText>
            )}
        </View>
      ))}
    </View>
  );
}

/**
 * 사진이 다 불러와지면 skeleton에서 .25초에 나타남(규격 6). 자리 크기는 처음부터 고정, 동작 줄이기면 즉시. 없으면 하늘.
 * 261224_63: 파일이 없거나 읽기에 실패하면 뼈대 칸 대신 사진 없음 모양(하늘)으로 바꾸고 onError로 알린다(부르는 쪽이 다른 사진·안내를 고름)
 */
export function FadePhoto({ uri, style, onError }: { uri?: string | null; style?: StyleProp<ViewStyle>; onError?: (uri: string) => void }) {
  const { theme } = useTheme();
  const reduce = useReduceMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  const loaded = useRef(false);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  useEffect(() => { loaded.current = false; opacity.setValue(0); }, [uri, opacity]);
  if (!uri || failedUri === uri) return <View style={[{ overflow: 'hidden' }, style]}><SkyBand style={StyleSheet.absoluteFill} /></View>;
  return (
    <View style={[{ overflow: 'hidden', backgroundColor: theme.skeleton }, style]}>
      <Animated.Image
        source={{ uri }}
        resizeMode="cover"
        style={[StyleSheet.absoluteFill, { opacity }]}
        onLoad={() => {
          if (loaded.current) return;
          loaded.current = true;
          if (reduce) opacity.setValue(1);
          else Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: true }).start();
        }}
        onError={() => {
          if (loaded.current) return;
          setFailedUri(uri);
          onError?.(uri);
        }}
        accessible={false}
      />
    </View>
  );
}

/** 아래 시트 껍데기 (4-8과 같은 모양): 제목 줄(section + meta) → 안내 → 스크롤 몸통 → 고정 바닥 */
function GroupSheetFrame({ visible, onClose, title, count, intro, children, footer }: {
  visible: boolean;
  onClose: () => void;
  title: string;
  count?: string;
  intro?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const bottomInset = useSheetBottomInset();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} {...SHEET_MODAL_PROPS}>
      <ModalGlassScope>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} importantForAccessibility="no" accessibilityElementsHidden />
          <View style={[styles.sheet, { maxHeight: Math.round(height * 0.88), paddingBottom: bottomInset }]} accessibilityViewIsModal>
            <Pressable onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 40, right: 40 }} style={styles.handleHit} accessibilityRole="button" accessibilityLabel="닫기">
              <View style={styles.handle} />
            </Pressable>
            <GlassText style={styles.title} accessibilityRole="header">
              {title}{count ? <GlassText style={styles.count}> {count}</GlassText> : null}
            </GlassText>
            {intro}
            <ScrollView bounces={false} style={styles.scroll} contentContainerStyle={styles.body}>{children}</ScrollView>
            {footer}
          </View>
        </View>
      </ModalGlassScope>
    </Modal>
  );
}

export type GroupPickRow = { id: string; name: string; line: string; faces?: readonly FacePerson[] };

/**
 * 모임 고르기 시트 (규격 8-7-1): "어느 모임의 여행인가요?" → 모임 줄(스크롤) → 1px 선 → "+ 새 모임 만들기"(늘 보임).
 * 글자 1.3배 이상이면 오른쪽 얼굴을 뺀다. 고른 뒤 동작은 시트가 내려간 다음(onPick·onCreateGroup은 부르는 쪽이 늦춰 부름).
 */
export function GroupPickSheet({ visible, rows, onPick, onCreateGroup, onClose }: {
  visible: boolean;
  rows: readonly GroupPickRow[];
  onPick: (groupId: string) => void;
  onCreateGroup: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { fontScale } = useWindowDimensions();
  const showFaces = !isLargeFontScale(fontScale);
  return (
    <GroupSheetFrame
      visible={visible}
      onClose={onClose}
      title="어느 모임의 여행인가요?"
      footer={(
        <>
          <View style={styles.divider} />
          <Pressable onPress={onCreateGroup} style={({ pressed }) => [styles.createRow, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel="새 모임 만들기">
            <Svg width={ROW.checkIcon} height={ROW.checkIcon} viewBox="0 0 24 24" accessible={false}>
              <Path d="M12 5v14M5 12h14" stroke={theme.accent} strokeWidth={1.5} strokeLinecap="round" />
            </Svg>
            <GlassText style={styles.createText}>새 모임 만들기</GlassText>
          </Pressable>
        </>
      )}
    >
      {rows.map((row) => (
        <Pressable key={row.id} onPress={() => onPick(row.id)} style={({ pressed }) => [styles.pickRow, pressed && styles.pressed]}
          accessibilityRole="button" accessibilityLabel={`${row.name}, ${row.line.replace(' · ', ', ')}`}>
          <View style={styles.pickText}>
            <GlassText style={styles.pickName} numberOfLines={2}>{row.name}</GlassText>
            <GlassText style={styles.pickLine}>{row.line}</GlassText>
          </View>
          {showFaces && row.faces?.length ? <FaceStack people={row.faces} size="small" max={GROUP.faceMaxSheet} on="sheet" /> : null}
        </Pressable>
      ))}
    </GroupSheetFrame>
  );
}

/** 멤버 시트 (규격 8-7): 제목 "멤버" + "5명" → 안내(맡길 수 있을 때) → 사람 줄(호출하는 쪽이 BListRow로). 긴 버튼 없음 */
export function MemberSheet({ visible, count, intro, onClose, children }: { visible: boolean; count?: string; intro?: string; onClose: () => void; children: ReactNode }) {
  const styles = useStyles();
  return (
    <GroupSheetFrame visible={visible} onClose={onClose} title="멤버" count={count}
      intro={intro ? <GlassText style={styles.intro}>{intro}</GlassText> : undefined}>
      {children}
    </GroupSheetFrame>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim },
  sheet: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', backgroundColor: t.surface, borderTopLeftRadius: GLASS_SHEET_RADIUS, borderTopRightRadius: GLASS_SHEET_RADIUS, boxShadow: `0px 8px 28px ${t.glassShadow}` },
  handleHit: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: t.line },
  title: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', paddingHorizontal: SPACE.side, marginTop: 4, marginBottom: 8 },
  count: { ...typeStyle('meta', t.isDark), color: t.muted },
  intro: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', paddingHorizontal: SPACE.side, marginBottom: 8 },
  scroll: { flexGrow: 0 },
  body: { paddingBottom: 8 },
  pickRow: { minHeight: GROUP.pickRowMin, paddingHorizontal: SPACE.side, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickText: { flex: 1, minWidth: 0 },
  pickName: { ...typeStyle('body', t.isDark), color: t.ink },
  pickLine: { ...typeStyle('small', t.isDark), color: t.muted },
  divider: { height: 1, backgroundColor: t.line, marginHorizontal: SPACE.side, marginVertical: 8 },
  createRow: { minHeight: GROUP.createRowMin, paddingHorizontal: SPACE.side, flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 8 },
  createText: { ...typeStyle('body', t.isDark), color: t.accent },
  pressed: { backgroundColor: t.surfaceAlt },
}));
