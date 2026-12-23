import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { GlassText as Text } from '../GlassText';
import { GlassButton, useGlassButtonTextColor } from '../GlassButton';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import { themes, type Theme } from '../../theme/themes';
import { BetPlateContext } from './TripBetStage';
import { assignRemainingSlips, resolveDrawWinners } from '../../domain/tripBet';
import { planDrawReveal, type DrawRevealStep, type DrawTalk } from '../../domain/tripBetDraw';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import type { DrawGameProps } from './types';
import { betColorSlots, shortBetName } from '../../domain/tripBetText';
import { createBetHaptics, runBetAnimation, useBetScheduler } from './betRuntime';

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
 * 해설·사요 칩은 공통 무대(onTalk/onBuyer)가 그린다. 타이머는 betRuntime 스케줄러 하나, 앱 백그라운드는 TripBetScreen이 판을 버린다.
 */
export function DrawGame({ participants, plan, reduceMotion, skip, onDone, onTalk, onBuyer }: DrawGameProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const cols = windowWidth >= WIDE_MIN_WIDTH ? 6 : 4;
  const ids = useMemo(() => participants.map(({ id }) => id), [participants]);
  const slots = useMemo(() => betColorSlots(participants.length), [participants.length]);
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
  const getScheduler = useBetScheduler();
  const haptics = useRef(createBetHaptics()).current;
  const finished = useRef(false);
  const callbacks = useRef({ onDone, onTalk, onBuyer });
  callbacks.current = { onDone, onTalk, onBuyer };
  const say = (text: string, hot: boolean) => callbacks.current.onTalk?.(text, hot);
  const addBuyers = (buyerIds: string[]) => buyerIds.forEach((id) => callbacks.current.onBuyer?.(id));

  const [stage, setStage] = useState<Stage>('pick');
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [lifted, setLifted] = useState<ReadonlySet<number>>(() => new Set());
  const [dimmed, setDimmed] = useState<ReadonlySet<number>>(() => new Set());
  const [opened, setOpened] = useState<ReadonlySet<number>>(() => new Set());
  const [gridWidth, setGridWidth] = useState(0);

  const turn = Object.keys(picks).length;
  const allPicked = turn >= ids.length;
  const ownerOfSlip = useMemo(() => new Map(Object.entries(picks).map(([id, slip]) => [slip, id])), [picks]);

  const stopShake = (slip: number) => {
    shakeLoops.current.get(slip)?.stop();
    shakeLoops.current.delete(slip);
  };
  const stopAll = () => {
    getScheduler().dispose();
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
    addBuyers(resolveDrawWinners(plan, finalPicks, ids));
  };

  const finishWith = (finalPicks: Record<string, number>) => {
    if (finished.current) return;
    finished.current = true;
    stopAll();
    setPicks(finalPicks);
    showAllOpen(finalPicks);
    setStage('finished');
    callbacks.current.onDone(resolveDrawWinners(plan, finalPicks, ids));
  };

  useEffect(() => () => stopAll(), []);
  useEffect(() => {
    // 바로 결과 보기: 아직 안 고른 사람에게 남은 제비를 무작위로 나눈다
    if (skip) finishWith(assignRemainingSlips(plan, picks, ids));
  }, [skip]);

  const pick = (slip: number) => {
    if (stage !== 'pick' || allPicked || ownerOfSlip.has(slip)) return;
    haptics.tick(8);
    const next = { ...picks, [ids[turn]]: slip };
    // 마지막 한 장은 자동
    setPicks(turn + 1 === ids.length - 1 ? assignRemainingSlips(plan, next, ids) : next);
  };

  const talkText = (value: DrawTalk): { text: string; hot: boolean } => {
    if (value.kind === 'slip') return { text: `${shortBetName(nameOf(value.ownerId), 6)}의 제비… 남은 사요 ${value.buyLeft}장`, hot: value.tense };
    if (value.kind === 'duel') return { text: `마지막 두 장! ${value.ownerIds.map((id) => shortBetName(nameOf(id), 4)).join(' vs ')}`, hot: true };
    if (value.kind === 'allPass') return { text: '남은 제비는 모두 통과!', hot: false };
    return { text: '남은 제비가 모두 사요…', hot: true };
  };

  const runStep = (step: DrawRevealStep) => {
    if (step.type === 'talk') {
      const { text, hot } = talkText(step.talk);
      say(text, hot);
    }
    else if (step.type === 'dim') setDimmed(new Set(step.slips));
    else if (step.type === 'lift') {
      setLifted((current) => new Set([...current, ...step.slips]));
      step.slips.forEach((slip) => runBetAnimation(getScheduler(), Animated.timing(anim[slip].lift, { toValue: 1, duration: TRIP_BET_TIMING.draw.liftMs, useNativeDriver: true })));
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
      if (step.periodMs < TRIP_BET_TIMING.draw.shakePeriodMs) haptics.tick(10);
    } else if (step.type === 'flip') {
      // 뒷면 글자는 뒤집기 시작 때 넣는다(반 바퀴 전엔 뒷면 투명도 0이라 미리 보이지 않음)
      setOpened((current) => new Set([...current, ...step.slips]));
      step.slips.forEach((slip) => {
        stopShake(slip);
        anim[slip].shake.setValue(0);
        runBetAnimation(getScheduler(), Animated.parallel([
          Animated.timing(anim[slip].lift, { toValue: 0, duration: step.durationMs, useNativeDriver: true }),
          Animated.timing(anim[slip].flip, { toValue: 1, duration: step.durationMs, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        ]));
      });
      // 면이 바뀌는 반 바퀴 지점에 사요 칩·진동
      getScheduler().after(step.durationMs / 2, () => {
        setLifted((current) => new Set([...current].filter((slip) => !step.slips.includes(slip))));
        const newBuyers = step.slips.filter((slip) => buySlips.has(slip)).map((slip) => ownerOfSlip.get(slip) ?? '').filter(Boolean);
        addBuyers(newBuyers);
        if (newBuyers.length) haptics.confirm(TRIP_BET_TIMING.common.hapticBuyMs);
        else haptics.tick(8);
      });
    } else if (step.type === 'done') {
      if (finished.current) return;
      finished.current = true;
      setStage('finished');
      callbacks.current.onDone(resolveDrawWinners(plan, picks, ids));
    }
  };

  const startReveal = () => {
    if (stage !== 'pick' || !allPicked) return;
    setStage('reveal');
    say('한 장씩 열어요', false);
    if (reduceMotion) {
      // 움직임 줄이기: 한꺼번에 즉시 공개 → 잠시 뒤 결과
      showAllOpen(picks);
      getScheduler().after(TRIP_BET_TIMING.common.reducedMotionResultDelayMs, () => runStep({ atMs: 0, type: 'done' }));
      return;
    }
    const { steps } = planDrawReveal(plan, picks, ids);
    const s = getScheduler();
    steps.forEach((step) => s.after(step.atMs, () => runStep(step)));
  };

  const cardWidth = gridWidth > 0 ? Math.floor((gridWidth - GAP * (cols - 1)) / cols) : 0;
  const onGridLayout = (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    if (width > 0 && width !== gridWidth) setGridWidth(width);
  };

  const turnName = !allPicked ? participants[turn]?.name ?? '' : '';
  // 밤 뒤 판(밝은 판) 위면 안내 두 줄은 낮 글자색 (261223_55 ⑥ 후속: 판 위 밝은 글자가 안 읽힘)
  const onPlate = useContext(BetPlateContext);
  const plateText = onPlate ? { ink: themes.day.ink, link: themes.day.link, muted: themes.day.muted } : { ink: theme.ink, link: theme.link, muted: theme.glassMuted };
  return (
    // 무대(stage)는 alignItems center라 폭이 없는 루트는 글자 폭으로 줄어 grid 100%가 0이 된다(카드 안 보임) → 무대 폭을 채운다
    <View style={styles.root}>
      {stage === 'pick' ? (
        <>
          <Text style={[styles.turn, { color: plateText.ink }]} accessibilityLiveRegion="polite">
            {allPicked ? '모두 골랐어요' : <><Text style={[styles.turn, { color: plateText.link }]}>{turnName}</Text>{' 차례 · 하나 골라요'}</>}
          </Text>
          <Text style={[styles.turnHint, onPlate && { color: plateText.muted }]}>
            {allPicked ? '아래 공개 시작을 눌러요' : `${turn + 1}/${ids.length}번째 · 남은 제비를 눌러 골라요`}
          </Text>
        </>
      ) : null}
      <View style={styles.grid} onLayout={onGridLayout}>
        {cardWidth > 0 && Array.from({ length: slipCount }, (_, slip) => {
          const ownerId = ownerOfSlip.get(slip);
          const owner = ownerId !== undefined ? indexOf.get(ownerId) : undefined;
          const ownerColor = owner !== undefined ? [theme.betSlices[slots[owner]], theme.betSliceText[slots[owner]]] as const : null;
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
                    style={[styles.face, styles.back, buy && styles.backBuy, { opacity: Animated.multiply(flip.interpolate({ inputRange: [0, 0.4999, 0.5, 1], outputRange: [0, 0, 1, 1] }), dim) }]}
                  >
                    {buy ? <View style={styles.backBuyTint} pointerEvents="none" /> : null}
                    {isOpen || stage === 'finished' ? (
                      <>
                        <Text style={[styles.backLabel, buy ? styles.buyText : styles.passText]}>{buy ? '사요' : '통과'}</Text>
                        {ownerId ? <Text style={[styles.whoText, buy ? styles.buyText : styles.passText]} numberOfLines={1}>{shortBetName(nameOf(ownerId), 5)}</Text> : null}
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
    </View>
  );
}

// 제비 카드 색은 테마 공통 bet* 토큰(구성안 §3·§4-4)
const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  root: { alignSelf: 'stretch' },
  turn: { fontSize: 20, fontWeight: '800', textAlign: 'center', marginTop: 4 },
  turnHint: { color: t.glassMuted, fontSize: 13, fontWeight: '700', textAlign: 'center', marginTop: 2, marginBottom: 10 },
  grid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  card: { flex: 1 },
  faceTurn: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backfaceVisibility: 'hidden' },
  face: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: t.betCardEdge,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
    shadowColor: t.betShadow,
    shadowOpacity: 0.18,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  front: { backgroundColor: t.betSlices[3] },
  // 뒷면: 흰 바탕(불투명) 위에 사요 색을 한 겹 → 뒤집을 때 앞면이 비치지 않음
  back: { backgroundColor: t.betWhite },
  backBuy: { borderColor: t.betBuyEdge, borderWidth: 1.5 },
  backBuyTint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.betBuyBg },
  number: { color: t.betSliceText[3], fontSize: 18, fontWeight: '800' },
  // 주인 이름표: 카드 앞면과 같은 색인 사람도 보이게 테두리(작업지시 41)
  who: { maxWidth: '90%', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: t.betSliceText[3] },
  whoText: { fontSize: 12, fontWeight: '800' },
  backLabel: { fontSize: 18, fontWeight: '800' },
  buyText: { color: t.betBuyText },
  passText: { color: t.betPassText },
  openButton: { marginTop: 12, height: 48, alignItems: 'center', justifyContent: 'center' },
  openText: { fontSize: 16, fontWeight: '800' },
}));
