import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type TextInputInstance } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { GlassText } from './GlassText';
import { BField, BSheet } from './BForm';
import { PrimaryAction, SmallAction } from './ScreenActions';
import { makeStyleHook } from '../theme/ThemeContext';
import type { Theme } from '../theme/themes';
import { SPACE, typeStyle } from '../theme/typography';
import { parsePaymentAmount } from '../domain/paymentMessageParser';

// 결제 문자 붙여넣기 시트 (docs/02_디자인/261217_결제_잊음방지.md §3·§5·§6·§7).
// 261222_54b B안 규격 8-9: BSheet(제목 → 긴 버튼 → 안내 → 여러 줄 입력칸), 읽은 뒤 금액 amountL → 질문 section → 긴 버튼 + 작은 글자 버튼.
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
  const [text, setText] = useState('');
  const [phase, setPhase] = useState<Phase>({ kind: 'input' });
  const [clipboardEmpty, setClipboardEmpty] = useState(false);
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const input = useRef<TextInputInstance>(null);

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

  // 긴 버튼이 있는 자리에 같은 무게의 버튼을 하나 더 두지 않는다(규격 4-1): 할 일 = 긴 버튼, 다른 쪽 = 아래 작은 글자 버튼
  const actions = (secondary: { label: string; onPress: () => void }, primary: { label: string; onPress: () => void }) => (
    <View style={styles.actions}>
      <PrimaryAction label={primary.label} onPress={primary.onPress} />
      <SmallAction label={secondary.label} floating={false} onPress={secondary.onPress} />
    </View>
  );
  // 못 찾음·취소 문자: 글자 버튼 두 개(지금 문구 그대로)
  const textActions = (secondary: { label: string; onPress: () => void }, primary: { label: string; onPress: () => void }) => (
    <View style={styles.textActions}>
      <SmallAction label={secondary.label} floating={false} onPress={secondary.onPress} />
      <SmallAction label={primary.label} accent floating={false} onPress={primary.onPress} />
    </View>
  );

  const amountLine = (amount: number) => (
    <GlassText style={styles.amount} numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`${formatWon(amount)}원`}>
      {formatWon(amount)}원
    </GlassText>
  );

  return (
    <BSheet visible={visible} title="결제 문자 붙여넣기" onClose={close}>
      {reading ? (
        <>
          <PrimaryAction label="클립보드에서 붙여넣기" onPress={() => { void pasteFromClipboard(); }} />
          <GlassText style={styles.small}>금액만 읽어요 · 문자는 저장하지 않아요</GlassText>
          {clipboardEmpty ? (
            <GlassText style={[styles.small, styles.warn]} accessibilityLiveRegion="polite">클립보드가 비어 있어요. 결제 문자를 복사한 뒤 다시 눌러 주세요.</GlassText>
          ) : null}
          <BField
            inputRef={input}
            label="결제 문자"
            value={text}
            onChangeText={changeText}
            multiline
            placeholder="여기에 직접 붙여넣어도 돼요"
            autoCorrect={false}
            spellCheck={false}
            accessibilityLabel="결제 문자 입력칸"
            style={styles.field}
          />
        </>
      ) : (
        <GlassText style={[styles.small, styles.preview]} numberOfLines={4} accessible accessibilityLabel="붙여넣은 결제 문자 미리보기">{text}</GlassText>
      )}

      {phase.kind === 'found' ? (
        <View style={styles.result}>
          {amountLine(phase.amount)}
          <GlassText style={styles.section}>이 결제를 지출에 추가할까요?</GlassText>
          <GlassText style={styles.meta}>개인 결제라면 무시해 주세요.</GlassText>
          {actions({ label: '무시', onPress: close }, { label: '추가', onPress: () => add(phase.amount) })}
        </View>
      ) : null}

      {phase.kind === 'replace' ? (
        <View style={styles.result}>
          {amountLine(phase.amount)}
          <GlassText style={styles.section}>입력 중인 금액을 바꿀까요?</GlassText>
          <GlassText style={styles.meta}>지금 적힌 {formatWon(currentAmount)}원 → {formatWon(phase.amount)}원</GlassText>
          {actions({ label: '그대로 두기', onPress: close }, { label: '바꾸기', onPress: () => onApply(phase.amount) })}
        </View>
      ) : null}

      {phase.kind === 'notFound' ? (
        <View style={styles.result}>
          <GlassText style={styles.section}>금액을 찾지 못했어요</GlassText>
          <GlassText style={styles.meta}>원화 결제 금액이 없는 문자예요. 직접 입력해 주세요.</GlassText>
          {textActions({ label: '다시 붙여넣기', onPress: pasteAgain }, { label: '직접 입력', onPress: onManualEntry })}
        </View>
      ) : null}

      {phase.kind === 'cancel' ? (
        <View style={styles.result}>
          <GlassText style={styles.section}>취소 문자예요</GlassText>
          <GlassText style={styles.meta}>취소된 결제는 추가하지 않아요. 이미 적었다면 지출 목록에서 지워 주세요.</GlassText>
          {textActions({ label: '다시 붙여넣기', onPress: pasteAgain }, { label: '닫기', onPress: close })}
        </View>
      ) : null}

      {Platform.OS === 'ios' ? <GlassText style={[styles.small, styles.iosNotice]}>{IOS_NOTICE}</GlassText> : null}
    </BSheet>
  );
}

const usePaymentPasteStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  small: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.smallGap },
  warn: { color: t.warnText },
  field: { marginTop: SPACE.titleTop },
  preview: { textAlign: 'left', marginTop: 0 },
  result: { alignItems: 'center', marginTop: SPACE.titleTop },
  amount: { ...typeStyle('amountL', t.isDark), color: t.ink, fontVariant: ['tabular-nums'], textAlign: 'center' },
  section: { ...typeStyle('section', t.isDark), color: t.ink, textAlign: 'center', marginTop: SPACE.smallGap },
  meta: { ...typeStyle('meta', t.isDark), color: t.muted, textAlign: 'center', marginTop: SPACE.titleToDesc },
  actions: { alignSelf: 'stretch', alignItems: 'center', gap: SPACE.smallGap, marginTop: SPACE.titleTop },
  textActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.smallGap, marginTop: SPACE.smallGap * 2 },
  iosNotice: { marginTop: SPACE.titleTop },
}));
