import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import * as domain from '../src/domain/localDataMigration.ts';
import { applyGroupEdits, getMemberRemovalError } from '../src/domain/groupEditing.ts';
import { preserveTripSyncEntities } from '../src/domain/tripSyncMapping.ts';

const time = '2025-01-01T12:00:00.000Z';
const original = [{
  id: 'group', name: 'Old group',
  members: [{ id: 'first', name: 'Guest' }, { id: 'second', name: 'Owner' }],
  trips: [{
    id: 'trip', name: 'Trip', destination: 'Seoul', detailAddress: '', dateRange: '2025. 1. 1. - 2025. 1. 2.',
    treasurerId: 'first', startedAt: time, endedAt: time, settledAt: time, coverPhotoId: 'a',
    expenses: [{ id: 'expense', title: 'Dinner', amount: 12501, payerId: 'first', participantIds: ['second', 'first'] }],
    photos: [
      { id: 'a', uri: 'file:///a.jpg', addedAt: time, latitude: 37.5, longitude: 127 },
      { id: 'b', uri: 'file:///b.jpg', addedAt: time },
    ],
  }],
}];
const originalBytes = JSON.stringify({ schemaVersion: 1, groups: original });
const originalKey = 'moyeogo:groups:snapshot:v1';
const backupKey = originalKey + ':migration-backup';
const owner = new Map([['group', { memberId: 'second' }]]);
const groupDbId = '3da248e0-99aa-4200-856d-000000000201';
const requestId = '3da248e0-99aa-4200-856d-000000000202';
const userId = '3da248e0-99aa-4200-856d-000000000203';

function loadWithDependencies(path, dependencies) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, (name) => {
    assert.ok(Object.hasOwn(dependencies, name), name);
    return dependencies[name];
  });
  return exports;
}

function mockStore(bytes = originalBytes) {
  const records = new Map([[originalKey, bytes]]);
  const api = loadWithDependencies('../src/data/groupStore.ts', {
    'expo-sqlite/kv-store': {
      getItem: async (key) => records.get(key) ?? null,
      setItem: async (key, value) => { records.set(key, value); },
    },
  });
  return { api, records };
}

test('SQLite 보존본은 한 번 고정하고 계정 저장소에 자동 복사하지 않습니다', async () => {
  const { api, records } = mockStore();
  const [first, repeated] = await Promise.all([api.loadLegacyMigrationSnapshot(), api.loadLegacyMigrationSnapshot()]);
  assert.deepEqual(first, original);
  assert.deepEqual(repeated, original);
  assert.equal(records.get(backupKey), originalBytes);
  await api.localGroupStore.saveAll([]);
  await api.createAccountGroupStore(userId).saveAll([]);
  assert.deepEqual(await api.loadLegacyMigrationSnapshot(), original);
  assert.equal(records.get(backupKey), originalBytes);
  assert.deepEqual(await api.createAccountGroupStore('different-user').loadAll(), []);
});

test('손상된 기존 SQLite 문자열도 백업한 뒤 오류를 반환합니다', async () => {
  const { api, records } = mockStore('{broken');
  await assert.rejects(api.loadLegacyMigrationSnapshot(), SyntaxError);
  assert.equal(records.get(originalKey), '{broken');
  assert.equal(records.get(backupKey), '{broken');
  assert.deepEqual(await api.createAccountGroupStore(userId).loadAll(), []);
});

test('소유자 선택을 요구하고 원래 순서와 정산 관계를 보존합니다', () => {
  assert.deepEqual(domain.previewLocalMigration(original), { groups: 1, trips: 1, expenses: 1, photos: 2, ended: 1, settled: 1 });
  assert.throws(() => domain.buildLocalMigration(original, new Map(), true, true), /본인 항목을 선택/);
  const [group] = domain.buildLocalMigration(original, owner, true, false);
  assert.equal(group.ownerMemberId, 'second');
  assert.deepEqual(group.members, original[0].members);
  assert.deepEqual(group.trips[0].expenses, original[0].trips[0].expenses);
  assert.equal(group.trips[0].treasurerId, 'first');
  assert.equal(group.trips[0].startedAt, time);
  assert.equal(group.trips[0].endedAt, time);
  assert.equal(group.trips[0].settledAt, time);
  assert.deepEqual(group.trips[0].photos[0], { id: 'a', addedAt: time });
  assert.equal(group.trips[0].coverPhotoId, 'a');
  const [added] = domain.buildLocalMigration(original, new Map([['group', { newName: 'Me' }]]), false, true);
  assert.deepEqual(added.members.slice(0, 2), original[0].members);
  assert.equal(added.members.at(-1).id, added.ownerMemberId);
  assert.deepEqual(added.trips[0].photos, []);
  assert.equal(added.trips[0].coverPhotoId, undefined);
});

