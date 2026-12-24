// 261224_64a 친구 앨범 "함께 N번" (규격 B안_규격.md 8-12). 기기에 이미 있는 모임 정보로만 센다(서버 요청·저장 없음).
// React Native import 금지 — scripts/friend-together.test.mjs가 직접 읽는다.
import type { Group } from './models';
import { tripDisplayPhase } from './tripInProgress.ts';

export type MemberStatus = 'pending' | 'active' | 'removed';
/** 친구 칸 아래 small 줄과 읽어 주는 말 조각 ("민준, " 뒤에 붙인다) */
export type FriendTogetherLine = { text: string; a11y: string };

/**
 * 친구(계정 friendUserId)와 함께한 여행 수.
 * - 그 계정이 참여 중(active)인 모임만 (초대 대기·탈퇴·제외·같은 이름 비회원은 세지 않음, 계정으로만 맞춤)
 * - 여행은 이미 떠난 것(tripDisplayPhase 여행 중·끝남)만, 한 여행은 한 번
 * - 0번이면 같은 모임일 때 "같은 모임", 아니면 null. `membersReady`가 false(확인 중·실패)면 null
 * 결과: "함께 3번" / a11y "함께한 여행 3번".
 */
export function friendTogetherLine(input: {
  friendUserId: string;
  groups: readonly Pick<Group, 'id' | 'trips'>[];
  memberAccounts: Readonly<Record<string, Readonly<Record<string, string>>>>;
  memberStatuses: Readonly<Record<string, Readonly<Record<string, MemberStatus>>>>;
  membersReady: boolean;
  now: Date;
}): FriendTogetherLine | null {
  if (!input.membersReady || !input.friendUserId) return null;
  let sameGroup = false;
  const tripIds = new Set<string>();
  for (const group of input.groups) {
    const accounts = input.memberAccounts[group.id] ?? {};
    const active = Object.entries(accounts).some(([memberId, userId]) => userId === input.friendUserId && input.memberStatuses[group.id]?.[memberId] === 'active');
    if (!active) continue;
    sameGroup = true;
    for (const trip of group.trips) {
      if (tripDisplayPhase(trip, input.now) !== 'planned') tripIds.add(`${group.id}:${trip.id}`);
    }
  }
  if (tripIds.size > 0) return { text: `함께 ${tripIds.size}번`, a11y: `함께한 여행 ${tripIds.size}번` };
  return sameGroup ? { text: '같은 모임', a11y: '같은 모임' } : null;
}
