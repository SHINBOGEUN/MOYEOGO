import { useRef, useState, type ReactNode, type Ref } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { LAYOUT, PHOTO, ROW, SPACE, typeStyle } from '../theme/typography';
import { GLASS_SHEET_RADIUS, ModalGlassScope } from './GlassSurface';
import { GlassToggle } from './GlassButton';
import { GlassText } from './GlassText';
import { SkyBand, useInputFont } from './BParts';
import { ActionIcon, type ActionIconName } from './ScreenActions';
import { SHEET_MODAL_PROPS, useSheetBottomInset } from './sheetInsets';

// B안 나머지 화면 부품 (작업지시 261222_54a, 규격 docs/02_디자인/B안_규격.md §4-3·4-4·4-8·4-11).
// 색은 테마 토큰만, 크기는 src/theme/typography.ts(ROW·SPACE·LAYOUT)만. 판·테두리·그림자 없음(시트만 그림자).

/** 구역 제목 (규격 8 머리말): section 가운데, 개수는 같은 줄 meta muted, 새로고침 ↻은 오른쪽 44 아이콘 버튼 */
export function BSectionHead({ title, count, onRefresh, style }: { title: string; count?: string; onRefresh?: () => void; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { theme } = useTheme();
  return (
    <View style={[styles.sectionRow, style]}>
      {onRefresh ? <View style={styles.sectionSide} /> : null}
      <GlassText style={styles.sectionTitle} accessibilityRole="header">
        {title}{count ? <GlassText style={styles.sectionCount}> {count}</GlassText> : null}
      </GlassText>
      {onRefresh ? (
        <Pressable onPress={onRefresh} style={({ pressed }) => [styles.iconButton, pressed && styles.pressedRound]} accessibilityRole="button" accessibilityLabel={`${title} 새로고침`} hitSlop={2}>
          <Svg width={ROW.checkIcon} height={ROW.checkIcon} viewBox="0 0 24 24" accessible={false}>
            <Path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5" stroke={theme.ink} strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
      ) : null}
    </View>
  );
}

/** 사람 표시 (규격 4-4): 사진이 있으면 원, 없으면 selected 바탕 원에 이름 첫 글자 */
export function BAvatar({ name, uri, size = ROW.avatar, textSize }: { name: string; uri?: string | null; size?: number; textSize?: number }) {
  const styles = useStyles();
  const { theme } = useTheme();
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]} accessible={false}>
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : <GlassText style={[typeStyle('body', theme.isDark), { color: theme.ink }, textSize ? { fontSize: textSize, lineHeight: Math.round(textSize * 1.3) } : null]}>{name.trim().slice(0, 1) || '·'}</GlassText>}
    </View>
  );
}

/** 목록 줄 (규격 4-4): 최소 64, 위아래 14, 이름 body ink, 둘째 줄 meta muted, 오른쪽 값 또는 작은 글자 버튼 하나. 꺾쇠는 설정 줄만 */
export function BListRow({ title, sub, subNode, leading, right, below, onPress, chevron = false, muted = false, accessibilityLabel, style, titleStyle }: {
  title: string;
  sub?: string | null;
  subNode?: ReactNode;
  leading?: ReactNode;
  right?: ReactNode;
  /** 둘째 줄 아래 왼쪽 정렬 작은 글자 버튼 등 */
  below?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  /** 수락 대기 등: 이름도 muted */
  muted?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<import('react-native').TextStyle>;
}) {
  const styles = useStyles();
  const body = (
    <>
      {leading}
      <View style={styles.rowMain}>
        <GlassText style={[styles.rowTitle, muted && styles.mutedText, titleStyle]}>{title}</GlassText>
        {sub ? <GlassText style={styles.rowSub}>{sub}</GlassText> : null}
        {subNode}
        {below}
      </View>
      {right}
      {chevron ? <GlassText style={styles.chevron} accessible={false}>›</GlassText> : null}
    </>
  );
  if (!onPress) return <View style={[styles.row, style]} accessibilityLabel={accessibilityLabel}>{body}</View>;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, style, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {body}
    </Pressable>
  );
}

function CheckMark({ color }: { color: string }) {
  return (
    <Svg width={ROW.checkIcon} height={ROW.checkIcon} viewBox="0 0 24 24" accessible={false}>
      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** 하나만 고르는 목록 줄 (규격 4-3): 높이 56, 오른쪽 체크 24 accent. 동그라미 라디오 없음. multi = 여러 개 고르기(checkbox로 읽음) */
export function BCheckRow({ label, sub, checked, onPress, leading, disabled = false, multi = false, trailingText, accessibilityLabel }: {
  label: string;
  sub?: string;
  checked: boolean;
  onPress: () => void;
  leading?: ReactNode;
  disabled?: boolean;
  multi?: boolean;
  /** 오른쪽 보조 글자(예: "추가됨") */
  trailingText?: string;
  accessibilityLabel?: string;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked, disabled } : { selected: checked, checked, disabled }}
      accessibilityLabel={accessibilityLabel ?? (sub ? `${label}, ${sub}` : label)}
    >
      {leading}
      <View style={styles.rowMain}>
        <GlassText style={[styles.rowTitle, disabled && styles.disabledText]}>{label}</GlassText>
        {sub ? <GlassText style={styles.checkSub}>{sub}</GlassText> : null}
      </View>
      {trailingText ? <GlassText style={styles.checkSub}>{trailingText}</GlassText> : null}
      <View style={styles.checkSlot}>{checked ? <CheckMark color={disabled ? theme.disabledText : theme.accent} /> : null}</View>
    </Pressable>
  );
}