test('잘못된 결제자, 분담자, 총무, 대표 사진을 거부합니다', () => {
  for (const change of [
    (trip) => { trip.expenses[0].payerId = 'bad'; },
    (trip) => { trip.expenses[0].participantIds = ['second', 'second']; },
    (trip) => { trip.treasurerId = 'bad'; },
    (trip) => { trip.coverPhotoId = 'bad'; },
  ]) {
    const groups = structuredClone(original);
    change(groups[0].trips[0]);
    assert.throws(() => domain.buildLocalMigration(groups, owner, true, true));
  }
});

const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xe1, 0, 5, 71, 80, 83, 0xff, 0xd9, 42);

test('위치 미동의 시 JPEG 복사본에서 메타데이터와 후행 바이트를 제거하고 원본은 보존합니다', () => {
  const expectedOriginal = jpeg.slice();
  assert.deepEqual(domain.prepareMigrationPhotoBytes(jpeg, false).bytes, Uint8Array.of(0xff, 0xd8, 0xff, 0xd9));
  assert.deepEqual(jpeg, expectedOriginal);
  assert.strictEqual(domain.prepareMigrationPhotoBytes(jpeg, true).bytes, jpeg);
  const heic = Uint8Array.from([0, 0, 0, 24, ...Buffer.from('ftypheic')]);
  assert.throws(() => domain.prepareMigrationPhotoBytes(heic, false), /HEIC/);
  assert.equal(domain.prepareMigrationPhotoBytes(heic, true).mimeType, 'image/heic');
});

