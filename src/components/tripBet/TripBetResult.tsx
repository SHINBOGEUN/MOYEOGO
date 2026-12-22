import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { GlassSurface } from '../GlassSurface';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import { getBetBuyerHeading, getBetResultSentence } from '../../domain/tripBet';
import { runBetAnimation, useBetScheduler } from './betRuntime';

const C = TRIP_BET_TIMING.common;
type ButtonProps = { title: string; onPress: () => void; disabled?: boolean };

/**
 * 결과 = 발표(구성안 v2 §5). 아래 40px에서 올라옴 → (발표로 왔으면) 이름 터짐 + 축하 조각.
 * 이름은 자르지 않는다(§7). "당첨" 대신 "살 사람"·"부탁해요".
 */
export function TripBetResult({ tag, itemName, names, celebrate, reduceMotion, wide, againDisabled, onConfirm, onChange, onAgain, PrimaryButton, SecondaryButton }: {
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
  PrimaryButton: ComponentType<ButtonProps>;
  SecondaryButton: ComponentType<ButtonProps>;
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

  return (
    <View>
      <Animated.View style={{ opacity: rise, transform: [{ translateY }] }}>
        <GlassSurface kind="panel" style={[styles.panel, wide && styles.panelWide]} accessibilityRole="alert">
          <View style={styles.tag}><Text style={styles.tagText}>{tag}</Text></View>
          <Text style={styles.heading}>{getBetBuyerHeading(itemName)}</Text>
          <Animated.View style={[styles.names, { transform: [{ scale: pop }] }]}>
            {names.map((name, index) => <Text key={`${index}-${name}`} style={[styles.name, nameSize]}>{name}</Text>)}
          </Animated.View>
          <Text style={styles.sentence}>{getBetResultSentence(itemName, names)}</Text>
          <Text style={styles.note}>결과는 저장되지 않아요.</Text>
          {confetti ? <Confetti /> : null}
        </GlassSurface>
      </Animated.View>
      {/* 주 버튼 `확인`(여행으로) 한 줄 + 보조 `설정 바꾸기`·`한 번 더` 한 줄(작업지시 41) */}
      <View style={[styles.confirmRow, wide && styles.panelWide]}>
        <PrimaryButton title="확인" onPress={onConfirm} />
      </View>
      <View style={[styles.buttonRow, wide && styles.panelWide]}>
        <View style={styles.buttonCell}><SecondaryButton title="설정 바꾸기" onPress={onChange} /></View>
        <View style={styles.buttonCell}><SecondaryButton title="한 번 더" onPress={onAgain} disabled={againDisabled} /></View>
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
  panel: { padding: 20, marginBottom: 10, alignItems: 'center', overflow: 'hidden' },
  panelWide: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  tag: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: t.betSlices[0] },
  tagText: { color: t.betSliceText[0], fontSize: 12, fontWeight: '800' },
  heading: { color: t.glassMuted, fontSize: 18, fontWeight: '800', marginTop: 14 },
  names: { alignItems: 'center', marginTop: 6 },
  name: { color: t.ink, fontWeight: '800', textAlign: 'center' },
  name1: { fontSize: 44 },
  name3: { fontSize: 34 },
  nameMany: { fontSize: 26 },
  // 사요 글자색. 어두운 테마(A)는 판 받침이 어두워 같은 계열 밝은 색
  sentence: { color: t.isDark ? t.dangerText : t.betBuyText, fontSize: 17, fontWeight: '800', marginTop: 12, textAlign: 'center' },
  note: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginTop: 8, textAlign: 'center' },
  confirmRow: {},
  buttonRow: { flexDirection: 'row', gap: 10 },
  buttonCell: { flex: 1 },
}));
