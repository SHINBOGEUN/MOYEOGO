import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import test from 'node:test';
import { groupNotificationChannel, groupPushMessage } from '../supabase/functions/_shared/groupPushMessage.ts';

const base = { groupName: '제주 모임', memberName: '민수', tripName: '봄 여행' };

test('group push message covers every group notification type', () => {
  assert.deepEqual(groupPushMessage({ ...base, type: 'settlement_requested' }), {
    title: '정산 요청',
    body: '민수님이 봄 여행 정산을 요청했어요. 보낼 금액을 확인해 주세요.',
  });
  assert.deepEqual(groupPushMessage({ ...base, type: 'member_left' }), { title: '모임 탈퇴', body: '제주 모임에서 민수님이 탈퇴했어요.' });
  assert.deepEqual(groupPushMessage({ ...base, type: 'group_invitation' }), { title: '모임 초대', body: '제주 모임 모임에 민수 이름으로 초대됐어요.' });
  assert.deepEqual(groupPushMessage({ ...base, type: 'invitation_accepted' }), { title: '초대 수락', body: '제주 모임 모임 초대를 민수님이 수락했어요.' });
  assert.deepEqual(groupPushMessage({ ...base, type: 'trip_start_prompt' }), { title: '여행 시작할까요?', body: '봄 여행 여행 예정일이에요. 앱에서 여행을 시작해 주세요.' });
  assert.deepEqual(groupPushMessage({ ...base, type: 'trip_started' }), { title: '여행 시작', body: '봄 여행 여행이 시작됐어요.' });
  assert.deepEqual(groupPushMessage({ ...base, type: 'trip_created' }), { title: '새 여행이 추가됐어요', body: '제주 모임 모임에 봄 여행 여행이 추가됐어요.' });
});

test('group push message uses fallbacks for missing names and never includes amounts', () => {
  const message = groupPushMessage({ type: 'settlement_requested', memberName: '  ', tripName: null });
  assert.deepEqual(message, { title: '정산 요청', body: '멤버님이 여행 정산을 요청했어요. 보낼 금액을 확인해 주세요.' });
  assert.doesNotMatch(message.body, /\d/);
});

test('unknown group notification types produce no push', () => {
  assert.equal(groupPushMessage({ ...base, type: 'friend_request' }), null);
  assert.equal(groupPushMessage({ ...base, type: '' }), null);
});

test('group push channel matches the channel created by the app', () => {
  const appSource = readFileSync(new URL('../src/data/pushNotifications.ts', import.meta.url), 'utf8');
  assert.equal(groupNotificationChannel, 'group-updates');
  assert.match(appSource, /groupNotificationChannel = 'group-updates'/);
});

