import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { GlassText as Text } from '../GlassText';
import { GlassButton, useGlassButtonTextColor } from '../GlassButton';
import { useTheme } from '../../theme/ThemeContext';
import { assignRemainingSlips, resolveDrawWinners } from '../../domain/tripBet';
import { planDrawReveal, type DrawRevealStep, type DrawTalk } from '../../domain/tripBetDraw';
import { createBetTimerBag, type BetTimerBag } from '../../domain/tripBetTimers';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import type { DrawGameProps } from './types';
import { BET_BUY, BET_PASS, BET_TEAL, BetBuyTray, BetTalkPill, betPersonColors, betVibrate, shortBetName, useOnAppBackground, type BetTalk } from './drawRaceKit';

const CARD_HEIGHT = 88;
const GAP = 8;
const WIDE_MIN_WIDTH = 600;
const DIM_OPACITY = 0.45;
type Stage = 'pick' | 'reveal' | 'finished';

/**
 * 제비뽑기(구성안 v2 §4-4). 고르기(사람이 차례로) → 한 장씩 공개 → 마지막 두 장 대결.
 * 사는 사람 = 고른 제비가 사요 제비인 사람(resolveDrawWinners). 공개 순서·시간은 planDrawReveal.
 * 뒤집기는 앞·뒤 면을 따로 돌리고(backfaceVisibility hidden, 도는 View 불투명도 1) 반 바퀴에서 안쪽 면 투명도도 바꿔, 앞면이 거울처럼 비치지 않게 한다.
 * 흐림(대결 때 나머지 45%)도 안쪽 면에만 준다(구성안 §4-4 261222 수정).
 */
