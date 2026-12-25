import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import { BET_PLATE, type Theme } from '../../theme/themes';
import { BET, LAYOUT, SPACE, typeStyle } from '../../theme/typography';
import { GlassText as Text } from '../GlassText';
import { useReduceMotion } from '../GlassButton';
import { Pill } from '../BParts';
import { BField } from '../BForm';
import { ActionIcon, PrimaryAction } from '../ScreenActions';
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
import { BET_GAME_DESC, BET_SETUP_DESC, BET_SETUP_TITLE, BET_START_LABEL, betStartSummary, withDistinctBetNames } from '../../domain/tripBetText';
import { RouletteGame } from './RouletteGame';
import { LadderGame } from './LadderGame';
import { TripBetStage, type BetTalk } from './TripBetStage';
import { TripBetResult } from './TripBetResult';
import { TripBetGameArt } from './TripBetGameArt';
import { createBetHaptics, runBetAnimation, useBetScheduler } from './betRuntime';
import { DrawGame } from './DrawGame';
import { RaceGame } from './RaceGame';

type Phase = 'prepare' | 'play' | 'result';

/** 아래 고정 시작 막대(구성안 v2 §2). 앱이 스크롤 밖에 띄운다 */
export type TripBetStartBarState = { summary: string; sub: string; disabled: boolean; onStart: () => void; /** 261225_66b 고른 게임에 따라 "룰렛 돌리기" 등. 없으면 "시작" */ startLabel?: string };

const WIDE_MIN_WIDTH = 600;
/** 로비 카드 순서(구성안 §2 그림 순서) */
const LOBBY_GAMES: readonly BetGame[] = ['roulette', 'race', 'ladder', 'draw'];

/**
 * 여행 내기 화면(준비 = 게임 로비 → 진행 = 무대 → 발표 → 결과). 멤버 ID·이름만 받고 지출·저장과는 연결하지 않는다.
 * 뒤로: 진행·결과 → 준비(그 판은 버림), 준비 → 부모(registerBack 핸들러가 false). 앱이 백그라운드로 가면 진행 중인 판은 버리고 준비로.
 * 타이머·애니메이션은 판마다 스케줄러 하나(betRuntime)로 묶어 준비로 돌아가거나 화면을 나가면 모두 정리한다.
 */