/** 스위치 줄 (규격 4-3): 52×32, 줄 전체가 누르는 자리 */
export function BSwitchRow({ label, sub, checked, onPress, disabled = false }: { label: string; sub?: string; checked: boolean; onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
    >
      <View style={styles.rowMain}>
        <GlassText style={[styles.rowTitle, disabled && styles.disabledText]}>{label}</GlassText>
        {sub ? <GlassText style={styles.rowSub}>{sub}</GlassText> : null}
      </View>
      <GlassToggle checked={checked} disabled={disabled} />
    </Pressable>
  );
}

/** 빈 상태 (규격 4-11): 하늘 띠 2.2:1 + section 한 줄 + meta 한 줄 + (긴 버튼) */
export function BEmpty({ title, meta, children, sky = true }: { title: string; meta?: string; children?: ReactNode; sky?: boolean }) {
  const styles = useStyles();
  return (
    <View>
      {sky ? <SkyBand style={styles.emptySky} /> : null}
      <View style={styles.col}>
        <GlassText style={styles.emptyTitle} accessibilityRole="header">{title}</GlassText>
        {meta ? <GlassText style={styles.meta}>{meta}</GlassText> : null}
        {children}
      </View>
    </View>
  );
}

/**
 * 시트 (규격 4-8): 아래에서 올라옴. surface 바탕, 위 모서리 22, 손잡이 36×4 line, 제목 section 가운데, 안쪽 좌우 24,
 * 최대 높이 화면의 88%, 넘치면 안에서 스크롤. footer(긴 버튼)는 시트 맨 아래 고정. 뒤 scrim, 뒤를 누르거나 뒤로 가기로 닫힘.
 */
export function BSheet({ visible, title, onClose, children, footer, closeDisabled = false }: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  /** 처리 중이면 닫지 않음 */
  closeDisabled?: boolean;
}) {
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const bottomInset = useSheetBottomInset();
  const close = () => { if (!closeDisabled) onClose(); };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} {...SHEET_MODAL_PROPS}>
      <ModalGlassScope>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} importantForAccessibility="no" accessibilityElementsHidden />
          <View style={[styles.sheet, { maxHeight: Math.round(height * 0.88), paddingBottom: bottomInset }]} accessibilityViewIsModal>
            <Pressable onPress={close} hitSlop={{ top: 10, bottom: 10, left: 40, right: 40 }} style={styles.handleHit} accessibilityRole="button" accessibilityLabel="닫기">
              <View style={styles.handle} />
            </Pressable>
            <GlassText style={styles.sheetTitle} accessibilityRole="header">{title}</GlassText>
            <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetBody} automaticallyAdjustKeyboardInsets>
              {children}
            </ScrollView>
            {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
          </View>
        </View>
      </ModalGlassScope>
    </Modal>
  );
}

/**
 * 입력칸 (규격 4-2, 앱 Field flat과 같은 모양): 상자 없음, 이름 small muted, 글자 body ink 높이 48, 아래 선 1px fieldEdge,
 * 입력 중 2px accent. 여러 줄은 최소 120. 부품 파일(시트·내기)에서 쓰는 작은 판 (261222_54b)
 */
export function BField({ label, multiline = false, style, inputRef, ...input }: Omit<TextInputProps, 'style'> & { label: string; multiline?: boolean; style?: StyleProp<ViewStyle>; inputRef?: Ref<TextInputInstance> }) {
  const styles = useStyles();
  const { theme } = useTheme();
  const font = useInputFont();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, style]}>
      <GlassTextLabel text={label} />
      <TextInput
        {...input}
        ref={inputRef}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        placeholderTextColor={theme.placeholder}
        selectionColor={theme.accent}
        cursorColor={theme.accent}
        keyboardAppearance={theme.keyboardAppearance}
        onFocus={(event) => { setFocused(true); input.onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); input.onBlur?.(event); }}
        style={[styles.fieldInput, font, multiline && styles.fieldMulti, focused ? styles.fieldFocused : styles.fieldIdle]}
        accessibilityLabel={input.accessibilityLabel ?? label}
      />
    </View>
  );
}

function GlassTextLabel({ text }: { text: string }) {
  const styles = useStyles();
  return <GlassText style={styles.fieldLabel}>{text}</GlassText>;
}

