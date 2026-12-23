import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Image, Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useAppFontsReady } from '../theme/AppFonts';
import { plexFontStyle } from '../theme/fonts';
import Svg, { Path } from 'react-native-svg';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import { NO_PHOTO_SKY, PHOTO_BADGE_SHADE, PHOTO_TOP_SHADE, type Theme, type ThemeGradient, type ThemeId } from '../theme/themes';
import { B_RADIUS, FORM, LAYOUT, PHOTO, ROW, SPACE, STATE, typeStyle, type TypeName } from '../theme/typography';
import { useReduceMotion } from './GlassButton';
import { GLASS_SHEET_RADIUS, ModalGlassScope } from './GlassSurface';
import { GlassText } from './GlassText';
import { PrimaryAction, SmallAction } from './ScreenActions';
import { SHEET_MODAL_PROPS, useSheetBottomInset } from './sheetInsets';

// B안 5화면 부품 (작업지시 261222_53, 규격 docs/02_디자인/B안_규격.md §1-3 하늘 · §4-11 띠 · §5 사진 · 8-8 숫자판).
// 색은 테마 토큰·NO_PHOTO_SKY·PHOTO_TOP_SHADE만, 크기는 src/theme/typography.ts만.

const gradientProps = (gradient: ThemeGradient) => ({
  colors: gradient.colors as unknown as readonly [string, string, ...string[]],
  locations: gradient.locations as unknown as readonly [number, number, ...number[]],
});

/** 사진이 없는 자리의 하늘 (규격 1-3, 시각 계산 없는 고정 색) */
export function SkyBand({ style, skyOf }: { style?: StyleProp<ViewStyle>; /** 다른 테마의 하늘(설정 테마 견본, 261222_54a) */ skyOf?: ThemeId }) {
  const { themeId } = useTheme();
  return <LinearGradient pointerEvents="none" {...gradientProps(NO_PHOTO_SKY[skyOf ?? themeId])} style={style} />;
}

/** 사진(가운데 자르기) 또는 하늘. uri가 빈 문자열이면 내려받기 대기 = skeleton */
export function PhotoOrSky({ uri, style, onPress, accessibilityLabel, children }: {
  uri?: string | null;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  children?: ReactNode;
}) {
  const styles = useStyles();
  // 261223_55 (점검 2 하늘 아래 끝 선): 하늘일 때는 칸 바탕(skeleton)을 깔지 않는다 — 하늘 끝(투명·가장자리)으로 회색이 비쳐 선처럼 보였음
  const sky = uri === undefined || uri === null;
  const box = [styles.photo, sky && styles.photoSky, style];
  const body = sky
    ? <SkyBand style={StyleSheet.absoluteFill} />
    : uri === ''
      ? <View style={[StyleSheet.absoluteFill, styles.skeleton]} />
      : <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessible={false} />;
  if (!onPress) return <View style={box}>{body}{children}</View>;
  return (
    <Pressable onPress={onPress} style={box} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {body}
      {children}
    </Pressable>
  );
}

/** 사진 위 머리줄 그늘 높이: 그늘을 까는 칸 맨 위에서 상태바(statusTop) + 머리줄 48 + 사라지는 72 */
export function topShadeHeight(statusTop = 0): number {
  return statusTop + PHOTO.shadeHold + PHOTO.shadeFade;
}

/**
 * 사진 위 머리줄 그늘 (규격 §5, 261223_56): 맨 위 .60 → 머리줄 아래 끝 .55 → 72 아래 0.
 * statusTop = 이 칸 맨 위가 상태바 밑에서 시작하면 상태바 높이, 상태바 아래에서 시작하면 0
 */
export function TopShade({ statusTop = 0 }: { statusTop?: number }) {
  const height = topShadeHeight(statusTop);
  const hold = (statusTop + PHOTO.shadeHold) / height;
  return <LinearGradient pointerEvents="none" colors={gradientProps(PHOTO_TOP_SHADE).colors} locations={[0, hold, 1]} style={[styles0.shade, { height }]} />;
}

/** 사진 칸 아래쪽 그늘 (규격 8-3, "대표"·"나만 보기" 글자 뒤 검정 0 → .5) */
export function BadgeShade() {
  return <LinearGradient pointerEvents="none" {...gradientProps(PHOTO_BADGE_SHADE)} style={styles0.badgeShade} />;
}

