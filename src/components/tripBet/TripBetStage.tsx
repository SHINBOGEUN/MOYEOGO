import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import { svgStop } from '../../theme/color';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { GlassSurface } from '../GlassSurface';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import { getBetBuyChipLabel } from '../../domain/tripBetText';
import { runBetAnimation, useBetScheduler } from './betRuntime';

const C = TRIP_BET_TIMING.common;

export type BetTalk = { text: string; hot: boolean } | null;

/**
 * 진행 화면 공통 무대(구성안 v2 §4-0): 위 줄 [게임 알약 · n명 중 k명] → 질문 → 해설 말풍선 → 게임(가운데 빛) → 사요 칩 줄 → 바로 결과 보기.
 * dim은 발표 순간 어두운 막(0→1).
 */
export function TripBetStage({ gameLabel, countText, question, talk, buyerNames, reduceMotion, wide, dim, onSkip, skipDisabled, children }: {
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
    <GlassSurface kind="panel" style={[styles.panel, wide && styles.panelWide]}>
      <View style={styles.topRow}>
        <View style={styles.gamePill}><Text style={styles.gamePillText}>{gameLabel}</Text></View>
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
      <View style={styles.stage}>
        <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <RadialGradient id="betStageLight" cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" {...svgStop(theme.betWhite, 0.55)} />
              <Stop offset="1" {...svgStop(theme.betWhite, 0)} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#betStageLight)" />
        </Svg>
        {children}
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
    </GlassSurface>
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
  panel: { padding: 16, marginBottom: 10, overflow: 'hidden' },
  panelWide: { width: '100%', maxWidth: 680, alignSelf: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  gamePill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: t.betSlices[0] },
  gamePillText: { color: t.betSliceText[0], fontSize: 12, fontWeight: '800' },
  count: { color: t.glassMuted, fontSize: 13, fontWeight: '700' },
  question: { color: t.ink, fontSize: 22, fontWeight: '800', marginTop: 10, textAlign: 'center' },
  talkSlot: { minHeight: 40, marginTop: 8, alignItems: 'center' },
  // 사요 색(산호 15%)은 흰 말풍선 위에 한 겹 더 얹어 어두운 테마에서도 진한 글자가 읽히게
  talk: { borderRadius: 18, backgroundColor: t.betTalk, maxWidth: '100%', overflow: 'hidden' },
  talkInner: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 1, borderColor: t.betCardEdge },
  talkHot: { backgroundColor: t.betBuyBg, borderColor: t.betBuyEdge },
  talkText: { color: t.betInk, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  talkHotText: { color: t.betBuyText },
  stage: { marginTop: 8, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 16, overflow: 'hidden' },
  dim: { backgroundColor: t.betDim },
  tray: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, minHeight: 34, marginTop: 10 },
  buyChip: { borderRadius: 999, backgroundColor: t.betTalk, maxWidth: '100%', overflow: 'hidden' },
  buyChipInner: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: t.betBuyBg, borderWidth: 1.5, borderColor: t.betBuyEdge },
  buyChipText: { color: t.betBuyText, fontSize: 13, fontWeight: '800' },
  skipWrap: { alignSelf: 'flex-end' },
  skip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 },
  skipText: { color: t.glassMuted, fontSize: 13, fontWeight: '700' },
}));
