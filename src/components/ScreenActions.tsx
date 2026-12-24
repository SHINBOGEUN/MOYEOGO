import { useEffect, useRef, type ComponentRef } from 'react';
import { AccessibilityInfo, ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, View, findNodeHandle, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { wideColumnInset } from '../domain/screenActions';
import { isLargeFontScale } from '../domain/fontScale';
import { ACTION } from './actionTokens';
import { LAYOUT, ROW, SPACE, typeStyle } from '../theme/typography';
import { GlassButton, GlassPill, useGlassButtonTextColor } from './GlassButton';
import { GLASS_SHEET_RADIUS, ModalGlassScope } from './GlassSurface';
import { GlassText } from './GlassText';
import { SHEET_MODAL_PROPS, useSheetBottomInset } from './sheetInsets';

// 주 버튼 1개 + 빠른 메뉴 + ⋯ 시트 (작업지시 261222_45, 배경버튼_개편안.md §4).
// 보일지·비활성 여부는 src/domain/screenActions.ts가 정하고, 여기는 모양만. 크기는 actionTokens, 색은 테마 토큰.

// 보이는 크기 size인 버튼의 누름 영역을 ACTION.minTouch(48)까지 넓히는 hitSlop
export const touchSlop = (size: number) => Math.max(0, Math.ceil((ACTION.minTouch - size) / 2));

/** 폴드 펼침 가운데 열(원칙 12): 폭 600 이상이면 양옆 여백, 아니면 0 */
export function useWideColumnInset() {
  const { width } = useWindowDimensions();
  return wideColumnInset(width, ACTION.wideMinWidth, ACTION.wideMaxWidth);
}

// ── 아이콘 (시안 IC 경로, 24 격자 선 아이콘) ──
export type ActionIconName = 'plus' | 'calc' | 'dice' | 'photo' | 'flag' | 'link' | 'edit' | 'trash' | 'more' | 'replay' | 'share' | 'check' | 'leave' | 'play';

export function ActionIcon({ name, size, color }: { name: ActionIconName; size: number; color: string }) {
  const stroke = { stroke: color, strokeWidth: 2, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const dot = { fill: color };
  let body;
  switch (name) {
    case 'plus': body = <Path d="M12 5v14M5 12h14" {...stroke} />; break;
    case 'calc': body = <><Rect x={5} y={3} width={14} height={18} rx={3} {...stroke} /><Path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2" {...stroke} /></>; break;
    // 원칙 14: 내기 = 눈 5개 주사위
    case 'dice': body = <><Rect x={4} y={4} width={16} height={16} rx={4} {...stroke} /><Circle cx={8.5} cy={8.5} r={1.3} {...dot} /><Circle cx={15.5} cy={15.5} r={1.3} {...dot} /><Circle cx={15.5} cy={8.5} r={1.3} {...dot} /><Circle cx={8.5} cy={15.5} r={1.3} {...dot} /><Circle cx={12} cy={12} r={1.3} {...dot} /></>; break;
    case 'photo': body = <><Rect x={3} y={6} width={18} height={14} rx={3} {...stroke} /><Circle cx={12} cy={13} r={3.5} {...stroke} /><Path d="M8 6l1.5-2h5L16 6" {...stroke} /></>; break;
    case 'flag': body = <Path d="M6 21V4M6 4h11l-2 4 2 4H6" {...stroke} />; break;
    case 'link': body = <><Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" {...stroke} /><Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" {...stroke} /></>; break;
    case 'edit': body = <Path d="M4 20h4L19 9l-4-4L4 16z" {...stroke} />; break;
    case 'trash': body = <Path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" {...stroke} />; break;
    case 'more': body = <><Circle cx={5} cy={12} r={1.8} {...dot} /><Circle cx={12} cy={12} r={1.8} {...dot} /><Circle cx={19} cy={12} r={1.8} {...dot} /></>; break;
    case 'replay': body = <><Path d="M4 12a8 8 0 1 0 3-6.2" {...stroke} /><Path d="M4 4v5h5" {...stroke} /></>; break;
    case 'share': body = <><Path d="M12 3v12M7 8l5-5 5 5" {...stroke} /><Path d="M5 13v6h14v-6" {...stroke} /></>; break;
    case 'check': body = <Path d="M5 12l5 5 9-10" {...stroke} />; break;
    case 'leave': body = <><Path d="M14 4h5v16h-5" {...stroke} /><Path d="M10 8l-4 4 4 4M6 12h10" {...stroke} /></>; break;
    case 'play': body = <Path d="M7 4l13 8-13 8z" {...stroke} />; break;
  }
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>{body}</Svg>;
}

// ── 주 버튼 (폭 전체 1개, 원칙 1) ──
export function PrimaryAction({ label, icon, onPress, tone = 'primary', disabled = false, busy = false, accessibilityHint, style }: {
  label: string;
  icon?: ActionIconName;
  onPress: () => void;
  tone?: 'primary' | 'success';
  /** 상태 때문에 못 누름: 진짜 비활성(토스트 없음) */
  disabled?: boolean;
  /** 처리 중: 눌림만 막고 바탕 유지 + 스피너 */
  busy?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const labelColor = useGlassButtonTextColor(tone);
  const showDisabled = disabled && !busy;
  const color = showDisabled ? theme.disabledText : labelColor;
  return (
    <GlassButton
      tone={tone}
      onPress={onPress}
      disabled={disabled || busy}
      showDisabled={showDisabled}
      style={[styles.primary, style]}
      accessibilityLabel={label}
      accessibilityHint={showDisabled ? accessibilityHint : undefined}
      accessibilityState={{ disabled: disabled || busy, busy }}
    >
      <View style={styles.row}>
        {busy ? <ActivityIndicator size="small" color={color} /> : icon ? <ActionIcon name={icon} size={ACTION.primaryIconSize} color={color} /> : null}
        <GlassText style={styles.primaryText} color={color} numberOfLines={1}>{label}</GlassText>
      </View>
    </GlassButton>
  );
}

// ── 작은 유리 버튼 (높이 44, 아이콘+글자, 원칙 5) ──
export function SmallAction({ label, icon, onPress, disabled = false, danger = false, accent = false, floating = true, accessibilityLabel, accessibilityHint, style }: {
  label: string;
  /** 261222_53 B안: 이어지는 글자 버튼·할 일 버튼(송금 완료 등) = 글자 accent */
  accent?: boolean;
  /** 보이는 글자가 짧을 때 스크린리더 이름(예: "추가" → "지출 추가") */
  accessibilityLabel?: string;
  icon?: ActionIconName;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** 사진 위에 바로 놓이면 true(흐림 + 사진 위 받침), 판 안이면 false */
  floating?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const base = useGlassButtonTextColor('secondary');
  const color = disabled ? theme.disabledText : danger ? (floating ? theme.dangerOnGlass : theme.dangerText) : accent ? theme.accent : base;
  return (
    <GlassButton
      tone="secondary"
      onPress={onPress}
      disabled={disabled}
      showDisabled={false}
      floating={floating}
      flat={disabled}
      style={[styles.small, style]}
      hitSlop={touchSlop(ACTION.smallHeight)}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={disabled ? accessibilityHint : undefined}
      accessibilityState={{ disabled }}
    >
      <View style={styles.row}>
        {icon ? <ActionIcon name={icon} size={ACTION.smallIconSize} color={color} /> : null}
        <GlassText style={styles.smallText} color={color} numberOfLines={1}>{label}</GlassText>
      </View>
    </GlassButton>
  );
}

// ── 빠른 메뉴 줄 (칸 54, 2~4칸, 원칙 2·3·4·5·11) ──
export type QuickAction = {
  key: string;
  label: string;
  icon: ActionIconName;
  onPress: () => void;
  disabled?: boolean;
  /** 비활성일 때 스크린리더 안내 */
  disabledHint?: string;
};

export function QuickActionRow({ items, blurOff = false }: { items: QuickAction[]; blurOff?: boolean }) {
  const styles = useStyles();
  const { fontScale } = useWindowDimensions();
  if (items.length === 0) return null;
  if (items.length === 1) {
    const [only] = items;
    return <SmallAction label={only.label} icon={only.icon} onPress={only.onPress} disabled={only.disabled} accessibilityHint={only.disabledHint} style={styles.singleQuick} />;
  }
  const large = isLargeFontScale(fontScale);
  return (
    <View style={[styles.quickRow, items.length < 4 ? styles.quickRowCentered : styles.quickRowSpread]}>
      {items.map((item) => <QuickTile key={item.key} item={item} large={large} blurOff={blurOff} />)}
    </View>
  );
}

function QuickTile({ item, large, blurOff }: { item: QuickAction; large: boolean; blurOff: boolean }) {
  const styles = useStyles();
  const { theme } = useTheme();
  const base = useGlassButtonTextColor('secondary');
  const color = item.disabled ? theme.disabledText : base;
  return (
    <Pressable
      onPress={item.onPress}
      disabled={item.disabled}
      style={({ pressed }) => [styles.quickHit, large && styles.quickHitLarge, pressed && !item.disabled && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityHint={item.disabled ? item.disabledHint : undefined}
      accessibilityState={{ disabled: Boolean(item.disabled) }}
    >
      {/* 261223_55 (점검 4 옛 유리): 받침 = surface 단색 */}
      <View style={[styles.quickTile, { borderRadius: ACTION.quickTileRadius }]}>
        <ActionIcon name={item.icon} size={ACTION.quickIconSize} color={color} />
      </View>
      <View style={styles.quickLabelBed}>
        <GlassText style={styles.quickLabel} color={color} numberOfLines={2}>{item.label}</GlassText>
      </View>
    </Pressable>
  );
}

// ── 머리줄 ⋯ 원 (44, 원칙 6·10) ──
export function MoreButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const color = useGlassButtonTextColor('secondary');
  return (
    <Pressable onPress={onPress} hitSlop={touchSlop(ACTION.moreSize)} style={styles.more} accessibilityRole="button" accessibilityLabel="더 보기">
      {/* 261223_55 (점검 4 옛 유리): 유리 원 대신 바탕 없는 44 자리(규격 4-5 머리줄 버튼) */}
      <View style={styles.morePress}>
        <ActionIcon name="more" size={ACTION.moreIconSize} color={color} />
      </View>
    </Pressable>
  );
}

// ── ⋯ 시트 (원칙 6·7) ──
export type MoreSheetItem = {
  key: string;
  label: string;
  icon?: ActionIconName;
  /** 위험 항목: 구분선 아래 빨강, 이름 끝 "…" */
  danger?: boolean;
  /** 보조 글자(모임 고르기의 인원 등) */
  detail?: string;
  /** 시트가 닫힌 뒤 실행된다(확인창이 시트 위에 겹치지 않게) */
  onPress: () => void;
};

export function MoreSheet({ visible, title, items, onClose }: {
  visible: boolean;
  title?: string;
  items: MoreSheetItem[];
  onClose: () => void;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const bottomInset = useSheetBottomInset();
  const pending = useRef<(() => void) | null>(null);
  const firstItem = useRef<ComponentRef<typeof Pressable>>(null);

  const runPending = () => {
    const action = pending.current;
    pending.current = null;
    action?.();
  };
  const choose = (item: MoreSheetItem) => {
    pending.current = item.onPress;
    onClose();
    // iOS는 Modal이 다 닫힌 뒤(onDismiss) 확인창을 띄워야 보인다. Android는 다음 틱
    if (Platform.OS !== 'ios') setTimeout(runPending, 0);
  };

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      const node = firstItem.current ? findNodeHandle(firstItem.current) : null;
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }, 300);
    return () => clearTimeout(timer);
  }, [visible]);

  const normal = items.filter((item) => !item.danger);
  const danger = items.filter((item) => item.danger);
  const renderItem = (item: MoreSheetItem, index: number) => {
    const color = item.danger ? theme.danger : theme.ink;
    return (
      <Pressable
        key={item.key}
        ref={index === 0 ? firstItem : undefined}
        onPress={() => choose(item)}
        style={({ pressed }) => [styles.sheetItem, pressed && styles.sheetItemPressed]}
        accessibilityRole="button"
        accessibilityLabel={item.detail ? `${item.label}, ${item.detail}` : item.label}
      >
        {item.icon ? <ActionIcon name={item.icon} size={ACTION.sheetIconSize} color={color} /> : null}
        <GlassText style={styles.sheetItemText} color={color} numberOfLines={1}>{item.label}</GlassText>
        {item.detail ? <GlassText style={styles.sheetItemDetail} numberOfLines={1}>{item.detail}</GlassText> : null}
      </Pressable>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onDismiss={() => { if (Platform.OS === 'ios') runPending(); }}
      {...SHEET_MODAL_PROPS}
    >
      <ModalGlassScope>
        <View style={styles.backdrop}>
          {/* 바깥 누르기 = 닫기(손가락용). 스크린리더는 아래 손잡이 "닫기"로 닫는다 */}
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} importantForAccessibility="no" accessibilityElementsHidden />
          {/* 261222_46: 펼침 최대 540 가운데, 항목이 많으면 시트 안 스크롤(제목은 위에 고정) */}
          <View style={[styles.sheet, { maxHeight: Math.round(windowHeight * ACTION.sheetMaxHeightRatio), paddingBottom: SPACE.side + bottomInset }]} accessibilityViewIsModal>
            <Pressable onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 40, right: 40 }} style={styles.handleHit} accessibilityRole="button" accessibilityLabel="닫기">
              <View style={styles.handle} />
            </Pressable>
            {title ? <GlassText style={styles.sheetTitle} accessibilityRole="header">{title}</GlassText> : null}
            <ScrollView style={styles.sheetScroll} bounces={false} showsVerticalScrollIndicator>
              {normal.map((item, index) => renderItem(item, index))}
              {danger.length > 0 && normal.length > 0 ? <View style={styles.separator} /> : null}
              {danger.map((item, index) => renderItem(item, normal.length + index))}
            </ScrollView>
          </View>
        </View>
      </ModalGlassScope>
    </Modal>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  // B안 규격 4-1: 긴 버튼 폭은 좌우 24 남기고 전체, 최대 420 (261222_53)
  primary: { alignSelf: 'center', width: '100%', maxWidth: LAYOUT.longMax, minHeight: ACTION.primaryHeight, paddingHorizontal: 18, marginTop: 4, marginBottom: ACTION.primaryGapBelow },
  primaryText: { fontSize: ACTION.primaryFontSize, fontWeight: '800' },
  small: { alignSelf: 'center', minHeight: ACTION.smallHeight, paddingHorizontal: ACTION.smallPadX },
  smallText: { fontSize: ACTION.smallFontSize, fontWeight: '800' },
  singleQuick: { marginBottom: ACTION.quickGapBelow },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: ACTION.quickGapBelow },
  quickRowCentered: { justifyContent: 'center', gap: ACTION.quickGapCentered },
  quickRowSpread: { justifyContent: 'space-between' },
  quickHit: { minWidth: ACTION.quickHitMinWidth, maxWidth: ACTION.quickHitMaxWidth, minHeight: ACTION.quickHitMinHeight, alignItems: 'center', gap: 6, paddingVertical: 4 },
  quickHitLarge: { minWidth: ACTION.quickHitMinWidthLargeText },
  pressed: { transform: [{ scale: 0.97 }] },
  quickTile: { width: ACTION.quickTileSize, height: ACTION.quickTileSize, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surface },
  // 글자 받침 = 사진 위 보조 받침(photoSecondaryGlassCore, C·B 흰 .68 / A 어두운 .64)
  quickLabelBed: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  quickLabel: { fontSize: ACTION.quickLabelFontSize, lineHeight: ACTION.quickLabelLineHeight, fontWeight: '800', textAlign: 'center' },
  more: { width: ACTION.moreSize, height: ACTION.moreSize },
  morePress: { width: ACTION.moreSize, height: ACTION.moreSize, alignItems: 'center', justifyContent: 'center' },
  // 261222_54c B안 규격 4-8·4-9: 아래에 붙은 시트(surface, 위 모서리 22, 그림자), 손잡이 36×4 line, 제목 section, 줄 48·글자 16, 위험은 맨 아래 danger
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim },
  sheet: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', backgroundColor: t.surface, borderTopLeftRadius: GLASS_SHEET_RADIUS, borderTopRightRadius: GLASS_SHEET_RADIUS, boxShadow: `0px 8px 28px ${t.glassShadow}`, paddingTop: 2, paddingBottom: SPACE.side },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  handleHit: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: t.line },
  sheetTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', paddingHorizontal: SPACE.side, paddingBottom: SPACE.smallGap },
  sheetItem: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: ROW.fieldHeight, paddingHorizontal: SPACE.side },
  sheetItemPressed: { backgroundColor: t.surfaceAlt },
  sheetItemText: { ...typeStyle('body', t.isDark), flexShrink: 1, fontSize: 16 },
  sheetItemDetail: { ...typeStyle('small', t.isDark), marginLeft: 'auto', color: t.muted },
  separator: { height: 1, backgroundColor: t.line, marginVertical: SPACE.smallGap, marginHorizontal: SPACE.side },
}));
