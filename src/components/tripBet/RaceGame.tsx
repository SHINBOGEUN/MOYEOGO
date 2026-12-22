import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GlassText as Text } from '../GlassText';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import type { Theme } from '../../theme/themes';
import { createRaceScript, raceEvents, raceScreenFraction, sampleRaceFrames } from '../../domain/tripBetRace';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import type { RaceGameProps } from './types';
import { betColorSlots, shortBetName } from '../../domain/tripBetText';
import { createBetHaptics, runBetAnimation, useBetScheduler } from './betRuntime';

const RUNNER = 30;
const TRACK_PAD = 2;
type Stage = 'ready' | 'countdown' | 'running' | 'finished';

/**
 * 달리기(구성안 v2 §4-2). 도착 순서는 plan.finishOrder(맨 뒤 k명 = 사는 사람) 그대로.
 * 말 이동 = 시계 하나(Animated 네이티브 드라이버, 실제 초)를 말마다 표본 곡선으로 interpolate한 translateX.
 * 해설·등수·진동은 미리 계산한 사건 목록을 타이머로 띄운다. 나감·바로 결과면 타이머와 움직임을 모두 멈춘다(betRuntime 스케줄러).
 * 해설·사요 칩은 공통 무대(onTalk/onBuyer)가 그린다. 앱 백그라운드는 TripBetScreen이 판을 버린다.
 */
