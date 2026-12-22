import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { GlassText as Text } from '../GlassText';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import { svgStop } from '../../theme/color';
import type { Theme } from '../../theme/themes';
import {
  RACE_BEHIND_OPACITY,
  RACE_BEHIND_SCALE,
  RACE_NAME_ROW_PX,
  RACE_TRACK_METERS,
  RACE_VISIBLE_METERS,
  buildRaceView,
  createRaceScript,
  createRaceWarp,
  raceEvents,
  raceFinalFace,
  type RaceFace,
} from '../../domain/tripBetRace';
import { duelTagLeft } from '../../domain/tripBetRaceZoom';
import { shuffleFair } from '../../domain/tripBet';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import type { RaceGameProps } from './types';
import { betColorSlots, shortBetName } from '../../domain/tripBetText';
import { createBetHaptics, runBetAnimation, useBetScheduler } from './betRuntime';
import { ANIMAL_KINDS, ANIMAL_LABEL, AnimalCharacter, type AnimalKind } from '../characters/AnimalCharacter';

const T = TRIP_BET_TIMING.race;
/** 트랙 높이(접힘 / 펼침, §4-2) · 펼침 기준 폭(TripBetScreen과 같음) */
const TRACK_HEIGHT = 440;
const TRACK_HEIGHT_WIDE = 380;
const WIDE_MIN_WIDTH = 600;
/** 막판 머리 위 이름표: 폭(확대 제한 계산용, `민준 6등`까지 들어가게) · 이름 4자 */
const DUEL_TAG_W = 80;
const DUEL_TAG_CHARS = 4;
/** 주변 어둡게 최대 진하기(§4-2 rgba(10,20,30,.55)) */
const VIGNETTE_ALPHA = 0.55;
/** 비네트 그림 실제 크기(px). 화면 크기(트랙 폭+높이의 2배)로는 scale로 키운다 → SVG 비트맵이 작다 */
const VIGNETTE_PX = 256;
type Stage = 'ready' | 'countdown' | 'running' | 'finished';

/**
 * 달리기 v2(구성안 §4-2): 세로 100m 트랙 + 따라가는 화면 + 동물 친구들. 도착 순서는 plan.finishOrder(맨 뒤 k명 = 사는 사람) 그대로.
 * 움직임 = 시계 하나(Animated 네이티브 드라이버, 실제 초)를 미리 계산한 표본(buildRaceView)으로 interpolate:
 * 거리 층·줄무늬 띠(modulo)·캐릭터 translateY·뒤처짐 크기·다리 동작 opacity·막판 확대(두 명 온전히)·비네트·이름줄 흐림.
 * 표정·남은 거리·뒤처짐 꼬리표·머리 위 이름표만 프레임 루프에서 바뀔 때만 state로. 해설·등수·진동은 사건 목록 타이머.
 * 나감·바로 결과면 타이머와 움직임을 모두 멈춘다(betRuntime 스케줄러).
 */
