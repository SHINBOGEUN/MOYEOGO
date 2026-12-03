import assert from 'node:assert/strict';
import test from 'node:test';
import { CreationRequest } from '../src/domain/creationRequest.ts';
import { buildRemoteFriendInvites } from '../src/domain/groupCreation.ts';

function groupPayload(id) {
  const group = {
    id,
    name: '친구 모임',
    members: [{ id: `${id}-owner`, name: '보근' }, { id: `${id}-friend`, name: '민지' }],
    trips: [],
  };
  return { id, group, friendInvites: buildRemoteFriendInvites(group.members, { 민지: 'friend-account' }) };
}

function tripPayload(id) {
  return {
    id,
    name: '강릉 여행',
    destination: '강원특별자치도 강릉시',
    detailAddress: '경포',
    dateRange: '2026. 12. 4. ~ 2026. 12. 5.',
    treasurerId: 'owner-member',
    expenses: [],
  };
}

function mockCreationStore({ lostResponse = false, unavailableRefreshes = 0 } = {}) {
  const records = new Map();
  const writes = [];
  const lookups = [];
  return {
    records,
    writes,
    lookups,
    async save(payload) {
      writes.push(structuredClone(payload));
      if (records.has(payload.id)) assert.deepEqual(payload, records.get(payload.id));
      else records.set(payload.id, structuredClone(payload));
      if (lostResponse && writes.length === 1) throw new Error('response lost after commit');
    },
    async refresh({ id }) {
      lookups.push(id);
      if (lookups.length <= unavailableRefreshes) return undefined;
      return records.get(id) ?? null;
    },
  };
}

function creationForm(buildPayload, checkBeforeResend) {
  const request = new CreationRequest();
  let nextId = 1;
  return {
    request,
    async submit(scope, store) {
      const attempt = request.begin(scope, () => buildPayload(`creation-${nextId++}`));
      assert.ok(attempt);
      try {
        return await attempt.saveAndConfirm(store.save, store.refresh, { checkBeforeResend });
      } finally {
        attempt.finish();
      }
    },
  };
}

test('모임 응답 유실 후 저장된 ID로 조회해 기존 모임을 열고 스냅샷을 다시 쓰지 않습니다', async () => {
  const form = creationForm(groupPayload, true);
  const store = mockCreationStore({ lostResponse: true, unavailableRefreshes: 1 });
  form.request.setScope('group-form');

  await assert.rejects(form.submit('group-form', store), /response lost after commit/);
  assert.equal(await form.submit('group-form', store), null);
  assert.deepEqual(await form.submit('group-form', store), groupPayload('creation-1'));
  assert.deepEqual(store.writes, [groupPayload('creation-1')]);
  assert.deepEqual(store.lookups, ['creation-1', 'creation-1']);
  assert.equal(store.records.size, 1);
});

test('목록에 모임이 없으면 같은 모임 ID, 멤버 ID와 친구 초대 본문을 재전송합니다', async () => {
  const form = creationForm(groupPayload, true);
  const store = mockCreationStore();
  const sent = [];
  form.request.setScope('group-form');

  const save = async (payload) => {
    sent.push(structuredClone(payload));
    if (sent.length === 1) throw new Error('connection lost before commit');
    await store.save(payload);
  };
  await assert.rejects(form.submit('group-form', { ...store, save }), /connection lost before commit/);
  assert.deepEqual(await form.submit('group-form', { ...store, save }), groupPayload('creation-1'));
  assert.deepEqual(sent, [groupPayload('creation-1'), groupPayload('creation-1')]);
  assert.equal(store.records.size, 1);
});

test('여행 응답 유실 후 같은 여행 ID와 본문을 재전송해 여행 한 건을 확인합니다', async () => {
  const form = creationForm(tripPayload, false);
  const store = mockCreationStore({ lostResponse: true });
  form.request.setScope('trip-form');

  await assert.rejects(form.submit('trip-form', store), /response lost after commit/);
  assert.deepEqual(await form.submit('trip-form', store), tripPayload('creation-1'));
  assert.deepEqual(store.writes, [tripPayload('creation-1'), tripPayload('creation-1')]);
  assert.equal(store.records.size, 1);
});

for (const [name, buildPayload, checkBeforeResend] of [
  ['모임', groupPayload, true], ['여행', tripPayload, false],
]) {
  test(`${name} 저장 확인 뒤 목록 조회가 실패하면 같은 ID로 조회만 재시도합니다`, async () => {
    const form = creationForm(buildPayload, checkBeforeResend);
    const store = mockCreationStore({ unavailableRefreshes: 1 });
    form.request.setScope('unchanged-form');

    assert.equal(await form.submit('unchanged-form', store), null);
    assert.equal(form.request.hasDraft('unchanged-form'), true);
    assert.deepEqual(await form.submit('unchanged-form', store), buildPayload('creation-1'));
    assert.deepEqual(store.lookups, ['creation-1', 'creation-1']);
    assert.deepEqual(store.writes, [buildPayload('creation-1')]);
    assert.equal(form.request.begin('unchanged-form', () => assert.fail('confirmed request reopened')), undefined);
  });
}

test('새 생성, 입력 변경, 계정 변경 및 대상 모임 변경은 각각 새 요청을 만듭니다', async () => {
  const form = creationForm(tripPayload, false);
  const store = mockCreationStore({ unavailableRefreshes: 6 });
  const scope = (account, group, name) => JSON.stringify([account, group, name]);
  const original = scope('account-a', 'group-a', 'trip-name');
  form.request.setScope(original);
  assert.equal(await form.submit(original, store), null);

  form.request.reset();
  assert.equal(await form.submit(original, store), null);

  // Invalidate even if the user changes an input and then restores the original text.
  form.request.setScope(scope('account-a', 'group-a', 'edited'));
  form.request.setScope(original);
  assert.equal(await form.submit(original, store), null);

  const otherAccount = scope('account-b', 'group-a', 'trip-name');
  form.request.setScope(otherAccount);
  assert.equal(form.request.begin(original, () => assert.fail('stale account submitted')), undefined);
  assert.equal(await form.submit(otherAccount, store), null);

  const otherGroup = scope('account-b', 'group-b', 'trip-name');
  form.request.setScope(otherGroup);
  assert.equal(await form.submit(otherGroup, store), null);
  assert.deepEqual(store.writes.map(({ id }) => id), ['creation-1', 'creation-2', 'creation-3', 'creation-4', 'creation-5']);
});

test('저장 중 연속 제출을 막고 폼이 바뀌면 이전 응답을 적용하지 않습니다', async () => {
  const request = new CreationRequest();
  request.setScope('original-form');
  const attempt = request.begin('original-form', () => tripPayload('original-trip'));
  assert.ok(attempt);
  const { promise, resolve } = Promise.withResolvers();

  const result = attempt.saveAndConfirm(() => promise, () => assert.fail('stale request refreshed the list'));
  assert.equal(request.begin('original-form', () => assert.fail('double submission prepared a payload')), undefined);
  request.setScope('other-form');
  resolve();
  assert.equal(await result, null);
  assert.equal(attempt.isCurrent(), false);
  attempt.finish();
  assert.ok(request.begin('other-form', () => tripPayload('other-trip')));
});
