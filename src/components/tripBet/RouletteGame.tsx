import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import {
  buildRouletteMotion,
  rouletteFontSize,
  rouletteLabelStart,
  rouletteLabelUnits,
  rouletteRotationAt,
  rouletteSliceAt,
  sampleRouletteMotion,
} from '../../domain/tripBetRoulette';
import { betColorSlots, fitBetName, shortBetName } from '../../domain/tripBetText';
import { createBetHaptics, runBetAnimation, useBetScheduler } from './betRuntime';
import type { RouletteGameProps } from './types';

const T = TRIP_BET_TIMING.roulette;
const FLAP_W = 28;
const FLAP_H = 34;
const HUB = 64;
const RING = 6;

type WheelView = {
  index: number;
  /** 원판 회전(네이티브 드라이버 Animated.Value → 키프레임 interpolate) */
  rotate: Animated.AnimatedInterpolation<string> | string;
  stopped: boolean;
};

/**
 * 룰렛(구성안 v2 §4-1·§4-5). 뽑힌 사람은 plan.spins[i].winnerId로 이미 정해져 있다.
 * 회전은 tripBetRoulette의 곡선을 60fps 키프레임으로 뽑아 Animated(네이티브 드라이버)로 돌리고,
 * 바늘 깃발·"지금: 이름"·진동은 같은 곡선을 JS 프레임에서 계산해 칸이 바뀔 때만 갱신한다.
 */