export function DrawGame({ participants, plan, reduceMotion, skip, onDone }: DrawGameProps) {
  const { theme } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const cols = windowWidth >= WIDE_MIN_WIDTH ? 6 : 4;
  const ids = useMemo(() => participants.map(({ id }) => id), [participants]);
  const colors = useMemo(() => betPersonColors(participants.length), [participants.length]);
  const indexOf = useMemo(() => new Map(ids.map((id, index) => [id, index])), [ids]);
  const nameOf = (id: string) => participants[indexOf.get(id) ?? -1]?.name ?? '';
  const buySlips = useMemo(() => new Set(plan.buySlips), [plan]);
  const buttonText = useGlassButtonTextColor('primary');

  const slipCount = plan.slipCount;
  const anim = useRef(Array.from({ length: slipCount }, () => ({
    lift: new Animated.Value(0),
    shake: new Animated.Value(0),
    flip: new Animated.Value(0),
  }))).current;
  const shakeLoops = useRef<Map<number, Animated.CompositeAnimation>>(new Map());
  const bag = useRef<BetTimerBag>(createBetTimerBag());
  const finished = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const [stage, setStage] = useState<Stage>('pick');
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [lifted, setLifted] = useState<ReadonlySet<number>>(() => new Set());
  const [dimmed, setDimmed] = useState<ReadonlySet<number>>(() => new Set());
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  const [buyers, setBuyers] = useState<string[]>([]);
  const [talk, setTalk] = useState<BetTalk | null>(null);
  const [gridWidth, setGridWidth] = useState(0);

  const turn = Object.keys(picks).length;
  const allPicked = turn >= ids.length;
  const ownerOfSlip = useMemo(() => new Map(Object.entries(picks).map(([id, slip]) => [slip, id])), [picks]);

  const stopShake = (slip: number) => {
    shakeLoops.current.get(slip)?.stop();
    shakeLoops.current.delete(slip);
  };
  const stopAll = () => {
    bag.current.clearAll();
    shakeLoops.current.forEach((loop) => loop.stop());
    shakeLoops.current.clear();
  };

  /** 모든 제비를 연 끝 상태로(움직임 없이) */
  const showAllOpen = (finalPicks: Record<string, number>) => {
    anim.forEach(({ lift, shake, flip }) => {
      lift.setValue(0);
      shake.setValue(0);
      flip.setValue(1);
    });
    setLifted(new Set());
    setDimmed(new Set());
    setOpened(new Set(Array.from({ length: slipCount }, (_, slip) => slip)));
    setBuyers(resolveDrawWinners(plan, finalPicks, ids).map(nameOf));
  };

  const finishWith = (finalPicks: Record<string, number>) => {
    if (finished.current) return;
    finished.current = true;
    stopAll();
    setPicks(finalPicks);
    showAllOpen(finalPicks);
    setStage('finished');
    onDoneRef.current(resolveDrawWinners(plan, finalPicks, ids));
  };

  useEffect(() => () => stopAll(), []);
  useEffect(() => {
    // 바로 결과 보기: 아직 안 고른 사람에게 남은 제비를 무작위로 나눈다
    if (skip) finishWith(assignRemainingSlips(plan, picks, ids));
  }, [skip]);
  useOnAppBackground(() => {
    if (stage === 'reveal') finishWith(picks);
  });

  const pick = (slip: number) => {
    if (stage !== 'pick' || allPicked || ownerOfSlip.has(slip)) return;
    betVibrate(8);
    const next = { ...picks, [ids[turn]]: slip };
    // 마지막 한 장은 자동
    setPicks(turn + 1 === ids.length - 1 ? assignRemainingSlips(plan, next, ids) : next);
  };

  const talkText = (value: DrawTalk): BetTalk => {
    if (value.kind === 'slip') return { text: `${shortBetName(nameOf(value.ownerId), 6)}의 제비… 남은 사요 ${value.buyLeft}장`, hot: value.tense };
    if (value.kind === 'duel') return { text: `마지막 두 장! ${value.ownerIds.map((id) => shortBetName(nameOf(id), 4)).join(' vs ')}`, hot: true };
    if (value.kind === 'allPass') return { text: '남은 제비는 모두 통과!', hot: false };
    return { text: '남은 제비가 모두 사요…', hot: true };
  };

  const runStep = (step: DrawRevealStep) => {
    if (step.type === 'talk') setTalk(talkText(step.talk));
    else if (step.type === 'dim') setDimmed(new Set(step.slips));
    else if (step.type === 'lift') {
      setLifted((current) => new Set([...current, ...step.slips]));
      step.slips.forEach((slip) => Animated.timing(anim[slip].lift, { toValue: 1, duration: TRIP_BET_TIMING.draw.liftMs, useNativeDriver: true }).start());
    } else if (step.type === 'shake') {
      step.slips.forEach((slip) => {
        stopShake(slip);
        const quarter = step.periodMs / 4;
        const loop = Animated.loop(Animated.sequence([
          Animated.timing(anim[slip].shake, { toValue: 1, duration: quarter, easing: Easing.linear, useNativeDriver: true }),
          Animated.timing(anim[slip].shake, { toValue: -1, duration: quarter * 2, easing: Easing.linear, useNativeDriver: true }),
          Animated.timing(anim[slip].shake, { toValue: 0, duration: quarter, easing: Easing.linear, useNativeDriver: true }),
        ]));
        shakeLoops.current.set(slip, loop);
        loop.start();
      });
      if (step.periodMs < TRIP_BET_TIMING.draw.shakePeriodMs) betVibrate(10);
    } else if (step.type === 'flip') {
      // 뒷면 글자는 뒤집기 시작 때 넣는다(반 바퀴 전엔 뒷면 투명도 0이라 미리 보이지 않음)
      setOpened((current) => new Set([...current, ...step.slips]));
      step.slips.forEach((slip) => {
        stopShake(slip);
        anim[slip].shake.setValue(0);
        Animated.parallel([
          Animated.timing(anim[slip].lift, { toValue: 0, duration: step.durationMs, useNativeDriver: true }),
          Animated.timing(anim[slip].flip, { toValue: 1, duration: step.durationMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]).start();
      });
      // 면이 바뀌는 반 바퀴 지점에 사요 칩·진동
      bag.current.after(step.durationMs / 2, () => {
        setLifted((current) => new Set([...current].filter((slip) => !step.slips.includes(slip))));
        const newBuyers = step.slips.filter((slip) => buySlips.has(slip)).map((slip) => nameOf(ownerOfSlip.get(slip) ?? ''));
        if (newBuyers.length) setBuyers((current) => [...current, ...newBuyers]);
        betVibrate(newBuyers.length ? 80 : 8);
      });
    } else if (step.type === 'done') {
      if (finished.current) return;
      finished.current = true;
      setStage('finished');
      onDoneRef.current(resolveDrawWinners(plan, picks, ids));
    }
  };

  const startReveal = () => {
    if (stage !== 'pick' || !allPicked) return;
    setStage('reveal');
    setTalk({ text: '한 장씩 열어요', hot: false });
    if (reduceMotion) {
      // 움직임 줄이기: 한꺼번에 즉시 공개 → 잠시 뒤 결과
      showAllOpen(picks);
      bag.current.after(TRIP_BET_TIMING.common.reducedMotionResultDelayMs, () => runStep({ atMs: 0, type: 'done' }));
      return;
    }
    const { steps } = planDrawReveal(plan, picks, ids);
    steps.forEach((step) => bag.current.after(step.atMs, () => runStep(step)));
  };

  const cardWidth = gridWidth > 0 ? Math.floor((gridWidth - GAP * (cols - 1)) / cols) : 0;
  const onGridLayout = (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    if (width > 0 && width !== gridWidth) setGridWidth(width);
  };

  const turnName = !allPicked ? participants[turn]?.name ?? '' : '';
  return (
    <View>
      {stage === 'pick' ? (
        <Text style={[styles.turn, { color: theme.ink }]} accessibilityLiveRegion="polite">
          {allPicked ? '모두 골랐어요' : <><Text style={[styles.turn, { color: theme.link }]}>{turnName}</Text>{' 차례 · 하나 골라요'}</>}
        </Text>
      ) : (
        <BetTalkPill talk={talk} />
      )}
      <View style={styles.grid} onLayout={onGridLayout}>
        {cardWidth > 0 && Array.from({ length: slipCount }, (_, slip) => {
          const ownerId = ownerOfSlip.get(slip);
          const owner = ownerId !== undefined ? indexOf.get(ownerId) : undefined;
          const ownerColor = owner !== undefined ? colors[owner] : null;
          const buy = buySlips.has(slip);
          const isOpen = opened.has(slip);
          const { lift, shake, flip } = anim[slip];
          const lifting = lifted.has(slip);
          // 카드 전체가 아니라 면에만 흐림(전체에 주면 Android에서 면이 평평해질 수 있음)
          const dim = dimmed.has(slip) ? DIM_OPACITY : 1;
          const label = isOpen
            ? `${slip + 1}번 제비, ${ownerId ? nameOf(ownerId) : ''}, ${buy ? '사요' : '통과'}`
            : ownerId ? `${slip + 1}번 제비, ${nameOf(ownerId)}` : `${slip + 1}번 제비, 고르기`;
          return (
            <Pressable
              key={slip}
              onPress={() => pick(slip)}
              disabled={stage !== 'pick' || ownerId !== undefined}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={{ width: cardWidth, height: CARD_HEIGHT, zIndex: lifting ? 2 : 0, elevation: lifting ? 6 : 0 }}
            >
              <Animated.View
                style={[styles.card, {
                  transform: [
                    { translateY: lift.interpolate({ inputRange: [0, 1], outputRange: [0, -8] }) },
                    { scale: lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) },
                    { rotate: shake.interpolate({ inputRange: [-1, 1], outputRange: ['-3deg', '3deg'] }) },
                  ],
                }]}
              >
                {/* 도는 면(불투명도 1 고정, backfaceVisibility hidden) 안에 실제 면(흐림·면 교체 불투명도는 여기만) */}
                <Animated.View
                  style={[styles.faceTurn, { transform: [{ perspective: 600 }, { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }]}
                >
                  <Animated.View style={[styles.face, styles.front, { opacity: Animated.multiply(flip.interpolate({ inputRange: [0, 0.5, 0.5001, 1], outputRange: [1, 1, 0, 0] }), dim) }]}>
                    <Text style={styles.number}>{slip + 1}</Text>
                    {ownerId && ownerColor ? (
                      <View style={[styles.who, { backgroundColor: ownerColor[0] }]}>
                        <Text style={[styles.whoText, { color: ownerColor[1] }]} numberOfLines={1}>{shortBetName(nameOf(ownerId), 5)}</Text>
                      </View>
                    ) : null}
                  </Animated.View>
                </Animated.View>
                <Animated.View
                  style={[styles.faceTurn, { transform: [{ perspective: 600 }, { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] }) }] }]}
                >
                  <Animated.View
                    style={[styles.face, buy ? styles.backBuy : styles.backPass, { opacity: Animated.multiply(flip.interpolate({ inputRange: [0, 0.4999, 0.5, 1], outputRange: [0, 0, 1, 1] }), dim) }]}
                  >
                    {isOpen || stage === 'finished' ? (
                      <>
                        <Text style={[styles.backLabel, { color: buy ? BET_BUY.text : BET_PASS.text }]}>{buy ? '사요' : '통과'}</Text>
                        {ownerId ? <Text style={[styles.whoText, { color: buy ? BET_BUY.text : BET_PASS.text }]} numberOfLines={1}>{shortBetName(nameOf(ownerId), 5)}</Text> : null}
                      </>
                    ) : null}
                  </Animated.View>
                </Animated.View>
              </Animated.View>
            </Pressable>
          );
        })}
      </View>
      {stage === 'pick' && allPicked ? (
        <GlassButton tone="primary" onPress={startReveal} style={styles.openButton} accessibilityLabel="공개 시작">
          <Text style={[styles.openText, { color: buttonText }]}>공개 시작</Text>
        </GlassButton>
      ) : null}
      {stage !== 'pick' ? <BetBuyTray names={buyers} /> : null}
    </View>
  );
}

// 제비 카드는 테마와 무관한 게임 조각 색(구성안 §4-4 예시 값)
const styles = StyleSheet.create({
  turn: { fontSize: 20, fontWeight: '800', textAlign: 'center', marginTop: 4, marginBottom: 10 },
  grid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  card: { flex: 1 },
  faceTurn: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backfaceVisibility: 'hidden' },
  face: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backfaceVisibility: 'hidden',
    shadowColor: '#0A283C',
    shadowOpacity: 0.18,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  front: { backgroundColor: '#F7EBC8' },
  backBuy: { backgroundColor: '#F7D9CF', borderColor: BET_BUY.edge },
  backPass: { backgroundColor: '#EEF3F5' },
  number: { color: '#0F2A3A', fontSize: 18, fontWeight: '800' },
  who: { maxWidth: '90%', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  whoText: { fontSize: 12, fontWeight: '800' },
  backLabel: { fontSize: 18, fontWeight: '800' },
  openButton: { marginTop: 12, height: 48, alignItems: 'center', justifyContent: 'center' },
  openText: { fontSize: 16, fontWeight: '800', color: BET_TEAL },
});