/** 화면 바탕 그라데이션 (규격 1-2). 앱 루트 밖(전체 화면 Modal)에서 같은 바탕을 깔 때 (261222_54b) */
export function ScreenGradient({ style }: { style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  return <LinearGradient pointerEvents="none" {...gradientProps(theme.bgGradient)} style={[StyleSheet.absoluteFill, style]} />;
}

/** 1단계 캡처 피드백 5: 펼친 화면 오른쪽 목록이 아래 막대에 칼같이 잘리지 않게 막대 바로 위를 바탕색으로 흐리게 */
export function BottomFade({ style }: { style?: StyleProp<ViewStyle> }) {
  const { theme } = useTheme();
  return <LinearGradient pointerEvents="none" colors={[`${theme.bg}00`, theme.bg]} style={[styles0.fade, style]} />;
}

const styles0 = StyleSheet.create({
  shade: { position: 'absolute', top: 0, left: 0, right: 0 },
  fade: { position: 'absolute', left: 0, right: 0, height: PHOTO.bottomFade },
  badgeShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: PHOTO.badgeShade },
});

/** 화면 안 띠 (규격 4-11): 오류 dangerPale, 확인 필요 warnPale, 완료 successPale. 할 일은 글자 버튼 하나 */
export function InlineBand({ tone, text, action }: { tone: 'danger' | 'warn' | 'success'; text: string; action?: ReactNode }) {
  const styles = useStyles();
  const { theme } = useTheme();
  const bg = tone === 'danger' ? theme.dangerPale : tone === 'warn' ? theme.warnPale : theme.successPale;
  const fg = tone === 'danger' ? theme.danger : tone === 'warn' ? theme.warnText : theme.successText;
  return (
    <View style={[styles.band, { backgroundColor: bg }]} accessibilityLiveRegion="polite">
      <GlassText style={styles.bandText} color={fg}>{text}</GlassText>
      {action}
    </View>
  );
}

/**
 * 불러오는 중 (규격 4-11): 실제 자리와 같은 크기의 skeleton 면. 밝기 1↔.55 1.4초 반복, 동작 줄이기면 멈춤.
 * .3초 안에 끝나면(그 전에 사라지면) 보이지 않는다 (작업지시 261222_54c)
 */
export function BSkeleton({ style, accessibilityLabel }: { style?: StyleProp<ViewStyle>; accessibilityLabel?: string }) {
  const styles = useStyles();
  const reduceMotion = useReduceMotion();
  const [shown, setShown] = useState(false);
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), STATE.skeletonDelayMs);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!shown || reduceMotion) { opacity.setValue(1); return; }
    const half = STATE.skeletonCycleMs / 2;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: STATE.skeletonDim, duration: half, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: half, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [shown, reduceMotion, opacity]);
  return (
    <Animated.View
      style={[styles.skeletonBox, style, { opacity: shown ? opacity : 0 }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
    />
  );
}

/** 앱 시작·계정 확인 중 (규격 8-17): 바탕 그라데이션 위 가운데 로고 "모여Go" title. 1초 넘으면 아래 meta 지금 문구. 도는 원 없음 */
export function BLoadingGate({ meta, children }: { meta: string; /** 로그인 진행 상세(진단) 등 */ children?: ReactNode }) {
  const styles = useStyles();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), STATE.gateMetaDelayMs);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={styles.gate} accessibilityRole="progressbar" accessibilityLabel={meta}>
      <GlassText style={styles.gateTitle} accessibilityRole="header">모여Go</GlassText>
      <GlassText style={[styles.gateMeta, !late && styles.hidden]} accessibilityLiveRegion="polite">{meta}</GlassText>
      {children}
    </View>
  );
}

/** 오류 화면 (규격 4-11·8-17): section 제목 + meta 이유 + 긴 버튼 "다시 시도". children = 아래 작은 글자 버튼(로그아웃 등) */
export function BErrorState({ title, reason, onRetry, children }: { title: string; reason?: string; onRetry: () => void; children?: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.gate}>
      <GlassText style={styles.errorTitle} accessibilityRole="header">{title}</GlassText>
      {reason ? <GlassText style={styles.gateMetaShown} accessibilityRole="alert">{reason}</GlassText> : null}
      <PrimaryAction label="다시 시도" onPress={onRetry} style={styles.errorRetry} />
      {children}
    </View>
  );
}

/** 키보드가 올라와 있는지 (로그인 사진 줄이기, 규격 8-15) */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setShown(true));
    const hide = Keyboard.addListener(hideEvent, () => setShown(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return shown;
}

const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'del'] as const;
export type PadKey = (typeof PAD_KEYS)[number];