export function RaceGame({ participants, winnerIds, plan, reduceMotion, skip, onDone, onTalk, onBuyer }: RaceGameProps) {
  const styles = useStyles();
  const script = useMemo(() => createRaceScript(plan.finishOrder, winnerIds.length), [plan, winnerIds.length]);
  const frames = useMemo(() => sampleRaceFrames(script), [script]);
  const events = useMemo(() => raceEvents(script), [script]);
  const nameOf = useMemo(() => new Map(participants.map((member) => [member.id, member.name])), [participants]);
  const slots = useMemo(() => betColorSlots(participants.length), [participants.length]);
  const buyerIds = useMemo(() => script.finishOrder.slice(script.finishOrder.length - script.winnerCount), [script]);

  const { theme } = useTheme();
  const clock = useRef(new Animated.Value(0)).current;
  const getScheduler = useBetScheduler();
  const haptics = useRef(createBetHaptics()).current;
  const finished = useRef(false);
  const callbacks = useRef({ onDone, onTalk, onBuyer });
  callbacks.current = { onDone, onTalk, onBuyer };
  const say = (text: string, hot = false) => callbacks.current.onTalk?.(text, hot);

  const [trackWidth, setTrackWidth] = useState(0);
  const [stage, setStage] = useState<Stage>('ready');
  const [count, setCount] = useState<string | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [ranks, setRanks] = useState<Record<string, number>>({});
  const [battle, setBattle] = useState(false);

  useEffect(() => {
    if (!reduceMotion && !skip) say(`${participants.length}명 출발 준비`);
  }, []);

  const stopAll = () => getScheduler().dispose();

  /** 끝 상태(모두 도착·등수·사요 칩)로 바로 */
  const showEndState = () => {
    clock.setValue(frames.realEnd);
    setCount(null);
    setLeadId(null);
    setBattle(true);
    setRanks(Object.fromEntries(script.finishOrder.map((id, index) => [id, index + 1])));
    buyerIds.forEach((id) => callbacks.current.onBuyer?.(id));
    setStage('finished');
  };

  const finishNow = () => {
    if (finished.current) return;
    finished.current = true;
    stopAll();
    showEndState();
    callbacks.current.onDone();
  };

  useEffect(() => () => stopAll(), []);

  useEffect(() => {
    if (skip) finishNow();
  }, [skip]);

  // 움직임 줄이기: 끝 상태 → 잠시 뒤 결과
  useEffect(() => {
    if (!reduceMotion || skip || finished.current) return;
    stopAll();
    showEndState();
    getScheduler().after(TRIP_BET_TIMING.common.reducedMotionResultDelayMs, () => {
      if (finished.current) return;
      finished.current = true;
      callbacks.current.onDone();
    });
  }, [reduceMotion]);

  // 트랙 폭을 안 뒤 카운트다운 → 출발
  useEffect(() => {
    if (trackWidth <= 0 || stage !== 'ready' || reduceMotion || skip || finished.current) return;
    setStage('countdown');
    const timers = getScheduler();
    const step = TRIP_BET_TIMING.race.countdownStepMs;
    ['3', '2', '1'].forEach((label, index) => timers.after(index * step, () => {
      setCount(label);
      haptics.tick(10);
    }));
    timers.after(3 * step, () => {
      setCount('출발!');
      say('출발!');
      haptics.tick(10);
    });
    timers.after(3 * step + TRIP_BET_TIMING.race.countdownGoMs, startRace);
  }, [trackWidth, stage, reduceMotion, skip]);

  const startRace = () => {
    setCount(null);
    setStage('running');
    const timers = getScheduler();
    runBetAnimation(timers, Animated.timing(clock, { toValue: frames.realEnd, duration: frames.realEnd * 1000, easing: Easing.linear, useNativeDriver: true }));
    for (const event of events) {
      timers.after(event.atMs, () => {
        if (event.type === 'lead') {
          setLeadId(event.id);
          if (!event.initial) {
            say(`${shortBetName(nameOf.get(event.id) ?? '', 6)} 역전! 선두로`);
            haptics.tick(15);
          }
        } else if (event.type === 'battle') {
          setBattle(true);
          say(`꼴찌 싸움: ${script.bottomIds.map((id) => shortBetName(nameOf.get(id) ?? '', 4)).join(' · ')}`, true);
        } else if (event.type === 'slow') {
          setLeadId(null);
          say('결승 직전! 슬로모션', true);
        } else if (event.type === 'finish') {
          setRanks((current) => ({ ...current, [event.id]: event.rank }));
          if (event.buyer) {
            callbacks.current.onBuyer?.(event.id);
            haptics.confirm(60);
          } else haptics.tick(8);
          if (event.rank === script.finishOrder.length) say('꼴찌 확정!', true);
        } else if (event.type === 'done') {
          if (finished.current) return;
          finished.current = true;
          setStage('finished');
          callbacks.current.onDone();
        }
      });
    }
  };

  const dist = Math.max(0, trackWidth - RUNNER - TRACK_PAD * 2);
  const positions = useMemo(() => {
    if (dist <= 0) return null;
    return Object.fromEntries(script.finishOrder.map((id) => [id, clock.interpolate({
      inputRange: frames.realTimes,
      outputRange: frames.progress[id].map((value) => raceScreenFraction(value) * dist),
      extrapolate: 'clamp',
    })]));
  }, [dist, frames, script, clock]);

  const onTrackLayout = (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    if (width > 0 && width !== trackWidth) setTrackWidth(width);
  };

  const bottom = new Set(script.bottomIds);
  return (
    <View>
      <View style={styles.race}>
        {participants.map((member, index) => {
          const bg = theme.betSlices[slots[index]];
          const fg = theme.betSliceText[slots[index]];
          const rank = ranks[member.id];
          const isBuyer = rank !== undefined && buyerIds.includes(member.id);
          return (
            <View key={member.id} style={styles.lane}>
              <Text style={[styles.tag, { color: theme.ink }]} numberOfLines={1}>{shortBetName(member.name, 5)}</Text>
              <View style={[styles.track, battle && bottom.has(member.id) && styles.trackBattle]} onLayout={index === 0 ? onTrackLayout : undefined}>
                <View style={styles.finishLine} pointerEvents="none">
                  {Array.from({ length: 5 }, (_, dash) => <View key={dash} style={styles.dash} />)}
                </View>
                {positions ? (
                  <Animated.View
                    style={[styles.runner, { backgroundColor: bg, transform: [{ translateX: positions[member.id] }] }]}
                    accessibilityLabel={member.name}
                  >
                    {leadId === member.id ? (
                      <View style={styles.leadBadge}><Text style={styles.leadText}>1위</Text></View>
                    ) : null}
                    <Text style={[styles.initial, { color: fg }]}>{[...member.name][0] ?? ''}</Text>
                  </Animated.View>
                ) : null}
              </View>
              <View style={styles.rankCell}>
                {rank !== undefined ? (
                  <View style={isBuyer ? styles.rankBuyer : undefined}>
                    {isBuyer ? <View style={styles.rankBuyerTint} pointerEvents="none" /> : null}
                    <Text style={[styles.rank, { color: isBuyer ? theme.betBuyText : theme.ink }]}>{`${rank}등`}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
        {count ? (
          <View style={styles.countWrap} pointerEvents="none">
            <View style={styles.countBubble}>
              <Text style={styles.count} accessibilityLiveRegion="assertive">{count}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

// 트랙·말 색은 테마 공통 bet* 토큰(구성안 §3·§4-2)
const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  race: { width: '100%', position: 'relative' },
  lane: { flexDirection: 'row', alignItems: 'center', height: 44, gap: 8 },
  tag: { width: 74, fontSize: 13, fontWeight: '800' },
  track: {
    flex: 1,
    height: 34,
    borderRadius: 17,
    backgroundColor: t.betCard,
    borderWidth: 1,
    borderColor: t.betCardEdge,
    overflow: 'visible',
  },
  trackBattle: { borderWidth: 2, borderColor: t.betBuyEdge },
  finishLine: { position: 'absolute', right: 30, top: 3, bottom: 3, width: 3, justifyContent: 'space-between' },
  dash: { width: 3, height: 3, backgroundColor: t.betLadderLine },
  runner: {
    position: 'absolute',
    left: TRACK_PAD,
    top: TRACK_PAD - 1,
    width: RUNNER,
    height: RUNNER,
    borderRadius: RUNNER / 2,
    borderWidth: 2,
    borderColor: t.betWhite,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: t.betShadow,
    shadowOpacity: 0.25,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  initial: { fontSize: 12, fontWeight: '800' },
  leadBadge: { position: 'absolute', top: -17, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: t.betLeadBg },
  leadText: { color: t.betLeadText, fontSize: 10, fontWeight: '800' },
  rankCell: { width: 44, alignItems: 'flex-end' },
  rank: { fontSize: 13, fontWeight: '800' },
  // 사요 등수: 흰 알약 위에 사요 색 한 겹(어두운 테마에서도 진한 글자가 읽히게)
  rankBuyer: { borderRadius: 999, borderWidth: 1, borderColor: t.betBuyEdge, backgroundColor: t.betCardOn, paddingHorizontal: 6, paddingVertical: 2, overflow: 'hidden' },
  rankBuyerTint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.betBuyBg },
  countWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  countBubble: { minWidth: 96, height: 96, borderRadius: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.betNowPill },
  count: { color: t.betSlices[0], fontSize: 56, fontWeight: '800' },
}));