export function TripBetScreen({ members: rawMembers, registerBack, onTitleChange, onStartBarChange, onExit }: {
  members: BetMember[];
  /** 결과의 `확인`: 내기 화면을 닫고 그 여행 화면으로 */
  onExit: () => void;
  /** 앱 뒤로 가기에서 먼저 부른다. true = 내기 화면 안에서 처리함 */
  registerBack: (handler: (() => boolean) | null) => void;
  onTitleChange: (title: string) => void;
  /** 준비 화면의 시작 막대를 앱이 아래에 고정해 띄운다. 없으면 화면 끝에 그린다 */
  onStartBarChange?: (bar: TripBetStartBarState | null) => void;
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

  const title = phase === 'prepare' ? BET_SETUP_TITLE : phase === 'play' && round ? BET_GAME_LABEL[round.game] : '결과';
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
    // 못 고르는 게임은 눌러도 그대로(안내 limitNotice는 상한을 넘는 동안 늘 보임)
    if (isBetGameAvailable(candidate, count)) setGame(candidate);
  };

  // 시작 막대: 내용이 바뀔 때만 앱에 알린다(누름 처리는 늘 최신 start를 부름)
  const startRef = useRef(start);
  startRef.current = start;
  const onStart = useCallback(() => startRef.current(), []);
  // 261225_66b: 요약 "커피 살 사람 1명, 5명 중에서" 한 줄(sub 없음), 버튼은 고른 게임 이름
  const barSummary = betStartSummary(itemName, effectiveWinnerCount, count);
  const barSub = '';
  const startLabel = BET_START_LABEL[effectiveGame];
  useEffect(() => {
    if (!onStartBarChange) return;
    onStartBarChange(phase === 'prepare' ? { summary: barSummary, sub: barSub, disabled: !canStart, onStart, startLabel } : null);
  }, [onStartBarChange, phase, barSummary, barSub, canStart, onStart, startLabel]);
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
        plate={round.game === 'ladder' || round.game === 'draw'}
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
      />
    );
  }

  // ── 261225_66b 준비(구성안 261225_내기입구_시안 §3): 왼쪽 정렬 제목·설명 → 게임 카드 2×2(펼침 4×1) → 한 줄씩 [제목 | 고르기] → 아래 버튼 줄(앱) ──
  const gameLobby = (
    <View style={styles.lobby}>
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
                selected && available && styles.cardSelected,
                pressed && available && styles.cardPressed,
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: !available }}
              accessibilityLabel={available ? `${BET_GAME_LABEL[candidate]}, ${BET_GAME_DESC[candidate]}` : `${BET_GAME_LABEL[candidate]}, ${BET_GAME_MAX[candidate]}명까지라 지금은 못 골라요`}
            >
              {/* 그림은 안쪽 여백까지 써서 가운데(펼침 폭 600에서도 달리기 112가 카드 안: tripBetText betCardArtRoom) */}
              <View style={[styles.cardArt, !available && styles.cardOff]}>
                {theme.isDark ? <View style={styles.cardPlate}><TripBetGameArt game={candidate} /></View> : <TripBetGameArt game={candidate} />}
              </View>
              <Text style={[styles.cardName, !available && styles.cardOff]} numberOfLines={1}>{BET_GAME_LABEL[candidate]}</Text>
              <Text style={[styles.cardDesc, !available && styles.cardOff]}>{BET_GAME_DESC[candidate]}</Text>
              {/* "최대 N명"은 인원이 넘어 못 고를 때만 */}
              {available ? null : <Text style={[styles.cardDesc, styles.cardOff]}>{`최대 ${BET_GAME_MAX[candidate]}명`}</Text>}
              {/* 261225_66c L3: 그림·밤 판 위에서도 또렷하게 체크 뒤에 작은 불투명 원(카드 바탕색). 그림은 그대로 */}
              {selected && available ? <View style={styles.cardCheck}><ActionIcon name="check" size={BET.checkIcon} color={theme.accent} /></View> : null}
            </Pressable>
          );
        })}
      </View>
      {/* 261225_66c: 인원이 줄어 상한 안이면 안내도 사라진다(예전엔 누른 때 글이 남았음) */}
      {limitNotice ? <Text style={[styles.note, styles.warn]} accessibilityLiveRegion="polite">{limitNotice}</Text> : null}
    </View>
  );

  const itemPanel = (
    <View style={styles.block}>
      <View style={styles.row}>
        <Text style={styles.rowLabel} accessibilityRole="header">무엇을</Text>
        <View style={styles.rowPick}>
          {(['coffee', 'lunch'] as const).map((choice) => (
            <Pill key={choice} label={BET_ITEM_LABEL[choice]} selected={itemChoice === choice} onPress={() => setItemChoice(choice)} />
          ))}
          <Pill label="직접 입력" selected={itemChoice === 'custom'} onPress={() => setItemChoice('custom')} />
        </View>
      </View>
      {itemChoice === 'custom' ? (
        <>
          <BField
            label="무엇을 살까요"
            value={customItem}
            onChangeText={setCustomItem}
            maxLength={BET_CUSTOM_ITEM_MAX}
            placeholder="예: 아이스크림"
            accessibilityLabel="무엇을 살지 직접 입력"
            style={styles.field}
          />
          <Text style={styles.note}>{`결과에 "${customItem.trim() || '○○'} 살 사람"으로 나와요.`}</Text>
          {!isValidCustomBetItem(customItem) ? <Text style={[styles.note, styles.warn]}>무엇을 살지 적어 주세요.</Text> : null}
        </>
      ) : null}
    </View>
  );

  const memberChips = (
    <View style={[styles.chipRow, wide && styles.rowPick, wide && styles.chipInRow]}>
      {members.map((member) => (
        <Pill key={member.id} label={member.name} selected={!excludedIds.has(member.id)} onPress={() => toggleMember(member.id)} multi />
      ))}
    </View>
  );
  const memberHint = <Text style={[styles.hint, wide && styles.hintWide]}>안 온 사람은 눌러서 빼요</Text>;
  const memberPanel = (
    <View style={styles.block}>
      <View style={styles.row}>
        <Text style={styles.rowLabel} accessibilityRole="header">
          누가<Text style={styles.rowCount}>{` ${count}명`}</Text>
        </Text>
        {wide ? memberChips : memberHint}
      </View>
      {wide ? memberHint : memberChips}
      {/* 261225_66c L1: 2명 미만은 아래 요약 "2명 이상 골라 주세요" 한 곳만(같은 안내 두 번 금지). 20명 초과 안내는 여기 */}
      {startBlocker && count >= 2 ? <Text style={[styles.note, styles.warn]}>{startBlocker}</Text> : null}
    </View>
  );

  const stepDisabledDown = range.fixed || effectiveWinnerCount <= range.min;
  const stepDisabledUp = range.fixed || effectiveWinnerCount >= range.max;
  const countPanel = (
    <View style={styles.block}>
      <View style={styles.row}>
        <Text style={styles.rowLabel} accessibilityRole="header">몇 명이 사요?</Text>
        <View style={styles.stepper}>
          <Pressable onPress={() => setWinnerCount(Math.max(range.min, effectiveWinnerCount - 1))} disabled={stepDisabledDown} style={({ pressed }) => [styles.stepButton, pressed && styles.stepPressed]} accessibilityRole="button" accessibilityLabel="사는 사람 한 명 줄이기" accessibilityState={{ disabled: stepDisabledDown }}>
            <Text style={[styles.stepText, stepDisabledDown && styles.stepOff]}>−</Text>
          </Pressable>
          <Text style={styles.countText} accessibilityLiveRegion="polite">{count >= 2 ? `${effectiveWinnerCount}명` : '-'}</Text>
          <Pressable onPress={() => setWinnerCount(Math.min(range.max, effectiveWinnerCount + 1))} disabled={stepDisabledUp} style={({ pressed }) => [styles.stepButton, pressed && styles.stepPressed]} accessibilityRole="button" accessibilityLabel="사는 사람 한 명 늘리기" accessibilityState={{ disabled: stepDisabledUp }}>
            <Text style={[styles.stepText, stepDisabledUp && styles.stepOff]}>+</Text>
          </Pressable>
        </View>
      </View>
      {count === 2 ? <Text style={[styles.note, styles.noteRight]}>2명일 때는 1명이 사요.</Text> : null}
    </View>
  );

  const inlineBar = onStartBarChange ? null : (
    <TripBetStartBar summary={barSummary} sub={barSub} disabled={!canStart} onStart={onStart} startLabel={startLabel} />
  );

  return (
    <View style={[styles.col, wide && styles.colWide]}>
      <Text style={styles.title} accessibilityRole="header">{BET_SETUP_TITLE}</Text>
      <Text style={styles.desc}>{BET_SETUP_DESC}</Text>
      {gameLobby}
      {itemPanel}
      {memberPanel}
      {countPanel}
      {inlineBar}
    </View>
  );
}

