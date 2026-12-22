import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import { svgStop } from '../../theme/color';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { TRIP_BET_TIMING, rouletteRoundTimings } from '../../domain/tripBetTiming';
import {
  ROULETTE_LABEL_END,
  buildRouletteMotion,
  rouletteFontSize,
  rouletteLabelStart,
  rouletteLabelUnits,
  rouletteRotationAt,
  rouletteSliceAt,
  rouletteSpeedAt,
  sampleRouletteMotion,
} from '../../domain/tripBetRoulette';
import { betColorSlots, fitBetName, shortBetName } from '../../domain/tripBetText';
import { createBetHaptics, runBetAnimation, useBetScheduler } from './betRuntime';
import type { RouletteGameProps } from './types';

const T = TRIP_BET_TIMING.roulette;
/** A 무대 경품판(§4-1): 테두리 두께 / 바늘 위로 나온 높이 / 받침 높이 / "지금" 이름표 줄 */
const RIM = 16;
const TOP = 24;
const BASE = 40;
const NOW = 44;
const HUB = 72;
const PTR_W = 34;
const PTR_H = 50;
/** 바늘 회전 축(나사) y */
const PTR_PIVOT = 13;
const BULBS = 24;

type WheelView = {
  index: number;
  /** 원판 회전·바늘 휨: 같은 진행값(Animated.Value 하나, 네이티브 드라이버)에서 interpolate */
  rotate: Animated.AnimatedInterpolation<string> | string;
  needle: Animated.AnimatedInterpolation<string> | string;
  stopped: boolean;
};

/**
 * 룰렛 v3(구성안 §4-1·§4-5). 뽑힌 사람은 plan.spins[i].winnerId로 이미 정해져 있다.
 * 판은 한 방향·감속만. 회전과 바늘(핀에 걸려 휨·튕김)은 tripBetRoulette 곡선을 60fps 키프레임으로 뽑아
 * 진행값 하나에서 interpolate(네이티브 드라이버). "지금: 이름"·해설·진동은 같은 곡선을 JS 프레임에서 계산한다.
 */