test('중간 사진 실패와 서버 검증 실패 뒤 원본과 같은 요청을 보존하고 미완료 사진만 재시도합니다', async () => {
  const { api, records } = mockStore();
  const groups = await api.loadLegacyMigrationSnapshot();
  const uploads = [];
  const storedPaths = [];
  const photoPaths = Object.fromEntries(['a', 'b'].map((id) => ['group/trip/' + id, groupDbId + '/trip/' + id]));
  let blockedPhoto = 'b';
  let photoBytes = jpeg;
  let finalized = false;
  let receiptIsValid = false;
  const rpcCalls = [];
  const client = {
    rpc: async (name, args) => {
      rpcCalls.push([name, args]);
      if (name === 'finish_local_data_migration') finalized = true;
      return { data: {
        requestId, userId, photoPaths, storedPaths: [...storedPaths], verified: finalized,
        groups: finalized ? [{
          sourceId: 'group', groupId: groupDbId, ownerMemberId: 'second',
          members: groups[0].members.map(({ id }, index) => ({
            sourceId: id, memberId: id, memberDbId: '3da248e0-99aa-4200-856d-00000000020' + (5 + index),
          })),
          trips: [{
            sourceId: 'trip', tripId: 'trip', startedAt: time, endedAt: time, settledAt: receiptIsValid ? time : null,
            expenses: [{ sourceId: 'expense', expenseId: 'expense' }],
            photos: { a: photoPaths['group/trip/a'], b: photoPaths['group/trip/b'] },
          }],
        }] : undefined,
      } };
    },
  };
  // 60b-5: 한마디·날짜 전송이 실패하면 완료된 이전 작업에 남겨 둔다
  const noteEntry = { groupDbId, tripId: 'trip', photoId: 'a', pendingNote: { caption: { text: '추억', baseVersion: 0, updatedAt: time } } };
  const sentNotes = [];
  const { createLocalMigrationJob, runLocalMigration } = loadWithDependencies('../src/data/localDataMigration.ts', {
    'expo-file-system': { File: class {
      exists = true;
      get size() { return photoBytes.length; }
      async bytes() { return photoBytes; }
      open() { return { readBytes: () => photoBytes, close: () => {} }; }
    } },
    '../domain/localDataMigration': domain,
    './groupStore': api,
    './photoNoteSync': { planMigratedPhotoNotes: () => [noteEntry], sendMigratedPhotoNotes: async (_client, entries) => { sentNotes.push(entries.length); return { sent: 0, failed: 1, unsent: entries }; } },
    './remoteTripSync': {
      createIdempotencyKey: () => requestId,
      uploadRemoteTripPhotoObject: async (_, group, trip, photo, upsert) => {
        assert.equal(upsert, false);
        uploads.push(photo.id);
        if (photo.id === blockedPhoto) throw new Error('connection closed');
        storedPaths.push([group, trip, photo.id].join('/'));
      },
    },
  });
  let refreshed = 0;
  const run = (job, active = () => true) => runLocalMigration(client, job, groups, active, () => {}, async () => {
    refreshed++;
    return true;
  });
  photoBytes = jpeg.subarray(0, 8);
  await assert.rejects(createLocalMigrationJob(userId, groups, owner, true, false), /사진을 기기에 보관/);
  assert.equal(await api.loadLocalMigrationJob(), null);
  assert.deepEqual(rpcCalls, []);
  const recordsOnly = await createLocalMigrationJob(userId, groups, owner, false, false);
  assert.deepEqual(recordsOnly.groups[0].trips[0].photos, []);
  photoBytes = jpeg;
  const job = await createLocalMigrationJob(userId, groups, owner, true, false);
  await assert.rejects(run(job), /일부 사진/);
  assert.deepEqual(uploads, ['a', 'b']);
  const partial = await api.loadLocalMigrationJob();
  assert.equal(partial.photoProgress['group/trip/a'].storageKey, photoPaths['group/trip/a']);
  assert.equal(partial.photoProgress['group/trip/b'].status, 'failed');
  assert.equal(rpcCalls.some(([name]) => name === 'finish_local_data_migration'), false);
  await assert.rejects(api.saveLocalMigrationJob({ ...partial, userId: 'other' }), /이미 시작한/);
  await assert.rejects(run(partial, () => false), /다시 로그인/);
  blockedPhoto = null;
  await assert.rejects(run(partial), /검증하지 못했습니다/);
  assert.deepEqual(uploads, ['a', 'b', 'b']);
  assert.equal(refreshed, 0);
  assert.equal((await api.loadLocalMigrationJob()).complete, false);
  assert.equal(records.get(originalKey), originalBytes);
  assert.equal(records.get(backupKey), originalBytes);
  assert.deepEqual(await api.createAccountGroupStore(userId).loadAll(), []);
  receiptIsValid = true;
  const finished = await run(await api.loadLocalMigrationJob());
  assert.equal((await api.loadLocalMigrationJob()).complete, true);
  assert.deepEqual(sentNotes, [1]);
  assert.deepEqual(finished.unsentPhotoNotes, [noteEntry]);
  assert.deepEqual((await api.loadLocalMigrationJob()).unsentPhotoNotes, [noteEntry]);
  assert.equal(refreshed, 1);
  assert.deepEqual(uploads, ['a', 'b', 'b']);
  assert.ok(rpcCalls.every(([, args]) => args.requested_id === requestId && args.expected_user_id === userId));
  assert.ok(rpcCalls.filter(([name]) => name === 'prepare_local_data_migration')
    .every(([, args]) => !JSON.stringify(args).includes('file:///')));
  assert.equal(records.get(originalKey), originalBytes);
  assert.equal(records.get(backupKey), originalBytes);
});

test('이전 후 모임 수정과 스냅샷 새로고침에서 소유자 순서와 정규화된 삭제 상태를 보존합니다', () => {
  const group = { ...original[0], ownerMemberId: 'second' };
  const renamed = applyGroupEdits(group, 'Renamed', group.members);
  assert.deepEqual(renamed.members, group.members);
  assert.match(getMemberRemovalError(group, 'second'), /만든 사람/);
  assert.match(getMemberRemovalError(group, 'first'), /총무/);
  const trip = group.trips[0];
  const remote = { ...group, trips: [{ ...trip, expenses: [{ ...trip.expenses[0], version: 1 }] }] };
  const cached = { ...group, trips: [{ ...trip, expenses: [], syncRevision: 3 }] };
  assert.deepEqual(preserveTripSyncEntities([remote], [cached])[0].trips[0].expenses, []);
});
