// 개발용 더미 친구(261217_26). 기기 로컬 전용, __DEV__에서만 쓴다. 서버(친구 요청·초대·RPC)로 절대 보내지 않는다.

export const DEV_DUMMY_FRIENDS_STORAGE_KEY = 'moyeogo.devDummyFriends.v1';
export const DEV_DUMMY_FRIEND_ID_PREFIX = 'dummy:';

type FriendLike = { user_id: string; nickname: string; friend_code: string; relation_status?: 'pending' | 'accepted' | null };

const DUMMY_NAMES = ['김민준', '이서연', '박지호', '최유나', '정하늘'];

export function isDevDummyFriendId(userId: string | null | undefined): boolean {
  return typeof userId === 'string' && userId.startsWith(DEV_DUMMY_FRIEND_ID_PREFIX);
}

export function buildDevDummyFriends(): FriendLike[] {
  return DUMMY_NAMES.map((nickname, index) => ({
    user_id: `${DEV_DUMMY_FRIEND_ID_PREFIX}${index + 1}`,
    nickname,
    friend_code: `DUMMY-${index + 1}`,
    relation_status: 'accepted' as const,
  }));
}

/** kv 값(JSON) → 더미 목록. 깨졌거나 dummy: 아닌 id는 버린다. */
export function parseDevDummyFriends(raw: string | null | undefined): FriendLike[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is FriendLike => Boolean(item)
      && typeof item === 'object'
      && isDevDummyFriendId((item as FriendLike).user_id)
      && typeof (item as FriendLike).nickname === 'string'
      && typeof (item as FriendLike).friend_code === 'string');
  } catch {
    return [];
  }
}

/** 화면 표시용 병합: 서버 친구 뒤에 더미. enabled=false(릴리스)면 서버 목록 그대로. 서버 친구와 이름이 같은 더미는 뺀다. */
export function mergeDevDummyFriends<T extends FriendLike>(serverFriends: T[], dummies: FriendLike[], enabled: boolean): T[] {
  if (!enabled || dummies.length === 0) return serverFriends;
  const names = new Set(serverFriends.map((friend) => friend.nickname.trim().toLocaleLowerCase()));
  const extra = dummies.filter((dummy) => isDevDummyFriendId(dummy.user_id) && !names.has(dummy.nickname.trim().toLocaleLowerCase()));
  return [...serverFriends, ...(extra as T[])];
}

/** 이름→계정 맵에서 더미 계정을 뺀다(더미는 손님 이름으로만 남는다). */
export function withoutDevDummyAccounts(accounts: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(accounts).filter(([, userId]) => !isDevDummyFriendId(userId)));
}

/** 초대 목록에서 더미 계정을 뺀다(마지막 방어선). */
export function withoutDevDummyInvites<T extends { friendUserId: string }>(invites: T[]): T[] {
  return invites.filter((invite) => !isDevDummyFriendId(invite.friendUserId));
}
