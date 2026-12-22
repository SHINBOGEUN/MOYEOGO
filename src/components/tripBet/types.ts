import type { BetMember, DrawPlan, LadderPlan, RacePlan, RoulettePlan } from '../../domain/tripBet';

/**
 * 게임 컴포넌트 계약(4게임 공통). 사는 사람은 시작 순간 이미 정해져 있고(winnerIds), 게임은 보여 주기만 한다.
 * - skip: 부모의 "바로 결과 보기". true가 되면 바로 끝 상태로 가서 onDone
 * - reduceMotion: 시스템 움직임 줄이기. 움직임 없이 끝 상태 → 잠시 뒤 onDone
 * - 제비뽑기만 예외: 사람이 고른 제비로 정해지므로 winnerIds는 빈 배열이고, onDone(정해진 사는 사람 ID)로 돌려준다
 */
export type TripBetGameProps<Plan> = {
  participants: BetMember[];
  winnerIds: string[];
  plan: Plan;
  reduceMotion: boolean;
  skip: boolean;
  onDone: (winnerIds?: string[]) => void;
  /** 무대 공통 틀(TripBetStage)의 해설 말풍선 / 사요 칩 줄. 없으면 게임이 직접 보여 줘도 된다 */
  onTalk?: (text: string, hot?: boolean) => void;
  onBuyer?: (id: string) => void;
};

export type RouletteGameProps = TripBetGameProps<RoulettePlan>;
export type LadderGameProps = TripBetGameProps<LadderPlan>;
export type DrawGameProps = TripBetGameProps<DrawPlan>;
export type RaceGameProps = TripBetGameProps<RacePlan>;