/**
 * 시작 줄 (규격 8-11 준비 → 4-7 아래 버튼 줄): 위에 small 요약, 긴 버튼(261225_66b부터 고른 게임 이름 "룰렛 돌리기" 등). 261222_54b부터 앱은 아래 버튼 줄(bottomBarAction) 안에 이 줄을 그대로 넣는다.
 */
export function TripBetStartBar({ summary, sub, disabled, onStart, startLabel }: TripBetStartBarState) {
  const styles = useStyles();
  return (
    <View style={styles.bar}>
      <Text style={styles.barSummary} numberOfLines={2}>{sub ? `${summary} · ${sub}` : summary}</Text>
      <PrimaryAction label={startLabel ?? '시작'} onPress={onStart} disabled={disabled} style={styles.barButton} />
    </View>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  col: { width: '100%', maxWidth: LAYOUT.columnMax, alignSelf: 'center', paddingHorizontal: SPACE.side, paddingTop: SPACE.titleTop - 14 },
  // 펼침: 카드 4장 줄이 좌우 32까지(540 기둥이면 카드 안이 달리기 그림 112보다 좁다). 다른 줄도 같은 폭에 맞춰 왼쪽 끝을 맞춘다
  colWide: { maxWidth: BET.wideMax, paddingHorizontal: BET.wideSide },
  title: { ...typeStyle('title', t.isDark), color: t.ink },
  desc: { ...typeStyle('small', t.isDark), color: t.muted, marginTop: SPACE.titleToDesc },
  lobby: { marginTop: SPACE.sectionTitleBelow },
  block: { marginTop: BET.rowGap },
  // 한 줄: 왼쪽 제목, 오른쪽 고르기(넘치면 고르기만 줄바꿈)
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.smallGap },
  rowLabel: { ...typeStyle('section', t.isDark), color: t.ink, flexShrink: 0 },
  rowCount: { ...typeStyle('small', t.isDark), color: t.muted },
  rowPick: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: SPACE.smallGap, flex: 1, minWidth: 0 },
  hint: { ...typeStyle('small', t.isDark), color: t.muted, flexShrink: 1, textAlign: 'right' },
  hintWide: { marginTop: SPACE.smallGap, alignSelf: 'flex-end' },
  note: { ...typeStyle('small', t.isDark), color: t.muted, marginTop: SPACE.smallGap },
  noteRight: { textAlign: 'right' },
  warn: { color: t.warnText },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.smallGap, marginTop: SPACE.smallGap },
  chipInRow: { marginTop: 0 },
  field: { marginTop: SPACE.smallGap * 2, marginBottom: 0 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: BET.stepGap, flexShrink: 0 },
  stepButton: { width: BET.stepButton, height: BET.stepButton, borderRadius: BET.stepButton / 2, alignItems: 'center', justifyContent: 'center' },
  stepPressed: { backgroundColor: t.surfaceAlt },
  stepText: { ...typeStyle('section', t.isDark), color: t.ink },
  stepOff: { color: t.disabledText },
  countText: { ...typeStyle('title', t.isDark), color: t.ink, minWidth: BET.countMinWidth, textAlign: 'center' },
  // 게임 카드: 그림·크기 그대로, 바탕 selected 불투명, 모서리 14, 고른 카드 2px accent + 오른쪽 위 체크(떠오름·betSlices 테두리 없음)
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: BET.cardGap },
  card: { minHeight: BET.cardMinHeight, borderRadius: BET.cardRadius, padding: BET.cardPad, backgroundColor: t.selected, borderWidth: BET.cardEdge, borderColor: t.selected, gap: BET.cardTextGap },
  cardNarrow: { width: '48%', flexGrow: 1 },
  cardWide: { flex: 1 },
  cardSelected: { borderColor: t.accent },
  cardPressed: { backgroundColor: t.surfaceAlt },
  cardOff: { opacity: 0.4 },
  cardArt: { height: t.isDark ? BET.cardArt + BET.platePad * 2 : BET.cardArt, alignItems: 'center', justifyContent: 'center', marginHorizontal: -BET.cardPad },
  cardPlate: { backgroundColor: BET_PLATE, borderRadius: BET.plateRadius, padding: BET.platePad },
  cardName: { ...typeStyle('body', t.isDark), color: t.ink },
  cardDesc: { ...typeStyle('small', t.isDark), color: t.muted },
  cardCheck: { position: 'absolute', top: BET.cardPad / 2, right: BET.cardPad / 2, width: BET.checkBacking, height: BET.checkBacking, borderRadius: BET.checkBacking / 2, backgroundColor: t.selected, alignItems: 'center', justifyContent: 'center', zIndex: 1, elevation: 1 },
  // 시작 줄
  bar: { alignItems: 'center', gap: SPACE.smallGap, alignSelf: 'stretch' },
  barSummary: { ...typeStyle('small', t.isDark), color: t.muted, textAlign: 'center' },
  barButton: { maxWidth: LAYOUT.longMax },
}));