const CHROME_PATHS = { back: 'M15 5l-7 7 7 7', forward: 'M9 5l7 7-7 7', close: 'M6 6l12 12M18 6L6 18' } as const;

/** 아이콘 버튼 (규격 4-1): 44×44, 아이콘 24, 눌림 soft 원, 읽어 주는 이름 필수. back = 뒤로 꺾쇠, forward = 앞으로, close = 닫기 × (261222_54c) */
export function BIconButton({ icon, label, onPress, disabled = false, color }: { icon: ActionIconName | keyof typeof CHROME_PATHS; label: string; onPress: () => void; disabled?: boolean; color?: string }) {
  const styles = useStyles();
  const { theme } = useTheme();
  const tint = disabled ? theme.disabledText : color ?? theme.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.iconButton, pressed && styles.pressedRound]} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} hitSlop={2}>
      {icon in CHROME_PATHS ? (
        <Svg width={ROW.checkIcon} height={ROW.checkIcon} viewBox="0 0 24 24" accessible={false}>
          <Path d={CHROME_PATHS[icon as keyof typeof CHROME_PATHS]} stroke={tint} strokeWidth={1.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : <ActionIcon name={icon as ActionIconName} size={ROW.checkIcon} color={tint} />}
    </Pressable>
  );
}

/** 시트를 먼저 닫고 동작을 부르는 도우미(확인 창이 시트 위에 겹치지 않게). ExpenseDetailSheet와 같은 방식 */
export function useCloseThen(onClose: () => void) {
  const pending = useRef<(() => void) | null>(null);
  return (action: () => void) => {
    pending.current = action;
    onClose();
    setTimeout(() => { const run = pending.current; pending.current = null; run?.(); }, Platform.OS === 'ios' ? 350 : 0);
  };
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  col: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', paddingHorizontal: SPACE.side },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.sectionTitleBelow - SPACE.smallGap, minHeight: ROW.iconButton },
  sectionSide: { width: ROW.iconButton },
  sectionTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', flexShrink: 1 },
  sectionCount: { ...typeStyle('meta', t.isDark), color: t.muted },
  iconButton: { width: ROW.iconButton, height: ROW.iconButton, alignItems: 'center', justifyContent: 'center' },
  pressedRound: { backgroundColor: t.surfaceAlt, borderRadius: ROW.iconButton / 2 },
  avatar: { backgroundColor: t.selected, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  row: { minHeight: ROW.min, paddingVertical: ROW.padY, paddingHorizontal: SPACE.side, flexDirection: 'row', alignItems: 'center', gap: 16 },
  rowMain: { flex: 1, minWidth: 0 },
  rowTitle: { ...typeStyle('body', t.isDark), color: t.ink },
  rowSub: { ...typeStyle('meta', t.isDark), color: t.muted },
  mutedText: { color: t.muted },
  disabledText: { color: t.disabledText },
  chevron: { ...typeStyle('section', t.isDark), color: t.faint },
  pressed: { backgroundColor: t.surfaceAlt },
  checkRow: { minHeight: ROW.check, paddingHorizontal: SPACE.side, flexDirection: 'row', alignItems: 'center', gap: 16 },
  checkSub: { ...typeStyle('small', t.isDark), color: t.muted },
  checkSlot: { width: ROW.checkIcon, height: ROW.checkIcon },
  emptySky: { width: '100%', aspectRatio: PHOTO.rowAspect, marginBottom: SPACE.titleTop },
  emptyTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', marginBottom: SPACE.titleToDesc },
  meta: { ...typeStyle('meta', t.isDark), color: t.muted, textAlign: 'center' },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim },
  sheet: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', backgroundColor: t.surface, borderTopLeftRadius: GLASS_SHEET_RADIUS, borderTopRightRadius: GLASS_SHEET_RADIUS, boxShadow: `0px 8px 28px ${t.glassShadow}` },
  handleHit: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: t.line },
  sheetTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', paddingHorizontal: SPACE.side, marginBottom: SPACE.smallGap },
  sheetBody: { paddingHorizontal: SPACE.side, paddingBottom: SPACE.side },
  field: { marginBottom: ROW.fieldGap },
  fieldLabel: { ...typeStyle('small', t.isDark), color: t.muted },
  fieldInput: { ...typeStyle('body', t.isDark), color: t.ink, minHeight: ROW.fieldHeight, paddingHorizontal: 0, paddingVertical: SPACE.smallGap },
  fieldMulti: { minHeight: ROW.fieldMulti },
  fieldIdle: { borderBottomWidth: 1, borderColor: t.fieldEdge },
  fieldFocused: { borderBottomWidth: 2, borderColor: t.accent },
  sheetFooter: { paddingHorizontal: SPACE.side, paddingTop: SPACE.smallGap, paddingBottom: SPACE.side + SPACE.smallGap },
}));

