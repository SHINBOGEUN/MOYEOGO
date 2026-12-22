import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { makeStyleHook } from '../../theme/ThemeContext';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { assignRemainingSlips, resolveDrawWinners, BET_GAME_LABEL, type BetGame, type BetPlan } from '../../domain/tripBet';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import type { TripBetGameProps } from './types';

/**
 * 게임 자리표시(1차). 게임 움직임·모양은 design 연출 보강 뒤 게임별 컴포넌트로 바꾼다(같은 계약 TripBetGameProps).
 * skip 또는 움직임 줄이기면 끝낸다. 제비뽑기는 남은 제비를 무작위로 나눠 사는 사람을 정해 돌려준다.
 */
export function TripBetPlaceholderGame({ game, participants, plan, reduceMotion, skip, onDone }: TripBetGameProps<BetPlan> & { game: BetGame }) {
  const styles = useStyles();
  const done = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!skip && !reduceMotion) return;
    const finish = () => {
      if (done.current) return;
      done.current = true;
      if (plan.game === 'draw') {
        const ids = participants.map(({ id }) => id);
        onDoneRef.current(resolveDrawWinners(plan, assignRemainingSlips(plan, {}, ids), ids));
      } else onDoneRef.current();
    };
    if (skip) {
      finish();
      return;
    }
    const timer = setTimeout(finish, TRIP_BET_TIMING.common.reducedMotionResultDelayMs);
    return () => clearTimeout(timer);
  }, [skip, reduceMotion, plan, participants]);

  return (
    <View style={styles.stage}>
      <Text style={styles.name}>{BET_GAME_LABEL[game]}</Text>
      <Text style={styles.note}>게임 화면은 준비 중이에요.</Text>
    </View>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  stage: { minHeight: 200, alignItems: 'center', justifyContent: 'center', borderRadius: 16, backgroundColor: t.rowGlass, marginVertical: 12 },
  name: { color: t.ink, fontSize: 22, fontWeight: '800' },
  note: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginTop: 6 },
}));