/** 숫자판 (규격 8-8, 시안 .pad9): 3칸 × 4줄, 1~9 · 00 · 0 · 지우기. 눌림 soft 원 */
export function NumberPad({ onKey, keyHeight = FORM.padKey, compact = false }: { onKey: (key: PadKey) => void; keyHeight?: number; compact?: boolean }) {
  const styles = useStyles();
  const { theme } = useTheme();
  return (
    <View style={styles.pad}>
      {PAD_KEYS.map((key) => (
        <Pressable
          key={key}
          onPress={() => onKey(key)}
          style={({ pressed }) => [styles.padKey, { height: keyHeight, borderRadius: keyHeight / 2 }, pressed && styles.padKeyPressed]}
          accessibilityRole="button"
          accessibilityLabel={key === 'del' ? '한 자 지우기' : key}
        >
          {key === 'del' ? (
            <Svg width={FORM.padIcon} height={FORM.padIcon} viewBox="0 0 24 24" accessible={false}>
              <Path d="M9 6h11v12H9l-5-6zM12.5 10l4 4M16.5 10l-4 4" stroke={theme.ink} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          ) : (
            <GlassText style={[styles.padText, compact && styles.padTextShort]}>{key}</GlassText>
          )}
        </Pressable>
      ))}
    </View>
  );
}

/** 금액 문자열(숫자만)에 숫자판 키를 적용. 안전한 정수를 넘으면 그대로 */
export function applyPadKey(current: string, key: PadKey): string {
  if (key === 'del') return current.slice(0, -1);
  const next = (current === '0' ? '' : current) + key;
  const trimmed = next.replace(/^0+(?=\d)/, '');
  if (trimmed === '' || trimmed === '0' || trimmed === '00') return '';
  return Number.isSafeInteger(Number(trimmed)) ? trimmed : current;
}

/** 고르기 알약 (규격 4-3): 높이 46, 최소 폭 58, 모서리 23. 고름 = selected 바탕 + ink(낮·노을 600), 안 고름 = 바탕 없음 faint */
export function Pill({ label, selected, onPress, multi = false, height = FORM.pillHeight, meta = false, narrow = false }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** 여러 개 고르는 알약(참여자)은 checkbox로 읽어 준다 */
  multi?: boolean;
  height?: number;
  /** 자주 쓰는 내역 줄: meta 글자 */
  meta?: boolean;
  /** 펼친 화면 왼쪽 칸: 좌우 여백·최소 폭을 줄여 5명이 한 줄 (피드백 4) */
  narrow?: boolean;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.pill, narrow && styles.pillNarrow, { height, borderRadius: height / 2 }, selected && styles.pillSelected, pressed && !selected && styles.pillPressed]}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      accessibilityLabel={label}
      hitSlop={{ top: 2, bottom: 2 }}
    >
      <GlassText style={[meta ? typeStyle('meta', theme.isDark) : typeStyle('body', theme.isDark), { color: selected ? theme.ink : theme.faint }, selected && !theme.isDark && plexFontStyle('600')]} numberOfLines={1}>{label}</GlassText>
    </Pressable>
  );
}

/** 입력칸 글자 = 본문 글꼴 (규격 4-2 body: 밤 400 · 낮·노을 500). 글꼴을 못 읽었으면 null(시스템 글꼴) */
export function useInputFont(name: TypeName = 'body'): TextStyle | null {
  const ready = useAppFontsReady();
  const { theme } = useTheme();
  return ready ? plexFontStyle(typeStyle(name, theme.isDark).fontWeight) : null;
}

/**
 * 지출 상세 시트 (규격 8-8 상세): 지출 줄을 누르면. 수정·삭제는 기존 함수 그대로 부른다(삭제 확인 창도 기존 것).
 * canEdit = showExpenseRowActions (정산 완료면 버튼 없이 잠김 안내).
 */
