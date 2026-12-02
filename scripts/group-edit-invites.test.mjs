import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGroupEditFriendAdditions, buildGroupEditFriendInvites } from '../src/domain/groupEditing.ts';

test('editing keeps selected friend accounts tied to new member IDs across renames and deletions', () => {
  const roster = [{ id: 'owner', name: 'Owner' }, { id: 'guest', name: 'Guest' }];
  const selected = [
    { user_id: 'linked', nickname: 'Account already in group' },
    { user_id: 'same-name', nickname: ' guest ' },
    { user_id: 'friend', nickname: ' Friend ' },
    { user_id: 'friend', nickname: 'Duplicate account' },
    { user_id: 'other-friend', nickname: 'Other Friend' },
  ];
  let nextId = 0;
  const { added, skipped } = buildGroupEditFriendAdditions(roster, selected, ['linked'], () => 'new-' + ++nextId);
  assert.equal(skipped, 3);
  assert.deepEqual(added, [
    { member: { id: 'new-1', name: 'Friend' }, friendUserId: 'friend' },
    { member: { id: 'new-2', name: 'Other Friend' }, friendUserId: 'other-friend' },
  ]);
  const accounts = Object.fromEntries(added.map(({ member, friendUserId }) => [member.id, friendUserId]));
  assert.deepEqual(buildGroupEditFriendInvites([...roster, { id: 'new-2', name: 'Alias' }], accounts), [
    { memberId: 'new-2', friendUserId: 'other-friend' },
  ]);
});