export function RaceGame({ participants, winnerIds, plan, reduceMotion, skip, onDone, onTalk, onBuyer }: RaceGameProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const wide = windowWidth >= WIDE_MIN_WIDTH;
  const H = wide ? TRACK_HEIGHT_WIDE : TRACK_HEIGHT;

  const script = useMemo(() => createRaceScript(plan.finishOrder, winnerIds.length), [plan, winnerIds.length]);
  const warp = useMemo(() => createRaceWarp(script), [script]);
  const events = useMemo(() => raceEvents(script, warp), [script, warp]);
  const laneIds = useMemo(() => participants.map((member) => member.id), [participants]);
  const nameOf = useMemo(() => new Map(participants.map((member) => [member.id, member.name])), [participants]);
  const slots = useMemo(() => betColorSlots(participants.length), [participants.length]);
  const buyerIds = useMemo(() => script.finishOrder.slice(script.finishOrder.length - script.winnerCount), [script]);
  // 캐릭터 배정은 판마다 무작위(결과와 무관)
  const kindOf = useMemo(() => {
    const kinds = shuffleFair(ANIMAL_KINDS);
    return new Map<string, AnimalKind>(laneIds.map((id, index) => [id, kinds[index % kinds.length]]));
  }, [plan, laneIds]);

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
  const [ranks, setRanks] = useState<Record<string, number>>({});
  const [slow, setSlow] = useState(false);
  const [faces, setFaces] = useState<Record<string, RaceFace>>({});
  const [gaps, setGaps] = useState<Record<string, number>>({});
  const [remaining, setRemaining] = useState(RACE_TRACK_METERS);
  const [duelTags, setDuelTags] = useState(false);

  const n = participants.length;
  const laneW = trackWidth > 0 ? trackWidth / n : 0;
  const charW = Math.max(0, Math.min(36, laneW - 6));
  const charH = (charW * 46) / 40;
  const sc = H / RACE_VISIBLE_METERS;

  const view = useMemo(
    () => (trackWidth > 0 ? buildRaceView(script, laneIds, { heightPx: H, widthPx: trackWidth, charW, charH, tagW: DUEL_TAG_W }, warp) : null),
    [script, laneIds, H, trackWidth, charW, charH, warp],
  );
  const name = (id: string, max: number) => shortBetName(nameOf.get(id) ?? '', max);
  const duelIds = new Set(warp.duelIds ?? []);

  useEffect(() => {
    if (!reduceMotion && !skip) say(`${n}명 출발 준비`);
  }, []);

  const stopAll = () => getScheduler().dispose();

  /** 끝 상태(모두 도착·등수·사요 칩)로 바로 */
  const showEndState = () => {
    clock.setValue(warp.realEnd);
    setCount(null);
    setSlow(false);
    setDuelTags(false);
    setGaps({});
    setRemaining(0);
    setFaces(Object.fromEntries(laneIds.map((id) => [id, raceFinalFace(script, id)])));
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
    if (!view || stage !== 'ready' || reduceMotion || skip || finished.current) return;
    setStage('countdown');
    const timers = getScheduler();
    const step = T.countdownStepMs;
    ['3', '2', '1'].forEach((label, index) => timers.after(index * step, () => {
      setCount(label);
      haptics.tick(10);
    }));
    timers.after(3 * step, () => {
      setCount('출발!');
      say('출발!');
      haptics.tick(10);
    });
    timers.after(3 * step + T.countdownGoMs, startRace);
  }, [view, stage, reduceMotion, skip]);

  const startRace = () => {
    if (!view) return;
    setCount(null);
    setStage('running');
    const timers = getScheduler();
    runBetAnimation(timers, Animated.timing(clock, { toValue: view.realEnd, duration: view.realEnd * 1000, easing: Easing.linear, useNativeDriver: true }));
    // 표정·꼬리표·남은 거리·머리 위 이름표: 표본에서 읽어 바뀔 때만 state
    const stepMs = T.frameStepMs;
    let lastKey = '';
    timers.loop((elapsedMs) => {
      const index = Math.min(view.realTimes.length - 1, Math.floor(elapsedMs / stepMs));
      const nextFaces: Record<string, RaceFace> = {};
      const nextGaps: Record<string, number> = {};
      const tags = view.vignette[index] > T.duelTagFromFocus;
      let key = `${view.remaining[index]}${tags}`;
      for (const id of laneIds) {
        nextFaces[id] = view.faces[id][index];
        nextGaps[id] = view.gapMeters[id][index];
        key += `|${nextFaces[id]}${nextGaps[id]}`;
      }
      if (key !== lastKey) {
        lastKey = key;
        setFaces(nextFaces);
        setGaps(nextGaps);
        setRemaining(view.remaining[index]);
        setDuelTags(tags);
      }
      return elapsedMs < view.realEnd * 1000;
    });
    for (const event of events) {
      timers.after(event.atMs, () => {
        if (event.type === 'lead') {
          if (!event.initial) {
            say(`${ANIMAL_LABEL[kindOf.get(event.id) ?? 'raccoon']} ${name(event.id, 5)} 역전! 선두로`);
            haptics.tick(15);
          }
        } else if (event.type === 'battle') {
          say(`꼴찌 싸움: ${script.bottomIds.map((id) => name(id, 4)).join(' · ')}`, true);
        } else if (event.type === 'slow') {
          setSlow(true);
          say('결승선 앞! 슬로모션', true);
        } else if (event.type === 'duel') {
          say(`${name(event.ids[0], 4)} vs ${name(event.ids[1], 4)} — 누가 먼저?`, true);
        } else if (event.type === 'finish') {
          setRanks((current) => ({ ...current, [event.id]: event.rank }));
          if (event.buyer) {
            callbacks.current.onBuyer?.(event.id);
            haptics.confirm(60);
          } else haptics.tick(8);
          if (event.rank === script.finishOrder.length) {
            setSlow(false);
            say('꼴찌 확정!', true);
          }
        } else if (event.type === 'done') {
          if (finished.current) return;
          finished.current = true;
          setStage('finished');
          callbacks.current.onDone();
        }
      });
    }
  };

  const anim = useMemo(() => {
    if (!view) return null;
    const along = (values: number[]) => clock.interpolate({ inputRange: view.realTimes, outputRange: values, extrapolate: 'clamp' });
    const period = 2 * sc;
    const cameraPx = along(view.cameraPx);
    const focus = along(view.vignette);
    return {
      worldY: along(view.worldY),
      bandY: Animated.add(Animated.modulo(cameraPx, period), -period),
      zoom: along(view.zoom),
      zoomX: along(view.zoomX),
      zoomY: along(view.zoomY),
      vignette: focus,
      vignetteX: along(view.vignetteX),
      vignetteY: along(view.vignetteY),
      vignetteScale: along(view.vignetteScale),
      nameRow: focus.interpolate({ inputRange: [0, 1], outputRange: [1, 1 - T.nameRowDim] }),
      finishLabel: focus.interpolate({ inputRange: [0, T.duelTagFromFocus, 1], outputRange: [1, 0, 0] }),
      runners: Object.fromEntries(laneIds.map((id) => {
        const behind = along(view.behind[id]);
        const pose = clock.interpolate({ inputRange: view.pose[id].times, outputRange: view.pose[id].values, extrapolate: 'clamp' });
        return [id, {
          y: along(view.runnerY[id]),
          scale: behind.interpolate({ inputRange: [0, 1], outputRange: [1, RACE_BEHIND_SCALE] }),
          // 크기는 가운데 기준이라 아래쪽에 붙도록 내린다
          shift: behind.interpolate({ inputRange: [0, 1], outputRange: [0, (charH * (1 - RACE_BEHIND_SCALE)) / 2] }),
          opacity: behind.interpolate({ inputRange: [0, 1], outputRange: [1, RACE_BEHIND_OPACITY] }),
          pose1: pose,
          pose0: Animated.subtract(1, pose),
        }];
      })),
    };
  }, [view, clock, laneIds, sc, charH]);

  const onTrackLayout = (event: LayoutChangeEvent) => {
    const width = Math.round(event.nativeEvent.layout.width);
    if (width > 0 && width !== trackWidth) setTrackWidth(width);
  };

  const period = 2 * sc;
  const nameMax = wide ? 5 : 3;
  // 비네트 그림: 반지름 inner 투명 → inner + fade 진하게. 크기는 확대된 상자에 맞춰 scale
  const vigR = trackWidth + H;
  const vigBase = vigR * 2 / VIGNETTE_PX;

  // 프레임마다 바뀌지 않는 트랙(줄무늬·레인 선·거리 표시·결승선)은 한 번만 만든다(표정·남은 거리 state가 바뀔 때 다시 그리지 않게)
  const trackLayer = useMemo(() => {
    if (!anim || trackWidth <= 0) return null;
    const stripeCount = Math.ceil(H / period) + 3;
    const finishCells = Math.ceil(trackWidth / 6);
    return (
      <>
        {/* 2m 줄무늬 반복 띠: 한 주기 안에서만 이동 */}
        <Animated.View style={[styles.band, { height: H + 2 * period, transform: [{ translateY: anim.bandY }] }]}>
          {Array.from({ length: stripeCount }, (_, i) => <View key={i} style={[styles.stripe, { top: (i + 1) * period - 2 }]} />)}
        </Animated.View>
        {/* 레인 선(고정) */}
        {laneIds.slice(1).map((id, i) => <View key={id} style={[styles.laneLine, { left: (i + 1) * laneW - 1 }]} />)}
        {/* 거리 층: 10m 표시 · 출발선 · 결승선을 카메라만큼 이동 */}
        <Animated.View style={[styles.world, { transform: [{ translateY: anim.worldY }] }]}>
          {Array.from({ length: 9 }, (_, i) => (i + 1) * 10).map((m) => (
            <View key={m} style={[styles.mark, { top: -m * sc }]}>
              <View style={styles.markLabel}><Text style={styles.markText}>{`${m}m`}</Text></View>
            </View>
          ))}
          <View style={[styles.startLine, { top: 0 }]} />
          <View style={[styles.finish, { top: -RACE_TRACK_METERS * sc - 6 }]}>
            <Svg width={trackWidth} height={12}>
              {Array.from({ length: finishCells * 2 }, (_, i) => {
                const col = i % finishCells;
                const row = Math.floor(i / finishCells);
                return (col + row) % 2 === 0 ? <Rect key={i} x={col * 6} y={row * 6} width={6} height={6} fill={theme.betInk} /> : null;
              })}
            </Svg>
            {/* 초점 중엔 `결승` 글자 숨김 */}
            <Animated.View style={[styles.finishPill, { opacity: anim.finishLabel }]}><Text style={styles.finishText}>결승</Text></Animated.View>
          </View>
        </Animated.View>
      </>
    );
  }, [anim, trackWidth, H, period, laneIds, laneW, sc, styles, theme]);

  const vignetteScale = useMemo(() => (anim ? Animated.multiply(anim.vignetteScale, vigBase) : null), [anim, vigBase]);

  return (
    <View style={[styles.track, { height: H }, slow && styles.trackSlow]} onLayout={onTrackLayout}>
      {anim && view ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: anim.zoomX }, { translateY: anim.zoomY }, { scale: anim.zoom }] }]} pointerEvents="none">
          {trackLayer}
          {/* 캐릭터: 사람마다 memo(바뀐 사람만 다시 그림) */}
          {participants.map((member, index) => {
            const rank = ranks[member.id];
            return (
              <RaceRunner
                key={member.id}
                name={member.name}
                index={index}
                n={n}
                laneW={laneW}
                charW={charW}
                charH={charH}
                trackWidth={trackWidth}
                motion={anim.runners[member.id]}
                kind={kindOf.get(member.id) ?? 'raccoon'}
                slot={slots[index]}
                face={faces[member.id] ?? 'normal'}
                gap={gaps[member.id] ?? 0}
                rank={rank}
                isBuyer={rank !== undefined && buyerIds.includes(member.id)}
                showTag={duelTags && duelIds.has(member.id)}
              />
            );
          })}
        </Animated.View>
      ) : null}
      {/* 결정적 0.2배: 두 명 둘레만 밝고 주변은 어둡게. 작은 그림(VIGNETTE_PX)을 크기 변환으로 키운다(큰 SVG 비트맵 금지) */}
      {anim && vignetteScale && trackWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.vignette,
            {
              left: -VIGNETTE_PX / 2,
              top: -VIGNETTE_PX / 2,
              width: VIGNETTE_PX,
              height: VIGNETTE_PX,
              opacity: anim.vignette,
              transform: [{ translateX: anim.vignetteX }, { translateY: anim.vignetteY }, { scale: vignetteScale }],
            },
          ]}
        >
          <Svg width={VIGNETTE_PX} height={VIGNETTE_PX}>
            <Defs>
              <RadialGradient id="raceVignette" cx={VIGNETTE_PX / 2} cy={VIGNETTE_PX / 2} r={VIGNETTE_PX / 2} gradientUnits="userSpaceOnUse">
                <Stop offset={0} {...svgStop(theme.betVignette, 0)} />
                <Stop offset={T.vignetteInnerPx / vigR} {...svgStop(theme.betVignette, 0)} />
                <Stop offset={Math.min(1, (T.vignetteInnerPx + T.vignetteFadePx) / vigR)} {...svgStop(theme.betVignette, VIGNETTE_ALPHA)} />
                <Stop offset={1} {...svgStop(theme.betVignette, VIGNETTE_ALPHA)} />
              </RadialGradient>
            </Defs>
            <Rect x={0} y={0} width={VIGNETTE_PX} height={VIGNETTE_PX} fill="url(#raceVignette)" />
          </Svg>
        </Animated.View>
      ) : null}
      {slow ? <View style={styles.slowEdge} pointerEvents="none" /> : null}
      <View style={styles.hud} pointerEvents="none">
        <Text style={styles.hudText}>{remaining > 0 ? `남은 거리 ${remaining}m` : '결승!'}</Text>
      </View>
      <Animated.View style={[styles.names, anim ? { opacity: anim.nameRow } : null]} pointerEvents="none">
        {participants.map((member, index) => (
          <View key={member.id} style={[styles.nameChip, { backgroundColor: theme.betSlices[slots[index]] }]}>
            <Text style={[styles.nameText, { color: theme.betSliceText[slots[index]] }]} numberOfLines={1}>{shortBetName(member.name, nameMax)}</Text>
          </View>
        ))}
      </Animated.View>
      {count ? (
        <View style={styles.countWrap} pointerEvents="none">
          <View style={styles.countBubble}>
            <Text style={styles.count} accessibilityLiveRegion="assertive">{count}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

type RunnerMotion = {
  y: Animated.AnimatedInterpolation<number>;
  scale: Animated.AnimatedInterpolation<number>;
  shift: Animated.AnimatedInterpolation<number>;
  opacity: Animated.AnimatedInterpolation<number>;
  pose1: Animated.AnimatedInterpolation<number>;
  pose0: Animated.AnimatedSubtraction;
};

/** 캐릭터 한 명. 움직임은 모두 네이티브 interpolate, 여기 props(표정·꼬리표·등수)가 바뀔 때만 다시 그린다 */
const RaceRunner = memo(function RaceRunner({ name, index, n, laneW, charW, charH, trackWidth, motion: r, kind, slot, face, gap, rank, isBuyer, showTag }: {
  name: string;
  index: number;
  n: number;
  laneW: number;
  charW: number;
  charH: number;
  trackWidth: number;
  motion: RunnerMotion;
  kind: AnimalKind;
  slot: number;
  face: RaceFace;
  gap: number;
  rank: number | undefined;
  isBuyer: boolean;
  showTag: boolean;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const color = theme.betSlices[slot];
  return (
    <Animated.View
      style={[styles.runner, { left: index * laneW + (laneW - charW) / 2, width: charW, height: charH, transform: [{ translateY: r.y }] }]}
      accessibilityLabel={`${ANIMAL_LABEL[kind]} ${name}`}
    >
      <Animated.View style={{ opacity: r.opacity, transform: [{ translateY: r.shift }, { scale: r.scale }] }}>
        <Animated.View style={{ opacity: r.pose0 }}>
          <AnimalCharacter kind={kind} size={charW} color={color} face={face} pose={0} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: r.pose1 }]}>
          <AnimalCharacter kind={kind} size={charW} color={color} face={face} pose={1} />
        </Animated.View>
      </Animated.View>
      {showTag ? (
        // 막판 두 명: 머리 위 이름표(사람 색, 양 끝 레인은 무대 안쪽에 맞춤). 결승 넘으면 `민준 6등`, 사는 사람은 산호 바탕
        <View
          style={[
            styles.duelTag,
            { width: DUEL_TAG_W, left: duelTagLeft(index, n, trackWidth, DUEL_TAG_W) - (laneW - charW) / 2 },
          ]}
        >
          <View style={[styles.duelTagPill, { backgroundColor: isBuyer ? theme.betBuyEdge : color }]}>
            <Text style={[styles.duelTagText, { color: isBuyer ? theme.betWhite : theme.betSliceText[slot] }]} numberOfLines={1}>
              {rank !== undefined ? `${shortBetName(name, DUEL_TAG_CHARS)} ${rank}등` : shortBetName(name, DUEL_TAG_CHARS)}
            </Text>
          </View>
        </View>
      ) : rank !== undefined ? (
        <View style={[styles.rankBadge, isBuyer && styles.rankBadgeBuyer]}>
          <Text style={[styles.rankText, isBuyer && styles.rankTextBuyer]}>{`${rank}등`}</Text>
        </View>
      ) : null}
      {gap > 0 ? (
        <View style={[styles.gapTag, { top: charH - 4 }]}><Text style={styles.gapText}>{`−${gap}m`}</Text></View>
      ) : null}
    </Animated.View>
  );
});

