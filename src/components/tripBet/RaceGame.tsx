import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { GlassText as Text } from '../GlassText';
import { useTheme } from '../../theme/ThemeContext';
import { createRaceScript, raceEvents, raceScreenFraction, sampleRaceFrames } from '../../domain/tripBetRace';
import { createBetTimerBag, type BetTimerBag } from '../../domain/tripBetTimers';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import type { RaceGameProps } from './types';
import { BET_BUY, BET_LEAD, BET_TEAL, BetBuyTray, BetTalkPill, betPersonColors, betVibrate, shortBetName, useOnAppBackground, type BetTalk } from './drawRaceKit';

const RUNNER = 30;
const TRACK_PAD = 2;
type Stage = 'ready' | 'countdown' | 'running' | 'finished';

/**
 * 달리기(구성안 v2 §4-2). 도착 순서는 plan.finishOrder(맨 뒤 k명 = 사는 사람) 그대로.
 * 말 이동 = 시계 하나(Animated 네이티브 드라이버, 실제 초)를 말마다 표본 곡선으로 interpolate한 translateX.
 * 해설·등수·진동은 미리 계산한 사건 목록을 타이머로 띄운다. 나감·바로 결과·백그라운드면 타이머와 움직임을 모두 멈춘다.
 */
export function RaceGame({ participants, winnerIds, plan, reduceMotion, skip, onDone }: RaceGameProps) {
  const script = useMemo(() => createRaceScript(plan.finishOrder, winnerIds.length), [plan, winnerIds.length]);
  const frames = useMemo(() => sampleRaceFrames(script), [script]);
  const events = useMemo(() => raceEvents(script), [script]);
  const nameOf = useMemo(() => new Map(participants.map((member) => [member.id, member.name])), [participants]);
  const colors = useMemo(() => betPersonColors(participants.length), [participants.length]);
  const buyerIds = useMemo(() => script.finishOrder.slice(script.finishOrder.length - script.winnerCount), [script]);

  const { theme } = useTheme();
  const clock = useRef(new Animated.Value(0)).current;
  const bag = useRef<BetTimerBag>(createBetTimerBag());
  const animation = useRef<Animated.CompositeAnimation | null>(null);
  const finished = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const [trackWidth, setTrackWidth] = useState(0);
  const [stage, setStage] = useState<Stage>('ready');
  const [count, setCount] = useState<string | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);
  const [ranks, setRanks] = useState<Record<string, number>>({});
  const [battle, setBattle] = useState(false);
  const [buyers, setBuyers] = useState<string[]>([]);
  const [talk, setTalk] = useState<BetTalk | null>({ text: `${participants.length}명 출발 준비`, hot: false });

  const stopAll = () => {
    bag.current.clearAll();
    animation.current?.stop();
    animation.current = null;
  };

  /** 끝 상태(모두 도착·등수·사요 칩)로 바로 */
  const showEndState = () => {
    clock.setValue(frames.realEnd);
    setCount(null);
    setLeadId(null);
    setBattle(true);
    setRanks(Object.fromEntries(script.finishOrder.map((id, index) => [id, index + 1])));
    setBuyers(buyerIds.map((id) => nameOf.get(id) ?? ''));
    setStage('finished');
  };

  const finishNow = () => {
    if (finished.current) return;
    finished.current = true;
    stopAll();
    showEndState();
    onDoneRef.current();
  };

  useEffect(() => () => stopAll(), []);
  useOnAppBackground(() => {
    if (stage === 'countdown' || stage === 'running') finishNow();
  });

  useEffect(() => {
    if (skip) finishNow();
  }, [skip]);

  // 움직임 줄이기: 끝 상태 → 잠시 뒤 결과
  useEffect(() => {
    if (!reduceMotion || skip || finished.current) return;
    stopAll();
    showEndState();
    bag.current = createBetTimerBag();
    bag.current.after(TRIP_BET_TIMING.common.reducedMotionResultDelayMs, () => {
      if (finished.current) return;
      finished.current = true;
      onDoneRef.current();
    });
  }, [reduceMotion]);

  // 트랙 폭을 안 뒤 카운트다운 → 출발
  useEffect(() => {
    if (trackWidth <= 0 || stage !== 'ready' || reduceMotion || skip || finished.current) return;
    setStage('countdown');
    const timers = bag.current;
    const step = TRIP_BET_TIMING.race.countdownStepMs;
    ['3', '2', '1'].forEach((label, index) => timers.after(index * step, () => {
      setCount(label);
      betVibrate(10);
    }));
    timers.after(3 * step, () => {
      setCount('출발!');
      setTalk(null);
      betVibrate(10);
    });
    timers.after(3 * step + TRIP_BET_TIMING.race.countdownGoMs, startRace);
  }, [trackWidth, stage, reduceMotion, skip]);

  const startRace = () => {
    setCount(null);
    setStage('running');
    const timers = bag.current;
    const run = Animated.timing(clock, { toValue: frames.realEnd, duration: frames.realEnd * 1000, easing: Easing.linear, useNativeDriver: true });
    animation.current = run;
    run.start();
    for (const event of events) {
      timers.after(event.atMs, () => {
        if (event.type === 'lead') {
          setLeadId(event.id);
          if (!event.initial) {
            setTalk({ text: `${shortBetName(nameOf.get(event.id) ?? '', 6)} 역전! 선두로`, hot: false });
            betVibrate(15);
          }
        } else if (event.type === 'battle') {
          setBattle(true);
          setTalk({ text: `꼴찌 싸움: ${script.bottomIds.map((id) => shortBetName(nameOf.get(id) ?? '', 4)).join(' · ')}`, hot: true });
        } else if (event.type === 'slow') {
          setLeadId(null);
          setTalk({ text: '결승 직전! 슬로모션', hot: true });
        } else if (event.type === 'finish') {
          setRanks((current) => ({ ...current, [event.id]: event.rank }));
          if (event.buyer) setBuyers((current) => [...current, nameOf.get(event.id) ?? '']);
          betVibrate(event.buyer ? 60 : 8);
          if (event.rank === script.finishOrder.length) setTalk({ text: '꼴찌 확정!', hot: true });
        } else if (event.type === 'done') {
          if (finished.current) return;
          finished.current = true;
          setStage('finished');
          onDoneRef.current();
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
      <BetTalkPill talk={talk} />
      <View style={styles.race}>
        {participants.map((member, index) => {
          const [bg, fg] = colors[index];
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
                    <Text style={[styles.rank, { color: isBuyer ? BET_BUY.text : theme.ink }]}>{`${rank}등`}</Text>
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
      <BetBuyTray names={buyers} />
    </View>
  );
}

// 트랙·말은 테마와 무관한 게임 조각 색(구성안 §3·§4-2)
const styles = StyleSheet.create({
  race: { width: '100%', position: 'relative' },
  lane: { flexDirection: 'row', alignItems: 'center', height: 44, gap: 8 },
  tag: { width: 74, fontSize: 13, fontWeight: '800' },
  track: {
    flex: 1,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.34)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    overflow: 'visible',
  },
  trackBattle: { borderWidth: 2, borderColor: 'rgba(184,68,42,0.55)' },
  finishLine: { position: 'absolute', right: 30, top: 3, bottom: 3, width: 3, justifyContent: 'space-between' },
  dash: { width: 3, height: 3, backgroundColor: 'rgba(15,42,58,0.35)' },
  runner: {
    position: 'absolute',
    left: TRACK_PAD,
    top: TRACK_PAD - 1,
    width: RUNNER,
    height: RUNNER,
    borderRadius: RUNNER / 2,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  initial: { fontSize: 12, fontWeight: '800' },
  leadBadge: { position: 'absolute', top: -17, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: BET_LEAD.bg },
  leadText: { color: BET_LEAD.text, fontSize: 10, fontWeight: '800' },
  rankCell: { width: 44, alignItems: 'flex-end' },
  rank: { fontSize: 13, fontWeight: '800' },
  rankBuyer: { borderRadius: 999, borderWidth: 1, borderColor: BET_BUY.edge, backgroundColor: '#F7D9CF', paddingHorizontal: 6, paddingVertical: 2 },
  countWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  countBubble: { minWidth: 96, height: 96, borderRadius: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.85)' },
  count: { color: BET_TEAL, fontSize: 56, fontWeight: '800' },
});