export function ExpenseDetailSheet({ visible, title, amount, rows, note, canEdit, lockedText, onEdit, onDelete, onClose }: {
  visible: boolean;
  title: string;
  amount: string;
  rows: { label: string; value: string }[];
  note?: string | null;
  canEdit: boolean;
  lockedText: string;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const bottomInset = useSheetBottomInset();
  const pending = useRef<(() => void) | null>(null);
  const runPending = () => {
    const action = pending.current;
    pending.current = null;
    action?.();
  };
  // 시트를 먼저 닫고 기존 동작(수정 화면·삭제 확인 창)을 부른다
  const choose = (action: () => void) => {
    pending.current = action;
    onClose();
    if (Platform.OS !== 'ios') setTimeout(runPending, 0);
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onDismiss={() => { if (Platform.OS === 'ios') runPending(); }} {...SHEET_MODAL_PROPS}>
      <ModalGlassScope>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} importantForAccessibility="no" accessibilityElementsHidden />
          <View style={[styles.sheet, { maxHeight: Math.round(height * 0.88), paddingBottom: bottomInset }]} accessibilityViewIsModal>
            <Pressable onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 40, right: 40 }} style={styles.handleHit} accessibilityRole="button" accessibilityLabel="닫기">
              <View style={styles.handle} />
            </Pressable>
            <ScrollView bounces={false} contentContainerStyle={styles.sheetBody}>
              <GlassText style={styles.sheetTitle} accessibilityRole="header">{title}</GlassText>
              <GlassText style={styles.sheetAmount} numberOfLines={1} adjustsFontSizeToFit>{amount}</GlassText>
              {rows.map((row) => (
                <View key={row.label} style={styles.sheetRow}>
                  <GlassText style={styles.sheetRowLabel}>{row.label}</GlassText>
                  <GlassText style={styles.sheetRowValue}>{row.value}</GlassText>
                </View>
              ))}
              {note ? <GlassText style={styles.sheetNote}>{note}</GlassText> : null}
              {canEdit ? (
                <>
                  <PrimaryAction label="수정" onPress={() => choose(onEdit)} style={styles.sheetPrimary} />
                  <SmallAction label="삭제" danger floating={false} onPress={() => choose(onDelete)} />
                </>
              ) : <GlassText style={styles.sheetNote}>{lockedText}</GlassText>}
            </ScrollView>
          </View>
        </View>
      </ModalGlassScope>
    </Modal>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  photo: { overflow: 'hidden', backgroundColor: t.skeleton },
  photoSky: { backgroundColor: 'transparent' },
  skeleton: { backgroundColor: t.skeleton },
  skeletonBox: { height: ROW.min, borderRadius: B_RADIUS.band, backgroundColor: t.skeleton },
  gate: { flex: 1, width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.side },
  gateTitle: { ...typeStyle('title', t.isDark), color: t.ink, textAlign: 'center' },
  gateMeta: { ...typeStyle('meta', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.titleToDesc },
  gateMetaShown: { ...typeStyle('meta', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.titleToDesc },
  hidden: { opacity: 0 },
  errorTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center' },
  errorRetry: { marginTop: SPACE.descToContent - SPACE.smallGap * 2, marginBottom: SPACE.smallGap },
  band: { borderRadius: B_RADIUS.band, paddingVertical: 14, paddingHorizontal: 16, gap: 4, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' },
  bandText: { ...typeStyle('meta', t.isDark), flexShrink: 1, minWidth: 0 },
  pad: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: SPACE.side - 4 },
  padKey: { width: '33.333%', alignItems: 'center', justifyContent: 'center' },
  padKeyPressed: { backgroundColor: t.surfaceAlt },
  padText: { color: t.ink, fontSize: FORM.padKeySize, fontWeight: t.isDark ? '300' : '400' },
  padTextShort: { fontSize: FORM.padKeySizeShort },
  pill: { minWidth: FORM.pillMinWidth, paddingHorizontal: FORM.pillPadX, alignItems: 'center', justifyContent: 'center' },
  pillNarrow: { minWidth: FORM.narrowPillMinWidth, paddingHorizontal: FORM.narrowPillPadX },
  pillSelected: { backgroundColor: t.selected },
  pillPressed: { backgroundColor: t.surfaceAlt },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim },
  sheet: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', backgroundColor: t.surface, borderTopLeftRadius: GLASS_SHEET_RADIUS, borderTopRightRadius: GLASS_SHEET_RADIUS, boxShadow: `0px 8px 28px ${t.glassShadow}` },
  handleHit: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20 },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: t.line },
  sheetBody: { paddingHorizontal: SPACE.side, paddingBottom: SPACE.side + 8 },
  sheetTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center' },
  sheetAmount: { ...typeStyle('amountL', t.isDark), color: t.ink, textAlign: 'center', marginTop: SPACE.smallGap, marginBottom: SPACE.titleTop, fontVariant: ['tabular-nums'] },
  sheetRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 },
  sheetRowLabel: { ...typeStyle('meta', t.isDark), color: t.muted },
  sheetRowValue: { ...typeStyle('meta', t.isDark), color: t.ink, flexShrink: 1, minWidth: 0, textAlign: 'right' },
  sheetNote: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.smallGap * 2 },
  sheetPrimary: { marginTop: SPACE.titleTop, marginBottom: SPACE.smallGap },
}));
