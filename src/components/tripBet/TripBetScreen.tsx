import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Pressable, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { makeStyleHook, useTheme } from '../../theme/ThemeContext';
import type { Theme } from '../../theme/themes';
import { GlassText as Text } from '../GlassText';
import { GlassSurface } from '../GlassSurface';
import { GlassButton, useReduceMotion } from '../GlassButton';
import {
  BET_CUSTOM_ITEM_MAX,
  BET_GAME_LABEL,
  BET_GAME_MAX,
  BET_GAMES,
  BET_ITEM_LABEL,
  chooseAvailableBetGame,
  clampWinnerCount,
  getBetBuyerHeading,
  getBetGameLimitNotice,
  getBetItemName,
  getBetResultSentence,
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
import { TripBetPlaceholderGame } from './TripBetPlaceholderGame';
import { DrawGame } from './DrawGame';
import { RaceGame } from './RaceGame';

type ButtonProps = { title: string; onPress: () => void; disabled?: boolean };
type ChipProps = { label: string; selected: boolean; onPress: () => void; checkable?: boolean };
type Phase = 'prepare' | 'play' | 'result';

const WIDE_MIN_WIDTH = 600;
const GAME_DESCRIPTION: Record<BetGame, string> = {
  roulette: '판이 돌다 멈춘 칸의 사람이 사요. 여러 명이면 한 명씩 이어서 돌아요.',
  ladder: '모두 함께 내려가 "사요" 칸에 닿은 사람이 사요.',
  draw: '폰을 돌려 가며 제비를 하나씩 고르고, 다 고르면 한꺼번에 열어요.',
  race: '말이 달려 늦게 들어온 사람이 사요.',
};

/**
 * 여행 내기 화면(준비 → 진행 → 결과). 멤버 ID·이름만 받고 지출·저장과는 연결하지 않는다.
 * 뒤로: 진행·결과 → 준비(그 판은 버림), 준비 → 부모(registerBack 핸들러가 false를 돌려줌).
 * 버튼·칩은 앱의 것을 받아 같은 모양으로 쓴다. 게임 움직임·최종 모양은 design 연출 보강 뒤(지금은 자리표시).
 */
export function TripBetScreen({ members, registerBack, onTitleChange, PrimaryButton, SecondaryButton, Chip }: {
  members: BetMember[];
  /** 앱 뒤로 가기에서 먼저 부른다. true = 내기 화면 안에서 처리함 */
  registerBack: (handler: (() => boolean) | null) => void;
  onTitleChange: (title: string) => void;
  PrimaryButton: ComponentType<ButtonProps>;
  SecondaryButton: ComponentType<ButtonProps>;
  Chip: ComponentType<ChipProps>;
}) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_MIN_WIDTH;
  const reduceMotion = useReduceMotion();

  const [phase, setPhase] = useState<Phase>('prepare');
  const [itemChoice, setItemChoice] = useState<BetItemChoice>('coffee');
  const [customItem, setCustomItem] = useState('');
  const [excludedIds, setExcludedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [winnerCount, setWinnerCount] = useState(1);
  const [game, setGame] = useState<BetGame>('roulette');
  const [round, setRound] = useState<BetRound | null>(null);
  const [resultIds, setResultIds] = useState<string[]>([]);
  const [skip, setSkip] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const roundKey = useRef(0);
  // 연속으로 눌러도 한 판만 시작(다음 렌더 전 두 번째 누름 막기)
  const startLock = useRef(false);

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

  const backToPrepare = () => {
    roundKey.current += 1;
    setRound(null);
    setSkip(false);
    setResultIds([]);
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

  const begin = (chosen: BetGame, people: BetMember[], winners: number) => {
    roundKey.current += 1;
    setSkip(false);
    setResultIds([]);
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

  const finish = (key: number, drawWinnerIds?: string[]) => {
    if (key !== roundKey.current || !round) return;
    setResultIds(drawWinnerIds ?? round.winnerIds);
    setPhase('result');
    startLock.current = false;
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

  if (phase === 'play' && round) {
    const key = roundKey.current;
    const props = { participants: round.participants, winnerIds: round.winnerIds, reduceMotion, skip, onDone: (ids?: string[]) => finish(key, ids) };
    return (
      <GlassSurface kind="panel" style={[styles.panel, wide && styles.centerPanel]}>
        <View style={styles.playHead}>
          <Text style={styles.panelTitle} numberOfLines={1}>{`${itemName} 살 사람 뽑는 중`}</Text>
          <Text style={styles.note}>{`${round.participants.length}명 중 ${round.winnerCount}명`}</Text>
        </View>
        {round.plan.game === 'race' ? <RaceGame key={key} {...props} plan={round.plan} />
          : round.plan.game === 'draw' ? <DrawGame key={key} {...props} plan={round.plan} />
            : <TripBetPlaceholderGame key={key} game={round.game} {...props} plan={round.plan} />}
        <Pressable onPress={() => setSkip(true)} disabled={skip} style={styles.link} accessibilityRole="button" hitSlop={6}>
          <Text style={styles.linkText}>바로 결과 보기</Text>
        </Pressable>
      </GlassSurface>
    );
  }

  if (phase === 'result' && round) {
    const names = resultIds.map((id) => round.participants.find((member) => member.id === id)?.name ?? '');
    const nameSize = names.length <= 1 ? styles.resultName1 : names.length <= 3 ? styles.resultName3 : styles.resultNameMany;
    return (
      <View>
        <GlassSurface kind="panel" style={[styles.panel, wide && styles.centerPanel, styles.resultPanel]} accessibilityRole="alert">
          <View style={styles.resultTag}>
            <Text style={styles.resultTagText}>{`${BET_GAME_LABEL[round.game]} · ${round.participants.length}명 중 ${round.winnerCount}명`}</Text>
          </View>
          <Text style={styles.resultHeading}>{getBetBuyerHeading(itemName)}</Text>
          {names.map((name, index) => <Text key={`${resultIds[index]}`} style={[styles.resultName, nameSize]}>{name}</Text>)}
          <Text style={styles.resultNote}>{`${getBetResultSentence(itemName, names)} 결과는 저장되지 않아요.`}</Text>
        </GlassSurface>
        <View style={styles.buttonRow}>
          <View style={styles.buttonCell}><SecondaryButton title="설정 바꾸기" onPress={backToPrepare} /></View>
          <View style={styles.buttonCell}><PrimaryButton title="한 번 더" onPress={again} /></View>
        </View>
      </View>
    );
  }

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

  const gamePanel = (
    <GlassSurface kind="panel" style={styles.panel}>
      <View style={styles.titleRow}>
        <Text style={styles.panelTitle}>게임</Text>
        <Text style={styles.note}>숫자 = 최대 인원</Text>
      </View>
      <View style={styles.tileRow}>
        {BET_GAMES.map((candidate) => {
          const available = isBetGameAvailable(candidate, count);
          const selected = effectiveGame === candidate;
          return (
            <Pressable
              key={candidate}
              onPress={() => pressGame(candidate)}
              style={[styles.tile, selected && styles.tileSelected, !available && styles.tileUnavailable]}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled: !available }}
              accessibilityLabel={available ? BET_GAME_LABEL[candidate] : `${BET_GAME_LABEL[candidate]}, ${BET_GAME_MAX[candidate]}명까지라 지금은 못 골라요`}
            >
              <Text style={[styles.tileName, selected && styles.tileSelectedText]}>{BET_GAME_LABEL[candidate]}</Text>
              <Text style={[styles.tileMax, selected && styles.tileSelectedText, !available && styles.tileMaxBlocked]}>{`${BET_GAME_MAX[candidate]}명`}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.note}>{notice ?? GAME_DESCRIPTION[effectiveGame]}</Text>
      {startBlocker || limitNotice ? (
        <View style={styles.noticeBox}><Text style={styles.noticeText}>{startBlocker ?? limitNotice}</Text></View>
      ) : null}
    </GlassSurface>
  );

  const startButton = <PrimaryButton title="시작" onPress={start} disabled={!canStart} />;

  return wide ? (
    <View style={styles.columns}>
      <View style={styles.column}>{itemPanel}{memberPanel}</View>
      <View style={styles.column}>{countPanel}{gamePanel}{startButton}</View>
    </View>
  ) : (
    <View>{itemPanel}{memberPanel}{countPanel}{gamePanel}{startButton}</View>
  );
}

const useStyles = makeStyleHook((t: Theme) => StyleSheet.create({
  panel: { padding: 16, marginBottom: 10 },
  centerPanel: { width: '100%', maxWidth: 640, alignSelf: 'center' },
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
  tileRow: { flexDirection: 'row', gap: 6 },
  tile: { flex: 1, minHeight: 96, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: t.rowGlass, borderWidth: 1, borderColor: t.line, paddingVertical: 8 },
  tileSelected: { backgroundColor: t.primary, borderColor: t.primary },
  tileUnavailable: { opacity: 0.45 },
  tileName: { color: t.ink, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  tileMax: { color: t.glassMuted, fontSize: 12, fontWeight: '700' },
  tileMaxBlocked: { color: t.dangerText, fontWeight: '800' },
  tileSelectedText: { color: t.onPrimary },
  noticeBox: { marginTop: 10, borderRadius: 12, padding: 12, backgroundColor: t.rowGlass },
  noticeText: { color: t.ink, fontSize: 13, fontWeight: '700' },
  playHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 12 },
  linkText: { color: t.primary, fontSize: 14, fontWeight: '800' },
  resultPanel: { alignItems: 'center', maxWidth: 560 },
  resultTag: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: t.dangerPale },
  resultTagText: { color: t.dangerText, fontSize: 14, fontWeight: '800' },
  resultHeading: { color: t.glassMuted, fontSize: 17, fontWeight: '800', marginTop: 12 },
  resultName: { color: t.ink, fontWeight: '800', textAlign: 'center' },
  resultName1: { fontSize: 40 },
  resultName3: { fontSize: 32 },
  resultNameMany: { fontSize: 24 },
  resultNote: { color: t.glassMuted, fontSize: 13, fontWeight: '700', marginTop: 12, textAlign: 'center' },
  buttonRow: { flexDirection: 'row', gap: 10 },
  buttonCell: { flex: 1 },
}));