// 트랙·캐릭터 둘레 색은 테마 공통 bet* 토큰(구성안 §3·§4-2)
const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 16,
    backgroundColor: t.betTrack,
    borderWidth: 1,
    borderColor: t.betCardEdge,
  },
  trackSlow: { borderWidth: 3, borderColor: t.betBuyEdge },
  slowEdge: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.betBuyBg },
  band: { position: 'absolute', left: 0, right: 0, top: 0 },
  stripe: { position: 'absolute', left: 0, right: 0, height: 2, backgroundColor: t.betTrackStripe },
  laneLine: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: t.betTrackLine },
  world: { position: 'absolute', left: 0, right: 0, top: 0, height: 0 },
  mark: { position: 'absolute', left: 0, right: 0, height: 0, borderTopWidth: 2, borderStyle: 'dashed', borderColor: t.betTrackMark },
  markLabel: { position: 'absolute', left: 4, top: -18, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, backgroundColor: t.betTrackLine },
  markText: { fontSize: 11, fontWeight: '800', color: t.betTrackMarkText },
  startLine: { position: 'absolute', left: 0, right: 0, height: 4, backgroundColor: t.betWhite },
  finish: { position: 'absolute', left: 0, right: 0, height: 12, backgroundColor: t.betWhite },
  finishPill: { position: 'absolute', left: 6, top: 16, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3, backgroundColor: t.betBuyEdge },
  finishText: { fontSize: 13, fontWeight: '800', color: t.betWhite },
  runner: { position: 'absolute', top: 0, alignItems: 'center' },
  rankBadge: { position: 'absolute', top: -16, borderRadius: 6, paddingHorizontal: 5, backgroundColor: t.betWhite },
  rankBadgeBuyer: { backgroundColor: t.betBuyEdge },
  rankText: { fontSize: 11, fontWeight: '800', color: t.betInk },
  rankTextBuyer: { color: t.betWhite },
  duelTag: { position: 'absolute', top: -20, alignItems: 'center' },
  duelTagPill: { borderRadius: 999, borderWidth: 1.5, borderColor: t.betWhite, paddingHorizontal: 6, paddingVertical: 1, maxWidth: '100%' },
  duelTagText: { fontSize: 11, fontWeight: '800' },
  gapTag: { position: 'absolute', borderRadius: 6, paddingHorizontal: 4, backgroundColor: t.betNowPill },
  gapText: { fontSize: 10, fontWeight: '800', color: t.betTrackMarkText },
  vignette: { position: 'absolute' },
  hud: { position: 'absolute', right: 8, top: 8, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: t.betNowPill },
  hudText: { fontSize: 12, fontWeight: '800', color: t.betInk },
  names: { position: 'absolute', left: 0, right: 0, bottom: 0, height: RACE_NAME_ROW_PX, flexDirection: 'row', backgroundColor: t.betTrackNames },
  nameChip: { flex: 1, marginVertical: 3, marginHorizontal: 2, borderRadius: 6, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  nameText: { fontSize: 11, fontWeight: '800' },
  countWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  countBubble: { minWidth: 96, height: 96, borderRadius: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: t.betNowPill },
  count: { color: t.betSlices[0], fontSize: 56, fontWeight: '800' },
}));
