import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Animated, AppState, Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { GlassSurface } from '../GlassSurface';
import { GlassButton, GlassPill, useGlassButtonTextColor, useReduceMotion } from '../GlassButton';
import {
  BET_CUSTOM_ITEM_MAX,
  BET_GAME_LABEL,
  BET_GAME_MAX,
  BET_ITEM_LABEL,
  chooseAvailableBetGame,
  clampWinnerCount,
  getBetGameLimitNotice,
  getBetItemName,
  getBetStartBlocker,
  getWinnerCountRange,
  isBetGameAvailable,
  isValidCustomBetItem,
  startBetRound,
  type BetGame,
  type BetItemChoice,
  type BetMember,
  type BetRound,
} from '../../domain/tripBet';
import { TRIP_BET_TIMING } from '../../domain/tripBetTiming';
import { withDistinctBetNames } from '../../domain/tripBetText';
import { RouletteGame } from './RouletteGame';
import { LadderGame } from './LadderGame';
import { TripBetStage, type BetTalk } from './TripBetStage';
import { TripBetResult } from './TripBetResult';
import { TripBetGameArt } from './TripBetGameArt';
import { createBetHaptics, runBetAnimation, useBetScheduler } from './betRuntime';
import { DrawGame } from './DrawGame';
import { RaceGame } from './RaceGame';

type ButtonProps = { title: string; onPress: () => void; disabled?: boolean };
type ChipProps = { label: string; selected: boolean; onPress: () => void; checkable?: boolean };
type Phase = 'prepare' | 'play' | 'result';

/** 아래 고정 시작 막대(구성안 v2 §2). 앱이 스크롤 밖에 띄운다 */
export type TripBetStartBarState = { summary: string; sub: string; disabled: boolean; onStart: () => void };

const WIDE_MIN_WIDTH = 600;
const GAME_SHORT: Record<BetGame, string> = {
  roulette: '10초 돌다 아슬아슬 멈춰요',
  race: '동물 친구들 역전 레이스, 꼴찌가 사요',
  ladder: '한 명씩 내려가요',
  draw: '한 장씩 두근두근 공개',
};
/** 로비 카드 순서(구성안 §2 그림 순서) */
const LOBBY_GAMES: readonly BetGame[] = ['roulette', 'race', 'ladder', 'draw'];

/**
 * 여행 내기 화면(준비 = 게임 로비 → 진행 = 무대 → 발표 → 결과). 멤버 ID·이름만 받고 지출·저장과는 연결하지 않는다.
 * 뒤로: 진행·결과 → 준비(그 판은 버림), 준비 → 부모(registerBack 핸들러가 false). 앱이 백그라운드로 가면 진행 중인 판은 버리고 준비로.
 * 타이머·애니메이션은 판마다 스케줄러 하나(betRuntime)로 묶어 준비로 돌아가거나 화면을 나가면 모두 정리한다.
 */
