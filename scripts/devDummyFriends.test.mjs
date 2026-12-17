import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDevDummyFriends, isDevDummyFriendId, mergeDevDummyFriends, parseDevDummyFriends,
  withoutDevDummyAccounts, withoutDevDummyInvites,
} from '../src/domain/devDummyFriends.ts';
import { buildRemoteFriendInvites } from '../src/domain/groupCreation.ts';

const server = [{ user_id: 'real-1', nickname: '보근', friend_code: 'MG-1', relation_status: 'accepted' }];

test('더미 친구 5명은 모두 dummy: id다', () => {
  const dummies = buildDevDummyFriends();
  assert.equal(dummies.length, 5);
  assert.ok(dummies.every((friend) => isDevDummyFriendId(friend.user_id)));
  assert.equal(isDevDummyFriendId('real-1'), false);
  assert.equal(isDevDummyFriendId(null), false);
});

test('병합은 서버 친구 뒤에 더미, 꺼져 있으면(릴리스) 서버 목록 그대로', () => {
  const dummies = buildDevDummyFriends();
  const merged = mergeDevDummyFriends(server, dummies, true);
  assert.equal(merged.length, 6);
  assert.equal(merged[0].user_id, 'real-1');
  assert.equal(mergeDevDummyFriends(server, dummies, false), server);
  assert.equal(server.length, 1, '서버 목록 원본은 바뀌지 않는다');
});

test('서버 친구와 같은 이름의 더미는 빠진다', () => {
  const merged = mergeDevDummyFriends([{ user_id: 'r', nickname: '김민준', friend_code: 'X' }], buildDevDummyFriends(), true);
  assert.equal(merged.filter((friend) => friend.nickname === '김민준').length, 1);
});

test('kv 값 파싱: 깨진 값·dummy 아닌 id는 버린다', () => {
  assert.deepEqual(parseDevDummyFriends(null), []);
  assert.deepEqual(parseDevDummyFriends('{bad'), []);
  assert.deepEqual(parseDevDummyFriends(JSON.stringify([{ user_id: 'real-1', nickname: 'a', friend_code: 'b' }])), []);
  assert.equal(parseDevDummyFriends(JSON.stringify(buildDevDummyFriends())).length, 5);
});

test('더미는 초대에서 빠지고 손님 이름으로만 남는다', () => {
  const members = [{ id: 'm1', name: '보근' }, { id: 'm2', name: '김민준' }, { id: 'm3', name: '친구' }];
  const accounts = { 김민준: 'dummy:1', 친구: 'real-2' };
  assert.deepEqual(withoutDevDummyAccounts(accounts), { 친구: 'real-2' });
  assert.deepEqual(buildRemoteFriendInvites(members, withoutDevDummyAccounts(accounts)), [{ memberId: 'm3', friendUserId: 'real-2' }]);
  assert.deepEqual(withoutDevDummyInvites(buildRemoteFriendInvites(members, accounts)), [{ memberId: 'm3', friendUserId: 'real-2' }]);
});
