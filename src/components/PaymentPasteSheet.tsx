import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions, type TextInputInstance } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { GlassText } from './GlassText';
import { GlassButton } from './GlassButton';
import { GLASS_SHEET_RADIUS, GlassSurface, ModalGlassScope } from './GlassSurface';
import { makeStyleHook, useTheme } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { parsePaymentAmount } from '../domain/paymentMessageParser';

// 결제 문자 붙여넣기 시트 (docs/02_디자인/261217_결제_잊음방지.md §3·§5·§6·§7).
// 원문은 이 컴포넌트 state에만 있고 시트가 닫히면 지운다. 저장·로그·네트워크로 보내지 않는다.

type Phase =
  | { kind: 'input' }
  | { kind: 'found'; amount: number }
  | { kind: 'replace'; amount: number }
  | { kind: 'notFound' }
  | { kind: 'cancel' };

const READ_DELAY_MS = 300;
const IOS_NOTICE = '아이폰에서는 결제 자동 감지가 지원되지 않아요. 결제 문자 붙여넣기와 저녁 알림을 써 주세요.';

const formatWon = (amount: number) => new Intl.NumberFormat('ko-KR').format(amount);

export function PaymentPasteSheet({
  visible,
  currentAmount,
  onClose,
  onApply,
  onManualEntry,
}: {
  visible: boolean;
  /** 지출 화면 금액 칸에 이미 적힌 값(원). 0이면 비어 있음 */
  currentAmount: number;
  onClose: () => void;
  /** [추가]·[바꾸기] — 금액만 넘긴다 */
  onApply: (amount: number) => void;
  /** 읽기 실패 → [직접 입력] */
  onManualEntry: () => void;
}) {
  const styles = usePaymentPasteStyles();
  const { theme } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'input' });
  const [clipboardEmpty, setClipboardEmpty] = useState(false);
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<TextInputInstance>(null);
  const stacked = width <= 360 && fontScale >= 1.3;

  const clearReadTimer = () => {
    if (readTimer.current) clearTimeout(readTimer.current);
    readTimer.current = null;
  };

  // 닫히면 원문과 결과를 지운다
  useEffect(() => {
    if (visible) return;
    clearReadTimer();
    setText('');
    setPhase({ kind: 'input' });
    setClipboardEmpty(false);
  }, [visible]);

  useEffect(() => clearReadTimer, []);

  const read = (value: string) => {
    clearReadTimer();
    if (!value.trim()) {
      setPhase({ kind: 'input' });
      return;
    }
    const result = parsePaymentAmount(value);
    if (result.isCancel) setPhase({ kind: 'cancel' });
    else if (result.amount) setPhase({ kind: 'found', amount: result.amount });
    else setPhase({ kind: 'notFound' });
  };

  const changeText = (value: string) => {
    setText(value);
    setClipboardEmpty(false);
    clearReadTimer();
    readTimer.current = setTimeout(() => read(value), READ_DELAY_MS);
  };

  const pasteFromClipboard = async () => {
    let value = '';
    try {
      value = await Clipboard.getStringAsync();
    } catch {
      value = '';
    }
    if (!value.trim()) {
      setClipboardEmpty(true);
      return;
    }
    setClipboardEmpty(false);
    setText(value);
    read(value);
  };

  const pasteAgain = () => {
    clearReadTimer();
    setText('');
    setPhase({ kind: 'input' });
    setTimeout(() => input.current?.focus(), 50);
  };

  const add = (amount: number) => {
    if (currentAmount > 0 && currentAmount !== amount) setPhase({ kind: 'replace', amount });
    else onApply(amount);
  };

  const close = () => {
    clearReadTimer();
    onClose();
  };

  const reading = phase.kind === 'input';

  const actions = (secondary: { label: string; onPress: () => void }, primary: { label: string; onPress: () => void }) => (
    <View style={[styles.actions, stacked && styles.actionsStacked]}>
      <GlassButton tone="secondary" onPress={secondary.onPress} style={stacked ? styles.stackedButton : styles.secondaryButton}>
        <GlassText style={styles.secondaryButtonText}>{secondary.label}</GlassText>
      </GlassButton>
      <GlassButton tone="primary" onPress={primary.onPress} style={stacked ? styles.stackedButton : styles.primaryButton}>
        <GlassText style={styles.primaryButtonText}>{primary.label}</GlassText>
      </GlassButton>
    </View>
  );

  const amountLine = (amount: number) => (
    <GlassText style={styles.amount} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`${formatWon(amount)}원`}>
      {formatWon(amount)}
      <GlassText style={styles.amountUnit}>원</GlassText>
    </GlassText>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <ModalGlassScope>
        <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="닫기" />
          <GlassSurface kind="strong" radius={GLASS_SHEET_RADIUS} style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <GlassText style={styles.title}>결제 문자 붙여넣기</GlassText>
              <Pressable onPress={close} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="닫기">
                <GlassText style={styles.closeText}>×</GlassText>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <GlassText style={styles.description}>
                카드·은행 결제 문자를 넣으면 금액만 읽어요. 문자는 이 폰 밖으로 나가지 않고, 닫으면 지워져요.
              </GlassText>

              {reading ? (
                <>
                  <GlassButton tone="secondary" onPress={pasteFromClipboard} style={styles.pasteButton}>
                    <GlassText style={styles.secondaryButtonText}>클립보드에서 붙여넣기</GlassText>
                  </GlassButton>
                  <GlassSurface kind="field" style={styles.inputBox}>
                    <TextInput
                      ref={input}
                      value={text}
                      onChangeText={changeText}
                      multiline
                      textAlignVertical="top"
                      placeholder="여기에 직접 붙여넣어도 돼요"
                      placeholderTextColor={theme.placeholder}
                      selectionColor={theme.focusEdge}
                      cursorColor={theme.focusEdge}
                      keyboardAppearance={theme.keyboardAppearance}
                      autoCorrect={false}
                      spellCheck={false}
                      style={styles.input}
                      accessibilityLabel="결제 문자 입력칸"
                    />
                  </GlassSurface>
                  {clipboardEmpty ? (
                    <GlassText style={styles.note}>클립보드가 비어 있어요. 결제 문자를 복사한 뒤 다시 눌러 주세요.</GlassText>
                  ) : null}
                </>
              ) : (
                <GlassSurface kind="field" style={styles.previewBox} accessible accessibilityLabel="붙여넣은 결제 문자 미리보기">
                  <GlassText style={styles.previewText} numberOfLines={4} importantForAccessibility="no-hide-descendants">{text}</GlassText>
                </GlassSurface>
              )}

              {phase.kind === 'found' ? (
                <View style={styles.result}>
                  <GlassText style={styles.resultTitle}>이 결제를 지출에 추가할까요?</GlassText>
                  {amountLine(phase.amount)}
                  <GlassText style={styles.resultBody}>개인 결제라면 무시해 주세요.</GlassText>
                  {actions({ label: '무시', onPress: close }, { label: '추가', onPress: () => add(phase.amount) })}
                </View>
              ) : null}

              {phase.kind === 'replace' ? (
                <View style={styles.result}>
                  <GlassText style={styles.resultTitle}>입력 중인 금액을 바꿀까요?</GlassText>
                  <GlassText style={styles.resultBody}>지금 적힌 {formatWon(currentAmount)}원 → {formatWon(phase.amount)}원</GlassText>
                  {actions({ label: '그대로 두기', onPress: close }, { label: '바꾸기', onPress: () => onApply(phase.amount) })}
                </View>
              ) : null}

              {phase.kind === 'notFound' ? (
                <View style={styles.result}>
                  <GlassText style={styles.resultTitle}>금액을 찾지 못했어요</GlassText>
                  <GlassText style={styles.resultBody}>원화 결제 금액이 없는 문자예요. 직접 입력해 주세요.</GlassText>
                  {actions({ label: '다시 붙여넣기', onPress: pasteAgain }, { label: '직접 입력', onPress: onManualEntry })}
                </View>
              ) : null}

              {phase.kind === 'cancel' ? (
                <View style={styles.result}>
                  <GlassText style={styles.resultTitle}>취소 문자예요</GlassText>
                  <GlassText style={styles.resultBody}>취소된 결제는 추가하지 않아요. 이미 적었다면 지출 목록에서 지워 주세요.</GlassText>
                  {actions({ label: '다시 붙여넣기', onPress: pasteAgain }, { label: '닫기', onPress: close })}
                </View>
              ) : null}

              {Platform.OS === 'ios' ? (
                <View style={styles.iosNotice}>
                  <View style={styles.infoCircle}>
                    <GlassText style={styles.infoText}>i</GlassText>
                  </View>
                  <GlassText style={styles.iosNoticeText}>{IOS_NOTICE}</GlassText>
                </View>
              ) : null}
            </ScrollView>
          </GlassSurface>
        </KeyboardAvoidingView>
      </ModalGlassScope>
    </Modal>
  );
}

const usePaymentPasteStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  // 날짜 고르기 시트와 같은 틀: 떠 있는 시트 좌우 8 · 아래 8, strong
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: t.scrim, paddingHorizontal: 8, paddingBottom: 8 },
  sheet: { maxHeight: '90%', paddingHorizontal: 20, paddingTop: 10, paddingBottom: 22 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.glassMuted, opacity: 0.4, marginBottom: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: t.ink, fontSize: 17, fontWeight: '800' },
  closeButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: t.ink, fontSize: 23, lineHeight: 26 },
  description: { color: t.glassMuted, fontSize: 13, fontWeight: '700', lineHeight: 19, marginTop: 4, marginBottom: 14 },
  pasteButton: { minHeight: 48, marginBottom: 10 },
  inputBox: { minHeight: 110, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  input: { minHeight: 90, color: t.ink, fontSize: 14, fontWeight: '600', lineHeight: 20 },
  previewBox: { maxHeight: 96, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, overflow: 'hidden' },
  previewText: { color: t.glassMuted, fontSize: 13, fontWeight: '700', lineHeight: 19 },
  note: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginTop: 8 },
  result: { alignItems: 'center', marginTop: 18 },
  resultTitle: { color: t.ink, fontSize: 17, fontWeight: '800', textAlign: 'center' },
  resultBody: { color: t.glassMuted, fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 8, lineHeight: 19 },
  amount: { color: t.ink, fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 8 },
  amountUnit: { color: t.ink, fontSize: 18, fontWeight: '800' },
  actions: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  actionsStacked: { flexDirection: 'column-reverse', gap: 9 },
  secondaryButton: { minHeight: 48, width: '38%' },
  primaryButton: { minHeight: 48, width: '58%' },
  stackedButton: { minHeight: 48, alignSelf: 'stretch' },
  secondaryButtonText: { color: t.secondaryText, fontSize: 13, fontWeight: '700' },
  primaryButtonText: { color: t.onPrimary, fontSize: 13, fontWeight: '800' },
  iosNotice: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 18 },
  infoCircle: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: t.glassMuted, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  infoText: { color: t.glassMuted, fontSize: 11, fontWeight: '800', lineHeight: 13 },
  iosNoticeText: { flex: 1, color: t.glassMuted, fontSize: 12, fontWeight: '700', lineHeight: 17 },
}));