export function TripBetScreen({ members: rawMembers, registerBack, onTitleChange, onStartBarChange, onExit, PrimaryButton, SecondaryButton, Chip }: {
  members: BetMember[];
  /** 결과의 `확인`: 내기 화면을 닫고 그 여행 화면으로 */
  onExit: () => void;
  /** 앱 뒤로 가기에서 먼저 부른다. true = 내기 화면 안에서 처리함 */
  registerBack: (handler: (() => boolean) | null) => void;
  onTitleChange: (title: string) => void;
  /** 준비 화면의 시작 막대를 앱이 아래에 고정해 띄운다. 없으면 화면 끝에 그린다 */
  onStartBarChange?: (bar: TripBetStartBarState | null) => void;
  PrimaryButton: ComponentType<ButtonProps>;
  SecondaryButton: ComponentType<ButtonProps>;
  Chip: ComponentType<ChipProps>;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_MIN_WIDTH;
  const reduceMotion = useReduceMotion();
  const getPlayScheduler = useBetScheduler();

  const [phase, setPhase] = useState<Phase>('prepare');
  const [itemChoice, setItemChoice] = useState<BetItemChoice>('coffee');
  const [customItem, setCustomItem] = useState('');
  const [excludedIds, setExcludedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [winnerCount, setWinnerCount] = useState(1);
  const [game, setGame] = useState<BetGame>('roulette');
  const [round, setRound] = useState<BetRound | null>(null);
  const [resultIds, setResultIds] = useState<string[]>([]);
  const [celebrate, setCelebrate] = useState(false);
  const [skip, setSkip] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [talk, setTalk] = useState<BetTalk>(null);
  const [buyerIds, setBuyerIds] = useState<string[]>([]);
  const [announcing, setAnnouncing] = useState(false);
  const dim = useRef(new Animated.Value(0)).current;
  const roundKey = useRef(0);
  // 연속으로 눌러도 한 판만 시작(다음 렌더 전 두 번째 누름 막기)
  const startLock = useRef(false);

  // 같은 이름은 내기 화면에서만 "민준 (2)"로(칩·진행·결과 모두 이 이름을 쓴다). 결과는 ID 기준
  const members = useMemo(() => withDistinctBetNames(rawMembers), [rawMembers]);
  const participants = useMemo(() => members.filter(({ id }) => !excludedIds.has(id)), [members, excludedIds]);
  const count = participants.length;
  const range = getWinnerCountRange(count);
  const effectiveWinnerCount = clampWinnerCount(winnerCount, count);
  const effectiveGame = chooseAvailableBetGame(game, count);
  const itemName = getBetItemName(itemChoice, customItem);
  const startBlocker = getBetStartBlocker(count);
  const limitNotice = getBetGameLimitNotice(count);
  const canStart = !startBlocker && isBetGameAvailable(effectiveGame, count) && (itemChoice !== 'custom' || isValidCustomBetItem(customItem));

  // 참가자를 빼서 범위를 넘거나 게임 상한을 넘으면 값 자체를 줄이고 바꾼다(숫자에 바로 보임)
  useEffect(() => {
    if (count >= 2 && effectiveWinnerCount !== winnerCount) setWinnerCount(effectiveWinnerCount);
  }, [count, effectiveWinnerCount, winnerCount]);
  useEffect(() => {
    if (effectiveGame !== game) setGame(effectiveGame);
  }, [effectiveGame, game]);

  const title = phase === 'prepare' ? '내기 하기' : phase === 'play' && round ? BET_GAME_LABEL[round.game] : '결과';
  useEffect(() => { onTitleChange(title); }, [title, onTitleChange]);

  const resetRoundState = () => {
    getPlayScheduler().dispose();
    roundKey.current += 1;
    dim.setValue(0);
    setAnnouncing(false);
    setSkip(false);
    setResultIds([]);
    setTalk(null);
    setBuyerIds([]);
    setCelebrate(false);
  };

  const backToPrepare = () => {
    resetRoundState();
    setRound(null);
    setPhase('prepare');
    startLock.current = false;
  };

  const backHandler = useRef<() => boolean>(() => false);
  backHandler.current = () => {
    if (phase === 'prepare') return false;
    backToPrepare();
    return true;
  };
  useEffect(() => {
    registerBack(() => backHandler.current());
    return () => registerBack(null);
  }, [registerBack]);

  // 앱이 백그라운드로 가면 진행 중인 판은 버린다(타이머·애니메이션 정리)
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background' && phaseRef.current === 'play') backHandler.current();
    });
    return () => subscription.remove();
  }, []);

  const begin = (chosen: BetGame, people: BetMember[], winners: number) => {
    resetRoundState();
    setRound(startBetRound(chosen, people, winners));
    setPhase('play');
  };

  const start = () => {
    if (!canStart || phase !== 'prepare' || startLock.current) return;
    startLock.current = true;
    begin(effectiveGame, participants, effectiveWinnerCount);
  };

  const again = () => {
    if (!round || phase !== 'result' || startLock.current) return;
    startLock.current = true;
    begin(round.game, round.participants, round.winnerCount);
  };

  const showResult = (ids: string[], withCelebration: boolean) => {
    setResultIds(ids);
    setCelebrate(withCelebration);
    setAnnouncing(false);
    dim.setValue(0);
    setPhase('result');
    startLock.current = false;
  };

  /** 게임 끝 → 발표(§4-0): 어두운 막 0.4초 → 진동 → 0.3초 뒤 결과. 바로 결과 보기·움직임 줄이기면 막 없이 */
  const finish = (key: number, drawWinnerIds?: string[]) => {
    if (key !== roundKey.current || !round || announcing) return;
    const ids = drawWinnerIds ?? round.winnerIds;
    if (skip) {
      showResult(ids, false);
      return;
    }
    const haptics = createBetHaptics();
    if (reduceMotion) {
      haptics.result();
      showResult(ids, false);
      return;
    }
    const s = getPlayScheduler();
    setAnnouncing(true);
    runBetAnimation(s, Animated.timing(dim, { toValue: 1, duration: TRIP_BET_TIMING.common.announceDimMs, useNativeDriver: true }));
    s.after(TRIP_BET_TIMING.common.announceDimMs, () => {
      haptics.result();
      s.after(TRIP_BET_TIMING.common.announceHoldMs, () => {
        if (key === roundKey.current) showResult(ids, true);
      });
    });
  };

  const toggleMember = (id: string) => {
    setExcludedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const pressGame = (candidate: BetGame) => {
    if (isBetGameAvailable(candidate, count)) {
      setGame(candidate);
      setNotice(null);
    } else setNotice(limitNotice);
  };

  // 시작 막대: 내용이 바뀔 때만 앱에 알린다(누름 처리는 늘 최신 start를 부름)
  const startRef = useRef(start);
  startRef.current = start;
  const onStart = useCallback(() => startRef.current(), []);
  const barSummary = itemName
    ? `${itemName} 살 사람 ${count >= 2 ? effectiveWinnerCount : '-'}명`
    : '무엇을 살지 적어 주세요';
  const barSub = `${BET_GAME_LABEL[effectiveGame]} · ${count}명 참가`;
  useEffect(() => {
    if (!onStartBarChange) return;
    onStartBarChange(phase === 'prepare' ? { summary: barSummary, sub: barSub, disabled: !canStart, onStart } : null);
  }, [onStartBarChange, phase, barSummary, barSub, canStart, onStart]);
  useEffect(() => () => onStartBarChange?.(null), [onStartBarChange]);

  const talkHandler = useCallback((text: string, hot?: boolean) => setTalk({ text, hot: Boolean(hot) }), []);
  const buyerHandler = useCallback((id: string) => setBuyerIds((current) => (current.includes(id) ? current : [...current, id])), []);

  if (phase === 'play' && round) {
    const key = roundKey.current;
    const common = {
      participants: round.participants,
      winnerIds: round.winnerIds,
      reduceMotion,
      skip,
      onDone: (ids?: string[]) => finish(key, ids),
      onTalk: talkHandler,
      onBuyer: buyerHandler,
    };
    const plan = round.plan;
    const gameView = plan.game === 'roulette'
      ? <RouletteGame key={key} {...common} plan={plan} />
      : plan.game === 'ladder'
        ? <LadderGame key={key} {...common} plan={plan} />
        : plan.game === 'race'
          ? <RaceGame key={key} {...common} plan={plan} />
          : <DrawGame key={key} {...common} plan={plan} />;
    const nameOf = (id: string) => round.participants.find((member) => member.id === id)?.name ?? '';
    return (
      <TripBetStage
        gameLabel={BET_GAME_LABEL[round.game]}
        countText={`${round.participants.length}명 중 ${round.winnerCount}명`}
        question={`${itemName} 살 사람은?`}
        talk={talk}
        buyerNames={buyerIds.map(nameOf)}
        reduceMotion={reduceMotion}
        wide={wide}
        dim={dim}
        onSkip={() => setSkip(true)}
        skipDisabled={skip || announcing}
      >
        {gameView}
      </TripBetStage>
    );
  }

  if (phase === 'result' && round) {
    const names = resultIds.map((id) => round.participants.find((member) => member.id === id)?.name ?? '');
    return (
      <TripBetResult
        tag={`${BET_GAME_LABEL[round.game]} · ${round.participants.length}명 중 ${round.winnerCount}명`}
        itemName={itemName}
        names={names}
        celebrate={celebrate}
        reduceMotion={reduceMotion}
        wide={wide}
        againDisabled={startLock.current}
        onConfirm={onExit}
        onChange={backToPrepare}
        onAgain={again}
        PrimaryButton={PrimaryButton}
        SecondaryButton={SecondaryButton}
      />
    );
  }

  const gameLobby = (
    <View>
      <View style={styles.lobbyHead}>
        <GlassPill floating={false} style={styles.lobbyPill}>
          <Text style={styles.lobbyPillText}>어떤 게임으로 정할까요?</Text>
        </GlassPill>
      </View>
      <View style={styles.cardGrid}>
        {LOBBY_GAMES.map((candidate) => {
          const available = isBetGameAvailable(candidate, count);
          const selected = effectiveGame === candidate;
          return (
            <Pressable
              key={candidate}
              onPress={() => pressGame(candidate)}
              style={({ pressed }) => [
                styles.card,
                wide ? styles.cardWide : styles.cardNarrow,
                selected && styles.cardSelected,
                pressed && available && styles.cardPressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: !available }}
              accessibilityLabel={available ? `${BET_GAME_LABEL[candidate]}, ${GAME_SHORT[candidate]}, 최대 ${BET_GAME_MAX[candidate]}명` : `${BET_GAME_LABEL[candidate]}, ${BET_GAME_MAX[candidate]}명까지라 지금은 못 골라요`}
            >
              <View style={[styles.cardArt, !available && styles.cardOff]}><TripBetGameArt game={candidate} /></View>
              <View style={styles.cardNameRow}>
                <Text style={[styles.cardName, !available && styles.cardOff]} numberOfLines={1}>{BET_GAME_LABEL[candidate]}</Text>
                <View style={[styles.badge, selected && available && styles.badgeOn, !available && styles.badgeOff]}>
                  <Text style={[styles.badgeText, selected && available && styles.badgeOnText, !available && styles.badgeOffText]}>
                    {available ? `최대 ${BET_GAME_MAX[candidate]}명` : `${BET_GAME_MAX[candidate]}명까지`}
                  </Text>
                </View>
              </View>
              <Text style={[styles.cardDesc, !available && styles.cardOff]}>{GAME_SHORT[candidate]}</Text>
            </Pressable>
          );
        })}
      </View>
      {limitNotice || notice ? (
        <GlassSurface kind="panel" style={styles.noticePanel}>
          <Text style={styles.noticeText}>{notice ?? limitNotice}</Text>
        </GlassSurface>
      ) : null}
    </View>
  );

  const itemPanel = (
    <GlassSurface kind="panel" style={styles.panel}>
      <Text style={styles.panelTitle}>무엇을 살까요?</Text>
      <View style={styles.chipRow}>
        {(['coffee', 'lunch'] as const).map((choice) => (
          <Chip key={choice} label={BET_ITEM_LABEL[choice]} selected={itemChoice === choice} onPress={() => setItemChoice(choice)} />
        ))}
        <Chip label="직접 입력" selected={itemChoice === 'custom'} onPress={() => setItemChoice('custom')} />
      </View>
      {itemChoice === 'custom' ? (
        <>
          <TextInput
            value={customItem}
            onChangeText={setCustomItem}
            maxLength={BET_CUSTOM_ITEM_MAX}
            placeholder="예: 아이스크림"
            placeholderTextColor={theme.placeholder}
            style={styles.input}
            accessibilityLabel="무엇을 살지 직접 입력"
          />
          <Text style={styles.note}>{`결과에 "${customItem.trim() || '○○'} 살 사람"으로 나와요.`}</Text>
          {!isValidCustomBetItem(customItem) ? <View style={styles.noticeBox}><Text style={styles.noticeText}>무엇을 살지 적어 주세요.</Text></View> : null}
        </>
      ) : null}
    </GlassSurface>
  );

  const memberPanel = (
    <GlassSurface kind="panel" style={styles.panel}>
      <View style={styles.titleRow}>
        <Text style={styles.panelTitle}>누가 해요?</Text>
        <Text style={styles.note}>{`${count}명 참가`}</Text>
      </View>
      <View style={styles.chipRow}>
        {members.map((member) => (
          <Chip key={member.id} label={member.name} selected={!excludedIds.has(member.id)} onPress={() => toggleMember(member.id)} checkable />
        ))}
      </View>
      <Text style={styles.note}>이번 여행에 안 온 사람은 눌러서 빼 주세요.</Text>
      {startBlocker ? <View style={styles.noticeBox}><Text style={styles.noticeText}>{startBlocker}</Text></View> : null}
    </GlassSurface>
  );

  const countPanel = (
    <GlassSurface kind="panel" style={styles.panel}>
      <Text style={styles.panelTitle}>몇 명이 사요?</Text>
      <View style={styles.stepper}>
        <GlassButton tone="secondary" shape="circle" onPress={() => setWinnerCount(Math.max(range.min, effectiveWinnerCount - 1))} disabled={range.fixed || effectiveWinnerCount <= range.min} style={styles.stepButton} accessibilityLabel="사는 사람 한 명 줄이기">
          <Text style={styles.stepText}>−</Text>
        </GlassButton>
        <Text style={styles.countText} accessibilityLiveRegion="polite">{count >= 2 ? `${effectiveWinnerCount}명` : '-'}</Text>
        <GlassButton tone="secondary" shape="circle" onPress={() => setWinnerCount(Math.min(range.max, effectiveWinnerCount + 1))} disabled={range.fixed || effectiveWinnerCount >= range.max} style={styles.stepButton} accessibilityLabel="사는 사람 한 명 늘리기">
          <Text style={styles.stepText}>+</Text>
        </GlassButton>
      </View>
      {count === 2 ? <Text style={styles.note}>2명일 때는 1명이 사요.</Text> : count > 2 ? <Text style={styles.note}>{`1명 ~ ${range.max}명까지 고를 수 있어요.`}</Text> : null}
    </GlassSurface>
  );

  const inlineBar = onStartBarChange ? null : (
    <TripBetStartBar summary={barSummary} sub={barSub} disabled={!canStart} onStart={onStart} floating={false} />
  );

  return wide ? (
    <View>
      {gameLobby}
      <View style={styles.columns}>
        <View style={styles.column}>{itemPanel}{countPanel}</View>
        <View style={styles.column}>{memberPanel}</View>
      </View>
      {inlineBar}
    </View>
  ) : (
    <View>{gameLobby}{itemPanel}{memberPanel}{countPanel}{inlineBar}</View>
  );
}