export function RouletteGame({ participants, plan, reduceMotion, skip, onDone, onTalk, onBuyer }: RouletteGameProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const size = Math.round(Math.max(200, Math.min(width >= 600 ? 400 : 320, width - 90)));
  const getScheduler = useBetScheduler();
  const nameOf = useMemo(() => new Map(participants.map((m) => [m.id, m.name])), [participants]);

  const [view, setView] = useState<WheelView>({ index: 0, rotate: '0deg', needle: '0deg', stopped: false });
  const [nowLabel, setNowLabel] = useState<string | null>(null);
  const wheelOpacity = useRef(new Animated.Value(1)).current;
  const othersOpacity = useRef(new Animated.Value(1)).current;
  const bulbOdd = useRef(new Animated.Value(1)).current;
  const bulbEven = useRef(new Animated.Value(1)).current;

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
      // 움직임 줄이기: 멈춘 원판 + 사요 칩 → 잠시 뒤 결과(§6). 전구 깜빡임·바늘 휨 없음
      const lastIndex = plan.spins.length - 1;
      const last = plan.spins[lastIndex];
      othersOpacity.setValue(T.dimOthersOpacity);
      wheelOpacity.setValue(1);
      setView({ index: lastIndex, rotate: `${last.stopRotation}deg`, needle: '0deg', stopped: true });
      plan.spins.forEach((spin) => callbacks.current.onBuyer?.(spin.winnerId));
      say(`${shortBetName(nameFor(last.winnerId), 8)}!`, true);
      s.after(TRIP_BET_TIMING.common.reducedMotionResultDelayMs, finish);
      return () => s.dispose();
    }

    const haptics = createBetHaptics();
    const blink = (value: number) => Animated.timing(bulbOdd, { toValue: value, duration: 0, useNativeDriver: true });
    const blinkEven = (value: number) => Animated.timing(bulbEven, { toValue: value, duration: 0, useNativeDriver: true });
    // 전구: 돌 때 반씩 교대로 깜빡(opacity만)
    let bulbLoop: Animated.CompositeAnimation | null = null;
    const startBulbs = () => {
      bulbLoop = Animated.loop(Animated.sequence([
        Animated.parallel([blink(1), blinkEven(T.bulbDimOpacity)]),
        Animated.delay(T.bulbBlinkMs),
        Animated.parallel([blink(T.bulbDimOpacity), blinkEven(1)]),
        Animated.delay(T.bulbBlinkMs),
      ]));
      runBetAnimation(s, bulbLoop);
    };
    const stopBulbs = () => {
      bulbLoop?.stop();
      bulbLoop = null;
      const flash: Animated.CompositeAnimation[] = [];
      for (let i = 0; i < T.bulbStopFlashes; i += 1) {
        flash.push(
          Animated.parallel([blink(T.bulbDimOpacity), blinkEven(T.bulbDimOpacity)]),
          Animated.delay(T.bulbStopFlashMs),
          Animated.parallel([blink(1), blinkEven(1)]),
          Animated.delay(T.bulbStopFlashMs),
        );
      }
      runBetAnimation(s, Animated.sequence(flash));
    };

    // 여러 명 뽑기: 4명부터 뒤쪽 판을 줄여 총 시간 상한(tripBetTiming)
    const rounds = rouletteRoundTimings(plan.spins.length);
    const runSpin = (index: number) => {
      const spin = plan.spins[index];
      const count = spin.wheelIds.length;
      const motion = buildRouletteMotion({
        sliceCount: count,
        winnerIndex: spin.wheelIds.indexOf(spin.winnerId),
        first: index === 0,
        timing: rounds[index].spin,
      });
      const { times, rotations, needles, endMs } = sampleRouletteMotion(motion);
      const progress = new Animated.Value(0);
      const rotate = progress
        .interpolate({ inputRange: times, outputRange: rotations })
        .interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'], extrapolate: 'extend' });
      const needle = progress
        .interpolate({ inputRange: times, outputRange: needles })
        .interpolate({ inputRange: [-90, 90], outputRange: ['-90deg', '90deg'] });
      othersOpacity.setValue(1);
      setView({ index, rotate, needle, stopped: false });
      setNowLabel(null);
      say(index === 0 ? '돌아갑니다!' : `${index + 1}번째 사람 뽑는 중`);
      startBulbs();
      runBetAnimation(s, Animated.timing(progress, { toValue: endMs, duration: endMs, easing: Easing.linear, useNativeDriver: true }));

      let lastSlice = -1;
      let labelOn = false;
      let slowSaid = false;
      let finalSaid = false;
      s.loop((elapsed) => {
        const t = Math.min(elapsed, motion.durationMs);
        const left = motion.durationMs - t;
        const slice = rouletteSliceAt(rouletteRotationAt(motion, t), count);
        const showLabel = left <= T.nowLabelBeforeEndMs;
        if (slice !== lastSlice || (showLabel && !labelOn)) {
          if (slice !== lastSlice && lastSlice >= 0) {
            const speed = rouletteSpeedAt(motion, t);
            if (speed < T.tickBelowDegPerSec) haptics.tick(speed < T.tickStrongBelowDegPerSec ? T.tickStrongMs : T.tickMs);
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
        if (!finalSaid && left <= T.finalTalkBeforeEndMs) {
          finalSaid = true;
          say(motion.ending === 'middle' ? '멈춘다…' : '핀 하나… 넘을까?', true);
        }
        return elapsed < motion.durationMs;
      });

      s.after(motion.durationMs, () => {
        haptics.confirm(TRIP_BET_TIMING.common.hapticConfirmMs);
        stopBulbs();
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
        const gap = rounds[index + 1];
        s.after(gap.holdAfterStopMs, () => {
          runBetAnimation(s, Animated.timing(wheelOpacity, { toValue: 0, duration: gap.wheelFadeMs, useNativeDriver: true }));
          s.after(gap.wheelFadeMs, () => {
            othersOpacity.setValue(1);
            setView({ index: index + 1, rotate: '0deg', needle: '0deg', stopped: false });
            runBetAnimation(s, Animated.timing(wheelOpacity, { toValue: 1, duration: gap.wheelFadeMs, useNativeDriver: true }));
            s.after(gap.wheelFadeMs + gap.redrawPauseMs, () => runSpin(index + 1));
          });
        });
      });
    };

    runSpin(0);
    return () => s.dispose();
    // 한 판(plan)마다 한 번. 움직임 줄이기가 도중에 켜지면 끝 상태로 바꾼다
  }, [plan, reduceMotion, skip, getScheduler, finish, nameOf, othersOpacity, wheelOpacity, bulbOdd, bulbEven]);

  const spin = plan.spins[Math.min(view.index, plan.spins.length - 1)];
  if (!spin) return null;
  const winnerIndex = spin.wheelIds.indexOf(spin.winnerId);
  const people = spin.wheelIds.map((id) => ({ id, name: nameOf.get(id) ?? '' }));
  const hubName = view.stopped ? shortBetName(nameOf.get(spin.winnerId) ?? '', 4) : '돌려요';
  const layer = { position: 'absolute' as const, left: 0, top: TOP, width: size, height: size };

  return (
    <View style={[styles.wrap, { width: size, height: TOP + size + BASE + NOW }]}>
      {/* ① 받침·바닥 그림자(고정) */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: TOP }}>
        <BaseArt size={size} />
      </View>
      {/* ② 회전판: 조각+이름+핀만 */}
      <Animated.View
        style={[layer, { opacity: wheelOpacity, transform: [{ rotate: view.rotate }] }]}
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
      {/* ③ 고정 덧층: 테두리·가장자리 음영·빛 + 전구(opacity만) */}
      <View pointerEvents="none" style={layer}>
        <FrameArt size={size} />
      </View>
      <Animated.View pointerEvents="none" style={[layer, { opacity: bulbEven }]}>
        <BulbArt size={size} odd={false} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[layer, { opacity: bulbOdd }]}>
        <BulbArt size={size} odd />
      </Animated.View>
      {/* ④ 가운데 장식(고정) */}
      <View pointerEvents="none" style={[styles.hub, { left: size / 2 - HUB / 2, top: TOP + size / 2 - HUB / 2 }]}>
        <HubArt />
        <Text style={[styles.hubText, { color: theme.betWheel.hubText }]} numberOfLines={1} adjustsFontSizeToFit>{hubName}</Text>
      </View>
      {/* ⑤ 바늘(고정, 휨만): 축 = 나사(위에서 13) */}
      <Animated.View
        pointerEvents="none"
        style={[styles.ptr, {
          left: size / 2 - PTR_W / 2,
          transform: [{ translateY: PTR_PIVOT - PTR_H / 2 }, { rotate: view.needle }, { translateY: PTR_H / 2 - PTR_PIVOT }],
        }]}
      >
        <NeedleArt />
      </Animated.View>
      <View style={[styles.nowSlot, { top: TOP + size + BASE }]}>
        {nowLabel ? (
          <View style={styles.nowPill}><Text style={styles.nowText} numberOfLines={1}>{nowLabel}</Text></View>
        ) : null}
      </View>
    </View>
  );
}

