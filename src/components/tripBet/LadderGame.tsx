import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import { ladderPathPoints, ladderSegments, ladderWalkTalk, planLadderWalk, type LadderSegment } from '../../domain/tripBetLadder';
import { betColorSlots, fitBetName, ladderTagLayout, shortBetName } from '../../domain/tripBetText';
import { createBetHaptics, runBetAnimation, useBetScheduler } from './betRuntime';
import type { LadderGameProps } from './types';

const T = TRIP_BET_TIMING.ladder;
const TAG_H = 32;
const CELL_H = 36;
const GAP = 10;
const PATH_OUTER = 9;
const PATH_INNER = 5;
const HALF = PATH_OUTER / 2;

/**
 * 사다리(구성안 v2 §4-3). 도착 칸은 plan(createLadderPlan)이 이미 정했고, 아래 칸은 닿을 때만 공개한다.
 * 길은 선분마다 잘린 상자(overflow hidden) 안의 색 막대를 translate로 밀어 넣어 보이게 한다(네이티브 드라이버만, SVG 선 그리기 없음).
 */
export function LadderGame({ participants, plan, reduceMotion, skip, onDone, onTalk, onBuyer }: LadderGameProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 600;
  const stageWidth = Math.round(Math.max(220, Math.min(wide ? 600 : width - 90, 600)));
  const stageHeight = wide ? 300 : 330;
  const getScheduler = useBetScheduler();

  const n = plan.columnIds.length;
  const nameOf = useMemo(() => new Map(participants.map((m) => [m.id, m.name])), [participants]);
  const slots = useMemo(() => betColorSlots(n), [n]);
  const columnWidth = stageWidth / n;
  const columnX = useCallback((column: number) => columnWidth * (column + 0.5), [columnWidth]);
  const top = TAG_H + GAP;
  const bottom = stageHeight - CELL_H - GAP;
  const levelY = useCallback((level: number) => top + ((bottom - top) * level) / (plan.rungs.length + 1), [top, bottom, plan.rungs.length]);
  const paths = useMemo(
    () => plan.columnIds.map((_, start) => ladderSegments(ladderPathPoints(plan.rungs, start), columnX, levelY)),
    [plan, columnX, levelY],
  );
  const steps = useMemo(() => planLadderWalk(plan), [plan]);
  const progress = useMemo(() => plan.columnIds.map(() => new Animated.Value(0)), [plan]);
  const cellPop = useMemo(() => plan.columnIds.map(() => new Animated.Value(1)), [plan]);
  const cover = useRef(new Animated.Value(1)).current;

  const [revealed, setRevealed] = useState<ReadonlySet<number>>(() => new Set());
  const [active, setActive] = useState<readonly number[]>([]);
  const [coverOn, setCoverOn] = useState(true);

  const done = useRef(false);
  const callbacks = useRef({ onDone, onTalk, onBuyer });
  callbacks.current = { onDone, onTalk, onBuyer };
  const finish = useCallback(() => {
    if (done.current) return;
    done.current = true;
    callbacks.current.onDone();
  }, []);

  useEffect(() => {
    if (skip) finish();
  }, [skip, finish]);

  useEffect(() => {
    if (skip) return undefined;
    const s = getScheduler();
    const say = (text: string, hot = false) => callbacks.current.onTalk?.(text, hot);
    const isBuy = (start: number) => plan.buyAtEnd[plan.endColumnByStart[start]];
    const buyerIds = (starts: readonly number[]) => starts.filter(isBuy).map((start) => plan.columnIds[start]);
    s.onDispose(() => progress.forEach((value) => value.stopAnimation()));

    if (reduceMotion) {
      // 움직임 줄이기: 그려진 길과 공개된 칸 → 잠시 뒤 결과(§6)
      progress.forEach((value) => value.setValue(1));
      cover.setValue(0);
      setCoverOn(false);
      setActive([]);
      setRevealed(new Set(plan.endColumnByStart));
      buyerIds(plan.columnIds.map((_, start) => start)).forEach((id) => callbacks.current.onBuyer?.(id));
      s.after(TRIP_BET_TIMING.common.reducedMotionResultDelayMs, finish);
      return () => s.dispose();
    }

    const haptics = createBetHaptics();
    const reveal = (starts: readonly number[]) => {
      const ends = starts.map((start) => plan.endColumnByStart[start]);
      setRevealed((current) => new Set([...current, ...ends]));
      ends.forEach((end) => {
        cellPop[end].setValue(1);
        runBetAnimation(s, Animated.sequence([
          Animated.timing(cellPop[end], { toValue: 1.25, duration: T.cellPopMs / 2, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(cellPop[end], { toValue: 1, duration: T.cellPopMs / 2, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        ]));
      });
    };

    const runStep = (index: number) => {
      const step = steps[index];
      if (!step) {
        s.after(T.endHoldMs, finish);
        return;
      }
      const left = steps.slice(index).flatMap((item) => item.starts);
      const buyLeft = left.filter(isBuy).length;
      if (step.kind === 'single') {
        const talk = ladderWalkTalk(shortBetName(nameOf.get(plan.columnIds[step.starts[0]]) ?? '', 8), buyLeft, left.length);
        say(talk.text, talk.hot);
      } else if (step.kind === 'restPass') say('남은 사람은 모두 통과!');
      else {
        say('남은 사람이 모두 사요…', true);
        haptics.confirm(TRIP_BET_TIMING.common.hapticBuyMs);
      }
      setActive(step.starts);
      const easing = step.kind === 'single'
        ? Easing.bezier(...T.walkEasing)
        : step.kind === 'restBuy' ? Easing.bezier(...T.restBuyEasing) : Easing.inOut(Easing.quad);
      step.starts.forEach((start) => {
        runBetAnimation(s, Animated.timing(progress[start], { toValue: 1, duration: step.durationMs, easing, useNativeDriver: true }));
      });
      s.after(step.durationMs, () => {
        reveal(step.starts);
        const buyers = buyerIds(step.starts);
        haptics.confirm(buyers.length > 0 ? TRIP_BET_TIMING.common.hapticBuyMs : TRIP_BET_TIMING.common.hapticPassMs);
        buyers.forEach((id) => callbacks.current.onBuyer?.(id));
        setActive([]);
        s.after(step.kind === 'single' ? T.pauseMs : 0, () => runStep(index + 1));
      });
    };

    say('사다리를 섞는 중…');
    s.after(T.coverHoldMs, () => {
      runBetAnimation(s, Animated.timing(cover, { toValue: 0, duration: T.coverFadeMs, useNativeDriver: true }));
      s.after(T.coverFadeMs, () => {
        setCoverOn(false);
        runStep(0);
      });
    });
    return () => s.dispose();
  }, [plan, steps, reduceMotion, skip, getScheduler, finish, nameOf, progress, cellPop, cover]);

  // 좁은 폭(접힘 6~8명)에서도 3글자 이름은 온전히: 글자 크기·글자 수를 칸 폭에서 계산
  const { tagWidth, paddingHorizontal: tagPad, fontSize: tagFont, units: tagUnits } = ladderTagLayout(columnWidth);
  const cellWidth = Math.min(columnWidth - 6, 72);

  return (
    <View style={[styles.stage, { width: stageWidth, height: stageHeight }]}>
      <LadderLines plan={plan} width={stageWidth} height={stageHeight} columnX={columnX} levelY={levelY} color={theme.betLadderLine} />
      {paths.map((segments, start) => (
        <PathTrace
          key={`p${start}`}
          segments={segments}
          progress={progress[start]}
          color={theme.betSlices[slots[start]]}
          edge={theme.betWhite}
        />
      ))}
      {plan.columnIds.map((id, start) => {
        const on = active.includes(start);
        return (
          <View
            key={`t${id}`}
            style={[
              styles.tag,
              { left: columnX(start) - tagWidth / 2, width: tagWidth, paddingHorizontal: tagPad, backgroundColor: theme.betSlices[slots[start]] },
              on && styles.tagActive,
            ]}
            accessibilityLabel={nameOf.get(id)}
          >
            <Text
              style={[styles.tagText, { fontSize: tagFont, color: theme.betSliceText[slots[start]] }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1}
            >
              {fitBetName(nameOf.get(id) ?? '', tagUnits)}
            </Text>
          </View>
        );
      })}
      {plan.buyAtEnd.map((buy, end) => {
        const open = revealed.has(end);
        return (
          <Animated.View
            key={`c${end}`}
            style={[
              styles.cell,
              { left: columnX(end) - cellWidth / 2, width: cellWidth, top: stageHeight - CELL_H, transform: [{ scale: cellPop[end] }] },
              open ? (buy ? styles.cellBuy : styles.cellPass) : styles.cellHidden,
            ]}
            accessibilityLabel={open ? (buy ? '사요' : '통과') : '아직 몰라요'}
          >
            <Text style={[styles.cellText, open && (buy ? styles.cellBuyText : styles.cellPassText)]} numberOfLines={1}>
              {open ? (buy ? '사요' : '통과') : '?'}
            </Text>
          </Animated.View>
        );
      })}
      {coverOn ? (
        <Animated.View style={[styles.cover, { top, height: bottom - top, opacity: cover }]} pointerEvents="none">
          <Text style={styles.coverText}>사다리를 섞는 중…</Text>
        </Animated.View>
      ) : null}
    </View>
  );
}

const LadderLines = memo(function LadderLines({ plan, width, height, columnX, levelY, color }: {
  plan: LadderGameProps['plan'];
  width: number;
  height: number;
  columnX: (column: number) => number;
  levelY: (level: number) => number;
  color: string;
}) {
  const lastLevel = plan.rungs.length + 1;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      {plan.columnIds.map((id, column) => (
        <Line key={`v${id}`} x1={columnX(column)} y1={levelY(0)} x2={columnX(column)} y2={levelY(lastLevel)} stroke={color} strokeWidth={3} strokeLinecap="round" />
      ))}
      {plan.rungs.flatMap((row, r) => row.map((on, column) => (on ? (
        <Line key={`h${r}-${column}`} x1={columnX(column)} y1={levelY(r + 1)} x2={columnX(column + 1)} y2={levelY(r + 1)} stroke={color} strokeWidth={3} strokeLinecap="round" />
      ) : null)))}
    </Svg>
  );
});

/** 한 사람의 길: 선분마다 잘린 상자 + 그 안을 미끄러져 들어오는 막대(흰 테두리 9 + 색 5) */
const PathTrace = memo(function PathTrace({ segments, progress, color, edge }: {
  segments: LadderSegment[];
  progress: Animated.Value;
  color: string;
  edge: string;
}) {
  return (
    <>
      {segments.map((seg, i) => {
        if (seg.to <= seg.from) return null;
        const vertical = seg.x0 === seg.x1;
        const dir = vertical ? 1 : seg.x1 > seg.x0 ? 1 : -1;
        // 오른쪽으로 갈 땐 3px 위, 왼쪽은 3px 아래(겹친 길 구분, §4-3)
        const offsetY = vertical ? 0 : dir > 0 ? -3 : 3;
        const length = seg.length + PATH_OUTER;
        const box = vertical
          ? { left: seg.x0 - HALF, top: Math.min(seg.y0, seg.y1) - HALF, width: PATH_OUTER, height: length }
          : { left: Math.min(seg.x0, seg.x1) - HALF, top: seg.y0 - HALF + offsetY, width: length, height: PATH_OUTER };
        const shift = progress.interpolate({ inputRange: [seg.from, seg.to], outputRange: [-dir * length, 0], extrapolate: 'clamp' });
        return (
          <View key={i} pointerEvents="none" style={[pathStyles.clip, box]}>
            <Animated.View
              style={[
                pathStyles.bar,
                { backgroundColor: edge, transform: vertical ? [{ translateY: shift }] : [{ translateX: shift }] },
              ]}
            >
              <View style={[pathStyles.core, { backgroundColor: color }]} />
            </Animated.View>
          </View>
        );
      })}
    </>
  );
});

const pathStyles = StyleSheet.create({
  clip: { position: 'absolute', overflow: 'hidden' },
  bar: { flex: 1, borderRadius: HALF, padding: (PATH_OUTER - PATH_INNER) / 2 },
  core: { flex: 1, borderRadius: PATH_INNER / 2 },
});

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  stage: { alignSelf: 'center' },
  tag: { position: 'absolute', top: 0, height: TAG_H, borderRadius: TAG_H / 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tagActive: { transform: [{ scale: T.activeTagScale }], borderWidth: 2.5, borderColor: t.betWhite },
  tagText: { fontSize: 13, fontWeight: '800' },
  cell: { position: 'absolute', height: CELL_H, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  cellHidden: { backgroundColor: t.betCellHidden, borderColor: t.betCardEdge },
  cellBuy: { backgroundColor: t.betBuyBg, borderColor: t.betBuyEdge },
  cellPass: { backgroundColor: t.betPassBg, borderColor: t.betCardEdge },
  cellText: { color: t.betInk, fontSize: 14, fontWeight: '800' },
  cellBuyText: { color: t.betBuyText },
  cellPassText: { color: t.betPassText },
  cover: { position: 'absolute', left: 0, right: 0, borderRadius: 16, backgroundColor: t.betCardOn, borderWidth: 1, borderColor: t.betCardEdge, alignItems: 'center', justifyContent: 'center' },
  coverText: { color: t.betInk, fontSize: 15, fontWeight: '800' },
}));