/** 시작 막대: 왼쪽 요약 + 오른쪽 주 버튼 `시작`(구성안 §2). floating이면 화면 아래 고정(앱이 스크롤 밖에 둠) */
export function TripBetStartBar({ summary, sub, disabled, onStart, floating = true }: TripBetStartBarState & { floating?: boolean }) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const labelColor = useGlassButtonTextColor('primary');
  return (
    <GlassSurface
      kind="panel"
      radius={26}
      style={[styles.bar, floating && styles.barFloating, floating && width >= WIDE_MIN_WIDTH && { left: (width - 560) / 2, right: (width - 560) / 2 }]}
    >
      <View style={styles.barText}>
        <Text style={styles.barSummary} numberOfLines={1}>{summary}</Text>
        <Text style={styles.barSub} numberOfLines={1}>{sub}</Text>
      </View>
      <GlassButton tone="primary" onPress={onStart} disabled={disabled} showDisabled={disabled} style={styles.barButton} accessibilityLabel="시작" accessibilityState={{ disabled }}>
        <Text style={[styles.barButtonText, { color: labelColor }]}>시작</Text>
      </GlassButton>
    </GlassSurface>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  panel: { padding: 16, marginBottom: 10 },
  columns: { flexDirection: 'row', gap: 10 },
  column: { flex: 1 },
  panelTitle: { color: t.ink, fontSize: 15, fontWeight: '800', marginBottom: 10, flexShrink: 1 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  note: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginTop: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, marginTop: 10, borderRadius: 12, paddingHorizontal: 14, backgroundColor: t.fieldBg, color: t.ink, fontSize: 15, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
  stepButton: { width: 48, height: 48 },
  stepText: { color: t.ink, fontSize: 22, fontWeight: '800' },
  countText: { color: t.ink, fontSize: 28, fontWeight: '800', minWidth: 64, textAlign: 'center' },
  noticeBox: { marginTop: 10, borderRadius: 12, padding: 12, backgroundColor: t.rowGlass },
  noticePanel: { padding: 12, marginBottom: 10 },
  noticeText: { color: t.ink, fontSize: 13, fontWeight: '700' },
  // 로비
  lobbyHead: { alignItems: 'flex-start', marginBottom: 10 },
  lobbyPill: { paddingHorizontal: 18, paddingVertical: 10 },
  lobbyPillText: { color: t.ink, fontSize: 22, fontWeight: '800' },
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 10 },
  card: { minHeight: 150, borderRadius: 20, padding: 12, backgroundColor: t.betCard, borderWidth: 1, borderColor: t.betCardEdge, gap: 4 },
  cardNarrow: { width: '48%', flexGrow: 1 },
  cardWide: { flex: 1 },
  cardSelected: { backgroundColor: t.betCardOn, borderWidth: 2.5, borderColor: t.betSlices[0], transform: [{ translateY: -2 }] },
  cardPressed: { transform: [{ scale: 0.97 }] },
  cardOff: { opacity: 0.4 },
  cardArt: { height: 70, alignItems: 'center', justifyContent: 'center' },
  cardNameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' },
  cardName: { color: t.betInk, fontSize: 17, fontWeight: '800', flexShrink: 1 },
  cardDesc: { color: t.betInkMuted, fontSize: 12, fontWeight: '700' },
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: t.betCardOn, borderWidth: 1, borderColor: t.betCardEdge },
  badgeOn: { backgroundColor: t.betSlices[0], borderColor: t.betSlices[0] },
  badgeOff: { backgroundColor: t.betBuyBg, borderColor: t.betBuyEdge },
  badgeText: { color: t.betInk, fontSize: 12, fontWeight: '800' },
  badgeOnText: { color: t.betSliceText[0] },
  badgeOffText: { color: t.betBuyText },
  // 시작 막대
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingLeft: 18, paddingRight: 10 },
  barFloating: { position: 'absolute', left: 12, right: 12, bottom: 14 },
  barText: { flex: 1 },
  barSummary: { color: t.ink, fontSize: 15, fontWeight: '800' },
  barSub: { color: t.glassMuted, fontSize: 12, fontWeight: '700', marginTop: 2 },
  barButton: { width: 128, height: 54 },
  barButtonText: { fontSize: 17, fontWeight: '800' },
}));
