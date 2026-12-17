import { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { KeyboardActionAccessory } from './KeyboardActionAccessory';
import { GlassText } from './GlassText';
import { KOREAN_REGIONS, type RegionNode } from '../data/koreanRegions';
import { GLASS_SHEET_RADIUS, GlassSurface, ModalGlassScope } from './GlassSurface';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';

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
      <GlassText variant="light" style={styles.label}>여행 지역</GlassText>
      <View style={styles.modeSwitch}>
        <Pressable onPress={() => { Keyboard.dismiss(); setMode('select'); }} style={[styles.modeButton, mode === 'select' && styles.selectedModeButton]} accessibilityRole="button">
          <Text style={[styles.modeText, mode === 'select' && styles.selectedModeText]}>지역 선택</Text>
        </Pressable>
        <Pressable onPress={() => setMode('manual')} style={[styles.modeButton, mode === 'manual' && styles.selectedModeButton]} accessibilityRole="button">
          <Text style={[styles.modeText, mode === 'manual' && styles.selectedModeText]}>직접 입력</Text>
        </Pressable>
      </View>
      {mode === 'select' ? (
        <Pressable
          onPress={() => { Keyboard.dismiss(); setPath([]); setFocusDetailAfterSelection(false); setVisible(true); }}
          style={styles.valueButton}
          accessibilityRole="button"
          accessibilityLabel="여행 지역 선택"
        >
          <Text style={[styles.valueText, !value && styles.placeholder]} numberOfLines={2}>
            {value || '지역을 선택해 주세요'}
          </Text>
          <Text style={styles.chevron}>›</Text>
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
          style={styles.textInput}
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
          <GlassText variant="light" style={styles.label}>상세 주소 (선택)</GlassText>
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
            style={styles.textInput}
            returnKeyType="done"
          />
          <KeyboardActionAccessory
            nativeID="trip-detail-address-keyboard-action"
            onPress={Keyboard.dismiss}
          />
        </View>
      ) : null}

      <Modal visible={visible} transparent animationType="slide" onRequestClose={close} onDismiss={focusAfterDismiss}>
        <ModalGlassScope>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="닫기" />
          <GlassSurface kind="strong" radius={GLASS_SHEET_RADIUS} style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <View>
                <GlassText style={styles.sheetTitle}>여행 지역 선택</GlassText>
                <GlassText variant="light" style={styles.sheetHint}>더 상세한 지역으로 들어가거나 현재 지역을 선택하세요.</GlassText>
              </View>
              <Pressable onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="닫기">
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.breadcrumbScroll}>
              <View style={styles.breadcrumbRow}>
                <Pressable onPress={() => setPath([])} style={styles.crumbButton}>
                  <GlassText variant="light" style={[styles.crumbText, path.length === 0 && styles.activeCrumb]}>전국</GlassText>
                </Pressable>
                {path.map((part, index) => (
                  <View key={`${part}-${index}`} style={styles.crumbPart}>
                    <GlassText variant="light" style={styles.crumbDivider}>›</GlassText>
                    <Pressable onPress={() => setPath((current) => current.slice(0, index + 1))} style={styles.crumbButton}>
                      <GlassText variant="light" style={[styles.crumbText, index === path.length - 1 && styles.activeCrumb]}>{part}</GlassText>
                    </Pressable>
                  </View>
                ))}
              </View>
            </ScrollView>

            {path.length > 0 ? (
              <Pressable onPress={chooseCurrent} style={styles.chooseCurrentButton} accessibilityRole="button">
                <Text style={styles.chooseCurrentText}>‘{path[path.length - 1]}’ 여기로 선택</Text>
              </Pressable>
            ) : null}

            <GlassText variant="light" style={styles.listHeading}>{path.length === 0 ? '시·도' : `${path[path.length - 1]} 아래 지역`}</GlassText>
            <ScrollView style={styles.optionsList}>
              {options.map((node) => (
                <Pressable key={node.name} onPress={() => choose(node)} style={styles.optionRow}>
                  <GlassText variant="light" style={styles.optionName}>{node.name}</GlassText>
                  <GlassText variant="light" style={styles.optionAction}>{node.children?.length ? '›' : '선택'}</GlassText>
                </Pressable>
              ))}
              {options.length === 0 ? <GlassText variant="light" style={styles.emptyText}>더 상세한 행정구역이 없습니다.</GlassText> : null}
            </ScrollView>
          </GlassSurface>
        </View>
        </ModalGlassScope>
      </Modal>
    </View>
  );
}

const useRegionPickerStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  field: { marginBottom: 17 },
  label: { color: t.ink, fontSize: 13, fontWeight: '700', marginBottom: 8, marginTop: 4 },
  modeSwitch: { flexDirection: 'row', backgroundColor: t.primaryPale, borderRadius: 4, padding: 4, marginBottom: 9 },
  modeButton: { flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  selectedModeButton: { backgroundColor: t.surface },
  modeText: { color: t.primaryPaleText, fontSize: 13, fontWeight: '700' },
  selectedModeText: { color: t.link },
  valueButton: { minHeight: 52, borderRadius: 5, borderWidth: 1, borderColor: t.fieldEdge, backgroundColor: t.fieldBg, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center' },
  valueText: { flex: 1, color: t.ink, fontSize: 14, lineHeight: 20 },
  placeholder: { color: t.placeholder },
  chevron: { color: t.link, fontSize: 24, marginLeft: 10 },
  textInput: { minHeight: 52, borderRadius: 5, borderWidth: 1, borderColor: t.fieldEdge, backgroundColor: t.fieldBg, paddingHorizontal: 15, color: t.ink, fontSize: 14 },
  detailField: { marginTop: 13 },
  // 떠 있는 시트: 좌우 8 · 아래 8, 모서리 24 (GLASS_SHEET_RADIUS, strong)
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim, paddingHorizontal: 8, paddingBottom: 8 },
  sheet: { maxHeight: '86%', paddingHorizontal: 20, paddingTop: 21, paddingBottom: 24 },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  sheetTitle: { color: t.ink, fontSize: 19, fontWeight: '800' },
  sheetHint: { color: t.glassMuted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: t.neutralPale, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: t.ink, fontSize: 23, lineHeight: 26 },
  breadcrumbScroll: { flexGrow: 0, marginBottom: 10 },
  breadcrumbRow: { flexDirection: 'row', alignItems: 'center' },
  crumbPart: { flexDirection: 'row', alignItems: 'center' },
  crumbButton: { paddingVertical: 8, paddingHorizontal: 3 },
  crumbText: { color: t.glassMuted, fontSize: 12, fontWeight: '600' },
  activeCrumb: { color: t.link, fontWeight: '800' },
  crumbDivider: { color: t.glassMuted, marginHorizontal: 5 },
  chooseCurrentButton: { minHeight: 43, backgroundColor: t.primaryPale, borderRadius: 4, alignItems: 'center', justifyContent: 'center', marginBottom: 15 },
  chooseCurrentText: { color: t.primaryPaleText, fontSize: 13, fontWeight: '800' },
  listHeading: { color: t.ink, fontSize: 13, fontWeight: '800', marginBottom: 8 },
  optionsList: { flexGrow: 0, minHeight: 110 },
  optionRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: t.line, paddingHorizontal: 3 },
  optionName: { color: t.ink, fontSize: 14, fontWeight: '600' },
  optionAction: { color: t.link, fontSize: 15, fontWeight: '700' },
  emptyText: { color: t.glassMuted, fontSize: 13, paddingVertical: 18, textAlign: 'center' },
}));