export function RouletteGame({ participants, plan, reduceMotion, skip, onDone, onTalk, onBuyer }: RouletteGameProps) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const size = Math.round(Math.max(200, Math.min(width >= 600 ? 400 : 320, width - 90)));
  const getScheduler = useBetScheduler();
  const nameOf = useMemo(() => new Map(participants.map((m) => [m.id, m.name])), [participants]);

  const [view, setView] = useState<WheelView>({ index: 0, rotate: '0deg', stopped: false });
  const [nowLabel, setNowLabel] = useState<string | null>(null);
  const wheelOpacity = useRef(new Animated.Value(1)).current;
  const othersOpacity = useRef(new Animated.Value(1)).current;
  const flap = useRef(new Animated.Value(0)).current;

  const done = useRef(false);
  const callbacks = useRef({ onDone, onTalk, onBuyer });
  callbacks.current = { onDone, onTalk, onBuyer };
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    callbacks.current.onDone();
  }, []);

  // 바로 결과 보기
  useEffect(() => {
    if (skip) finish();
  }, [skip, finish]);

  useEffect(() => {
    if (skip || plan.spins.length === 0) return undefined;
    const s = getScheduler();
    const say = (text: string, hot = false) => callbacks.current.onTalk?.(text, hot);
    const nameFor = (id: string) => nameOf.get(id) ?? '';

    if (reduceMotion) {
      // 움직임 줄이기: 멈춘 원판 + 사요 칩 → 잠시 뒤 결과(§6)
      const lastIndex = plan.spins.length - 1;
      const last = plan.spins[lastIndex];
      othersOpacity.setValue(T.dimOthersOpacity);
      wheelOpacity.setValue(1);
      setView({ index: lastIndex, rotate: `${last.stopRotation}deg`, stopped: true });
      plan.spins.forEach((spin) => callbacks.current.onBuyer?.(spin.winnerId));
      say(`${shortBetName(nameFor(last.winnerId), 8)}!`, true);
      s.after(TRIP_BET_TIMING.common.reducedMotionResultDelayMs, finish);
      return () => s.dispose();
    }

    const haptics = createBetHaptics();
    const kickFlap = () => {
      flap.setValue(T.flapKickDeg);
      Animated.timing(flap, { toValue: 0, duration: T.flapReturnMs, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    };
    s.onDispose(() => flap.stopAnimation());

    const runSpin = (index: number) => {
      const spin = plan.spins[index];
      const count = spin.wheelIds.length;
      const motion = buildRouletteMotion({ sliceCount: count, winnerIndex: spin.wheelIds.indexOf(spin.winnerId), first: index === 0 });
      const { times, rotations } = sampleRouletteMotion(motion);
      const progress = new Animated.Value(0);
      const rotate = progress
        .interpolate({ inputRange: times, outputRange: rotations })
        .interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'], extrapolate: 'extend' });
      othersOpacity.setValue(1);
      setView({ index, rotate, stopped: false });
      setNowLabel(null);
      say(index === 0 ? '돌아갑니다!' : `${index + 1}번째 사람 뽑는 중`);
      runBetAnimation(s, Animated.timing(progress, { toValue: motion.durationMs, duration: motion.durationMs, easing: Easing.linear, useNativeDriver: true }));

      let lastSlice = -1;
      let slowSaid = false;
      let creepSaid = false;
      let labelOn = false;
      s.loop((elapsed) => {
        const t = Math.min(elapsed, motion.durationMs);
        const left = motion.durationMs - t;
        const slice = rouletteSliceAt(rouletteRotationAt(motion, t), count);
        const showLabel = left <= T.nowLabelBeforeEndMs;
        if (slice !== lastSlice || (showLabel && !labelOn)) {
          if (slice !== lastSlice && lastSlice >= 0) {
            kickFlap();
            if (left <= T.tickHapticBeforeEndMs) haptics.tick();
          }
          lastSlice = slice;
          if (showLabel) {
            labelOn = true;
            setNowLabel(`지금: ${shortBetName(nameFor(spin.wheelIds[slice]), 8)}`);
          }
        }
        if (motion.first && !slowSaid && left <= T.slowTalkBeforeEndMs) {
          slowSaid = true;
          say('느려진다…');
        }
        if (motion.ending === 'creep' && !creepSaid && left <= T.creepTalkBeforeEndMs) {
          creepSaid = true;
          say('멈추나…? 아직!', true);
        }
        return elapsed < motion.durationMs;
      });

      s.after(motion.durationMs, () => {
        haptics.confirm(TRIP_BET_TIMING.common.hapticConfirmMs);
        setNowLabel(null);
        setView((current) => ({ ...current, stopped: true }));
        runBetAnimation(s, Animated.timing(othersOpacity, { toValue: T.dimOthersOpacity, duration: T.dimOthersMs, useNativeDriver: true }));
        say(`${shortBetName(nameFor(spin.winnerId), 8)}!`, true);
        callbacks.current.onBuyer?.(spin.winnerId);
        const last = index === plan.spins.length - 1;
        if (last) {
          s.after(T.holdAfterLastStopMs, finish);
          return;
        }
        s.after(T.holdAfterStopMs, () => {
          runBetAnimation(s, Animated.timing(wheelOpacity, { toValue: 0, duration: T.wheelFadeMs, useNativeDriver: true }));
          s.after(T.wheelFadeMs, () => {
            othersOpacity.setValue(1);
            setView({ index: index + 1, rotate: '0deg', stopped: false });
            runBetAnimation(s, Animated.timing(wheelOpacity, { toValue: 1, duration: T.wheelFadeMs, useNativeDriver: true }));
            s.after(T.wheelFadeMs + T.redrawPauseMs, () => runSpin(index + 1));
          });
        });
      });
    };

    runSpin(0);
    return () => s.dispose();
    // 한 판(plan)마다 한 번. 움직임 줄이기가 도중에 켜지면 끝 상태로 바꾼다
  }, [plan, reduceMotion, skip, getScheduler, finish, nameOf, othersOpacity, wheelOpacity, flap]);

  const spin = plan.spins[Math.min(view.index, plan.spins.length - 1)];
  if (!spin) return null;
  const winnerIndex = spin.wheelIds.indexOf(spin.winnerId);
  const people = spin.wheelIds.map((id) => ({ id, name: nameOf.get(id) ?? '' }));
  const hubName = view.stopped ? shortBetName(nameOf.get(spin.winnerId) ?? '', 4) : '돌려요';
  const flapRotate = flap.interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] });

  return (
    <View style={[styles.wrap, { width: size + RING * 2, height: size + RING * 2 + 44 }]}>
      <View style={styles.nowSlot}>
        {nowLabel ? (
          <View style={styles.nowPill}><Text style={styles.nowText} numberOfLines={1}>{nowLabel}</Text></View>
        ) : null}
      </View>
      <View style={[styles.ring, { width: size + RING * 2, height: size + RING * 2, borderRadius: (size + RING * 2) / 2 }]}>
        <Animated.View
          style={{ width: size, height: size, opacity: wheelOpacity, transform: [{ rotate: view.rotate }] }}
          accessible
          accessibilityLabel={`룰렛 ${people.length}칸`}
        >
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: othersOpacity }]}>
            <WheelArt people={people} size={size} />
          </Animated.View>
          {view.stopped ? (
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
              <WheelArt people={people} size={size} only={winnerIndex} />
            </View>
          ) : null}
        </Animated.View>
        <View style={[styles.hub, { left: RING + size / 2 - HUB / 2, top: RING + size / 2 - HUB / 2 }]}>
          <Text style={styles.hubText} numberOfLines={1} adjustsFontSizeToFit>{hubName}</Text>
        </View>
      </View>
      <Animated.View
        pointerEvents="none"
        style={[styles.flap, { left: RING + size / 2 - FLAP_W / 2, transform: [{ translateY: -FLAP_H / 2 + 6 }, { rotate: flapRotate }, { translateY: FLAP_H / 2 - 6 }] }]}
      >
        <FlapArt />
      </Animated.View>
    </View>
  );
}