/** 피자 조각 원판 + 경계 핀. only를 주면 그 조각만 밝은 테두리로(멈춘 뒤 흐려지지 않는 위층) */
const WheelArt = memo(function WheelArt({ people, size, only }: { people: { id: string; name: string }[]; size: number; only?: number }) {
  const { theme } = useTheme();
  const W = theme.betWheel;
  const c = size / 2;
  const r = c - RIM;
  const n = people.length;
  const step = (2 * Math.PI) / n;
  const fontSize = rouletteFontSize(n);
  const labelStart = rouletteLabelStart(n);
  const units = rouletteLabelUnits(r, n);
  const slots = betColorSlots(n);
  const pinR = r - 6;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <RadialGradient id="rwPin" cx="35%" cy="30%" r="80%">
          <Stop offset="0" {...svgStop(W.pinLight)} />
          <Stop offset="0.55" {...svgStop(W.pinMid)} />
          <Stop offset="1" {...svgStop(W.sandDeep)} />
        </RadialGradient>
      </Defs>
      {people.map((person, i) => {
        if (only !== undefined && only !== i) return null;
        const a0 = i * step - Math.PI / 2;
        const a1 = a0 + step;
        const d = `M${c} ${c}L${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)}A${r} ${r} 0 ${step > Math.PI ? 1 : 0} 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)}Z`;
        const mid = ((i + 0.5) * step * 180) / Math.PI - 90;
        const midNorm = ((mid % 360) + 360) % 360;
        const flip = midNorm > 90 && midNorm < 270;
        const slot = slots[i];
        return (
          <G key={person.id}>
            <Path d={d} fill={theme.betSlices[slot]} stroke={W.sand} strokeWidth={1.5} />
            {only === i ? (
              // 멈춘 뒤 뽑힌 칸 강조: 살짝 밝게 + 밝은 테두리(흐림 없음)
              <Path d={d} fill={W.bulb} fillOpacity={0.22} stroke={W.bulb} strokeWidth={4} strokeLinejoin="round" />
            ) : null}
            <SvgText
              transform={`rotate(${mid} ${c} ${c}) translate(${c + r * labelStart} ${c})${flip ? ' rotate(180)' : ''}`}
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
      {only === undefined
        ? people.map((person, i) => {
          const a = i * step - Math.PI / 2;
          const x = c + pinR * Math.cos(a);
          const y = c + pinR * Math.sin(a);
          return (
            <G key={`pin-${person.id}`}>
              <Circle cx={x + 0.8} cy={y + 1.2} r={4.4} fill={W.shade} />
              <Circle cx={x} cy={y} r={4.2} fill="url(#rwPin)" stroke={W.pinEdge} strokeWidth={0.8} />
            </G>
          );
        })
        : null}
    </Svg>
  );
});

/** 받침: 바닥 그림자 + 청록 사다리꼴 기둥 + 모래 받침대(원판 뒤) */
const BaseArt = memo(function BaseArt({ size }: { size: number }) {
  const { theme } = useTheme();
  const W = theme.betWheel;
  const c = size / 2;
  return (
    <Svg width={size} height={size + BASE}>
      <Defs>
        <LinearGradient id="rwPed" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" {...svgStop(W.pedestalLight)} />
          <Stop offset="0.5" {...svgStop(W.rimMid)} />
          <Stop offset="1" {...svgStop(W.pedestalDark)} />
        </LinearGradient>
        <RadialGradient id="rwFloor" cx="50%" cy="50%" r="50%">
          <Stop offset="0" {...svgStop(W.floor)} />
          <Stop offset="1" {...svgStop(W.floorClear)} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={c} cy={size + 30} rx={c * 0.7} ry={10} fill="url(#rwFloor)" />
      <Path d={`M${c - 26} ${c}L${c + 26} ${c}L${c + 48} ${size + 26}L${c - 48} ${size + 26}Z`} fill="url(#rwPed)" />
      <Rect x={c - 64} y={size + 20} width={128} height={12} rx={6} fill={W.sand} stroke={W.sandDeep} strokeWidth={1} />
    </Svg>
  );
});

/** 고정 덧층: 가장자리 음영(이름 없는 0.86r 바깥만) + 청록 테두리 + 모래 선 + 바깥 흰 선 + 왼쪽 위 빛 줄 */
const FrameArt = memo(function FrameArt({ size }: { size: number }) {
  const { theme } = useTheme();
  const W = theme.betWheel;
  const c = size / 2;
  const r = c - RIM;
  const band = c - 8;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <LinearGradient id="rwRim" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" {...svgStop(W.rimLight)} />
          <Stop offset="0.5" {...svgStop(W.rimMid)} />
          <Stop offset="1" {...svgStop(W.rimDark)} />
        </LinearGradient>
        <RadialGradient id="rwVig" cx="50%" cy="50%" r="50%">
          <Stop offset={ROULETTE_LABEL_END + 0.02} {...svgStop(W.vignetteClear)} />
          <Stop offset="1" {...svgStop(W.vignette)} />
        </RadialGradient>
      </Defs>
      <Circle cx={c} cy={c} r={r} fill="url(#rwVig)" />
      <Circle cx={c} cy={c} r={band} fill="none" stroke="url(#rwRim)" strokeWidth={16} />
      <Circle cx={c} cy={c} r={r + 0.8} fill="none" stroke={W.sand} strokeWidth={1.6} />
      <Circle cx={c} cy={c} r={c - 0.8} fill="none" stroke={W.rimOuter} strokeWidth={1.2} />
      <Path
        d={`M${c - band * Math.cos(0.55)} ${c - band * Math.sin(0.55)}A${band} ${band} 0 0 1 ${c + band * Math.cos(1.1)} ${c - band * Math.sin(1.1)}`}
        fill="none"
        stroke={W.rimGloss}
        strokeWidth={5}
        strokeLinecap="round"
      />
    </Svg>
  );
});

/** 테두리 전구 24개 중 홀수/짝수 반쪽(교대로 깜빡이도록 두 층) */
const BulbArt = memo(function BulbArt({ size, odd }: { size: number; odd: boolean }) {
  const { theme } = useTheme();
  const c = size / 2;
  const ring = c - 8;
  const bulbs: { x: number; y: number }[] = [];
  for (let i = odd ? 1 : 0; i < BULBS; i += 2) {
    const t = (i / BULBS) * 2 * Math.PI;
    bulbs.push({ x: c + ring * Math.cos(t), y: c + ring * Math.sin(t) });
  }
  return (
    <Svg width={size} height={size}>
      {bulbs.map((b, i) => (
        <Circle key={i} cx={b.x} cy={b.y} r={3.1} fill={theme.betWheel.bulb} stroke={theme.betWhite} strokeWidth={0.8} />
      ))}
    </Svg>
  );
});

/** 가운데: 모래 금속 고리 34 + 청록 원 26 + 리벳 8개 */
function HubArt() {
  const { theme } = useTheme();
  const W = theme.betWheel;
  return (
    <Svg width={HUB} height={HUB} viewBox="0 0 72 72" style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="rwHubO" cx="40%" cy="35%" r="50%">
          <Stop offset="0" {...svgStop(W.hubLight)} />
          <Stop offset="1" {...svgStop(W.hubSand)} />
        </RadialGradient>
        <RadialGradient id="rwHubI" cx="40%" cy="35%" r="50%">
          <Stop offset="0" {...svgStop(W.hubInnerLight)} />
          <Stop offset="1" {...svgStop(W.hubInnerDark)} />
        </RadialGradient>
      </Defs>
      <Circle cx={36} cy={38} r={34} fill={W.shade} />
      <Circle cx={36} cy={36} r={34} fill="url(#rwHubO)" stroke={W.sandDeep} strokeWidth={1} />
      <Circle cx={36} cy={36} r={26} fill="url(#rwHubI)" />
      {Array.from({ length: 8 }, (_, i) => {
        const t = (i * Math.PI) / 4;
        return <Circle key={i} cx={36 + 30 * Math.cos(t)} cy={36 + 30 * Math.sin(t)} r={1.6} fill={W.screw} />;
      })}
    </Svg>
  );
}

/** 바늘: 산호 입체 물방울(왼쪽 밝음/오른쪽 어두움) + 금색 나사 축 */
function NeedleArt() {
  const { theme } = useTheme();
  const W = theme.betWheel;
  const drop = 'M17 49L5 14A12 12 0 0 1 29 14Z';
  return (
    <Svg width={PTR_W} height={PTR_H} viewBox={`0 0 ${PTR_W} ${PTR_H}`}>
      <Defs>
        <LinearGradient id="rwNeedle" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" {...svgStop(W.needleLight)} />
          <Stop offset="0.5" {...svgStop(W.needleMid)} />
          <Stop offset="0.5" {...svgStop(W.needleShade)} />
          <Stop offset="1" {...svgStop(W.needleDark)} />
        </LinearGradient>
        <RadialGradient id="rwScrew" cx="40%" cy="35%" r="50%">
          <Stop offset="0" {...svgStop(W.hubLight)} />
          <Stop offset="1" {...svgStop(W.hubSand)} />
        </RadialGradient>
      </Defs>
      <Path d={drop} fill={W.shade} transform="translate(1.5 2)" />
      <Path d={drop} fill="url(#rwNeedle)" stroke={W.needleEdge} strokeWidth={0.8} />
      <Path d="M11 12A7 7 0 0 1 17 7" stroke={W.gloss} strokeWidth={2} fill="none" strokeLinecap="round" />
      <Circle cx={17} cy={PTR_PIVOT} r={5.5} fill="url(#rwScrew)" stroke={W.screw} strokeWidth={1} />
      <Circle cx={17} cy={PTR_PIVOT} r={2} fill={W.rimMid} />
    </Svg>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  wrap: { alignSelf: 'center' },
  nowSlot: { position: 'absolute', left: 0, right: 0, height: NOW, justifyContent: 'center', alignItems: 'center' },
  nowPill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 5, backgroundColor: t.betNowPill, borderWidth: 1.5, borderColor: t.betSlices[0] },
  nowText: { color: t.betInk, fontSize: 15, fontWeight: '800' },
  hub: {
    position: 'absolute',
    width: HUB,
    height: HUB,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubText: { maxWidth: 46, fontSize: 12, fontWeight: '800', textAlign: 'center' },
  ptr: { position: 'absolute', top: TOP - 22, width: PTR_W, height: PTR_H },
}));
