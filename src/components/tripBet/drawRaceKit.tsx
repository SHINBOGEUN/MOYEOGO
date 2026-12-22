import { useEffect, useRef } from 'react';
import { AppState, Platform, StyleSheet, Vibration, View } from 'react-native';
import { GlassText as Text } from '../GlassText';

// 제비뽑기·달리기가 함께 쓰는 조각(구성안 v2 §3·§4-0). 룰렛·사다리 쪽 공통 조각이 생기면 합친다.
// 사람 색은 테마와 상관없는 게임 말 색(구성안 §3 고정값, 대비 계산 포함).

/** [바탕, 글자] 청록·물빛·산호·모래·남청·민트 */
export const BET_PERSON_PALETTE: readonly (readonly [string, string])[] = [
  ['#0A5D65', '#FFFFFF'],
  ['#8FD9D4', '#0F2A3A'],
  ['#B8442A', '#FFFFFF'],
  ['#F3E3B5', '#0F2A3A'],
  ['#2F4E73', '#FFFFFF'],
  ['#A8E0BF', '#0F2A3A'],
];
export const BET_BUY = { bg: 'rgba(184,68,42,0.15)', edge: '#B8442A', text: '#7A2A17' } as const;
export const BET_PASS = { bg: 'rgba(255,255,255,0.40)', text: '#1E3A48' } as const;
export const BET_LEAD = { bg: '#F3C94E', text: '#3A2A00' } as const;
export const BET_TEAL = '#0A5D65';

/** 사람 i의 색 = 순서 (i mod 6), 홀수 명이면 마지막 = 산호 */
export function betPersonColors(count: number): (readonly [string, string])[] {
  const colors = Array.from({ length: count }, (_, i) => BET_PERSON_PALETTE[i % BET_PERSON_PALETTE.length]);
  if (count > 1 && count % 2 === 1) colors[count - 1] = BET_PERSON_PALETTE[2];
  return colors;
}

export function shortBetName(name: string, max: number): string {
  const chars = [...name];
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : name;
}

let lastTickAt = 0;
/**
 * 진동(구성안 §4-0): Android만 길이가 맞으므로 Android에서만. 짧은 틱(≤15ms)은 0.12초보다 자주 울리지 않게 묶는다.
 * iOS 결과 발표 진동은 공통 무대 쪽 몫.
 */
export function betVibrate(ms: number) {
  if (Platform.OS !== 'android') return;
  const now = Date.now();
  if (ms <= 15) {
    if (now - lastTickAt < 120) return;
    lastTickAt = now;
  }
  Vibration.vibrate(ms);
}

/** 앱이 백그라운드로 가면 한 번 부른다(타이머·움직임 정리용) */
export function useOnAppBackground(handler: () => void) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') ref.current();
    });
    return () => subscription.remove();
  }, []);
}

export type BetTalk = { text: string; hot: boolean };

/** 해설 말풍선(흰 .72 알약 14/800, 긴장 순간엔 사요 색) */
export function BetTalkPill({ talk }: { talk: BetTalk | null }) {
  return (
    <View style={styles.talkRow} accessibilityLiveRegion="polite">
      {talk ? (
        <View style={[styles.talk, talk.hot && styles.talkHot]}>
          <Text style={[styles.talkText, talk.hot && styles.talkTextHot]} numberOfLines={2}>{talk.text}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** 사요 칩 줄 */
export function BetBuyTray({ names }: { names: string[] }) {
  return (
    <View style={styles.tray}>
      {names.map((name, index) => (
        <View key={`${index}-${name}`} style={styles.buyChip}>
          <Text style={styles.buyChipText} numberOfLines={1}>{`${shortBetName(name, 8)} · 사요`}</Text>
        </View>
      ))}
    </View>
  );
}

// 흰 알약 위 고정 글자색(테마와 무관한 게임 조각)
const styles = StyleSheet.create({
  talkRow: { minHeight: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  talk: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: 'rgba(255,255,255,0.72)', maxWidth: '100%' },
  talkHot: { backgroundColor: '#F7D9CF', borderWidth: 1, borderColor: BET_BUY.edge },
  talkText: { color: '#0F2A3A', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  talkTextHot: { color: BET_BUY.text },
  tray: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, minHeight: 30, marginTop: 10 },
  buyChip: { borderRadius: 999, borderWidth: 1, borderColor: BET_BUY.edge, backgroundColor: BET_BUY.bg, paddingHorizontal: 10, paddingVertical: 5 },
  buyChipText: { color: BET_BUY.text, fontSize: 12, fontWeight: '800' },
});