/** 피자 조각 원판. only를 주면 그 조각만(멈춘 뒤 흐려지지 않는 위층) */
const WheelArt = memo(function WheelArt({ people, size, only }: { people: { id: string; name: string }[]; size: number; only?: number }) {
  const { theme } = useTheme();
  const r = size / 2;
  const n = people.length;
  const step = (2 * Math.PI) / n;
  const fontSize = rouletteFontSize(n);
  const labelStart = rouletteLabelStart(n);
  const units = rouletteLabelUnits(r, n);
  const slots = betColorSlots(n);
  return (
    <Svg width={size} height={size}>
      {people.map((person, i) => {
        if (only !== undefined && only !== i) return null;
        const a0 = i * step - Math.PI / 2;
        const a1 = a0 + step;
        const d = `M${r} ${r}L${r + r * Math.cos(a0)} ${r + r * Math.sin(a0)}A${r} ${r} 0 ${step > Math.PI ? 1 : 0} 1 ${r + r * Math.cos(a1)} ${r + r * Math.sin(a1)}Z`;
        const mid = ((i + 0.5) * step * 180) / Math.PI - 90;
        const midNorm = ((mid % 360) + 360) % 360;
        const flip = midNorm > 90 && midNorm < 270;
        const slot = slots[i];
        return (
          <G key={person.id}>
            <Path d={d} fill={theme.betSlices[slot]} stroke={theme.betWhite} strokeWidth={2} />
            <SvgText
              transform={`rotate(${mid} ${r} ${r}) translate(${r + r * labelStart} ${r})${flip ? ' rotate(180)' : ''}`}
              x={0}
              y={0}
              dy={fontSize * 0.35}
              textAnchor={flip ? 'end' : 'start'}
              fontSize={fontSize}
              fontWeight="800"
              fill={theme.betSliceText[slot]}
            >
              {fitBetName(person.name, units)}
            </SvgText>
          </G>
        );
      })}
    </Svg>
  );
});

function FlapArt() {
  const { theme } = useTheme();
  return (
    <Svg width={FLAP_W} height={FLAP_H} viewBox={`0 0 ${FLAP_W} ${FLAP_H}`}>
      <Path d="M14 34L2 6a12 12 0 0 1 24 0z" fill={theme.betWhite} stroke={theme.betInk} strokeWidth={1.5} />
      <Circle cx={14} cy={8} r={3} fill={theme.betBuyEdge} />
    </Svg>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  wrap: { alignSelf: 'center', alignItems: 'center' },
  nowSlot: { height: 44, justifyContent: 'flex-start', alignItems: 'center' },
  nowPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: t.betNowPill, borderWidth: 1.5, borderColor: t.betSlices[0] },
  nowText: { color: t.betInk, fontSize: 14, fontWeight: '800' },
  ring: {
    padding: RING,
    backgroundColor: t.betRing,
    shadowColor: t.betShadow,
    shadowOpacity: 0.32,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
  hub: {
    position: 'absolute',
    width: HUB,
    height: HUB,
    borderRadius: HUB / 2,
    backgroundColor: t.betWhite,
    borderWidth: 4,
    borderColor: t.betSlices[0],
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  hubText: { color: t.betInk, fontSize: 14, fontWeight: '800', textAlign: 'center' },
  flap: { position: 'absolute', top: 44 - 10, width: FLAP_W, height: FLAP_H },
}));