test('settlement notification migration keeps settlement RPCs untouched and claim service-only', () => {
  const sql = readFileSync(new URL('../supabase/migrations/202612020004_group_settlement_push_notifications.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(sql, /function public\.request_group_trip_settlement\(/);
  assert.doesNotMatch(sql, /function public\.complete_group_trip_settlement/);
  assert.match(sql, /after insert on public\.group_trip_settlement_transfers/);
  assert.match(sql, /revoke all on function public\.claim_group_notification_push\(uuid\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.claim_group_notification_push\(uuid\) to service_role;/);
  assert.match(sql, /revoke all on function public\.record_group_settlement_request_notification\(\) from public, anon, authenticated;/);
  for (const type of ['member_left', 'group_invitation', 'invitation_accepted', 'trip_started', 'trip_start_prompt', 'trip_created', 'settlement_requested']) {
    assert.match(sql, new RegExp(`'${type}'`));
  }
});

const savedKey = 'moyeogo:expo-push-token:v1';
const pendingKey = 'moyeogo:expo-push-token-pending:v1';
const oldToken = 'ExpoPushToken[old_token_123456789012]';
const newToken = 'ExpoPushToken[new_token_123456789012]';

function pushClientFixture({ platform = 'ios', expoGo = false } = {}) {
  const storage = new Map([[savedKey, JSON.stringify({ userId: 'alice', token: oldToken })]]);
  const server = new Map([[oldToken, 'alice']]);
  const calls = [];
  const state = { userId: 'alice', permission: true, loseResponse: false };
  const nativeToken = { type: platform, data: 'native' };
  let listener;
  const notifications = {
    setNotificationHandler() {},
    setNotificationChannelAsync: async () => null,
    getPermissionsAsync: async () => ({ granted: state.permission, canAskAgain: false }),
    getDevicePushTokenAsync: async () => nativeToken,
    getExpoPushTokenAsync: async () => ({ data: newToken }),
    addPushTokenListener(callback) {
      listener = callback;
      return { remove: () => { listener = undefined; } };
    },
    AndroidImportance: { HIGH: 4 },
    IosAuthorizationStatus: { PROVISIONAL: 3 },
  };
  const modules = {
    'expo': { isRunningInExpoGo: () => expoGo },
    'expo-constants': { easConfig: { projectId: 'test' }, executionEnvironment: 'storeClient' },
    'expo-notifications': notifications,
    'expo-sqlite/kv-store': {
      getItem: async (key) => storage.get(key) ?? null,
      setItem: async (key, value) => storage.set(key, value),
      removeItem: async (key) => storage.delete(key),
    },
    'react-native': { Platform: { OS: platform } },
  };
  const source = readFileSync(new URL('../src/data/pushNotifications.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const api = {};
  new Function('exports', 'require', outputText)(api, (name) => modules[name]);
  const client = {
    auth: { getSession: async () => ({ data: { session: { user: { id: state.userId }, access_token: state.userId } } }) },
    rpc(name, args) {
      return {
        async setHeader(header, value) {
          assert.equal(header, 'Authorization');
          const userId = value.replace(/^Bearer /, '');
          calls.push([name, args.push_token, userId]);
          if (name === 'register_my_push_token') {
            server.set(args.push_token, userId);
            await state.beforeRegistrationReply?.();
            if (state.loseResponse) return { error: new Error('response lost') };
          } else {
            assert.equal(name, 'unregister_my_push_token');
            if (state.unregisterError) return { error: state.unregisterError };
            server.delete(args.push_token);
          }
          return { error: null };
        },
      };
    },
  };
  return { api, storage, server, client, calls, state, notifications, nativeToken, emit: (token) => listener?.(token) };
}

test('푸시 등록 응답을 잃은 뒤 재시도하면 이전 토큰만 해제합니다', async () => {
  const { api, client, storage, server, state } = pushClientFixture();
  state.loseResponse = true;
  await assert.rejects(api.registerPushToken(client, 'alice'), /response lost/);
  assert.deepEqual(JSON.parse(storage.get(savedKey)), { userId: 'alice', token: oldToken });
  assert.deepEqual(JSON.parse(storage.get(pendingKey)), { userId: 'alice', token: newToken });
  assert.deepEqual([...server.keys()], [oldToken, newToken]);
  state.loseResponse = false;
  assert.equal(await api.registerPushToken(client, 'alice'), 'registered');
  assert.deepEqual([...server], [[newToken, 'alice']]);
  assert.deepEqual(JSON.parse(storage.get(savedKey)), { userId: 'alice', token: newToken });
  assert.equal(storage.has(pendingKey), false);
});

test('다른 계정으로 전환한 뒤 권한이 없으면 이전 등록과 구형 대기 토큰을 해제합니다', async () => {
  const { api, client, storage, server, calls, state } = pushClientFixture();
  storage.set(pendingKey, newToken);
  server.set(newToken, 'alice');
  state.userId = 'bob';
  state.permission = false;
  assert.equal(await api.registerPushToken(client, 'bob'), 'permission-denied');
  assert.equal(storage.size, 0);
  assert.equal(server.size, 0);
  assert.deepEqual(calls, [
    ['unregister_my_push_token', oldToken, 'bob'],
    ['unregister_my_push_token', newToken, 'bob'],
  ]);
});

test('로그아웃은 Expo 응답을 기다리지 않으며 취소된 등록은 서버에 남지 않습니다', async () => {
  const { api, client, storage, server, notifications } = pushClientFixture();
  const started = Promise.withResolvers();
  const response = Promise.withResolvers();
  notifications.getExpoPushTokenAsync = () => {
    started.resolve();
    return response.promise;
  };
  let current = true;
  const registration = api.registerPushToken(client, 'alice', () => current);
  await started.promise;
  current = false;
  await api.unregisterPushToken(client, 'alice');
  response.resolve({ data: newToken });
  assert.equal(await registration, 'cancelled');
  assert.equal(server.size, 0);
  assert.equal(storage.size, 0);
});

test('등록 RPC 실행 중에 로그아웃하면 서버에 반영된 토큰까지 해제합니다', async () => {
  const { api, client, storage, server, state } = pushClientFixture();
  const started = Promise.withResolvers();
  const reply = Promise.withResolvers();
  state.beforeRegistrationReply = () => {
    started.resolve();
    return reply.promise;
  };
  let current = true;
  const registration = api.registerPushToken(client, 'alice', () => current);
  await started.promise;
  current = false;
  const logout = api.unregisterPushToken(client, 'alice');
  reply.resolve();
  assert.equal(await registration, 'cancelled');
  await logout;
  assert.equal(server.size, 0);
  assert.equal(storage.size, 0);
});

test('해제 RPC가 실패하면 오류를 전달하고 저장된 토큰을 재시도에 사용합니다', async () => {
  const { api, client, storage, server, state, calls } = pushClientFixture();
  storage.set(pendingKey, JSON.stringify({ userId: 'alice', token: newToken }));
  server.set(newToken, 'alice');
  const storedBefore = new Map(storage);
  const serverBefore = new Map(server);
  state.unregisterError = new Error('network unavailable');

  await assert.rejects(api.unregisterPushToken(client, 'alice'), state.unregisterError);
  assert.deepEqual(storage, storedBefore);
  assert.deepEqual(server, serverBefore);

  state.unregisterError = null;
  await api.unregisterPushToken(client, 'alice');
  assert.deepEqual(calls, [
    ['unregister_my_push_token', oldToken, 'alice'],
    ['unregister_my_push_token', oldToken, 'alice'],
    ['unregister_my_push_token', newToken, 'alice'],
  ]);
  assert.equal(storage.size, 0);
  assert.equal(server.size, 0);
});

test('저장된 토큰이 없으면 인증 세션 조회나 해제 RPC 없이 로그아웃을 계속할 수 있습니다', async () => {
  const { api, client, storage, calls } = pushClientFixture();
  storage.clear();
  client.auth.getSession = async () => assert.fail('저장된 토큰이 없을 때 세션을 조회했습니다');

  await api.unregisterPushToken(client, 'alice');
  assert.deepEqual(calls, []);
});

test('Android Expo Go에서 푸시 토큰 구독과 등록 API를 호출하지 않습니다', async () => {
  const { api, client, notifications, calls } = pushClientFixture({ platform: 'android', expoGo: true });
  for (const method of ['addPushTokenListener', 'setNotificationChannelAsync', 'getPermissionsAsync', 'requestPermissionsAsync', 'getDevicePushTokenAsync', 'getExpoPushTokenAsync']) {
    notifications[method] = () => assert.fail(`Android Expo Go에서 ${method}를 호출했습니다`);
  }
  const unsubscribe = api.subscribePushTokenChanges(() => assert.fail('토큰 변경을 전달했습니다'));
  unsubscribe();
  assert.equal(await api.registerPushToken(client, 'alice'), 'unsupported');
  assert.deepEqual(calls, []);
});

for (const platform of ['android', 'ios']) {
  test(`설치형 ${platform}에서 바뀐 기기 토큰으로 다시 등록하고 구독을 해제합니다`, async () => {
    const { api, client, emit, nativeToken, notifications } = pushClientFixture({ platform });
    assert.equal(await api.registerPushToken(client, 'alice'), 'registered');
    const rotated = { type: platform, data: 'rotated' };
    const events = [];
    const unsubscribe = api.subscribePushTokenChanges((token) => events.push(token));
    emit(nativeToken);
    emit(rotated);
    emit(rotated);
    assert.deepEqual(events, [rotated]);
    notifications.getDevicePushTokenAsync = () => assert.fail('기기 토큰을 다시 조회했습니다');
    notifications.getExpoPushTokenAsync = async (options) => {
      assert.equal(options.devicePushToken, rotated);
      return { data: newToken };
    };
    assert.equal(await api.registerPushToken(client, 'alice', () => true, events[0]), 'registered');
    unsubscribe();
    emit({ type: platform, data: 'after-unsubscribe' });
    assert.deepEqual(events, [rotated]);
  });
}

test('Expo 발송은 유효한 기기만 사용하고 해당 등록에만 미등록 응답을 적용합니다', async (t) => {
  const { sendExpoPush } = await import(new URL('../supabase/functions/_shared/expoPush.ts', import.meta.url).href);
  const previousDeno = globalThis.Deno;
  globalThis.Deno = { env: { get: () => undefined } };
  t.after(() => {
    if (previousDeno) globalThis.Deno = previousDeno;
    else delete globalThis.Deno;
  });
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const messages = JSON.parse(options.body);
    assert.deepEqual(messages.map((message) => message.to), [oldToken, newToken]);
    assert.equal(messages[0].channelId, groupNotificationChannel);
    assert.equal(messages[1].channelId, undefined);
    return Response.json({ data: [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }] });
  });
  const filters = [];
  const query = {
    eq: (...pair) => { filters.push(pair); return query; },
    is: async (...pair) => { filters.push(pair); return { error: null }; },
  };
  const admin = { from: (table) => {
    assert.equal(table, 'user_devices');
    return { update: (values) => {
      assert.ok(values.disabled_at);
      return query;
    } };
  } };
  const result = await sendExpoPush(admin, [
    { token: 'invalid', platform: 'ios' },
    { token: oldToken, platform: 'android' },
    { token: newToken, platform: 'ios', deviceId: 'device', lastSeenAt: 'registration-time' },
  ], { title: '정산 요청', body: '앱에서 확인해 주세요.', androidChannelId: groupNotificationChannel, data: { kind: 'settlement_requested' } });
  assert.deepEqual(result, { accepted: 1, failed: 2 });
  assert.deepEqual(filters, [['id', 'device'], ['last_seen_at', 'registration-time'], ['disabled_at', null]]);
});
