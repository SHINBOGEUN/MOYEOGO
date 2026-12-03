import type { Group } from './models';
import type { Member } from './settlement';

export function shouldIgnoreGroupEditBack(screen: string, isSaveInProgress: boolean): boolean {
  return screen === 'edit-group' && isSaveInProgress;
}

export function buildGroupEditFriendAdditions(
  members: Member[],
  selectedFriends: { user_id: string; nickname: string }[],
  existingAccountIds: string[],
  makeMemberId: () => string,
) {
  const names = new Set(members.map((member) => member.name.trim().toLocaleLowerCase()));
  const accountIds = new Set(existingAccountIds);
  const added: { member: Member; friendUserId: string }[] = [];
  let skipped = 0;
  for (const friend of selectedFriends) {
    const name = friend.nickname.trim();
    const normalizedName = name.toLocaleLowerCase();
    if (!name || names.has(normalizedName) || accountIds.has(friend.user_id)) {
      skipped += 1;
      continue;
    }
    names.add(normalizedName);
    accountIds.add(friend.user_id);
    added.push({ member: { id: makeMemberId(), name }, friendUserId: friend.user_id });
  }
  return { added, skipped };
}

export function buildGroupEditFriendInvites(members: Member[], friendAccountsByMemberId: Record<string, string>) {
  return members.flatMap(({ id }) => Object.hasOwn(friendAccountsByMemberId, id)
    ? [{ memberId: id, friendUserId: friendAccountsByMemberId[id] }]
    : []);
}

/** A saved member referenced by a trip cannot be removed without breaking its records. */
export function getMemberRemovalError(group: Group, memberId: string): string | null {
  if ((group.ownerMemberId ?? group.members[0]?.id) === memberId) return '모임을 만든 사람은 삭제할 수 없어요.';
  for (const trip of group.trips) {
    if (trip.treasurerId === memberId) return `‘${trip.name}’ 여행의 총무라서 삭제할 수 없어요.`;
    for (const expense of trip.expenses) {
      if (expense.payerId === memberId) return `‘${trip.name}’ 여행의 결제 내역에 있어 삭제할 수 없어요.`;
      if (expense.participantIds.includes(memberId)) return `‘${trip.name}’ 여행의 지출 참여자라서 삭제할 수 없어요.`;
    }
  }
  return null;
}

/** Applies a complete edit draft while preserving every retained member's ID/order and all trip data. */
export function applyGroupEdits(group: Group, draftName: string, draftMembers: Member[]): Group {
  const name = draftName.trim();
  if (!name) throw new Error('모임 이름을 입력해 주세요.');
  if (!group.ownerMemberId && draftMembers.length < 2) throw new Error('친구를 한 명 이상 추가해 주세요.');

  const owner = group.ownerMemberId ? group.members.find(({ id }) => id === group.ownerMemberId) : group.members[0];
  if (!owner || draftMembers.find(({ id }) => id === owner.id)?.name !== owner.name) {
    throw new Error('모임을 만든 사람은 변경할 수 없어요.');
  }

  const originalIds = new Set(group.members.map((member) => member.id));
  const nextIds = new Set<string>();
  const normalizedNames = new Map<string, boolean>();
  const retainedIds: string[] = [];
  let hasNewMember = false;
  const members = draftMembers.map((member) => {
    const memberName = member.name.trim();
    if (!member.id.trim() || nextIds.has(member.id)) throw new Error('멤버 정보가 중복되었어요. 다시 시도해 주세요.');
    if (!memberName) throw new Error('멤버 이름을 입력해 주세요.');
    const normalizedName = memberName.toLocaleLowerCase();
    const preservedName = Boolean(group.ownerMemberId && group.members.some(({ id, name }) =>
      id === member.id && name.trim() === memberName));
    if (normalizedNames.has(normalizedName) && (!preservedName || !normalizedNames.get(normalizedName))) {
      throw new Error('같은 닉네임은 모임에 두 번 추가할 수 없어요.');
    }
    nextIds.add(member.id);
    normalizedNames.set(normalizedName, preservedName);
    if (originalIds.has(member.id)) {
      if (hasNewMember) throw new Error('기존 멤버의 순서는 변경할 수 없어요.');
      retainedIds.push(member.id);
    } else {
      hasNewMember = true;
    }
    return { ...member, name: preservedName ? member.name : memberName };
  });

  const expectedOrder = group.members.filter((member) => nextIds.has(member.id)).map((member) => member.id);
  if (retainedIds.some((id, index) => id !== expectedOrder[index])) {
    throw new Error('기존 멤버의 순서는 변경할 수 없어요.');
  }
  for (const originalMember of group.members) {
    if (nextIds.has(originalMember.id)) continue;
    const removalError = getMemberRemovalError(group, originalMember.id);
    if (removalError) throw new Error(removalError);
  }

  return { ...group, name, members };
}
