import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, type TextInputInstance } from 'react-native';
import { KeyboardActionAccessory } from './KeyboardActionAccessory';
import { GlassText } from './GlassText';
import { KOREAN_REGIONS, type RegionNode } from '../data/koreanRegions';
import { GLASS_SHEET_RADIUS, ModalGlassScope } from './GlassSurface';
import { BIconButton } from './BForm';
import { useInputFont } from './BParts';
import { PrimaryAction } from './ScreenActions';
import { SHEET_MODAL_PROPS, useSheetBottomInset } from './sheetInsets';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { LAYOUT, ROW, SPACE, typeStyle } from '../theme/typography';

// 261222_54c B안 규격 8-5 지역 고르기: 누르는 칸(값 body, 아래 선) 또는 입력칸.
// 261223_55 (점검 1-6): 이름 칸과 같은 밑줄 칸. 알약 전환·꺾쇠 글리프 없음, "직접 입력"/"지역 선택"은 라벨 줄 오른쪽 글자 버튼.
// 시트(4-8): 제목 section + 닫기 → 지금 고른 경로 meta(앞 단계는 누르면 돌아감) → 줄 높이 56 목록(아래 지역이 있으면 꺾쇠)
// → 아래 고정 긴 버튼 "‘…’ 여기로 선택". 고르는 규칙·문구는 그대로.

function childrenAt(path: string[]): RegionNode[] {
  let current = KOREAN_REGIONS;
  for (const name of path) {
    const node = current.find((item) => item.name === name);
    if (!node?.children) return [];
    current = node.children;
  }
  return current;
}

