import { createContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import { svgStop } from '../../theme/color';
import { BET_PLATE, type Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { BET, LAYOUT, SPACE, typeStyle } from '../../theme/typography';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import { getBetBuyChipLabel } from '../../domain/tripBetText';
import { runBetAnimation, useBetScheduler } from './betRuntime';

const C = TRIP_BET_TIMING.common;

export type BetTalk = { text: string; hot: boolean } | null;

/**
 * 진행 화면 공통 무대(구성안 v2 §4-0): 위 줄 [게임 알약 · n명 중 k명] → 질문 → 해설 말풍선 → 게임(가운데 빛) → 사요 칩 줄 → 바로 결과 보기.
 * dim은 발표 순간 어두운 막(0→1).
 */
/** 밤 테마 뒤 판(261223_55 ⑥) 위에 놓인 게임인지. 판이 밝으니 판 위 안내 글자는 낮 글자색을 쓴다(그림·움직임은 그대로) */
export const BetPlateContext = createContext(false);

export function TripBetStage({ gameLabel, countText, question, talk, buyerNames, reduceMotion, wide, dim, onSkip, skipDisabled, plate = false, children }: {
  /** 사다리·제비: 밤에는 무대 뒤에 불투명 판(점검 1-5) */
  plate?: boolean;
  gameLabel: string;
  countText: string;
  question: string;
  talk: BetTalk;
  buyerNames: string[];
  reduceMotion: boolean;
  wide: boolean;
  dim: Animated.Value;
  onSkip: () => void;
  skipDisabled: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const getScheduler = useBetScheduler();
  const skipOpacity = useRef(new Animated.Value(0)).current;
  const [skipShown, setSkipShown] = useState(false);

  // "바로 결과 보기": 시작 2초 뒤 0.4초 서서히(시작하자마자 넘기는 습관 방지)
  useEffect(() => {
    const s = getScheduler();
    s.after(C.skipLinkDelayMs, () => {
      setSkipShown(true);
      runBetAnimation(s, Animated.timing(skipOpacity, { toValue: C.skipLinkOpacity, duration: C.skipLinkFadeMs, useNativeDriver: true }));
    });
    return () => s.dispose();
  }, [getScheduler, skipOpacity]);

  return (
    // 261222_54b B안 규격 8-11 진행: 판 없이 테마 바탕 위. 게임 이름은 바탕 없는 small muted, 질문 section. 무대 안은 그대로
    <View style={[styles.panel, wide && styles.panelWide]}>
      <View style={styles.topRow}>
        <Text style={styles.gamePillText}>{gameLabel}</Text>
        <Text style={styles.count}>{countText}</Text>
      </View>
      <Text style={styles.question}>{question}</Text>
      <View style={styles.talkSlot} accessibilityLiveRegion="polite">
        {talk ? (
          <View style={styles.talk}>
            <View style={[styles.talkInner, talk.hot && styles.talkHot]}>
              <Text style={[styles.talkText, talk.hot && styles.talkHotText]}>{talk.text}</Text>
            </View>
          </View>
        ) : null}
      </View>
      <View style={[styles.stage, plate && theme.isDark && styles.stagePlate]}>
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <RadialGradient id="betStageLight" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" {...svgStop(theme.betWhite, theme.isDark ? BET.stageLightNight : BET.stageLight)} />
              <Stop offset="1" {...svgStop(theme.betWhite, 0)} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#betStageLight)" />
        </Svg>
        <BetPlateContext.Provider value={plate && theme.isDark}>{children}</BetPlateContext.Provider>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, { opacity: dim }]} />
      </View>
      <View style={styles.tray}>
        {buyerNames.map((name, index) => <BuyChip key={`${index}-${name}`} label={getBetBuyChipLabel(name)} reduceMotion={reduceMotion} />)}
      </View>
      <Animated.View style={[styles.skipWrap, { opacity: skipOpacity }]} pointerEvents={skipShown ? 'auto' : 'none'}>
        <Pressable onPress={onSkip} disabled={skipDisabled || !skipShown} style={styles.skip} accessibilityRole="button" accessibilityLabel="바로 결과 보기" hitSlop={6}>
          <Text style={styles.skipText}>바로 결과 보기 ›</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}

/** 사요 칩: 0.6 → 1 팝 */
function BuyChip({ label, reduceMotion }: { label: string; reduceMotion: boolean }) {
  const styles = useStyles();
  const scale = useRef(new Animated.Value(reduceMotion ? 1 : 0.6)).current;
  useEffect(() => {
    if (reduceMotion) return undefined;
    const animation = Animated.timing(scale, { toValue: 1, duration: C.buyChipPopMs, easing: Easing.out(Easing.back(2)), useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [reduceMotion, scale]);
  return (
    <Animated.View style={[styles.buyChip, { transform: [{ scale }] }]}>
      <View style={styles.buyChipInner}>
        <Text style={styles.buyChipText} numberOfLines={1}>{label}</Text>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  // 게임 폭 = 예전(바깥 22 + 판 16)과 같게: 화면 좌우 24 + 안쪽 14 (BET.stageInset)
  panel: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', paddingHorizontal: SPACE.side + BET.stageInset, paddingTop: SPACE.titleTop - 14, paddingBottom: SPACE.smallGap, overflow: 'hidden' },
  panelWide: {},
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.smallGap },
  gamePillText: { ...typeStyle('small', t.isDark), color: t.muted },
  count: { ...typeStyle('small', t.isDark), color: t.muted },
  question: { ...typeStyle('section', t.isDark), color: t.ink, marginTop: SPACE.smallGap, textAlign: 'center' },
  talkSlot: { minHeight: 40, marginTop: 8, alignItems: 'center' },
  // 사요 색(산호 15%)은 흰 말풍선 위에 한 겹 더 얹어 어두운 테마에서도 진한 글자가 읽히게
  talk: { borderRadius: 18, backgroundColor: t.betTalk, maxWidth: '100%', overflow: 'hidden' },
  talkInner: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: t.betCardEdge },
  talkHot: { backgroundColor: t.betBuyBg, borderColor: t.betBuyEdge },
  talkText: { color: t.betInk, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  talkHotText: { color: t.betBuyText },
  stage: { marginTop: 8, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 16, overflow: 'hidden' },
  stagePlate: { backgroundColor: BET_PLATE, borderRadius: BET.plateRadius, paddingHorizontal: BET.platePad },
  dim: { backgroundColor: t.betDim },
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 34, marginTop: 10 },
  buyChip: { borderRadius: 999, backgroundColor: t.betTalk, maxWidth: '100%', overflow: 'hidden' },
  buyChipInner: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: t.betBuyBg, borderWidth: 1.5, borderColor: t.betBuyEdge },
  buyChipText: { color: t.betBuyText, fontSize: 13, fontWeight: '800' },
  skipWrap: { alignSelf: 'flex-end' },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  skipText: { ...typeStyle('buttonSm', t.isDark), color: t.ink },
}));
