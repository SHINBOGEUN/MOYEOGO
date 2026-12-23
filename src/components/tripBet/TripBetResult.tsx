import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { LAYOUT, SPACE, typeStyle } from '../../theme/typography';
import { PrimaryAction, SmallAction } from '../ScreenActions';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import { getBetBuyerHeading, getBetResultSentence } from '../../domain/tripBet';
import { runBetAnimation, useBetScheduler } from './betRuntime';

const C = TRIP_BET_TIMING.common;

/**
 * 결과 = 발표(구성안 v2 §5). 아래 40px에서 올라옴 → (발표로 왔으면) 이름 터짐 + 축하 조각.
 * 이름은 자르지 않는다(§7). "당첨" 대신 "살 사람"·"부탁해요".
 */
export function TripBetResult({ tag, itemName, names, celebrate, reduceMotion, wide, againDisabled, onConfirm, onChange, onAgain }: {
  tag: string;
  itemName: string;
  names: string[];
  /** 발표 막을 거쳐 왔는지(바로 결과 보기·움직임 줄이기면 false) */
  celebrate: boolean;
  reduceMotion: boolean;
  wide: boolean;
  againDisabled: boolean;
  /** 주 버튼 `확인`: 그 여행 화면으로 */
  onConfirm: () => void;
  onChange: () => void;
  onAgain: () => void;
}) {
  const styles = useStyles();
  const getScheduler = useBetScheduler();
  const rise = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(celebrate && !reduceMotion ? 0.6 : 1)).current;
  const [confetti, setConfetti] = useState(celebrate && !reduceMotion);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const s = getScheduler();
    runBetAnimation(s, Animated.timing(rise, { toValue: 1, duration: C.resultEnterMs, easing: Easing.bezier(...C.resultEasing), useNativeDriver: true }));
    if (celebrate) {
      s.after(C.resultEnterMs + C.namePopDelayMs, () => {
        runBetAnimation(s, Animated.sequence([
          Animated.timing(pop, { toValue: 1.08, duration: C.namePopMs * 0.6, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(pop, { toValue: 1, duration: C.namePopMs * 0.4, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]));
      });
      s.after(C.confettiMs, () => setConfetti(false));
    }
    return () => s.dispose();
  }, [celebrate, reduceMotion, getScheduler, rise, pop]);

  const nameSize = names.length <= 1 ? styles.name1 : names.length <= 3 ? styles.name3 : styles.nameMany;
  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [C.resultRisePx, 0] });

  // 261222_54b B안 규격 8-11 결과: 판 없음. 게임 이름 small → "커피 살 사람" section muted → 이름(지금 크기, ink) → 문장 body accent → 안내 small
  // → 긴 버튼 "확인" → 작은 글자 버튼 "설정 바꾸기"·"한 번 더". 움직임(올라옴·이름 터짐·종이 조각)은 그대로
  return (
    <View style={[styles.col, wide && styles.colWide]}>
      <Animated.View style={{ opacity: rise, transform: [{ translateY }] }}>
        <View style={styles.panel} accessibilityRole="alert">
          <Text style={styles.tagText}>{tag}</Text>
          <Text style={styles.heading}>{getBetBuyerHeading(itemName)}</Text>
          <Animated.View style={[styles.names, { transform: [{ scale: pop }] }]}>
            {names.map((name, index) => <Text key={`${index}-${name}`} style={[styles.name, nameSize]}>{name}</Text>)}
          </Animated.View>
          <Text style={styles.sentence}>{getBetResultSentence(itemName, names)}</Text>
          <Text style={styles.note}>결과는 저장되지 않아요.</Text>
          {confetti ? <Confetti /> : null}
        </View>
      </Animated.View>
      {/* 주 버튼 `확인`(여행으로) + 작은 글자 버튼 `설정 바꾸기`·`한 번 더`(작업지시 41) */}
      <View style={styles.actions}>
        <PrimaryAction label="확인" onPress={onConfirm} style={styles.confirm} />
        <View style={styles.smallRow}>
          <SmallAction label="설정 바꾸기" floating={false} onPress={onChange} />
          <SmallAction label="한 번 더" floating={false} onPress={onAgain} disabled={againDisabled} />
        </View>
      </View>
    </View>
  );
}

/** 축하 조각 26개: 위에서 떨어지며 돈다(transform만). 모양은 꾸밈이라 Math.random */
function Confetti() {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const pieces = useMemo(() => Array.from({ length: C.confettiCount }, (_, i) => ({
    x: Math.random() * Math.min(width, 560),
    delay: Math.random() * 300,
    turn: (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360),
    color: theme.betSlices[i % theme.betSlices.length],
    size: 6 + Math.random() * 5,
    value: new Animated.Value(0),
  })), [width, theme.betSlices]);
  useEffect(() => {
    const animation = Animated.parallel(pieces.map((p) => Animated.timing(p.value, {
      toValue: 1,
      duration: C.confettiMs - p.delay,
      delay: p.delay,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    })));
    animation.start();
    return () => animation.stop();
  }, [pieces]);
  return (
    <View pointerEvents="none" style={confettiStyles.layer}>
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={[
            confettiStyles.piece,
            {
              left: p.x,
              width: p.size,
              height: p.size * 1.6,
              backgroundColor: p.color,
              opacity: p.value.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
              transform: [
                { translateY: p.value.interpolate({ inputRange: [0, 1], outputRange: [-20, 420] }) },
                { rotate: p.value.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.turn}deg`] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const confettiStyles = StyleSheet.create({
  layer: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' },
  piece: { position: 'absolute', top: 0, borderRadius: 2 },
});

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  col: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', paddingHorizontal: SPACE.side, paddingTop: SPACE.titleTop },
  colWide: {},
  panel: { paddingVertical: SPACE.titleTop, alignItems: 'center', overflow: 'hidden' },
  tagText: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center' },
  heading: { ...typeStyle('section', t.isDark), color: t.muted, marginTop: SPACE.smallGap * 2, textAlign: 'center' },
  names: { alignItems: 'center', marginTop: SPACE.titleToDesc },
  // 이름 크기는 지금 그대로(44·34·26), 색 ink, 굵기는 제목 굵기
  name: { color: t.ink, fontWeight: typeStyle('title', t.isDark).fontWeight, textAlign: 'center' },
  name1: { fontSize: 44 },
  name3: { fontSize: 34 },
  nameMany: { fontSize: 26 },
  sentence: { ...typeStyle('body', t.isDark), color: t.accent, marginTop: SPACE.smallGap * 2, textAlign: 'center' },
  note: { ...typeStyle('small', t.isDark), color: t.muted, marginTop: SPACE.smallGap, textAlign: 'center' },
  actions: { alignItems: 'center', gap: SPACE.smallGap, marginTop: SPACE.smallGap },
  confirm: { maxWidth: LAYOUT.longMax },
  smallRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: SPACE.smallGap },
}));