export function RegionPicker({
  value,
  onChange,
  detailAddress,
  onDetailAddressChange,
  onInputFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  detailAddress: string;
  onDetailAddressChange: (value: string) => void;
  onInputFocus?: (input: TextInputInstance | null) => void;
}) {
  const styles = useRegionPickerStyles();
  const { theme } = useTheme();
  const inputFont = useInputFont();
  const { height: windowHeight } = useWindowDimensions();
  const bottomInset = useSheetBottomInset();
  const [visible, setVisible] = useState(false);
  const [path, setPath] = useState<string[]>([]);
  const [mode, setMode] = useState<'select' | 'manual'>('select');
  const [focusDetailAfterSelection, setFocusDetailAfterSelection] = useState(false);
  const destinationInput = useRef<TextInputInstance>(null);
  const detailAddressInput = useRef<TextInputInstance>(null);
  const options = useMemo(() => childrenAt(path), [path]);

  useEffect(() => {
    if (Platform.OS === 'ios' || !focusDetailAfterSelection || visible || !value.trim()) return;

    const focusTimer = setTimeout(() => {
      detailAddressInput.current?.focus();
      setFocusDetailAfterSelection(false);
    }, 300);

    return () => clearTimeout(focusTimer);
  }, [focusDetailAfterSelection, value, visible]);

  const close = () => setVisible(false);
  const focusAfterDismiss = () => {
    if (!focusDetailAfterSelection || visible) return;
    detailAddressInput.current?.focus();
    setFocusDetailAfterSelection(false);
  };
  const chooseCurrent = () => {
    if (path.length === 0) return;
    onChange(path.join(' '));
    setFocusDetailAfterSelection(true);
    close();
  };

  const choose = (node: RegionNode) => {
    const nextPath = [...path, node.name];
    if (node.children?.length) {
      setPath(nextPath);
      return;
    }
    onChange(nextPath.join(' '));
    setFocusDetailAfterSelection(true);
    close();
  };

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <GlassText style={styles.label}>여행 지역</GlassText>
        <Pressable
          onPress={() => { if (mode === 'manual') { Keyboard.dismiss(); setMode('select'); } else setMode('manual'); }}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={mode === 'manual' ? '여행 지역 목록에서 선택' : '여행 지역 직접 입력'}
        >
          {({ pressed }) => <GlassText style={[styles.modeText, pressed && styles.modePressed]}>{mode === 'manual' ? '지역 선택' : '직접 입력'}</GlassText>}
        </Pressable>
      </View>
      {mode === 'select' ? (
        <Pressable
          onPress={() => { Keyboard.dismiss(); setPath([]); setFocusDetailAfterSelection(false); setVisible(true); }}
          style={({ pressed }) => [styles.valueButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="여행 지역 선택"
        >
          <GlassText style={[styles.valueText, !value && styles.placeholder]} numberOfLines={2}>
            {value || '지역을 선택해 주세요'}
          </GlassText>
        </Pressable>
      ) : (
        <TextInput
          ref={destinationInput}
          value={value}
          onChangeText={onChange}
          onFocus={() => onInputFocus?.(destinationInput.current)}
          onSubmitEditing={() => {
            if (value.trim()) detailAddressInput.current?.focus();
            else Keyboard.dismiss();
          }}
          inputAccessoryViewID="trip-destination-keyboard-action"
          placeholder="예: 강원도 강릉시 경포대"
          placeholderTextColor={theme.placeholder}
          selectionColor={theme.focusEdge}
          cursorColor={theme.focusEdge}
          keyboardAppearance={theme.keyboardAppearance}
          style={[styles.textInput, inputFont]}
          returnKeyType={value.trim() ? 'next' : 'done'}
        />
      )}
      {mode === 'manual' ? (
        <KeyboardActionAccessory
          nativeID="trip-destination-keyboard-action"
          label={value.trim() ? '다음' : '완료'}
          onPress={() => {
            if (value.trim()) detailAddressInput.current?.focus();
            else Keyboard.dismiss();
          }}
        />
      ) : null}
      {value.trim().length > 0 ? (
        <View style={styles.detailField}>
          <GlassText style={styles.label}>상세 주소 (선택)</GlassText>
          <TextInput
            ref={detailAddressInput}
            value={detailAddress}
            onChangeText={onDetailAddressChange}
            onFocus={() => onInputFocus?.(detailAddressInput.current)}
            onSubmitEditing={Keyboard.dismiss}
            inputAccessoryViewID="trip-detail-address-keyboard-action"
            placeholder="예: 경포로 365 또는 숙소·장소 이름"
            placeholderTextColor={theme.placeholder}
            selectionColor={theme.focusEdge}
            cursorColor={theme.focusEdge}
            keyboardAppearance={theme.keyboardAppearance}
            style={[styles.textInput, inputFont]}
            returnKeyType="done"
          />
          <KeyboardActionAccessory
            nativeID="trip-detail-address-keyboard-action"
            onPress={Keyboard.dismiss}
          />
        </View>
      ) : null}

      <Modal visible={visible} transparent animationType="slide" onRequestClose={close} onDismiss={focusAfterDismiss} {...SHEET_MODAL_PROPS}>
        <ModalGlassScope>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} importantForAccessibility="no" accessibilityElementsHidden />
          <View style={[styles.sheet, { maxHeight: Math.round(windowHeight * 0.88), paddingBottom: SPACE.side + SPACE.smallGap + bottomInset }]} accessibilityViewIsModal>
            <View style={styles.sheetHeader}>
              <View style={styles.headerSide} />
              <GlassText style={styles.sheetTitle} accessibilityRole="header">여행 지역 선택</GlassText>
              <BIconButton icon="close" label="닫기" onPress={close} />
            </View>
            <GlassText style={styles.sheetHint}>더 상세한 지역으로 들어가거나 현재 지역을 선택하세요.</GlassText>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.breadcrumbScroll} contentContainerStyle={styles.breadcrumbRow}>
              <Pressable onPress={() => setPath([])} style={styles.crumbButton} accessibilityRole="button">
                <GlassText style={[styles.crumbText, path.length === 0 && styles.activeCrumb]}>전국</GlassText>
              </Pressable>
              {path.map((part, index) => (
                <View key={`${part}-${index}`} style={styles.crumbPart}>
                  <GlassText style={styles.crumbText}>,</GlassText>
                  <Pressable onPress={() => setPath((current) => current.slice(0, index + 1))} style={styles.crumbButton} accessibilityRole="button">
                    <GlassText style={[styles.crumbText, index === path.length - 1 && styles.activeCrumb]}>{part}</GlassText>
                  </Pressable>
                </View>
              ))}
            </ScrollView>

            <GlassText style={styles.listHeading}>{path.length === 0 ? '시·도' : `${path[path.length - 1]} 아래 지역`}</GlassText>
            <ScrollView style={styles.optionsList}>
              {options.map((node) => (
                <Pressable key={node.name} onPress={() => choose(node)} style={({ pressed }) => [styles.optionRow, pressed && styles.pressed]} accessibilityRole="button">
                  <GlassText style={styles.optionName}>{node.name}</GlassText>
                  <GlassText style={node.children?.length ? styles.optionChevron : styles.optionAction}>{node.children?.length ? '›' : '선택'}</GlassText>
                </Pressable>
              ))}
              {options.length === 0 ? <GlassText style={styles.emptyText}>더 상세한 행정구역이 없습니다.</GlassText> : null}
            </ScrollView>
            {path.length > 0 ? (
              <PrimaryAction label={`‘${path[path.length - 1]}’ 여기로 선택`} onPress={chooseCurrent} style={styles.chooseCurrentButton} />
            ) : null}
          </View>
        </View>
        </ModalGlassScope>
      </Modal>
    </View>
  );
}

const useRegionPickerStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  field: { marginBottom: ROW.fieldGap },
  label: { ...typeStyle('small', t.isDark), color: t.muted },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modeText: { ...typeStyle('small', t.isDark), color: t.accent },
  modePressed: { opacity: 0.6 },
  valueButton: { minHeight: ROW.fieldHeight, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: t.fieldEdge },
  pressed: { backgroundColor: t.surfaceAlt },
  valueText: { ...typeStyle('body', t.isDark), flex: 1, color: t.ink },
  placeholder: { color: t.placeholder },
  textInput: { ...typeStyle('body', t.isDark), minHeight: ROW.fieldHeight, borderBottomWidth: 1, borderColor: t.fieldEdge, paddingHorizontal: 0, paddingVertical: 0, color: t.ink },
  detailField: { marginTop: ROW.fieldGap },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim },
  sheet: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', backgroundColor: t.surface, borderTopLeftRadius: GLASS_SHEET_RADIUS, borderTopRightRadius: GLASS_SHEET_RADIUS, boxShadow: `0px 8px 28px ${t.glassShadow}`, paddingHorizontal: SPACE.side, paddingTop: SPACE.smallGap * 2, paddingBottom: SPACE.side + SPACE.smallGap },
  sheetHeader: { flexDirection: 'row', alignItems: 'center' },
  headerSide: { width: ROW.iconButton },
  sheetTitle: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', flex: 1 },
  sheetHint: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center' },
  breadcrumbScroll: { flexGrow: 0, marginTop: SPACE.smallGap },
  breadcrumbRow: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  crumbPart: { flexDirection: 'row', alignItems: 'center' },
  crumbButton: { minHeight: ROW.iconButton, justifyContent: 'center', paddingHorizontal: 4 },
  crumbText: { ...typeStyle('meta', t.isDark), color: t.muted },
  activeCrumb: { color: t.ink },
  listHeading: { ...typeStyle('small', t.isDark), color: t.muted, marginTop: SPACE.smallGap },
  optionsList: { flexGrow: 0, minHeight: 110, marginHorizontal: -SPACE.side },
  optionRow: { minHeight: ROW.check, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.side },
  optionName: { ...typeStyle('body', t.isDark), color: t.ink },
  optionChevron: { ...typeStyle('section', t.isDark), color: t.faint },
  optionAction: { ...typeStyle('buttonSm', t.isDark), color: t.accent },
  emptyText: { ...typeStyle('meta', t.isDark), color: t.muted, paddingVertical: SPACE.side, textAlign: 'center' },
  chooseCurrentButton: { marginTop: SPACE.smallGap * 2 },
}));
